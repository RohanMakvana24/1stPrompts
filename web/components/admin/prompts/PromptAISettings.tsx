"use client";

import { AlertCircle } from "lucide-react";
import {
  AI_MODEL_OPTIONS,
  ASPECT_RATIO_OPTIONS,
  DIFFICULTY_OPTIONS,
  LANGUAGE_OPTIONS,
  STYLE_OPTIONS,
  type PromptFormState,
} from "@/lib/admin-prompts";

export function PromptAISettings({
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
  const isCustomModel =
    form.ai_model !== "" &&
    !(AI_MODEL_OPTIONS as readonly string[]).includes(form.ai_model);
  const isCustomLanguage =
    form.language !== "" &&
    !(LANGUAGE_OPTIONS as readonly string[]).includes(form.language);
  const isCustomStyle =
    form.style !== "" &&
    !(STYLE_OPTIONS as readonly string[]).includes(form.style);

  return (
    <section className="pe-card" aria-labelledby="pe-ai-heading">
      <div className="pe-card-head">
        <h2 id="pe-ai-heading">AI Configuration</h2>
        <span className="pe-hint">
          Extensible generation defaults for this prompt
        </span>
      </div>

      <div className="pe-two-col">
        <div className="pe-field">
          <label htmlFor="prompt-ai-model">AI Model</label>
          <select
            id="prompt-ai-model"
            disabled={disabled}
            value={isCustomModel ? "Other" : form.ai_model}
            onChange={(e) => {
              const v = e.target.value;
              onChange("ai_model", v === "Other" ? "" : v);
            }}
          >
            <option value="">Select model</option>
            {AI_MODEL_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {(isCustomModel || form.ai_model === "") && (
            <input
              type="text"
              maxLength={100}
              disabled={disabled}
              placeholder="Custom model name"
              value={form.ai_model}
              onChange={(e) => onChange("ai_model", e.target.value)}
            />
          )}
        </div>

        <div className="pe-field">
          <label htmlFor="prompt-language">Language</label>
          <select
            id="prompt-language"
            disabled={disabled}
            value={isCustomLanguage ? "Other" : form.language}
            onChange={(e) => {
              const v = e.target.value;
              onChange("language", v === "Other" ? "" : v);
            }}
          >
            <option value="">Select language</option>
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          {(isCustomLanguage || form.language === "") && (
            <input
              type="text"
              maxLength={20}
              disabled={disabled}
              placeholder="Custom language"
              value={form.language}
              onChange={(e) => onChange("language", e.target.value)}
            />
          )}
        </div>

        <div className="pe-field">
          <label htmlFor="prompt-difficulty">Difficulty Level</label>
          <select
            id="prompt-difficulty"
            disabled={disabled}
            value={form.difficulty_level}
            onChange={(e) => onChange("difficulty_level", e.target.value)}
          >
            <option value="">Unspecified</option>
            {DIFFICULTY_OPTIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="pe-field">
          <label htmlFor="prompt-style">Style</label>
          <select
            id="prompt-style"
            disabled={disabled}
            value={isCustomStyle ? "Custom" : form.style}
            onChange={(e) => {
              const v = e.target.value;
              onChange("style", v === "Custom" ? "" : v);
            }}
          >
            <option value="">Unspecified</option>
            {STYLE_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {(isCustomStyle || form.style === "") && (
            <input
              type="text"
              maxLength={100}
              disabled={disabled}
              placeholder="Custom style"
              value={form.style}
              onChange={(e) => onChange("style", e.target.value)}
            />
          )}
        </div>
      </div>

      <div className="pe-field">
        <span className="pe-label-text">Aspect Ratio</span>
        <div
          className="pe-ratio-grid"
          role="radiogroup"
          aria-label="Aspect ratio"
        >
          {ASPECT_RATIO_OPTIONS.map((opt) => {
            const active =
              form.aspect_ratio.toLowerCase() === opt.value.toLowerCase();
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                className={`pe-ratio-btn${active ? " is-active" : ""}`}
                onClick={() => onChange("aspect_ratio", opt.value)}
              >
                <span
                  aria-hidden="true"
                  className="pe-ratio-box"
                  style={{ width: opt.w, height: opt.h }}
                />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
        {errors.aspect_ratio && (
          <p className="pe-error" role="alert">
            {errors.aspect_ratio}
          </p>
        )}
      </div>

      <div className="pe-field">
        <span className="pe-label-text">Prompt Type</span>
        <div className="pe-two-col">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={form.prompt_type === "standard"}
            className={`pe-type-btn${form.prompt_type === "standard" ? " is-active" : ""}`}
            onClick={() => {
              onChange("prompt_type", "standard");
              onChange("allow_customization", false);
            }}
          >
            <strong>Standard Prompt</strong>
            <small>Ready-to-copy static prompt template</small>
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={form.prompt_type === "customizable"}
            className={`pe-type-btn${form.prompt_type === "customizable" ? " is-active" : ""}`}
            onClick={() => {
              onChange("prompt_type", "customizable");
              onChange("allow_customization", true);
            }}
          >
            <strong>Customizable Prompt</strong>
            <small>Dynamic user inputs (builder in Phase 5)</small>
          </button>
        </div>

        <label className="pe-toggle-row mt-2">
          <input
            type="checkbox"
            disabled={disabled || form.prompt_type === "standard"}
            checked={form.allow_customization}
            onChange={(e) => onChange("allow_customization", e.target.checked)}
          />
          <span>Allow customization</span>
        </label>

        {form.prompt_type === "customizable" && (
          <div className="pe-callout" role="note">
            <AlertCircle size={16} aria-hidden="true" />
            <div>
              <strong>Dynamic form fields will be configured in Phase 5</strong>
              <p>
                You can save this customizable prompt as a draft now. Publishing
                remains blocked by the backend until its required customization
                schema is configured.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
