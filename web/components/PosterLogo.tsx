"use client";

import Link from "next/link";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  loadLibrary,
  mediaUrl,
  uploadMedia,
  type MediaItem,
} from "@/lib/media";
import { useApp } from "./AppProvider";
import { ChatImageCopy } from "./ChatImageCopy";
import { PersonalizedCopy } from "./PersonalizedCopy";

export function PosterLogo({
  posterUrl,
  id,
  version,
  logo,
  onChange,
}: {
  id: string;
  posterUrl: string;
  version: number;
  logo?: MediaItem;
  onChange: (item?: MediaItem, preview?: string) => void;
}) {
  const { account } = useApp();
  const [progress, setProgress] = useState<number | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [logos, setLogos] = useState<MediaItem[]>([]);
  const [libraryError, setLibraryError] = useState(false);
  const sequence = useRef(0);
  const local = useRef<string | null>(null);
  const loading = progress !== null;
  const verified = account?.email_verified;

  useEffect(() => {
    if (!verified) return;
    const current = ++sequence.current;
    loadLibrary()
      .then(({ items }) => {
        if (sequence.current === current)
          setLogos(items.filter((i) => i.role === "logo").reverse());
      })
      .catch(() => {
        if (sequence.current === current) setLibraryError(true);
      });
    return () => {
      sequence.current = current + 1;
      if (local.current) URL.revokeObjectURL(local.current);
    };
  }, [verified]);

  if (!verified)
    return (
      <Link
        className="mt-4 block rounded-full bg-blue-600 p-3 text-center font-semibold text-white"
        href={account ? "/profile" : "/login"}
      >
        {account ? "Verify your email" : "Sign in"} to upload your logo
      </Link>
    );

  function preview(file?: File) {
    if (local.current) URL.revokeObjectURL(local.current);
    local.current = file ? URL.createObjectURL(file) : null;
    return local.current ?? undefined;
  }

  async function upload(file: File) {
    if (loading) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setError("Choose a PNG, JPEG or WebP up to 2 MB.");
      return;
    }
    const current = sequence.current;
    setError("");
    setProgress(0);
    setFileName(file.name);
    const url = preview(file);
    onChange(undefined, url);
    try {
      const item = await uploadMedia(file, "logo", setProgress);
      if (current !== sequence.current) return;
      setLogos((rows) => [item, ...rows.filter((i) => i.id !== item.id)]);
      onChange(item, url);
    } catch (e) {
      if (current !== sequence.current) return;
      preview();
      onChange(logo);
      setFileName("");
      setError(
        e instanceof Error
          ? e.message
          : "Upload failed. Check My Media before retrying.",
      );
    } finally {
      if (current === sequence.current) setProgress(null);
    }
  }
  return (
    <div className="mt-4 space-y-3">
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-blue-300 bg-white p-3 text-center focus-within:ring-2">
        <span
          className="flex items-center gap-2 font-semibold text-blue-700"
          role="status"
        >
          {loading ? (
            <Loader2 className="animate-spin" size={18} />
          ) : (
            <Upload size={18} />
          )}
          {loading
            ? progress === 100
              ? "Saving to My Media…"
              : progress === 0
                ? "Starting upload…"
                : "Uploading " + progress + "%"
            : logo
              ? "Change logo"
              : "Upload logo"}
        </span>
        {loading ? (
          <>
            <span className="max-w-full truncate text-xs">{fileName}</span>
            <progress
              className="mt-1 h-2 w-full accent-blue-600"
              aria-label="Logo upload"
              max={100}
              value={progress === 100 || progress === 0 ? undefined : progress}
            />
            <span className="text-xs text-zinc-600">
              Preview only until saved. Keep this page open.
            </span>
          </>
        ) : (
          <span className="text-xs text-zinc-600">
            PNG, JPEG or WebP · Up to 2 MB
          </span>
        )}
        <input
          type="file"
          disabled={loading}
          className="sr-only"
          aria-label="Upload logo"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {libraryError && (
        <Link className="text-sm text-blue-700 underline" href="/media">
          Check saved logos in My Media
        </Link>
      )}
      {logos.length > 0 && (
        <div>
          <p className="text-sm font-semibold">Choose from My Media</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {logos.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={loading}
                aria-pressed={item.id === logo?.id}
                className="rounded-lg border-2 border-transparent bg-white p-1 aria-pressed:border-blue-600 disabled:opacity-50"
                onClick={() => {
                  preview();
                  setError("");
                  setFileName("");
                  onChange(item);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mediaUrl(item.id)}
                  alt={item.name}
                  loading="lazy"
                  className="h-12 w-20 object-contain"
                />
              </button>
            ))}
          </div>
        </div>
      )}
      {logo && !loading && (
        <>
          <div
            role="status"
            className="flex items-center gap-2 text-sm font-semibold text-emerald-700"
          >
            <CheckCircle2 size={18} />
            {fileName
              ? "Logo uploaded and saved to My Media."
              : "Saved logo selected."}
          </div>
          <PersonalizedCopy
            key={logo.id}
            id={id}
            version={version}
            inputs={{ values: {}, media: { brand_logo: logo.id } }}
            disabled={loading}
            posterUrl={posterUrl}
          />
          <ChatImageCopy
            key={"images-" + logo.id}
            logoId={logo.id}
            posterUrl={posterUrl}
          />
        </>
      )}
    </div>
  );
}
