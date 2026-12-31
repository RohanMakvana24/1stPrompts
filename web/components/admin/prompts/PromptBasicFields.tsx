"use client";

import { Info, Lock } from "lucide-react";
import type { PromptFormState } from "@/lib/admin-prompts";
import { generatePromptSlug } from "@/lib/prompt-validation";

export function PromptBasicFields({
  form,
  errors,
  isPublishedOrEverPublished,
  slugTouched,
  onSlugTouched,
  disabled,
  onChange,
}: {
  form: PromptFormState;
  errors: Record<string, string>;
  isPublishedOrEverPublished: boolean;
  slugTouched: boolean;
  onSlugTouched: () => void;
  disabled: boolean;
  onChange: <K extends keyof PromptFormState>(
    key: K,
    value: PromptFormState[K],
  ) => void;
}) {
  return (
    <section className="pe-card" aria-labelledby="pe-basic-heading">
      <div className="pe-card-head">
        <h2 id="pe-basic-heading">Basic Information</h2>
        <span className="pe-hint">Required identity and listing summary</span>
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-title">
            Prompt Title <span className="pe-req">*</span>
          </label>
          <span className="pe-counter">{form.title.length}/255</span>
        </div>
        <input
          id="prompt-title"
          type="text"
          maxLength={255}
          disabled={disabled}
          placeholder="e.g. Happy Uttarayan Festival Poster"
          value={form.title}
          aria-invalid={Boolean(errors.title)}
          onChange={(e) => {
            const nextTitle = e.target.value;
            onChange("title", nextTitle);
            if (!slugTouched && !isPublishedOrEverPublished) {
              onChange("slug", generatePromptSlug(nextTitle));
            }
          }}
        />
        {errors.title && (
          <p className="pe-error" role="alert">
            {errors.title}
          </p>
        )}
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-slug">
            Slug {isPublishedOrEverPublished && <Lock size={12} aria-hidden="true" />}
          </label>
          <span className="pe-counter">{form.slug.length}/255</span>
        </div>
        <input
          id="prompt-slug"
          type="text"
          maxLength={255}
          disabled={disabled || isPublishedOrEverPublished}
          placeholder="happy-uttarayan-festival-poster"
          value={form.slug}
          aria-invalid={Boolean(errors.slug)}
          onChange={(e) => {
            onSlugTouched();
            onChange("slug", e.target.value);
          }}
        />
        {isPublishedOrEverPublished ? (
          <p className="pe-note-inline">
            <Info size={13} aria-hidden="true" />
            Slug is locked after publication to preserve existing public URLs.
          </p>
        ) : (
          <p className="pe-subhint">
            Auto-generated from title (Unicode supported). Leave blank to generate on save.
          </p>
        )}
        {errors.slug && (
          <p className="pe-error" role="alert">
            {errors.slug}
          </p>
        )}
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-short-desc">Short Description</label>
          <span className="pe-counter">{form.short_description.length}/500</span>
        </div>
        <textarea
          id="prompt-short-desc"
          rows={2}
          maxLength={500}
          disabled={disabled}
          placeholder="Create a premium kite festival poster with your own business branding."
          value={form.short_description}
          aria-invalid={Boolean(errors.short_description)}
          onChange={(e) => onChange("short_description", e.target.value)}
        />
        {errors.short_description && (
          <p className="pe-error" role="alert">
            {errors.short_description}
          </p>
        )}
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-description">Full Description</label>
          <span className="pe-counter">{form.description.length}/5000</span>
        </div>
        <textarea
          id="prompt-description"
          rows={4}
          maxLength={5000}
          disabled={disabled}
          placeholder="Explain ideal use cases, best practices, or output expectations..."
          value={form.description}
          aria-invalid={Boolean(errors.description)}
          onChange={(e) => onChange("description", e.target.value)}
        />
        {errors.description && (
          <p className="pe-error" role="alert">
            {errors.description}
          </p>
        )}
      </div>
    </section>
  );
}
