"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Eraser,
  Maximize2,
  Minimize2,
  ShieldAlert,
} from "lucide-react";
import {
  extractTemplateVariables,
  type PromptFormState,
} from "@/lib/admin-prompts";
import { countWords } from "@/lib/prompt-validation";

export function PromptContentEditor({
  form,
  errors,
  disabled,
  canViewContent,
  isPremium,
  onChange,
}: {
  form: PromptFormState;
  errors: Record<string, string>;
  disabled: boolean;
  canViewContent: boolean;
  isPremium: boolean;
  onChange: <K extends keyof PromptFormState>(
    key: K,
    value: PromptFormState[K],
  ) => void;
}) {
  const [mono, setMono] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const variables = extractTemplateVariables(form.template_content);
  const words = countWords(form.template_content);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  async function copyPrompt() {
    if (!form.template_content) return;
    try {
      await navigator.clipboard.writeText(form.template_content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  function clearContent() {
    if (!form.template_content) return;
    if (window.confirm("Clear the main AI prompt content?")) {
      onChange("template_content", "");
      textareaRef.current?.focus();
    }
  }

  if (!canViewContent && isPremium) {
    return (
      <section className="pe-card" aria-labelledby="pe-content-heading">
        <div className="pe-card-head">
          <h2 id="pe-content-heading">Prompt Content</h2>
        </div>
        <div className="pe-locked-box">
          <ShieldAlert size={20} aria-hidden="true" />
          <div>
            <strong>Protected premium template</strong>
            <p>
              You do not have permission to view or modify the template content
              for this premium prompt.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`pe-card${expanded ? " pe-expanded" : ""}`}
      aria-labelledby="pe-content-heading"
    >
      <div className="pe-card-head">
        <div>
          <h2 id="pe-content-heading">Prompt Content</h2>
          <span className="pe-hint">
            Plain-text AI template with preserved line breaks and{" "}
            <code>{"{{variable}}"}</code> placeholders
          </span>
        </div>
        <div className="pe-toolbar">
          <button
            type="button"
            className="pe-tool-btn"
            aria-pressed={mono}
            title="Toggle monospace font"
            onClick={() => setMono((v) => !v)}
          >
            <Code2 size={14} aria-hidden="true" />
            <span>Mono</span>
          </button>
          <button
            type="button"
            className="pe-tool-btn"
            disabled={!form.template_content}
            title="Copy prompt"
            onClick={() => void copyPrompt()}
          >
            {copied ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            className="pe-tool-btn"
            disabled={disabled || !form.template_content}
            title="Clear content"
            onClick={clearContent}
          >
            <Eraser size={14} aria-hidden="true" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            className="pe-tool-btn"
            title={expanded ? "Exit fullscreen" : "Expand editor"}
            aria-pressed={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <Minimize2 size={14} aria-hidden="true" />
            ) : (
              <Maximize2 size={14} aria-hidden="true" />
            )}
            <span>{expanded ? "Exit" : "Expand"}</span>
          </button>
        </div>
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-template">
            Main AI Prompt <span className="pe-req">*</span>
          </label>
          <span className="pe-counter">
            {words} words · {form.template_content.length}/50,000 chars
          </span>
        </div>
        <textarea
          ref={textareaRef}
          id="prompt-template"
          rows={expanded ? 18 : 9}
          maxLength={50000}
          disabled={disabled}
          className={`pe-template-input${mono ? " is-mono" : ""}`}
          placeholder={
            "Create a premium Uttarayan poster for {{business_name}}.\nUse the uploaded brand logo {{business_logo}}.\nHighlight {{offer_text}} using brand color {{brand_color}}."
          }
          value={form.template_content}
          aria-invalid={Boolean(errors.template_content)}
          onChange={(e) => onChange("template_content", e.target.value)}
        />
        {errors.template_content && (
          <p className="pe-error" role="alert">
            {errors.template_content}
          </p>
        )}

        {variables.length > 0 && (
          <div className="pe-vars" aria-label="Detected template variables">
            <span className="pe-subhint">Detected placeholders:</span>
            {variables.map((v) => (
              <span key={v} className="pe-var-chip">
                {`{{${v}}}`}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-negative">Negative Prompt (optional)</label>
          <span className="pe-counter">
            {form.negative_prompt.length}/10,000
          </span>
        </div>
        <textarea
          id="prompt-negative"
          rows={3}
          maxLength={10000}
          disabled={disabled}
          className={mono ? "is-mono" : undefined}
          placeholder="Avoid blurry text, distorted logos, watermark, low contrast."
          value={form.negative_prompt}
          aria-invalid={Boolean(errors.negative_prompt)}
          onChange={(e) => onChange("negative_prompt", e.target.value)}
        />
        {errors.negative_prompt && (
          <p className="pe-error" role="alert">
            {errors.negative_prompt}
          </p>
        )}
      </div>

      <div className="pe-field">
        <div className="pe-label-row">
          <label htmlFor="prompt-change-notes">Version Change Notes</label>
          <span className="pe-counter">{form.change_notes.length}/1000</span>
        </div>
        <input
          id="prompt-change-notes"
          type="text"
          maxLength={1000}
          disabled={disabled}
          placeholder="e.g. Improved lighting instructions and brand logo placement"
          value={form.change_notes}
          onChange={(e) => onChange("change_notes", e.target.value)}
        />
      </div>
    </section>
  );
}
