import {
  ALLOWED_IMAGE_TYPES,
  MAX_PROMPT_IMAGE_BYTES,
  type PromptFormState,
} from "./admin-prompts";
import { taxonomySlug } from "./taxonomy";

export function generatePromptSlug(title: string): string {
  return taxonomySlug(title);
}

export function validatePromptForm(
  form: PromptFormState,
  options: { forPublish?: boolean } = {},
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!form.title.trim()) {
    errors.title = "Prompt title is required.";
  } else if (form.title.trim().length > 255) {
    errors.title = "Title must be 255 characters or fewer.";
  }

  if (form.slug.trim().length > 255) {
    errors.slug = "Slug must be 255 characters or fewer.";
  }

  if (form.short_description.length > 500) {
    errors.short_description =
      "Short description must be 500 characters or fewer.";
  }

  if (form.description.length > 5000) {
    errors.description = "Description must be 5000 characters or fewer.";
  }

  if (!form.template_content.trim()) {
    errors.template_content = "Main AI prompt template content is required.";
  } else if (form.template_content.length > 50000) {
    errors.template_content =
      "Template content must be 50,000 characters or fewer.";
  }

  if (form.negative_prompt.length > 10000) {
    errors.negative_prompt =
      "Negative prompt must be 10,000 characters or fewer.";
  }

  if (form.seo_title.length > 255) {
    errors.seo_title = "SEO title must be 255 characters or fewer.";
  }

  if (form.seo_description.length > 500) {
    errors.seo_description = "SEO description must be 500 characters or fewer.";
  }

  if (
    form.aspect_ratio.trim() &&
    !/^[0-9]+:[0-9]+$|^(square|portrait|landscape|auto|custom)$/i.test(
      form.aspect_ratio.trim(),
    )
  ) {
    errors.aspect_ratio = "Use a ratio like 4:5 or 16:9, or auto/custom.";
  }

  if (options.forPublish && !form.category_id) {
    errors.category_id = "Select an active category before publishing.";
  }

  if (options.forPublish && form.prompt_type === "customizable") {
    if (!form.allow_customization || form.customization_fields.length === 0) {
      errors.customization_schema = "Enable customization and add at least one field before publishing.";
    }

    const keys = new Set(form.customization_fields.map((field) => field.key.trim()));
    const placeholders = `${form.template_content}
${form.negative_prompt}`.matchAll(/\{\{([^{}]*)\}\}/g);
    if (Array.from(placeholders).some((match) => !keys.has(match[1].trim()))) {
      errors.template_content = "Every {{variable}} in the templates needs a matching field key.";
    }
  }

  return errors;
}

export function validateImageFile(file: File): string | null {
  if (
    !(ALLOWED_IMAGE_TYPES as readonly string[]).includes(
      file.type.toLowerCase(),
    )
  ) {
    return `"${file.name}" must be a JPG, PNG, or WebP image.`;
  }
  if (file.size > MAX_PROMPT_IMAGE_BYTES) {
    return `"${file.name}" exceeds the 5 MB size limit.`;
  }
  return null;
}

/**
 * Converts a local `<input type="date">` + `<input type="time">` pair into an
 * ISO 8601 UTC string while validating it is in the future.
 */
export function localDateTimeToIso(
  dateValue: string,
  timeValue: string,
): { iso: string | null; error: string | null } {
  if (!dateValue || !timeValue) {
    return { iso: null, error: "Choose both a date and time." };
  }
  const combined = new Date(`${dateValue}T${timeValue}`);
  if (Number.isNaN(combined.getTime())) {
    return { iso: null, error: "Invalid date or time selected." };
  }
  if (combined.getTime() <= Date.now()) {
    return {
      iso: null,
      error: "Scheduled publish time must be in the future.",
    };
  }
  return { iso: combined.toISOString(), error: null };
}

export function getLocalTimezoneLabel(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  } catch {
    return "Local time";
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
