import { uploadFormDataWithProgress } from "./upload";
import { api, apiRequest, API_URL } from "./api";

export type MediaItem = { id: number; role: "photo" | "logo"; name: string };
export type Brand = {
  name: string | null;
  cta: string | null;
  primary_color: string;
  secondary_color: string;
  logo_id: number | null;
};
export type Library = { items: MediaItem[]; brand: Brand | null };
export const mediaUrl = (
  id: number,
  variant: "thumbnail" | "download" = "thumbnail",
) => API_URL + "/media/" + id + "/" + variant;
export const loadLibrary = () =>
  api.get<Library>("media", { cache: "no-store" });
export async function uploadMedia(
  file: File,
  role: MediaItem["role"],
  onProgress?: (percent: number) => void,
) {
  if (file.size > 2 * 1024 * 1024)
    throw new Error("Choose an image up to 2 MB.");
  const body = new FormData();
  body.append("file", file);
  body.append("role", role);
  if (onProgress)
    return uploadFormDataWithProgress<MediaItem>(
      "media",
      body,
      onProgress,
      90000,
    );
  return apiRequest<MediaItem>("media", { method: "POST", body });
}
