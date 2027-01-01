export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

type ApiRequestOptions = RequestInit & {
  json?: unknown;
};

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  return `${API_URL}/${path.replace(/^\//, "")}`;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { json, headers: inputHeaders, ...init } = options;
  const headers = new Headers(inputHeaders);
  headers.set("Accept", "application/json");

  let body = init.body;
  if (json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  } else if (
    body &&
    !(body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  if (
    typeof document !== "undefined" &&
    !["GET", "HEAD"].includes(init.method ?? "GET")
  ) {
    const token = () =>
      document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.slice(11);
    if (path === "auth/login" || !token())
      await apiRequest(new URL("/sanctum/csrf-cookie", API_URL).href);
    headers.set("X-XSRF-TOKEN", decodeURIComponent(token() ?? ""));
  }
  const response = await fetch(buildUrl(path), {
    ...init,
    body,
    headers,
    credentials: init.credentials ?? "include",
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      data &&
      typeof data === "object" &&
      "message" in data &&
      typeof (data as { message?: unknown }).message === "string"
        ? (data as { message: string }).message
        : `API request failed with status ${response.status}`;
    if (
      typeof window !== "undefined" &&
      (response.status === 419 ||
        (response.status === 401 &&
          path !== "auth/me" &&
          location.pathname.startsWith("/admin")))
    ) {
      if (response.status === 419)
        document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/";
      location.assign("/login?expired=1");
    }
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}

export function getApiFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.data || typeof error.data !== "object") {
    return {};
  }
  const errors = (error.data as { errors?: unknown }).errors;
  if (!errors || typeof errors !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
    if (Array.isArray(value) && typeof value[0] === "string") {
      out[key] = value[0];
    }
  }
  return out;
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (error instanceof ApiError && error.data && typeof error.data === "object") {
    const code = (error.data as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
}

export const api = {
  get: <T = unknown>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T = unknown>(
    path: string,
    json?: unknown,
    options?: ApiRequestOptions,
  ) => apiRequest<T>(path, { ...options, method: "POST", json }),
  put: <T = unknown>(
    path: string,
    json?: unknown,
    options?: ApiRequestOptions,
  ) => apiRequest<T>(path, { ...options, method: "PUT", json }),
  patch: <T = unknown>(
    path: string,
    json?: unknown,
    options?: ApiRequestOptions,
  ) => apiRequest<T>(path, { ...options, method: "PATCH", json }),
  delete: <T = unknown>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};

export interface HealthResponse {
  success: boolean;
  message: string;
  database: "connected" | "disconnected" | string;
}

export function getApiHealth(): Promise<HealthResponse> {
  return api.get<HealthResponse>("/health");
}

export type AuthProvider = "email" | "google" | "email_google";

export type Account = {
  id: number;
  name: string;
  email: string;
  business_name: string | null;
  avatar_url: string | null;
  role: string;
  roles?: string[];
  permissions: string[];
  is_admin: boolean;
  is_active?: boolean;
  email_verified: boolean;
  email_verified_at: string | null;
  google_linked?: boolean;
  google_email?: string | null;
  auth_provider?: AuthProvider;
  auth_provider_label?: string;
  password_configured?: boolean;
  last_login_at: string | null;
  last_login_ip?: string | null;
  created_at?: string;
  updated_at?: string;
  external_auth_id: string | null;
  plan: "free" | "pro";
};
