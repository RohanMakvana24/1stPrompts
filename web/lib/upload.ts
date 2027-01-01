import { API_URL, ApiError, apiRequest } from "./api";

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
  timeoutMs = 0,
): Promise<T> {
  await ensureCsrf();

  const url = /^https?:\/\//i.test(path)
    ? path
    : `${API_URL}/${path.replace(/^\//, "")}`;

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.timeout = timeoutMs;
    xhr.ontimeout = () =>
      reject(
        new ApiError(
          "Upload confirmation timed out. Check My Media before trying again.",
          0,
          null,
        ),
      );
    xhr.upload.onload = () => onProgress?.(100);
    xhr.setRequestHeader("Accept", "application/json");
    const token = getXsrfToken();
    if (token) xhr.setRequestHeader("X-XSRF-TOKEN", token);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.floor((event.loaded / event.total) * 100));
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
              ? "The file exceeds the server upload limit."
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
