"use client";

import { useState } from "react";
import { mediaUrl } from "@/lib/media";

async function loadImage(url: string) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new Error();
  return createImageBitmap(await response.blob());
}

export async function png(url: string, logoId?: number) {
  const bitmap = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  const footer = logoId ? Math.round(canvas.width * 0.42) : 0;
  canvas.height = bitmap.height + footer;
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  context.drawImage(bitmap, 0, 0);
  const top = bitmap.height;
  bitmap.close();
  if (logoId) {
    const logo = await loadImage(mediaUrl(logoId, "download"));
    const w = canvas.width;
    const scale = Math.min((w * 0.85) / logo.width, (w * 0.25) / logo.height);
    const width = logo.width * scale;
    const height = logo.height * scale;
    context.fillStyle = "#101828";
    context.fillRect(0, top, w, w * 0.15);
    context.fillStyle = "white";
    context.textAlign = "center";
    context.font = "bold " + w * 0.031 + "px sans-serif";
    context.fillText(
      "Edit the poster above using the logo below.",
      w / 2,
      top + w * 0.044,
    );
    context.fillText(
      "Replace only the brand logo. Keep all other details.",
      w / 2,
      top + w * 0.086,
    );
    context.fillText(
      "Return only the original-size poster. Omit this panel.",
      w / 2,
      top + w * 0.128,
    );
    context.drawImage(
      logo,
      (w - width) / 2,
      top + w * 0.285 - height / 2,
      width,
      height,
    );
    logo.close();
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error())),
      "image/png",
    ),
  );
}

export function posterSheet(url: string, logoId: number) {
  return png(url, logoId);
}

export function ChatImageCopy({
  posterUrl,
  logoId,
}: {
  posterUrl: string;
  logoId: number;
}) {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  async function copy(label: string, url: string) {
    setBusy(label);
    setMessage("");
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined")
        throw new Error();
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png(url) }),
      ]);
      setMessage(label + " copied. Paste it into ChatGPT now.");
    } catch {
      setMessage(
        "Could not copy. Allow clipboard access or attach the image manually.",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
      <h3 className="font-semibold">Prefer separate attachments?</h3>
      <p className="mt-1 text-zinc-600">
        In the same chat, paste each image separately. Send both together and
        ask ChatGPT to replace the poster logo.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          ["Poster", posterUrl],
          ["Logo", mediaUrl(logoId, "download")],
        ].map(([label, url]) => (
          <button
            key={label}
            type="button"
            disabled={!!busy}
            className="rounded-full border border-blue-200 px-4 py-2 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
            onClick={() => copy(label, url)}
          >
            {busy === label
              ? "Copying…"
              : "Copy " + label.toLowerCase() + " image"}
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 text-blue-800">
        {message}
      </p>
    </section>
  );
}
