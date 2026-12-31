"use client";

import { useState } from "react";
import { ChevronDown, Globe } from "lucide-react";
import type { PromptFormState } from "@/lib/admin-prompts";

export function PromptSEOSettings({
  form,
  errors,
  disabled,
  onChange,
}: {
  form: PromptFormState;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: <K extends keyof PromptFormState>(
    key: K,
    value: PromptFormState[K],
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const previewTitle = form.seo_title.trim() || form.title.trim() || "Prompt Title";
  const previewDesc =
    form.seo_description.trim() ||
    form.short_description.trim() ||
    "Add a short description or SEO description to preview how this prompt may appear in search results.";
  const previewSlug = form.slug.trim() || "prompt-slug";

  return (
    <section className="pe-card" aria-labelledby="pe-seo-heading">
      <button
        type="button"
        className="pe-collapse-trigger"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <div>
          <h2 id="pe-seo-heading">SEO Settings</h2>
          <span className="pe-hint">
            Optional search metadata with automatic title & description fallback
          </span>
        </div>
        <ChevronDown
          size={18}
          className={`pe-chevron${open ? " is-open" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="pe-collapse-body">
          <div className="pe-field">
            <div className="pe-label-row">
              <label htmlFor="prompt-seo-title">SEO Title</label>
              <span className="pe-counter">
                {form.seo_title.length}/255 (recommended 50–60)
              </span>
            </div>
            <input
              id="prompt-seo-title"
              type="text"
              maxLength={255}
              disabled={disabled}
              placeholder={form.title || "Defaults to prompt title"}
              value={form.seo_title}
              aria-invalid={Boolean(errors.seo_title)}
              onChange={(e) => onChange("seo_title", e.target.value)}
            />
            {errors.seo_title && (
              <p className="pe-error" role="alert">
                {errors.seo_title}
              </p>
            )}
          </div>

          <div className="pe-field">
            <div className="pe-label-row">
              <label htmlFor="prompt-seo-desc">SEO Description</label>
              <span className="pe-counter">
                {form.seo_description.length}/500 (recommended 120–160)
              </span>
            </div>
            <textarea
              id="prompt-seo-desc"
              rows={3}
              maxLength={500}
              disabled={disabled}
              placeholder={
                form.short_description || "Defaults to short description"
              }
              value={form.seo_description}
              aria-invalid={Boolean(errors.seo_description)}
              onChange={(e) => onChange("seo_description", e.target.value)}
            />
            {errors.seo_description && (
              <p className="pe-error" role="alert">
                {errors.seo_description}
              </p>
            )}
          </div>

          <div className="pe-serp" aria-label="Search result preview">
            <div className="pe-serp-url">
              <Globe size={13} aria-hidden="true" />
              <span>1stprompts.com/prompts/{previewSlug}</span>
            </div>
            <strong className="pe-serp-title">{previewTitle}</strong>
            <p className="pe-serp-desc">{previewDesc}</p>
          </div>
        </div>
      )}
    </section>
  );
}
