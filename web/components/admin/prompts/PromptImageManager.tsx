"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  GripVertical,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  MAX_PROMPT_IMAGES,
  deletePromptImage,
  formatBytes,
  reorderPromptImages,
  replacePromptImage,
  setPrimaryPromptImage,
  updatePromptImageAlt,
  uploadPromptImage,
  type AdminPromptImage,
} from "@/lib/admin-prompts";
import { validateImageFile } from "@/lib/prompt-validation";
import { PromptImageViewer, type ViewerImageItem } from "./PromptImageViewer";

export type PendingLocalImage = {
  key: string;
  file: File;
  previewUrl: string;
  altText: string;
  width?: number;
  height?: number;
  progress: number | null;
  status: "pending" | "uploading" | "error";
  error?: string;
};

export function PromptImageManager({
  promptId,
  images,
  pendingImages,
  canManageImages,
  isDraftEditable,
  onImagesChange,
  onPendingAdd,
  onPendingRemove,
  onPendingUpdate,
  onAfterImageMutation,
  onNotify,
}: {
  promptId: number | null;
  images: AdminPromptImage[];
  pendingImages: PendingLocalImage[];
  canManageImages: boolean;
  isDraftEditable: boolean;
  onImagesChange: (images: AdminPromptImage[]) => void;
  onPendingAdd: (items: PendingLocalImage[]) => void;
  onPendingRemove: (key: string) => void;
  onPendingUpdate: (key: string, patch: Partial<PendingLocalImage>) => void;
  onAfterImageMutation: () => Promise<AdminPromptImage[] | void>;
  onNotify: (message: string, tone?: "ok" | "error") => void;
}) {
  const imagesRef = useRef(images);
  const pendingRef = useRef(pendingImages);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => {
    pendingRef.current = pendingImages;
  }, [pendingImages]);

  const inputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [dragImageId, setDragImageId] = useState<number | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState("");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [altDrafts, setAltDrafts] = useState<Record<number, string>>({});

  const totalCount = images.length + pendingImages.length;
  const locked = !canManageImages || !isDraftEditable;

  const viewerItems: ViewerImageItem[] = [
    ...images
      .filter((img) => Boolean(img.url || img.thumbnail_url))
      .map((img) => ({
        src: (img.url || img.thumbnail_url) as string,
        alt: img.alt_text || img.original_filename || "Prompt preview",
        meta: [
          img.width && img.height ? `${img.width}×${img.height}` : null,
          formatBytes(img.file_size),
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    ...pendingImages.map((p) => ({
      src: p.previewUrl,
      alt: p.altText || p.file.name,
      meta: [
        p.width && p.height ? `${p.width}×${p.height}` : null,
        formatBytes(p.file.size),
        "Pending upload",
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  ];

  function readDimensions(
    previewUrl: string,
  ): Promise<{ width: number; height: number } | undefined> {
    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () =>
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve(undefined);
      img.src = previewUrl;
    });
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || locked) return;
    setErrorBanner("");

    const incoming = Array.from(fileList);
    const remaining = Math.max(0, MAX_PROMPT_IMAGES - totalCount);
    if (remaining === 0) {
      setErrorBanner(`Maximum of ${MAX_PROMPT_IMAGES} images reached.`);
      return;
    }

    const accepted: PendingLocalImage[] = [];
    const errors: string[] = [];

    for (const file of incoming.slice(0, remaining)) {
      const err = validateImageFile(file);
      if (err) {
        errors.push(err);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      const dims = await readDimensions(previewUrl);
      accepted.push({
        key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl,
        altText: "",
        width: dims?.width,
        height: dims?.height,
        progress: null,
        status: "pending",
      });
    }

    if (incoming.length > remaining) {
      errors.push(`Only ${remaining} more image(s) allowed (max ${MAX_PROMPT_IMAGES}).`);
    }
    if (errors.length > 0) setErrorBanner(errors.join(" "));
    if (accepted.length === 0) return;

    if (promptId === null) {
      onPendingAdd(accepted);
      return;
    }

    // Immediate upload on edit route.
    onPendingAdd(accepted);
    pendingRef.current = [...pendingRef.current, ...accepted];
    for (let i = 0; i < accepted.length; i++) {
      await uploadSinglePending(accepted[i], imagesRef.current.length === 0);
    }
  }

  async function uploadSinglePending(
    item: PendingLocalImage,
    makePrimary = false,
  ) {
    if (promptId === null || pendingRef.current.some(
      (pending) => pending.key === item.key && pending.status === "uploading",
    )) return;
    onPendingUpdate(item.key, {
      status: "uploading",
      progress: 0,
      error: undefined,
    });
    pendingRef.current = pendingRef.current.map((p) =>
      p.key === item.key ? { ...p, status: "uploading", progress: 0, error: undefined } : p,
    );

    let uploaded = false;
    try {
      await uploadPromptImage(
        promptId,
        item.file,
        { alt_text: item.altText || undefined, is_primary: makePrimary },
        (pct) => onPendingUpdate(item.key, { progress: pct }),
      );
      uploaded = true;
      try {
        const refreshed = await onAfterImageMutation();
        if (Array.isArray(refreshed)) {
          imagesRef.current = refreshed;
          onImagesChange(refreshed);
        }
      } catch {
        onNotify("Image uploaded, but refreshing editor state failed. Reload to verify.", "error");
        return;
      } finally {
        onPendingRemove(item.key);
        pendingRef.current = pendingRef.current.filter((p) => p.key !== item.key);
        URL.revokeObjectURL(item.previewUrl);
      }
      onNotify("Image uploaded.");
    } catch (err) {
      if (uploaded) return;
      const msg = err instanceof Error ? err.message : "Upload failed.";
      onPendingUpdate(item.key, {
        status: "error",
        progress: null,
        error: msg,
      });
      pendingRef.current = pendingRef.current.map((p) =>
        p.key === item.key ? { ...p, status: "error", progress: null, error: msg } : p,
      );
      onNotify(msg, "error");
    }
  }

  async function handleReplaceFile(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file || !promptId || !replaceTargetId) return;
    const err = validateImageFile(file);
    if (err) {
      setErrorBanner(err);
      return;
    }
    setBusyId(replaceTargetId);
    setErrorBanner("");
    try {
      const current = imagesRef.current.find((i) => i.id === replaceTargetId);
      await replacePromptImage(
        promptId,
        replaceTargetId,
        file,
        altDrafts[replaceTargetId] ?? current?.alt_text ?? undefined,
      );
      const refreshed = await onAfterImageMutation();
      if (Array.isArray(refreshed)) {
        imagesRef.current = refreshed;
        onImagesChange(refreshed);
      }
      onNotify("Image replaced.");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Replace failed.", "error");
    } finally {
      setBusyId(null);
      setReplaceTargetId(null);
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  }

  async function handleSetPrimary(imageId: number) {
    if (!promptId || locked) return;
    setBusyId(imageId);
    try {
      await setPrimaryPromptImage(promptId, imageId);
      const refreshed = await onAfterImageMutation();
      if (Array.isArray(refreshed)) {
        imagesRef.current = refreshed;
        onImagesChange(refreshed);
      }
      onNotify("Primary image updated.");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Failed to set primary.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(imageId: number) {
    if (!promptId || locked) return;
    if (!window.confirm("Delete this preview image?")) return;
    setBusyId(imageId);
    try {
      await deletePromptImage(promptId, imageId);
      const refreshed = await onAfterImageMutation();
      if (Array.isArray(refreshed)) {
        imagesRef.current = refreshed;
        onImagesChange(refreshed);
      }
      onNotify("Image deleted.");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Delete failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveAlt(imageId: number) {
    if (!promptId || locked) return;
    const alt = altDrafts[imageId] ?? "";
    setBusyId(imageId);
    try {
      await updatePromptImageAlt(promptId, imageId, alt);
      const refreshed = await onAfterImageMutation();
      if (Array.isArray(refreshed)) {
        imagesRef.current = refreshed;
        onImagesChange(refreshed);
      }
      onNotify("Alt text saved.");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Could not save alt text.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function applyReorder(nextOrder: AdminPromptImage[]) {
    if (!promptId || locked) return;
    const previous = imagesRef.current;
    onImagesChange(nextOrder.map((img, idx) => ({ ...img, sort_order: idx + 1 })));
    try {
      await reorderPromptImages(
        promptId,
        nextOrder.map((i) => i.id),
      );
      const refreshed = await onAfterImageMutation();
      if (Array.isArray(refreshed)) {
        imagesRef.current = refreshed;
        onImagesChange(refreshed);
      }
      onNotify("Image order saved.");
    } catch (e) {
      onImagesChange(previous);
      onNotify(e instanceof Error ? e.message : "Reorder failed.", "error");
    }
  }

  function moveByIndex(from: number, to: number) {
    const current = imagesRef.current;
    if (to < 0 || to >= current.length || from === to) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void applyReorder(next);
  }

  return (
    <section className="pe-card" aria-labelledby="pe-images-heading">
      <div className="pe-card-head">
        <div>
          <h2 id="pe-images-heading">Preview Images</h2>
          <span className="pe-hint">
            {totalCount}/{MAX_PROMPT_IMAGES} images · JPG, PNG, WebP · Max 5 MB
          </span>
        </div>
      </div>

      {!locked && totalCount < MAX_PROMPT_IMAGES && (
        <div
          className={`pe-dropzone${draggingOver ? " is-over" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Upload preview images"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            void handleFiles(e.dataTransfer.files);
          }}
        >
          <ImagePlus size={26} aria-hidden="true" />
          <strong>Upload Preview Images</strong>
          <span>Drag and drop images here or browse files</span>
          <small>JPG, PNG, WebP · Max 5 MB · Up to {MAX_PROMPT_IMAGES} images</small>
          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {locked && (
        <p className="pe-subhint">
          {!canManageImages
            ? "You do not have permission to manage preview images."
            : "Preview images are read-only in this prompt state."}
        </p>
      )}

      <input
        ref={replaceInputRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleReplaceFile(e.target.files)}
      />

      {errorBanner && (
        <p className="pe-error" role="alert">
          {errorBanner}
        </p>
      )}

      {(images.length > 0 || pendingImages.length > 0) && (
        <div className="pe-gallery">
          {images.map((img, idx) => {
            const thumb = img.thumbnail_url || img.url;
            const altVal = altDrafts[img.id] ?? img.alt_text ?? "";
            const isBusy = busyId === img.id;
            return (
              <div
                key={img.id}
                className={`pe-img-card${img.is_primary ? " is-primary" : ""}`}
                draggable={!locked && !isBusy}
                onDragStart={() => setDragImageId(img.id)}
                onDragOver={(e) => {
                  if (!locked && dragImageId !== null && dragImageId !== img.id)
                    e.preventDefault();
                }}
                onDrop={() => {
                  if (dragImageId === null || dragImageId === img.id) return;
                  const from = images.findIndex((x) => x.id === dragImageId);
                  setDragImageId(null);
                  if (from >= 0) moveByIndex(from, idx);
                }}
              >
                <div className="pe-img-thumb">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt={img.alt_text || img.original_filename || "Preview"}
                      loading="lazy"
                    />
                  ) : (
                    <ImagePlus size={20} aria-hidden="true" />
                  )}
                  <span className="pe-img-pos">#{idx + 1}</span>
                  {img.is_primary && (
                    <span className="pe-img-badge">Primary</span>
                  )}
                </div>

                <div className="pe-img-meta">
                  <small>
                    {img.width && img.height
                      ? `${img.width}×${img.height}`
                      : "—"}
                    {" · "}
                    {formatBytes(img.file_size)}
                  </small>
                  <div className="pe-alt-row">
                    <input
                      type="text"
                      maxLength={255}
                      disabled={locked || isBusy}
                      placeholder="Alt text..."
                      aria-label={`Alt text for image ${idx + 1}`}
                      value={altVal}
                      onChange={(e) =>
                        setAltDrafts((prev) => ({
                          ...prev,
                          [img.id]: e.target.value,
                        }))
                      }
                      onBlur={() => {
                        if (
                          altDrafts[img.id] !== undefined &&
                          altDrafts[img.id] !== (img.alt_text ?? "")
                        ) {
                          void handleSaveAlt(img.id);
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="pe-img-actions">
                  <button
                    type="button"
                    className="pe-icon-btn"
                    title="Preview image"
                    aria-label={`Preview image ${idx + 1}`}
                    onClick={() => setViewerIndex(idx)}
                  >
                    <Eye size={14} aria-hidden="true" />
                  </button>
                  {!locked && (
                    <>
                      <button
                        type="button"
                        className="pe-icon-btn"
                        disabled={isBusy || img.is_primary}
                        title="Set as primary"
                        aria-label={`Set image ${idx + 1} as primary`}
                        onClick={() => void handleSetPrimary(img.id)}
                      >
                        <Star size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="pe-icon-btn"
                        disabled={isBusy}
                        title="Replace image"
                        aria-label={`Replace image ${idx + 1}`}
                        onClick={() => {
                          setReplaceTargetId(img.id);
                          replaceInputRef.current?.click();
                        }}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="pe-icon-btn"
                        disabled={isBusy || idx === 0}
                        title="Move earlier"
                        aria-label={`Move image ${idx + 1} earlier`}
                        onClick={() => moveByIndex(idx, idx - 1)}
                      >
                        <ArrowLeft size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="pe-icon-btn"
                        disabled={isBusy || idx === images.length - 1}
                        title="Move later"
                        aria-label={`Move image ${idx + 1} later`}
                        onClick={() => moveByIndex(idx, idx + 1)}
                      >
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                      <span
                        className="pe-drag-handle"
                        title="Drag to reorder"
                        aria-hidden="true"
                      >
                        <GripVertical size={14} />
                      </span>
                      <button
                        type="button"
                        className="pe-icon-btn is-danger"
                        disabled={isBusy}
                        title="Delete image"
                        aria-label={`Delete image ${idx + 1}`}
                        onClick={() => void handleDelete(img.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {pendingImages.map((p, idx) => (
            <div key={p.key} className="pe-img-card is-pending">
              <div className="pe-img-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.previewUrl} alt={p.altText || p.file.name} />
                <span className="pe-img-badge is-muted">
                  {p.status === "uploading"
                    ? `${p.progress ?? 0}%`
                    : p.status === "error"
                      ? "Failed"
                      : "Pending"}
                </span>
              </div>
              <div className="pe-img-meta">
                <small>
                  {p.width && p.height ? `${p.width}×${p.height} · ` : ""}
                  {formatBytes(p.file.size)}
                </small>
                <input
                  type="text"
                  maxLength={255}
                  disabled={p.status === "uploading"}
                  placeholder="Alt text..."
                  value={p.altText}
                  onChange={(e) =>
                    onPendingUpdate(p.key, { altText: e.target.value })
                  }
                />
                {p.status === "uploading" && p.progress !== null && (
                  <div className="pe-progress" aria-label="Upload progress">
                    <div style={{ width: `${p.progress}%` }} />
                  </div>
                )}
                {p.error && (
                  <p className="pe-error" role="alert">
                    {p.error}
                  </p>
                )}
              </div>
              <div className="pe-img-actions">
                <button
                  type="button"
                  className="pe-icon-btn"
                  aria-label="Preview pending image"
                  onClick={() => setViewerIndex(images.length + idx)}
                >
                  <Eye size={14} aria-hidden="true" />
                </button>
                {p.status === "error" && promptId !== null && (
                  <button
                    type="button"
                    className="pe-icon-btn"
                    title="Retry upload"
                    aria-label="Retry upload"
                    onClick={() => void uploadSinglePending(p)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="pe-icon-btn is-danger"
                  disabled={p.status === "uploading"}
                  title="Remove pending image"
                  aria-label="Remove pending image"
                  onClick={() => {
                    URL.revokeObjectURL(p.previewUrl);
                    onPendingRemove(p.key);
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PromptImageViewer
        images={viewerItems}
        index={viewerIndex}
        onClose={() => setViewerIndex(null)}
        onIndexChange={setViewerIndex}
      />
    </section>
  );
}
