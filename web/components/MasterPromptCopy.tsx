"use client";

import { useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { Prompt } from "@/lib/types";
import { useApp } from "./AppProvider";

async function logoPng(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    if (file.type === "image/png") return file;
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error())),
        "image/png",
      ),
    );
  } finally {
    bitmap.close();
  }
}

async function richPrompt(text: string, logo: Blob) {
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(logo);
  });
  const content = document.createElement("div");
  const image = document.createElement("img");
  image.src = src;
  image.alt = "Brand logo";
  image.width = 240;
  content.append(image);
  for (const line of text.split("\n")) {
    content.append(document.createElement("br"), line);
  }
  return new Blob([content.outerHTML], { type: "text/html" });
}

function withLogo(text: string) {
  return text
    .replace("Pizza Hut advertisement", "pizza advertisement")
    .replace(
      "Create all artwork from scratch.",
      "Use the attached logo as the sole brand identity. Generate the rest of the artwork from scratch.",
    )
    .replace(
      /Inside it center the red roof symbol[^.]*\./,
      "Center the attached logo inside it, preserving its lettering, colors, transparency and proportions. Do not redraw it or add a second mark.",
    )
    .replace("the Pizza Hut wordmark", "the lettering in the supplied logo");
}

export function MasterPromptCopy({ prompt }: { prompt: Prompt }) {
  const rich = useSearchParams().get("clipboard") === "rich";
  const { copyPrompt } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"prompt" | "both" | "logo">();
  const [manual, setManual] = useState("");

  async function copy() {
    setBusy(true);
    setError("");
    try {
      if (!logo) {
        setCopied((await copyPrompt(prompt)) ? "prompt" : undefined);
        return;
      }
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        setError(
          "Image copying is unavailable. Try Chrome on HTTPS or localhost.",
        );
        return;
      }
      // Some editors consume only text when the clipboard offers both formats.
      // A second paste must contain only a file and must not issue another copy.
      if (!rich && copied === "both") {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": logo }),
          ]);
          setCopied("logo");
        } catch {
          setError(
            "Could not copy the logo. Allow clipboard access or attach the original file.",
          );
        }
        return;
      }
      setCopied(undefined);
      const ok = await copyPrompt(
        prompt,
        undefined,
        undefined,
        async (source) => {
          const text = source.then(withLogo);
          const formats: Record<string, Blob | Promise<Blob>> = {
            "image/png": logo,
            "text/plain": text.then(
              (value) => new Blob([value], { type: "text/plain" }),
            ),
          };
          if (rich)
            formats["text/html"] = text.then((value) =>
              richPrompt(value, logo),
            );
          const item = new ClipboardItem(formats);
          const [value] = await Promise.all([
            text,
            navigator.clipboard.write([item]),
          ]);
          setManual(value);
        },
      );
      if (ok) setCopied("both");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {rich && (
        <p className="text-sm font-semibold text-blue-700">
          Rich HTML clipboard test
        </p>
      )}
      <label className="block text-sm font-semibold">
        Your logo (optional)
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          className="mt-2 block w-full rounded-xl border border-dashed border-blue-300 p-3 text-sm font-normal file:mr-3 file:rounded-full file:bg-blue-50 file:px-3 file:py-2 file:text-blue-700"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            setLogo(undefined);
            setCopied(undefined);
            setManual("");
            setError("");
            if (!file) return;
            setBusy(true);
            try {
              if (
                !["image/png", "image/jpeg", "image/webp"].includes(
                  file.type,
                ) ||
                file.size > 2 * 1024 * 1024
              )
                throw new Error();
              setLogo(await logoPng(file));
            } catch {
              if (input.current) input.current.value = "";
              setError("Choose a valid PNG, JPEG or WebP up to 2 MB.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {logo ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked
            disabled={busy}
            onChange={() => {
              if (input.current) input.current.value = "";
              setLogo(undefined);
              setCopied(undefined);
              setManual("");
            }}
          />{" "}
          Include logo with prompt
        </label>
      ) : (
        <p className="text-xs text-zinc-600">
          PNG, JPEG or WebP up to 2 MB. Stays in this browser until copied.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={copy}
        className="h-12 w-full rounded-full bg-blue-600 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {busy
          ? "Preparing…"
          : !rich && copied === "both"
            ? "Copy Logo Only"
            : "Copy Prompt"}
      </button>
      {copied && (
        <p role="status" className="text-sm text-green-800">
          {copied === "logo"
            ? "Logo copied. Place the cursor after the prompt in the same chat and paste again. Check the logo thumbnail before sending."
            : copied === "both"
              ? rich
                ? "Paste once in a new chat. Check for editable text and a logo attachment before sending."
                : "Paste into chat first. If only text appears, leave it there, return here and choose Copy Logo Only."
              : "Prompt copied."}
        </p>
      )}
      {!rich && manual && (
        <details className="text-sm">
          <summary className="cursor-pointer">Only the logo pasted?</summary>
          <p className="my-2">
            Select and copy the prompt below, then paste it into the same chat.
          </p>
          <textarea
            readOnly
            aria-label="Prompt text"
            rows={5}
            className="w-full rounded-lg border p-2"
            onFocus={(e) => e.target.select()}
            value={manual}
          />
        </details>
      )}
    </div>
  );
}
