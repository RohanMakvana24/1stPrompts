import { API_URL, ApiError, api, apiRequest } from "./api";

export type PromptStatus = "draft" | "published" | "archived";
export type PromptAccessType = "free" | "premium";
export type PromptType = "standard" | "customizable";

export const CUSTOMIZATION_TYPES = ["text", "image", "color", "date", "dropdown"] as const;
export type CustomizationType = (typeof CUSTOMIZATION_TYPES)[number];

export interface CustomizationField {
  key: string;
  label: string;
  type: CustomizationType;
  required: boolean;
  default?: string | null;
  options?: string[];
}

export interface AdminPromptImage {
  id: number;
  url: string | null;
  thumbnail_url: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  width: number | null;
  height: number | null;
  preview_width: number | null;
  preview_height: number | null;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
  visibility?: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AdminPromptVersion {
  id: number;
  prompt_id: number;
  version_number: number;
  change_notes: string | null;
  is_published: boolean;
  is_draft: boolean;
  created_by: number | null;
  creator: { id: number; name: string } | null;
  template_content?: string;
  negative_prompt?: string | null;
  customization_schema?: { fields: CustomizationField[] } | null;
  settings?: Record<string, unknown> | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PendingPromptMetadata {
  title?: string;
  short_description?: string | null;
  description?: string | null;
  category_id?: number | null;
  tag_ids?: number[];
  prompt_type?: PromptType;
  ai_model?: string | null;
  aspect_ratio?: string | null;
  language?: string | null;
  difficulty_level?: string | null;
  style?: string | null;
  allow_customization?: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
}

export interface AdminPromptDetail {
  id: number;
  edit_token: string;
  title: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  category_id: number | null;
  category: {
    id: number;
    name: string;
    slug: string;
    parent_id: number | null;
    is_active: boolean;
  } | null;
  tags: { id: number; name: string; slug: string }[];
  primary_image: AdminPromptImage | null;
  images: AdminPromptImage[];
  prompt_type: PromptType;
  access_type: PromptAccessType;
  status: PromptStatus;
  is_scheduled: boolean;
  ai_model: string | null;
  aspect_ratio: string | null;
  language: string | null;
  difficulty_level: string | null;
  style: string | null;
  is_featured: boolean;
  is_trending: boolean;
  allow_customization: boolean;
  sort_order: number;
  view_count: number;
  copy_count: number;
  favorite_count: number;
  seo_title: string | null;
  seo_description: string | null;
  published_version_id: number | null;
  draft_version_id: number | null;
  has_unpublished_changes: boolean;
  published_version: AdminPromptVersion | null;
  draft_version: AdminPromptVersion | null;
  pending_changes: PendingPromptMetadata | null;
  published_at: string | null;
  trashed: boolean;
  created_by: number | null;
  updated_by: number | null;
  creator: { id: number; name: string } | null;
  updater: { id: number; name: string } | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
}

export interface PromptFormState {
  title: string;
  slug: string;
  short_description: string;
  description: string;
  category_id: string;
  tag_ids: number[];
  prompt_type: PromptType;
  access_type: PromptAccessType;
  ai_model: string;
  aspect_ratio: string;
  language: string;
  difficulty_level: string;
  style: string;
  is_featured: boolean;
  is_trending: boolean;
  allow_customization: boolean;
  sort_order: string;
  seo_title: string;
  seo_description: string;
  template_content: string;
  negative_prompt: string;
  change_notes: string;
  customization_fields: CustomizationField[];
}

export const EMPTY_PROMPT_FORM: PromptFormState = {
  title: "",
  slug: "",
  short_description: "",
  description: "",
  category_id: "",
  tag_ids: [],
  prompt_type: "standard",
  access_type: "free",
  ai_model: "ChatGPT",
  aspect_ratio: "1:1",
  language: "English",
  difficulty_level: "beginner",
  style: "Modern",
  is_featured: false,
  is_trending: false,
  allow_customization: false,
  sort_order: "0",
  seo_title: "",
  seo_description: "",
  template_content: "",
  negative_prompt: "",
  change_notes: "",
  customization_fields: [],
};

export const AI_MODEL_OPTIONS = [
  "ChatGPT",
  "Gemini",
  "Nano Banana",
  "Nano Banana Pro",
  "Midjourney",
  "Flux",
  "Stable Diffusion",
  "Other",
] as const;

export const ASPECT_RATIO_OPTIONS = [
  { value: "1:1", label: "1:1 — Square", w: 14, h: 14 },
  { value: "4:5", label: "4:5 — Instagram Portrait", w: 12, h: 15 },
  { value: "3:4", label: "3:4 — Portrait", w: 12, h: 16 },
  { value: "9:16", label: "9:16 — Story / Reel", w: 9, h: 16 },
  { value: "16:9", label: "16:9 — Landscape", w: 18, h: 10 },
  { value: "3:2", label: "3:2", w: 16, h: 11 },
  { value: "2:3", label: "2:3", w: 11, h: 16 },
  { value: "custom", label: "Custom", w: 14, h: 14 },
  { value: "auto", label: "Auto", w: 14, h: 14 },
] as const;

export const LANGUAGE_OPTIONS = [
  "English",
  "Gujarati",
  "Hindi",
  "Marathi",
  "Tamil",
  "Telugu",
  "Other",
] as const;

export const DIFFICULTY_OPTIONS = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
] as const;

export const STYLE_OPTIONS = [
  "Minimal",
  "Luxury",
  "Cinematic",
  "Realistic",
  "Modern",
  "Traditional",
  "3D",
  "Illustration",
  "Custom",
] as const;

export const MAX_PROMPT_IMAGES = 10;
export const MAX_PROMPT_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractTemplateVariables(template: string): string[] {
  const matches = template.match(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g) ?? [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const clean = raw.replace(/[{}]/g, "").trim();
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export function promptDetailToForm(detail: AdminPromptDetail): PromptFormState {
  const pending = detail.pending_changes ?? {};
  const draft = detail.draft_version;
  const published = detail.published_version;
  const activeVersion = draft ?? published;

  return {
    title: pending.title ?? detail.title ?? "",
    slug: detail.slug ?? "",
    short_description:
      pending.short_description !== undefined
        ? (pending.short_description ?? "")
        : (detail.short_description ?? ""),
    description:
      pending.description !== undefined
        ? (pending.description ?? "")
        : (detail.description ?? ""),
    category_id:
      pending.category_id !== undefined
        ? pending.category_id
          ? String(pending.category_id)
          : ""
        : detail.category_id
          ? String(detail.category_id)
          : "",
    tag_ids: Array.isArray(pending.tag_ids)
      ? pending.tag_ids
      : detail.tags.map((t) => t.id),
    prompt_type: pending.prompt_type ?? detail.prompt_type ?? "standard",
    access_type: detail.access_type ?? "free",
    ai_model:
      pending.ai_model !== undefined
        ? (pending.ai_model ?? "")
        : (detail.ai_model ?? ""),
    aspect_ratio:
      pending.aspect_ratio !== undefined
        ? (pending.aspect_ratio ?? "")
        : (detail.aspect_ratio ?? ""),
    language:
      pending.language !== undefined
        ? (pending.language ?? "")
        : (detail.language ?? ""),
    difficulty_level:
      pending.difficulty_level !== undefined
        ? (pending.difficulty_level ?? "")
        : (detail.difficulty_level ?? ""),
    style:
      pending.style !== undefined
        ? (pending.style ?? "")
        : (detail.style ?? ""),
    is_featured: Boolean(detail.is_featured),
    is_trending: Boolean(detail.is_trending),
    allow_customization:
      pending.allow_customization !== undefined
        ? Boolean(pending.allow_customization)
        : Boolean(detail.allow_customization),
    sort_order: String(detail.sort_order ?? 0),
    seo_title:
      pending.seo_title !== undefined
        ? (pending.seo_title ?? "")
        : (detail.seo_title ?? ""),
    seo_description:
      pending.seo_description !== undefined
        ? (pending.seo_description ?? "")
        : (detail.seo_description ?? ""),
    template_content: activeVersion?.template_content ?? "",
    negative_prompt: activeVersion?.negative_prompt ?? "",
    change_notes: activeVersion?.change_notes ?? "",
    customization_fields: (activeVersion?.customization_schema?.fields ?? []).map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      required: Boolean(field.required),
      default: field.default ?? "",
      ...(field.type === "dropdown" ? { options: field.options ?? [] } : {}),
    })),
  };
}

function getXsrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((c) => c.startsWith("XSRF-TOKEN="));
  return match ? decodeURIComponent(match.slice(11)) : "";
}

async function ensureCsrf(): Promise<void> {
  if (typeof document === "undefined" || getXsrfToken()) return;
  await apiRequest(new URL("/sanctum/csrf-cookie", API_URL).href);
}

/**
 * Multipart upload with real browser XMLHttpRequest progress events.
 * Never sets Content-Type manually so the browser sets the multipart boundary.
 */
export async function uploadFormDataWithProgress<T = unknown>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  await ensureCsrf();

  const url = /^https?:\/\//i.test(path)
    ? path
    : `${API_URL}/${path.replace(/^\//, "")}`;

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    const token = getXsrfToken();
    if (token) xhr.setRequestHeader("X-XSRF-TOKEN", token);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: unknown = null;
      if (xhr.responseText) {
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          data = xhr.responseText;
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        const message =
          data &&
          typeof data === "object" &&
          "message" in data &&
          typeof (data as { message?: unknown }).message === "string"
            ? (data as { message: string }).message
            : xhr.status === 413
              ? "Image payload is too large. Please keep files under 5 MB."
              : `Upload failed with status ${xhr.status}`;
        reject(new ApiError(message, xhr.status, data));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError("Network error during upload.", 0, null));
    };

    xhr.send(formData);
  });
}

export async function fetchAdminPrompt(id: number | string) {
  const res = await api.get<{ success: boolean; data: AdminPromptDetail }>(
    `admin/prompts/${id}`,
  );
  return res.data;
}

export async function createAdminPrompt(payload: Record<string, unknown>) {
  const res = await api.post<{ success: boolean; data: AdminPromptDetail }>(
    "admin/prompts",
    payload,
  );
  return res.data;
}

export async function updateAdminPrompt(
  id: number | string,
  payload: Record<string, unknown>,
  editToken?: string,
) {
  const headers: Record<string, string> = {};
  if (editToken) headers["If-Match"] = `"${editToken}"`;
  const res = await api.patch<{ success: boolean; data: AdminPromptDetail }>(
    `admin/prompts/${id}`,
    editToken ? { ...payload, edit_token: editToken } : payload,
    { headers },
  );
  return res.data;
}

export async function uploadPromptImage(
  promptId: number,
  file: File,
  options: { alt_text?: string; is_primary?: boolean },
  onProgress?: (percent: number) => void,
) {
  const formData = new FormData();
  formData.append("image", file);
  if (options.alt_text) formData.append("alt_text", options.alt_text);
  if (options.is_primary) formData.append("is_primary", "1");

  const res = await uploadFormDataWithProgress<{
    success: boolean;
    data: AdminPromptImage;
  }>(`admin/prompts/${promptId}/images`, formData, onProgress);
  return res.data;
}

export async function replacePromptImage(
  promptId: number,
  imageId: number,
  file: File,
  altText?: string,
  onProgress?: (percent: number) => void,
) {
  const formData = new FormData();
  formData.append("image", file);
  if (altText !== undefined) formData.append("alt_text", altText);

  const res = await uploadFormDataWithProgress<{
    success: boolean;
    data: AdminPromptImage;
  }>(
    `admin/prompts/${promptId}/images/${imageId}/replace`,
    formData,
    onProgress,
  );
  return res.data;
}

export async function updatePromptImageAlt(
  promptId: number,
  imageId: number,
  altText: string,
) {
  const res = await api.patch<{ success: boolean; data: AdminPromptImage }>(
    `admin/prompts/${promptId}/images/${imageId}`,
    { alt_text: altText || null },
  );
  return res.data;
}

export async function setPrimaryPromptImage(promptId: number, imageId: number) {
  const res = await api.post<{ success: boolean; data: AdminPromptImage }>(
    `admin/prompts/${promptId}/images/${imageId}/primary`,
    {},
  );
  return res.data;
}

export async function deletePromptImage(promptId: number, imageId: number) {
  await api.delete(`admin/prompts/${promptId}/images/${imageId}`);
}

export async function reorderPromptImages(
  promptId: number,
  imageIds: number[],
) {
  const res = await api.post<{ success: boolean; data: AdminPromptImage[] }>(
    `admin/prompts/${promptId}/images/reorder`,
    { image_ids: imageIds },
  );
  return res.data;
}

export async function fetchPromptVersions(
  promptId: number,
  page = 1,
  perPage = 20,
) {
  return api.get<{
    success: boolean;
    data: AdminPromptVersion[];
    meta: {
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
  }>(`admin/prompts/${promptId}/versions?page=${page}&per_page=${perPage}`);
}

export async function fetchPromptVersionDetail(
  promptId: number,
  versionId: number,
) {
  const res = await api.get<{ success: boolean; data: AdminPromptVersion }>(
    `admin/prompts/${promptId}/versions/${versionId}`,
  );
  return res.data;
}

export async function restorePromptVersion(
  promptId: number,
  versionId: number,
  changeNotes?: string,
) {
  const res = await api.post<{ success: boolean; data: AdminPromptVersion }>(
    `admin/prompts/${promptId}/versions/${versionId}/restore`,
    changeNotes ? { change_notes: changeNotes } : {},
  );
  return res.data;
}
