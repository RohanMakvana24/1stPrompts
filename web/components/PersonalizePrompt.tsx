"use client";

import { useEffect, useRef, useState } from "react";
import type { Prompt } from "@/lib/types";
import { useApp } from "./AppProvider";

export function PersonalizePrompt({ prompt }: { prompt: Prompt }) {
  const { copyPrompt, copiedId } = useApp();
  const [open, setOpen] = useState(false);
  const fields = prompt.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.default ?? ""])),
  );
  const [images, setImages] = useState<Record<string, string>>({});
  const objectUrls = useRef(new Map<string, string>());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => { for (const url of urls.values()) URL.revokeObjectURL(url); };
  }, []);

  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }
  function selectImage(key: string, file?: File) {
    setError("");
    const previous = objectUrls.current.get(key);
    if (previous) URL.revokeObjectURL(previous);
    objectUrls.current.delete(key);
    const valid = file && ["image/png", "image/jpeg", "image/webp"].includes(file.type) && file.size <= 5 * 1024 * 1024;
    if (file && !valid) setError("Choose a PNG, JPEG or WebP image up to 5 MB.");
    const url = valid ? URL.createObjectURL(file) : "";
    if (url) objectUrls.current.set(key, url);
    setImages((current) => ({ ...current, [key]: url }));
    update(key, valid ? file.name : "");
  }

  if (!fields.length) return <p className="mt-3">A Pro account is required to customize this premium prompt.</p>;
  if (!open) return <button type="button" className="mt-4 rounded-full bg-blue-600 px-6 py-3 font-semibold text-white" onClick={() => setOpen(true)}>Customize</button>;
  const logoField = fields.find((field) => field.key === "salon_logo");
  const logo = logoField && (images[logoField.key] || (values[logoField.key] === logoField.default && logoField.default?.startsWith("https://") ? logoField.default : ""));
  const template = prompt.negative_prompt ? `${prompt.prompt_text}\n\nNegative prompt\n${prompt.negative_prompt}` : prompt.prompt_text;
  const rendered = template.replace(/\{\{([^{}]*)\}\}/g, (_, name: string) => values[name.trim()] || "");
  return (
    <form className="mt-5 space-y-4" onSubmit={async (event) => {
      event.preventDefault();
      if (busy || error) return;
      setBusy(true);
      try { await copyPrompt(prompt, values); } finally { setBusy(false); }
    }}>
      {fields.map((field) => (
        <label className="block text-sm font-semibold" key={field.key}>
          {field.label}{field.required && " *"}
          {field.type === "dropdown" ? (
            <select className="mt-1 block w-full rounded-lg border bg-white p-2" required={field.required} value={values[field.key]} onChange={(e) => update(field.key, e.target.value)}>
              <option value="">Select an option</option>
              {field.options?.map((option) => <option key={option}>{option}</option>)}
            </select>
          ) : field.type === "image" ? (
            <input className="mt-2 block max-w-full" type="file" required={field.required && !values[field.key]} accept="image/jpeg,image/png,image/webp" onChange={(e) => selectImage(field.key, e.target.files?.[0])} />
          ) : (
            <input className="mt-1 block w-full rounded-lg border bg-white p-2" type={field.type === "color" ? "text" : field.type} placeholder={field.type === "color" ? "#3366cc" : undefined} pattern={field.type === "color" ? "#[0-9a-fA-F]{6}" : undefined} maxLength={2048} required={field.required} value={values[field.key]} onChange={(e) => update(field.key, e.target.value)} />
          )}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      {prompt.image_url && (logoField || fields.some((field) => field.key === "salon_name")) && (
        <div className="relative overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={prompt.image_url} alt="Personalized salon cover preview" className="w-full" />
          {logo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logo} alt="Salon logo" className="absolute right-[5%] top-[5%] max-h-[20%] max-w-[26%] object-contain" />
          ) : <span className="absolute right-[5%] top-[5%] max-w-[40%] break-words text-right font-semibold text-stone-900">{values.salon_name}</span>}
        </div>
      )}
      <p className="whitespace-pre-wrap break-words rounded-xl bg-white p-3 text-sm">{rendered}</p>
      {fields.some((field) => field.type === "image") && <p className="text-xs text-zinc-600">Selected images stay on this device. Attach them alongside the copied prompt in your image tool.</p>}
      <button disabled={busy || Boolean(error)} className="rounded-full bg-blue-600 px-6 py-3 font-semibold text-white">{busy ? "Copying…" : copiedId === prompt.id ? "Copied!" : "Copy personalized prompt"}</button>
    </form>
  );
}
