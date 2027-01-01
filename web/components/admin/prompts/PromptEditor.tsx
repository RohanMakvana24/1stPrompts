"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import {
  ApiError,
  api,
  getApiErrorCode,
  getApiFieldErrors,
} from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import type { AdminCategory, AdminTag } from "@/lib/taxonomy";
import {
  EMPTY_PROMPT_FORM,
  createAdminPrompt,
  fetchAdminPrompt,
  promptDetailToForm,
  updateAdminPrompt,
  uploadPromptImage,
  type AdminPromptDetail,
  type AdminPromptImage,
  type PromptFormState,
} from "@/lib/admin-prompts";
import { validatePromptForm } from "@/lib/prompt-validation";
import { PromptCustomizationBuilder } from "./PromptCustomizationBuilder";
import { PromptAISettings } from "./PromptAISettings";
import { PromptBasicFields } from "./PromptBasicFields";
import { PromptCategorySelector } from "./PromptCategorySelector";
import { PromptContentEditor } from "./PromptContentEditor";
import { PromptEditorSkeleton } from "./PromptEditorSkeleton";
import {
  PromptImageManager,
  type PendingLocalImage,
} from "./PromptImageManager";
import { PromptLivePreview } from "./PromptLivePreview";
import { PromptPublishingPanel } from "./PromptPublishingPanel";
import { PromptSEOSettings } from "./PromptSEOSettings";
import { PromptTagSelector } from "./PromptTagSelector";
import { PromptVersionHistory } from "./PromptVersionHistory";

export function PromptEditor({ promptId }: { promptId?: number }) {
  const isNew = promptId === undefined;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { account } = useApp();

  const [prompt, setPrompt] = useState<AdminPromptDetail | null>(null);
  const [form, setForm] = useState<PromptFormState>(EMPTY_PROMPT_FORM);
  const [initialJson, setInitialJson] = useState(() =>
    JSON.stringify(EMPTY_PROMPT_FORM),
  );
  const [images, setImages] = useState<AdminPromptImage[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingLocalImage[]>([]);
  const [slugTouched, setSlugTouched] = useState(false);

  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [tags, setTags] = useState<AdminTag[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [tagLoading, setTagLoading] = useState(true);
  const [catError, setCatError] = useState("");
  const [tagError, setTagError] = useState("");

  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: "ok" | "error";
  } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(
    searchParams.get("versions") === "1",
  );
  const [createdDraftId, setCreatedDraftId] = useState<number | null>(null);
  const submittingRef = useRef(false);
  const toggleRequestRef = useRef(0);
  const uploadingImages = pendingImages.some((image) => image.status === "uploading");

  const dirty = useMemo(
    () => JSON.stringify(form) !== initialJson || pendingImages.length > 0,
    [form, initialJson, pendingImages.length],
  );

  const perms = account?.permissions ?? [];
  const hasPerm = (p: string) => perms.includes(p);

  const canPublish = hasPerm("prompts.publish");
  const canArchive = hasPerm("prompts.archive");
  const canDuplicate = hasPerm("prompts.duplicate");
  const canDelete = hasPerm("prompts.delete");
  const canRestore = hasPerm("prompts.restore");
  const canManageFeatured = hasPerm("prompts.manage-featured");
  const canManageTrending = hasPerm("prompts.manage-trending");
  const canManageAccess = hasPerm("prompts.manage-access");
  const canReorder = hasPerm("prompts.reorder");
  const canManageImages = hasPerm("prompts.manage-images");
  const canOpenVersions = hasPerm("prompts.view-versions");
  const canRestoreVersions = hasPerm("prompts.restore-versions");

  const isPublishedOrEverPublished =
    Boolean(prompt?.published_version_id) || prompt?.status === "published";

  const canEdit = isNew
    ? hasPerm("prompts.create")
    : hasPerm("prompts.edit") &&
      (prompt?.status === "draft" || canPublish || canArchive);

  const isDraftEditable = isNew
    ? canManageImages
    : Boolean(prompt && !prompt.trashed && (prompt.status === "draft" || canPublish || canArchive));

  const canViewContent = useMemo(() => {
    if (isNew || !prompt) return true;
    if (prompt.access_type !== "premium") return true;
    if (canPublish || canArchive || canManageAccess) return true;
    const activeVersion = prompt.draft_version ?? prompt.published_version;
    return activeVersion?.template_content !== undefined;
  }, [isNew, prompt, canPublish, canArchive, canManageAccess]);

  function notify(message: string, tone: "ok" | "error" = "ok") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  }

  const normalizeImages = useCallback((list: AdminPromptImage[] | undefined): AdminPromptImage[] => {
    const unique = new Map<number, AdminPromptImage>();
    for (const img of list ?? []) {
      unique.set(img.id, img);
    }
    const ordered = Array.from(unique.values()).sort(
      (a, b) => a.sort_order - b.sort_order || a.id - b.id,
    );
    if (ordered.length > 0 && !ordered.some((img) => img.is_primary)) {
      ordered[0] = { ...ordered[0], is_primary: true };
    }
    return ordered;
  }, []);

  const applyDetail = useCallback((detail: AdminPromptDetail) => {
    setPrompt(detail);
    const nextForm = promptDetailToForm(detail);
    setForm(nextForm);
    setInitialJson(JSON.stringify(nextForm));
    setImages(normalizeImages(detail.images));
    setSlugTouched(true);
    setConflict(false);
  }, [normalizeImages]);

  /**
   * After an image mutation, refresh the effective gallery and the edit_token.
   * Adopt a newer token only when the server's saved form fields still match
   * our previous saved baseline. Any other administrator's field edits must
   * surface as a genuine 409 conflict rather than being silently overwritten.
   */
  async function syncAfterImageMutation(): Promise<AdminPromptImage[]> {
    if (!prompt) return [];
    const currentPromptId = prompt.id;
    const detail = await fetchAdminPrompt(currentPromptId);
    const effectiveImages = normalizeImages(detail.images);
    setImages(effectiveImages);

    const serverFormJson = JSON.stringify(promptDetailToForm(detail));
    if (serverFormJson !== initialJson) {
      setConflict(true);
      notify(
        "Conflict: another administrator updated this prompt while images were changing. Your local edits are preserved; reload latest to reconcile.",
        "error",
      );
      return effectiveImages;
    }

    setPrompt(detail);
    setConflict(false);
    return effectiveImages;
  }

  async function loadAllPages<T>(path: string): Promise<T[]> {
    const perPage = 50;
    const collected: T[] = [];
    let page = 1;
    let lastPage = 1;

    while (page <= lastPage) {
      const separator = path.includes("?") ? "&" : "?";
      const res = await api.get<{
        data: T[];
        meta?: { current_page?: number; last_page?: number };
      }>(`${path}${separator}per_page=${perPage}&page=${page}`);

      const rows = Array.isArray(res.data) ? res.data : [];
      for (const row of rows) {
        collected.push(row);
      }

      const metaLast = Number(res.meta?.last_page ?? 1);
      lastPage = Number.isFinite(metaLast) && metaLast > 0 ? metaLast : 1;
      page += 1;

      // Defensive guard against malformed pagination metadata.
      if (page > 200) break;
    }

    // Dedupe by numeric/string id when present.
    const seen = new Set<string>();
    return collected.filter((item) => {
      const id = (item as { id?: unknown })?.id;
      const key = id === undefined || id === null ? "" : String(id);
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  async function loadCategories() {
    setCatLoading(true);
    setCatError("");
    try {
      const rows = await loadAllPages<AdminCategory>("admin/categories");
      setCategories(rows);
    } catch {
      setCatError("Could not load categories.");
    } finally {
      setCatLoading(false);
    }
  }

  async function loadTags() {
    setTagLoading(true);
    setTagError("");
    try {
      const rows = await loadAllPages<AdminTag>("admin/tags");
      setTags(rows);
    } catch {
      setTagError("Could not load tags.");
    } finally {
      setTagLoading(false);
    }
  }

  // Load categories & tags from existing admin APIs.
  useEffect(() => {
    void loadCategories();
    void loadTags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load existing prompt on edit route.
  useEffect(() => {
    if (isNew || !promptId) return;
    let alive = true;
    setLoading(true);
    setLoadError("");
    fetchAdminPrompt(promptId)
      .then((detail) => {
        if (!alive) return;
        applyDetail(detail);
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) {
          setLoadError("Prompt not found.");
        } else if (err instanceof ApiError && err.status === 403) {
          setLoadError("You do not have permission to view this prompt.");
        } else {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load prompt.",
          );
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [applyDetail, isNew, promptId]);

  // Warn before browser tab close / refresh when dirty.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function updateField<K extends keyof PromptFormState>(
    key: K,
    value: PromptFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function buildPayload(mode: "create" | "update"): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      short_description: form.short_description.trim() || null,
      description: form.description.trim() || null,
      category_id: form.category_id ? Number(form.category_id) : null,
      tag_ids: form.tag_ids,
      prompt_type: form.prompt_type,
      ai_model: form.ai_model.trim() || null,
      aspect_ratio: form.aspect_ratio.trim() || null,
      language: form.language.trim() || null,
      difficulty_level: form.difficulty_level || null,
      style: form.style.trim() || null,
      allow_customization: form.allow_customization,
      seo_title: form.seo_title.trim() || null,
      seo_description: form.seo_description.trim() || null,
      template_content: form.template_content,
      negative_prompt: form.negative_prompt.trim() || null,
      change_notes: form.change_notes.trim() || null,
      customization_schema: form.prompt_type === "customizable" && form.customization_fields.length
        ? { fields: form.customization_fields.map((field) => ({
            key: field.key.trim(),
            label: field.label.trim(),
            type: field.type,
            required: field.required,
            default: field.default?.trim() || null,
            ...(field.type === "dropdown" ? { options: (field.options ?? []).map((option) => option.trim()).filter(Boolean) } : {}),
          })) }
        : null,
    };

    if (mode === "update" && !canViewContent) {
      delete payload.customization_schema;
    }

    if (mode === "create" || !isPublishedOrEverPublished) {
      if (form.slug.trim()) payload.slug = form.slug.trim();
    }

    if (mode === "create") {
      if (canManageAccess) payload.access_type = form.access_type;
      if (canManageFeatured) payload.is_featured = form.is_featured;
      if (canManageTrending) payload.is_trending = form.is_trending;
      if (canReorder && Number(form.sort_order) > 0) {
        payload.sort_order = Number(form.sort_order);
      }
    } else if (canReorder && prompt && Number(form.sort_order) !== prompt.sort_order) {
      payload.sort_order = Number(form.sort_order);
    }

    return payload;
  }

  function handleApiError(err: unknown, fallback: string) {
    if (err instanceof ApiError) {
      if (err.status === 409 || getApiErrorCode(err) === "STALE_RECORD") {
        setConflict(true);
        notify(
          "Conflict: this prompt was updated elsewhere. Reload or reconcile manually.",
          "error",
        );
        return;
      }
      if (err.status === 422) {
        const errors = getApiFieldErrors(err);
        setFieldErrors(errors);
        notify(
          Object.values(errors)[0] || "Please fix the highlighted fields.",
          "error",
        );
        return;
      }
      if (err.status === 403) {
        notify("You do not have permission for this action.", "error");
        return;
      }
      if (err.status === 429) {
        notify("Too many requests. Please wait a moment and try again.", "error");
        return;
      }
    }
    notify(err instanceof Error ? err.message : fallback, "error");
  }

  async function refreshAfterQueuedUpload(targetId: number, baselineJson: string) {
    const detail = await fetchAdminPrompt(targetId);
    const effectiveImages = normalizeImages(detail.images);
    setImages(effectiveImages);
    if (JSON.stringify(promptDetailToForm(detail)) === baselineJson) {
      setPrompt(detail);
    }
  }

  async function uploadQueuedImages(targetId: number, baselineJson = initialJson): Promise<number> {
    let failed = 0;
    const queue = [...pendingImages];
    const completedKeys = new Set<string>();

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (completedKeys.has(item.key)) continue;
      setPendingImages((prev) =>
        prev.map((p) =>
          p.key === item.key ? { ...p, status: "uploading", progress: 0 } : p,
        ),
      );
      try {
        await uploadPromptImage(
          targetId,
          item.file,
          {
            alt_text: item.altText || undefined,
            is_primary: images.length === 0 && i === 0,
          },
          (pct) =>
            setPendingImages((prev) =>
              prev.map((p) =>
                p.key === item.key ? { ...p, progress: pct } : p,
              ),
            ),
        );
        completedKeys.add(item.key);
        URL.revokeObjectURL(item.previewUrl);
        setPendingImages((prev) => prev.filter((p) => p.key !== item.key));
        try {
          await refreshAfterQueuedUpload(targetId, baselineJson);
        } catch {
          notify("Image uploaded, but refreshing editor state failed. Reload to verify.", "error");
        }
      } catch (err) {
        if (completedKeys.has(item.key)) continue;
        failed++;
        setPendingImages((prev) =>
          prev.map((p) =>
            p.key === item.key
              ? {
                  ...p,
                  status: "error",
                  progress: null,
                  error: err instanceof Error ? err.message : "Upload failed.",
                }
              : p,
          ),
        );
      }
    }

    return failed;
  }

  async function saveDraft(publishAfter?: string | boolean) {
    if (submittingRef.current || busy || uploadingImages || conflict) return;
    if (publishAfter && pendingImages.some((image) => image.status === "error")) {
      notify("Publishing is blocked until failed images are retried or discarded.", "error");
      return;
    }
    const errors = validatePromptForm(form, {
      forPublish: Boolean(publishAfter),
    });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      notify(Object.values(errors)[0], "error");
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setFieldErrors({});

    try {
      let targetPrompt: AdminPromptDetail;

      if (isNew && !createdDraftId) {
        targetPrompt = await createAdminPrompt(buildPayload("create"));
        setCreatedDraftId(targetPrompt.id);
        setPrompt(targetPrompt);
        setInitialJson(JSON.stringify(promptDetailToForm(targetPrompt)));
        setImages(normalizeImages(targetPrompt.images));
      } else {
        const activeId = (prompt?.id ?? createdDraftId) as number;
        targetPrompt = await updateAdminPrompt(
          activeId,
          buildPayload("update"),
          prompt?.edit_token,
        );
        setPrompt(targetPrompt);
      }

      if (pendingImages.length > 0) {
        const savedFormJson = JSON.stringify(promptDetailToForm(targetPrompt));
        setInitialJson(savedFormJson);
        const failedCount = await uploadQueuedImages(targetPrompt.id, savedFormJson);
        if (failedCount > 0) {
          // Keep the created draft ID and failed File objects in memory.
          // Do not navigate away or reset the form; retry below.
          notify(
            `Draft saved, but ${failedCount} image(s) failed to upload. Retry or discard below. Publishing is blocked until uploads complete.`,
            "error",
          );
          return;
        }
      }

      if (publishAfter) {
        const publishBody =
          typeof publishAfter === "string"
            ? { published_at: publishAfter }
            : {};
        const publishedRes = await api.post<{ data: AdminPromptDetail }>(
          `admin/prompts/${targetPrompt.id}/publish`,
          publishBody,
        );
        applyDetail(publishedRes.data);
        notify(
          typeof publishAfter === "string"
            ? "Prompt scheduled for publication."
            : "Prompt published successfully.",
        );
      } else {
        const refreshed = await fetchAdminPrompt(targetPrompt.id);
        applyDetail(refreshed);
        notify(isNew ? "Draft created." : "Changes saved.");
      }

      if (isNew) {
        router.replace(`/admin/prompts/${targetPrompt.id}/edit`);
      }
    } catch (err) {
      handleApiError(err, "Could not save prompt.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function runLifecycle(
    endpoint: string,
    successMsg: string,
    body: Record<string, unknown> = {},
    confirmText?: string,
  ) {
    if (!prompt || busy) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await api.post<{ data: AdminPromptDetail }>(
        `admin/prompts/${prompt.id}/${endpoint}`,
        body,
      );
      if (endpoint === "duplicate") {
        notify(successMsg);
        router.push(`/admin/prompts/${res.data.id}/edit`);
        return;
      }
      applyDetail(res.data);
      notify(successMsg);
    } catch (err) {
      handleApiError(err, "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!prompt || busy) return;
    if (!window.confirm(`Move "${prompt.title}" to trash?`)) return;
    setBusy(true);
    try {
      await api.delete(`admin/prompts/${prompt.id}`);
      notify("Prompt moved to trash.");
      router.push("/admin/prompts");
    } catch (err) {
      handleApiError(err, "Could not delete prompt.");
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickToggle(
    kind: "featured" | "trending" | "access",
    value: boolean | "free" | "premium",
  ) {
    if (!prompt || busy || uploadingImages || conflict) return;
    const target = prompt;
    const seq = ++toggleRequestRef.current;
    const prevPrompt = prompt;

    const field: "is_featured" | "is_trending" | "access_type" =
      kind === "featured"
        ? "is_featured"
        : kind === "trending"
          ? "is_trending"
          : "access_type";
    const body =
      kind === "featured"
        ? { is_featured: Boolean(value) }
        : kind === "trending"
          ? { is_trending: Boolean(value) }
          : { access_type: value };

    setBusy(true);
    try {
      const res = await api.patch<{ data: AdminPromptDetail }>(
        `admin/prompts/${target.id}/${kind}`,
        body,
      );
      if (seq !== toggleRequestRef.current) return;

      const fresh = res.data;
      const serverForm = promptDetailToForm(fresh);
      const baseline = JSON.parse(initialJson) as PromptFormState;
      const nextBaseline = { ...baseline, [field]: serverForm[field] };
      if (JSON.stringify(serverForm) !== JSON.stringify(nextBaseline)) {
        setConflict(true);
        notify("Visibility updated. Another administrator also edited this prompt. Reload the latest version before saving.", "error");
        return;
      }
      setPrompt(fresh);
      setInitialJson(JSON.stringify(nextBaseline));
      notify("Visibility updated.");
    } catch (err) {
      if (seq !== toggleRequestRef.current) return;
      // Roll back only the optimistic field; preserve all other unsaved edits.
      setPrompt((curr) => (curr && curr.id === target.id ? prevPrompt : curr));
      setForm((curr) => ({ ...curr, [field]: prevPrompt[field] }));
      handleApiError(err, "Could not update setting.");
    } finally {
      if (seq === toggleRequestRef.current) setBusy(false);
    }
  }

  async function reloadLatest() {
    if (!prompt) return;
    setBusy(true);
    try {
      const fresh = await fetchAdminPrompt(prompt.id);
      applyDetail(fresh);
      notify("Latest prompt version loaded.");
    } catch (err) {
      handleApiError(err, "Failed to reload prompt.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PromptEditorSkeleton />;

  if (loadError) {
    return (
      <article className="pe-card">
        <p className="pe-error" role="alert">
          {loadError}
        </p>
        <Link href="/admin/prompts" className="pe-btn mt-3 inline-flex">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Prompts
        </Link>
      </article>
    );
  }

  const statusLabel = prompt?.trashed
    ? "Trashed"
    : prompt?.is_scheduled
      ? "Scheduled"
      : prompt?.status === "published"
        ? "Published"
        : prompt?.status === "archived"
          ? "Archived"
          : "Draft";

  const selectedCategoryName =
    categories.find((c) => String(c.id) === form.category_id)?.name ?? null;
  const selectedTagNames = form.tag_ids
    .map((id) => tags.find((t) => t.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  return (
    <div className="pe-shell">
      {toast && (
        <div
          role={toast.tone === "error" ? "alert" : "status"}
          className={`pe-toast${toast.tone === "error" ? " is-error" : ""}`}
        >
          {toast.tone === "error" ? (
            <AlertTriangle size={16} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={16} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {conflict && (
        <div className="pe-conflict" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div className="flex-1">
            <strong>Conflict detected (409)</strong>
            <p>
              Another administrator updated this prompt while you were editing.
              Your local edits are still preserved below.
            </p>
          </div>
          <button
            type="button"
            className="pe-btn"
            disabled={busy}
            onClick={() => void reloadLatest()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Reload latest
          </button>
        </div>
      )}

      <div className="pe-topbar">
        <div className="min-w-0">
          <div className="pe-breadcrumb">
            <Link
              href="/admin/prompts"
              onClick={(e) => {
                if (
                  dirty &&
                  !window.confirm(
                    "You have unsaved changes. Leave without saving?",
                  )
                ) {
                  e.preventDefault();
                }
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Prompts
            </Link>
            <span>/</span>
            <span>{isNew ? "Create Prompt" : "Edit Prompt"}</span>
          </div>
          <h2 className="pe-title">
            {isNew ? "Create Prompt" : form.title || "Edit Prompt"}
          </h2>
        </div>

        <div className="pe-top-actions">
          {canEdit && !prompt?.trashed && (
            <button
              type="button"
              className="pe-btn"
              disabled={busy || uploadingImages || conflict}
              onClick={() => void saveDraft(false)}
            >
              <Save size={15} aria-hidden="true" />
              <span>{busy ? "Saving..." : isNew ? "Save Draft" : "Save"}</span>
            </button>
          )}
          {canPublish && !prompt?.trashed && prompt?.status !== "archived" && (
            <button
              type="button"
              className="pe-btn is-primary"
              disabled={
                busy || uploadingImages || conflict ||
                (form.prompt_type === "customizable" &&
                  form.customization_fields.length === 0)
              }
              onClick={() => void saveDraft(true)}
            >
              <Send size={15} aria-hidden="true" />
              <span>Publish</span>
            </button>
          )}
        </div>
      </div>

      <div className="pe-grid">
        <div className="pe-main">
          <PromptBasicFields
            form={form}
            errors={fieldErrors}
            isPublishedOrEverPublished={isPublishedOrEverPublished}
            slugTouched={slugTouched}
            onSlugTouched={() => setSlugTouched(true)}
            disabled={busy || !canEdit}
            onChange={updateField}
          />

          <PromptContentEditor
            form={form}
            errors={fieldErrors}
            disabled={busy || !canEdit}
            canViewContent={canViewContent}
            isPremium={form.access_type === "premium"}
            onChange={updateField}
          />

          <PromptImageManager
            promptId={prompt?.id ?? createdDraftId}
            images={images}
            pendingImages={pendingImages}
            canManageImages={canManageImages}
            isDraftEditable={isDraftEditable}
            onImagesChange={setImages}
            onPendingAdd={(items) =>
              setPendingImages((prev) => [...prev, ...items])
            }
            onPendingRemove={(key) =>
              setPendingImages((prev) => prev.filter((p) => p.key !== key))
            }
            onPendingUpdate={(key, patch) =>
              setPendingImages((prev) =>
                prev.map((p) => (p.key === key ? { ...p, ...patch } : p)),
              )
            }
            onAfterImageMutation={syncAfterImageMutation}
            onNotify={notify}
          />

          <PromptAISettings
            form={form}
            errors={fieldErrors}
            disabled={busy || !canEdit}
            onChange={updateField}
          />

          {form.prompt_type === "customizable" && canViewContent && (
            <PromptCustomizationBuilder
              form={form}
              errors={fieldErrors}
              disabled={busy || !canEdit}
              onChange={(fields) => updateField("customization_fields", fields)}
            />
          )}

          <PromptSEOSettings
            form={form}
            errors={fieldErrors}
            disabled={busy || !canEdit}
            onChange={updateField}
          />
        </div>

        <aside className="pe-side">
          <PromptPublishingPanel
            prompt={prompt}
            form={form}
            isNew={isNew}
            dirty={dirty}
            busy={busy || uploadingImages || conflict}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            canDuplicate={canDuplicate}
            canDelete={canDelete}
            canRestore={canRestore}
            canManageFeatured={canManageFeatured}
            canManageTrending={canManageTrending}
            canManageAccess={canManageAccess}
            canReorder={canReorder}
            canOpenVersions={canOpenVersions && !isNew}
            onChange={updateField}
            onSaveDraft={() => void saveDraft(false)}
            onPublish={() => void saveDraft(true)}
            onSchedulePublish={(iso) => void saveDraft(iso)}
            onUnpublish={() =>
              void runLifecycle(
                "unpublish",
                "Prompt unpublished and moved to draft.",
                {},
                "Unpublish this prompt and return it to draft?",
              )
            }
            onArchive={() =>
              void runLifecycle(
                "archive",
                "Prompt archived.",
                {},
                "Archive this prompt?",
              )
            }
            onUnarchive={() =>
              void runLifecycle("unarchive", "Prompt returned to draft.")
            }
            onDuplicate={() =>
              void runLifecycle("duplicate", "Draft copy created.")
            }
            onDelete={() => void handleDelete()}
            onRestore={() =>
              void runLifecycle("restore", "Prompt restored as draft.")
            }
            onOpenVersions={() => setVersionsOpen(true)}
            onQuickToggle={(kind, val) => void handleQuickToggle(kind, val)}
          />

          <section className="pe-card" aria-labelledby="pe-taxonomy-heading">
            <div className="pe-card-head">
              <h2 id="pe-taxonomy-heading">Category & Tags</h2>
            </div>
            <PromptCategorySelector
              categories={categories}
              loading={catLoading}
              error={catError}
              value={form.category_id}
              disabled={busy || !canEdit}
              canManageCategories={hasPerm("categories.view")}
              fieldError={fieldErrors.category_id}
              onRetry={() => void loadCategories()}
              onChange={(val) => updateField("category_id", val)}
            />
            <PromptTagSelector
              tags={tags}
              loading={tagLoading}
              error={tagError}
              selectedIds={form.tag_ids}
              disabled={busy || !canEdit}
              canManageTags={hasPerm("tags.view")}
              fieldError={fieldErrors.tag_ids}
              onRetry={() => void loadTags()}
              onChange={(ids) => updateField("tag_ids", ids)}
            />
          </section>

          <PromptLivePreview
            form={form}
            categoryName={selectedCategoryName}
            tagNames={selectedTagNames}
            images={images}
            pendingImages={pendingImages}
            statusLabel={statusLabel}
            dirty={dirty}
          />

          {prompt && (
            <section className="pe-card" aria-labelledby="pe-activity-heading">
              <div className="pe-card-head">
                <h2 id="pe-activity-heading">Activity Information</h2>
              </div>
              <dl className="pe-meta-list">
                <div>
                  <dt>Created by</dt>
                  <dd>{prompt.creator?.name ?? "—"}</dd>
                </div>
                <div>
                  <dt>Last updated by</dt>
                  <dd>{prompt.updater?.name ?? "—"}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>
                    {prompt.created_at
                      ? new Date(prompt.created_at).toLocaleString()
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>Updated</dt>
                  <dd>
                    {prompt.updated_at
                      ? new Date(prompt.updated_at).toLocaleString()
                      : "—"}
                  </dd>
                </div>
                {prompt.published_at && (
                  <div>
                    <dt>Published at</dt>
                    <dd>{new Date(prompt.published_at).toLocaleString()}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </aside>
      </div>

      {prompt && canOpenVersions && (
        <PromptVersionHistory
          promptId={prompt.id}
          currentDraftText={form.template_content}
          canRestore={canRestoreVersions}
          open={versionsOpen}
          onClose={() => setVersionsOpen(false)}
          onRestored={() => void reloadLatest()}
          onNotify={notify}
        />
      )}
    </div>
  );
}
