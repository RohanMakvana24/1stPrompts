"use client";

import { useState } from "react";
import {
  Crown,
  ImageIcon,
  Maximize2,
  Monitor,
  Smartphone,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import type { AdminPromptImage, PromptFormState } from "@/lib/admin-prompts";
import type { PendingLocalImage } from "./PromptImageManager";

export function PromptLivePreview({
  form,
  categoryName,
  tagNames,
  images,
  pendingImages,
  statusLabel,
  dirty,
}: {
  form: PromptFormState;
  categoryName: string | null;
  tagNames: string[];
  images: AdminPromptImage[];
  pendingImages: PendingLocalImage[];
  statusLabel: string;
  dirty: boolean;
}) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [modalOpen, setModalOpen] = useState(false);

  const primary =
    images.find((i) => i.is_primary) ?? images[0] ?? null;
  const previewSrc =
    primary?.url || primary?.thumbnail_url || pendingImages[0]?.previewUrl || null;

  const card = (
    <div
      className={`pe-preview-card${viewport === "mobile" ? " is-mobile" : ""}`}
    >
      <div className="pe-preview-media">
        {previewSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewSrc} alt={form.title || "Prompt preview"} />
        ) : (
          <div className="pe-preview-empty">
            <ImageIcon size={24} aria-hidden="true" />
            <span>No preview image yet</span>
          </div>
        )}

        <div className="pe-preview-badges">
          <span
            className={`pe-pbadge${form.access_type === "premium" ? " is-dark" : ""}`}
          >
            {form.access_type === "premium" && (
              <Crown size={11} aria-hidden="true" />
            )}
            {form.access_type === "premium" ? "Premium" : "Free"}
          </span>
          {form.prompt_type === "customizable" && (
            <span className="pe-pbadge">
              <Sparkles size={11} aria-hidden="true" />
              Customizable
            </span>
          )}
          {form.is_featured && (
            <span className="pe-pbadge" title="Featured">
              <Star size={11} aria-hidden="true" />
            </span>
          )}
          {form.is_trending && (
            <span className="pe-pbadge" title="Trending">
              <TrendingUp size={11} aria-hidden="true" />
            </span>
          )}
        </div>
      </div>

      <div className="pe-preview-body">
        <div className="pe-preview-meta">
          <span>{categoryName || "Uncategorized"}</span>
          {form.ai_model && <span>· {form.ai_model}</span>}
          {form.aspect_ratio && <span>· {form.aspect_ratio}</span>}
        </div>
        <h3>{form.title.trim() || "Untitled Prompt"}</h3>
        <p>
          {form.short_description.trim() ||
            "Your short description will appear here on prompt cards."}
        </p>
        {tagNames.length > 0 && (
          <div className="pe-preview-tags">
            {tagNames.slice(0, 4).map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <section className="pe-card" aria-labelledby="pe-preview-heading">
      <div className="pe-card-head">
        <div>
          <h2 id="pe-preview-heading">Live Preview</h2>
          <span className="pe-hint">
            {dirty ? "Unsaved changes" : statusLabel}
          </span>
        </div>
        <div className="pe-toolbar">
          <button
            type="button"
            className="pe-icon-btn"
            aria-pressed={viewport === "desktop"}
            title="Desktop preview"
            onClick={() => setViewport("desktop")}
          >
            <Monitor size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pe-icon-btn"
            aria-pressed={viewport === "mobile"}
            title="Mobile preview"
            onClick={() => setViewport("mobile")}
          >
            <Smartphone size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pe-icon-btn"
            title="Expand preview"
            onClick={() => setModalOpen(true)}
          >
            <Maximize2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="pe-preview-wrap">{card}</div>

      {modalOpen && (
        <div
          className="pe-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded prompt preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="pe-lightbox-panel is-narrow">
            <div className="pe-lightbox-head">
              <span>Live Card Preview ({dirty ? "Unsaved" : statusLabel})</span>
              <button
                type="button"
                className="pe-icon-btn"
                aria-label="Close preview"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="p-4">{card}</div>
          </div>
        </div>
      )}
    </section>
  );
}
