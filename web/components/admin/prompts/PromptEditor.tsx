"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

  function applyDetail(detail: AdminPromptDetail) {
    setPrompt(detail);
    const nextForm = promptDetailToForm(detail);
    setForm(nextForm);
    setInitialJson(JSON.stringify(nextForm));
    setImages(detail.images ?? []);
    setSlugTouched(true);
    setConflict(false);
  }

  // Load categories & tags from existing admin APIs.
  useEffect(() => {
    let alive = true;
    api
      .get<{ data: AdminCategory[] }>("admin/categories?per_page=100")
      .then((r) => {
        if (alive) setCategories(r.data ?? []);
      })
      .catch(() => {
        if (alive) setCatError("Could not load categories.");
      })
      .finally(() => {
        if (alive) setCatLoading(false);
      });

    api
      .get<{ data: AdminTag[] }>("admin/tags?per_page=100")
      .then((r) => {
        if (alive) setTags(r.data ?? []);
      })
      .catch(() => {
        if (alive) setTagError("Could not load tags.");
      })
      .finally(() => {
        if (alive) setTagLoading(false);
      });

    return () => {
      alive = false;
    };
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
  }, [isNew, promptId]);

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
    };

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

  async function uploadQueuedImages(targetId: number): Promise<number> {
    let failed = 0;
    const queue = [...pendingImages];
    const uploadedList: AdminPromptImage[] = [];

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setPendingImages((prev) =>
        prev.map((p) =>
          p.key === item.key ? { ...p, status: "uploading", progress: 0 } : p,
        ),
      );
      try {
        const img = await uploadPromptImage(
          targetId,
          item.file,
          {
            alt_text: item.altText || undefined,
            is_primary: images.length === 0 && uploadedList.length === 0,
          },
          (pct) =>
            setPendingImages((prev) =>
              prev.map((p) =>
                p.key === item.key ? { ...p, progress: pct } : p,
              ),
            ),
        );
        uploadedList.push(img);
        URL.revokeObjectURL(item.previewUrl);
        setPendingImages((prev) => prev.filter((p) => p.key !== item.key));
      } catch (err) {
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
    if (submittingRef.current || busy) return;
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
        const failedCount = await uploadQueuedImages(targetPrompt.id);
        if (failedCount > 0) {
          const refreshed = await fetchAdminPrompt(targetPrompt.id);
          applyDetail(refreshed);
          notify(
            `Draft saved, but ${failedCount} image(s) failed to upload. Retry below.`,
            "error",
          );
          if (isNew) {
            router.replace(`/admin/prompts/${targetPrompt.id}/edit`);
          }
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
    if (!prompt || busy) return;
    setBusy(true);
    try {
      const body =
        kind === "featured"
          ? { is_featured: Boolean(value) }
          : kind === "trending"
            ? { is_trending: Boolean(value) }
            : { access_type: value };
      const res = await api.patch<{ data: AdminPromptDetail }>(
        `admin/prompts/${prompt.id}/${kind}`,
        body,
      );
      applyDetail(res.data);
      notify("Visibility updated.");
    } catch (err) {
      handleApiError(err, "Could not update setting.");
    } finally {
      setBusy(false);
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
              disabled={busy}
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
                busy ||
                (form.prompt_type === "customizable" &&
                  !Array.isArray(
                    prompt?.draft_version?.customization_schema?.fields,
                  ))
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
            onNotify={notify}
          />

          <PromptAISettings
            form={form}
            errors={fieldErrors}
            disabled={busy || !canEdit}
            onChange={updateField}
          />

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
            busy={busy}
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
