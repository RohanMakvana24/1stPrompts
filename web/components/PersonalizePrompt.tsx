"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { OfferDrafts, type Inputs } from "./OfferDrafts";
import { PersonalizedCopy } from "./PersonalizedCopy";
import {
  loadLibrary,
  mediaUrl,
  uploadMedia,
  type MediaItem,
} from "@/lib/media";
import type { Prompt } from "@/lib/types";
import { useApp } from "./AppProvider";

export function PersonalizePrompt({ prompt }: { prompt: Prompt }) {
  const { copyPrompt, copiedId, account } = useApp();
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
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, []);

  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }
  function selectImage(key: string, file?: File) {
    setError("");
    const previous = objectUrls.current.get(key);
    if (previous) URL.revokeObjectURL(previous);
    objectUrls.current.delete(key);
    const valid =
      file &&
      ["image/png", "image/jpeg", "image/webp"].includes(file.type) &&
      file.size <= 5 * 1024 * 1024;
    if (file && !valid)
      setError("Choose a PNG, JPEG or WebP image up to 5 MB.");
    const url = valid ? URL.createObjectURL(file) : "";
    if (url) objectUrls.current.set(key, url);
    setImages((current) => ({ ...current, [key]: url }));
    update(key, valid ? file.name : "");
  }

  const initial = useRef<Inputs>({ values: {}, media: {} });
  const [library, setLibrary] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [warning, setWarning] = useState("");
  const privateMedia = account?.email_verified;
  const roleFor = (key: string): MediaItem["role"] =>
    key.toLowerCase().includes("logo") ? "logo" : "photo";

  function choose(key: string, item?: MediaItem) {
    setWarning("");
    update(key, item?.name ?? "");
    setImages((current) => ({
      ...current,
      [key]: item ? mediaUrl(item.id) : "",
    }));
  }

  const media: Record<string, number> = {};
  for (const field of fields) {
    const item = library.find((i) => mediaUrl(i.id) === images[field.key]);
    if (item) media[field.key] = item.id;
  }
  const inputs = { values, media };

  function restore(data: Inputs | null, items = library) {
    const next = data ?? initial.current;
    const selected: Record<string, string> = {};
    const restored = { ...next.values };
    let missing = false;
    for (const [key, id] of Object.entries(next.media)) {
      const asset = items.find((item) => item.id === id);
      if (asset) selected[key] = mediaUrl(id);
      else {
        restored[key] = "";
        missing = true;
      }
    }
    setImages(selected);
    setValues(restored);
    setWarning(
      missing
        ? "An image was deleted. Review your selections before copying."
        : "",
    );
  }

  async function customize() {
    if (privateMedia) {
      setLoading(true);
      try {
        const { items, brand } = await loadLibrary();
        setLibrary(items);
        const next: Inputs = { values: { ...values }, media: {} };
        if (brand) {
          const defaults: Record<string, string | null> = {
            business_name: brand.name,
            brand_name: brand.name,
            salon_name: brand.name,
            cta: brand.cta,
            call_to_action: brand.cta,
            brand_color: brand.primary_color,
            primary_color: brand.primary_color,
            secondary_color: brand.secondary_color,
          };
          const logo = items.find((item) => item.id === brand.logo_id);
          for (const field of fields) {
            if (
              field.type === "image" &&
              roleFor(field.key) === "logo" &&
              logo
            ) {
              next.media[field.key] = logo.id;
              next.values[field.key] = logo.name;
            } else if (
              Object.hasOwn(defaults, field.key) &&
              defaults[field.key]
            )
              next.values[field.key] = defaults[field.key]!;
          }
        }
        initial.current = next;
        restore(next, items);
      } catch {
        initial.current = { values, media: {} };
        setWarning(
          "Could not load My Media. You can still customize this prompt.",
        );
      } finally {
        setLoading(false);
      }
    }
    setOpen(true);
  }

  async function upload(key: string, file: File) {
    setLoading(true);
    setWarning("");
    try {
      const item = await uploadMedia(file, roleFor(key));
      setLibrary((current) => [...current, item]);
      choose(key, item);
    } catch (e) {
      setWarning(
        e instanceof Error ? e.message : "Upload failed. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!fields.length)
    return (
      <p className="mt-3">
        A Pro account is required to customize this premium prompt.
      </p>
    );
  if (!open)
    return (
      <button
        type="button"
        className="mt-4 rounded-full bg-blue-600 px-6 py-3 font-semibold text-white"
        disabled={loading}
        onClick={customize}
      >
        {loading ? "Loading…" : "Customize"}
      </button>
    );
  const logoField = fields.find((field) => field.key === "salon_logo");
  const logo =
    logoField &&
    (images[logoField.key] ||
      (values[logoField.key] === logoField.default &&
      logoField.default?.startsWith("https://")
        ? logoField.default
        : ""));
  const source =
    prompt.localized_templates?.[values.language] ?? prompt.prompt_text;
  const template = prompt.negative_prompt
    ? `${source}\n\nNegative prompt\n${prompt.negative_prompt}`
    : source;
  const rendered = template
    .replace(/^\[\[(.*?)\]\]$/gm, (_, line: string) =>
      Array.from(line.matchAll(/\{\{([^{}]*)\}\}/g)).every(
        (m) => values[m[1].trim()],
      )
        ? line
        : "",
    )
    .replace(
      /\{\{([^{}]*)\}\}/g,
      (_, name: string) => values[name.trim()] || "",
    );
  return (
    <form
      className="mt-5 space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (privateMedia || busy || loading || error) return;
        setBusy(true);
        try {
          await copyPrompt(prompt, values);
        } finally {
          setBusy(false);
        }
      }}
    >
      {!privateMedia && (
        <p className="text-sm">
          <Link href="/login" className="font-semibold text-blue-700 underline">
            Sign in
          </Link>{" "}
          to save drafts, use My Media and copy your prompt.
        </p>
      )}
      {privateMedia && (
        <OfferDrafts
          base={"personalizations/" + prompt.id}
          version={prompt.version!}
          inputs={inputs}
          restore={restore}
          disabled={loading}
        />
      )}
      {fields.map((field) => (
        <label className="block text-sm font-semibold" key={field.key}>
          {field.label}
          {field.required && " *"}
          {field.type === "dropdown" ? (
            <select
              className="mt-1 block w-full rounded-lg border bg-white p-2"
              required={field.required}
              value={values[field.key]}
              onChange={(e) => update(field.key, e.target.value)}
            >
              <option value="">Select an option</option>
              {field.options?.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          ) : field.type === "image" && privateMedia ? (
            <span className="mt-2 block space-y-2 font-normal">
              <select
                aria-label={field.label + " from My Media"}
                className="block w-full rounded-lg border bg-white p-2"
                disabled={loading}
                required={field.required && !values[field.key]}
                value={
                  library.find(
                    (item) => mediaUrl(item.id) === images[field.key],
                  )?.id ?? ""
                }
                onChange={(e) =>
                  choose(
                    field.key,
                    library.find((item) => item.id === Number(e.target.value)),
                  )
                }
              >
                <option value="">
                  {values[field.key] && !images[field.key]
                    ? "Template default"
                    : "No image"}
                </option>
                {library
                  .filter((item) => item.role === roleFor(field.key))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </select>
              {library
                .filter((item) => mediaUrl(item.id) === images[field.key])
                .map((item) => (
                  <span key={item.id} className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="size-16 rounded-lg border object-contain"
                      src={mediaUrl(item.id)}
                      alt={item.name}
                    />
                    <a
                      className="text-blue-700 underline"
                      href={mediaUrl(item.id, "download")}
                    >
                      Download attachment{" "}
                      {Object.keys(media).indexOf(field.key) + 1}
                    </a>
                  </span>
                ))}
              Upload to My Media (2 MB max)
              <input
                aria-label={"Upload " + field.label}
                disabled={loading}
                className="block max-w-full"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload(field.key, file);
                }}
              />
            </span>
          ) : field.type === "image" ? (
            <input
              className="mt-2 block max-w-full"
              type="file"
              required={field.required && !values[field.key]}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => selectImage(field.key, e.target.files?.[0])}
            />
          ) : (
            <input
              className="mt-1 block h-11 w-full rounded-lg border bg-white p-2"
              type={field.type}
              placeholder={field.type === "color" ? "#3366cc" : undefined}
              pattern={field.type === "color" ? "#[0-9a-fA-F]{6}" : undefined}
              maxLength={2048}
              required={field.required}
              value={values[field.key]}
              onChange={(e) => update(field.key, e.target.value)}
            />
          )}
        </label>
      ))}
      {privateMedia &&
        Object.keys(media).filter((key) => roleFor(key) === "photo").length >
          1 && (
          <div className="rounded-xl bg-white p-3 text-sm">
            <h3 className="font-bold">Photo order</h3>
            {Object.keys(media)
              .filter((key) => roleFor(key) === "photo")
              .map((key, index, keys) => (
                <div
                  className="flex items-center justify-between gap-3 py-1"
                  key={key}
                >
                  <span className="truncate">
                    {index + 1}. {values[key]}
                  </span>
                  {index > 0 && (
                    <button
                      type="button"
                      className="shrink-0 p-2 text-blue-700"
                      onClick={() => {
                        const previous = keys[index - 1];
                        setImages({
                          ...images,
                          [key]: images[previous],
                          [previous]: images[key],
                        });
                        setValues({
                          ...values,
                          [key]: values[previous],
                          [previous]: values[key],
                        });
                      }}
                    >
                      Move up
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      {loading && <p role="status">Uploading…</p>}
      {warning && <p role="alert">{warning}</p>}
      {error && <p role="alert">{error}</p>}
      {prompt.slug === "pizza-offer" && (
        <figure className="space-y-2">
          <figcaption className="text-sm font-bold">
            Layout preview · 4:5
          </figcaption>
          <div
            className="relative mx-auto flex aspect-[4/5] max-w-sm flex-col justify-between overflow-hidden rounded-2xl bg-stone-900 p-5 text-white"
            style={{ borderBottom: "8px solid " + values.brand_color }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt=""
              className="absolute inset-0 size-full object-cover"
              src={
                images.product_photo ||
                prompt.image_url ||
                "/images/pizza-offer.png"
              }
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/15 to-black/85" />
            <div className="relative flex items-center justify-between gap-2">
              <strong className="line-clamp-2 break-words text-lg">
                {values.business_name}
              </strong>
              {images.brand_logo && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  className="size-14 shrink-0 rounded-md bg-white object-contain p-1"
                  alt="Brand logo"
                  src={images.brand_logo}
                />
              )}
            </div>
            <div className="relative space-y-2 break-words">
              <span className="block text-sm font-semibold">
                {values.product}
              </span>
              <strong className="line-clamp-3 text-3xl font-bold">
                {values.offer}
              </strong>
              {values.cta && (
                <span className="inline-block max-w-full rounded-full bg-white px-4 py-2 text-sm font-bold text-zinc-900">
                  {values.cta}
                </span>
              )}
              <p className="text-xs">
                {[values.valid_until, values.contact]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
        </figure>
      )}
      {prompt.image_url &&
        (logoField || fields.some((field) => field.key === "salon_name")) && (
          <div className="relative overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={prompt.image_url}
              alt="Personalized salon cover preview"
              className="w-full"
            />
            {logo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={logo}
                alt="Salon logo"
                className="absolute right-[5%] top-[5%] max-h-[20%] max-w-[26%] object-contain"
              />
            ) : (
              <span className="absolute right-[5%] top-[5%] max-w-[40%] break-words text-right font-semibold text-stone-900">
                {values.salon_name}
              </span>
            )}
          </div>
        )}
      {privateMedia && (
        <Link
          href="/media"
          className="block text-sm text-blue-700 underline"
          target="_blank"
          rel="noopener"
        >
          Manage My Media
        </Link>
      )}
      {privateMedia ? (
        <PersonalizedCopy
          id={prompt.id}
          version={prompt.version!}
          inputs={inputs}
          disabled={loading}
        />
      ) : (
        <>
          <p className="whitespace-pre-wrap break-words rounded-xl bg-white p-3 text-sm">
            {rendered}
          </p>
          {fields.some((field) => field.type === "image") && (
            <p className="text-xs text-zinc-600">
              Selected images stay on this device. Attach them alongside the
              copied prompt in your image tool.
            </p>
          )}
          <button
            disabled={busy || loading || Boolean(error)}
            className="rounded-full bg-blue-600 px-6 py-3 font-semibold text-white"
          >
            {busy
              ? "Copying…"
              : copiedId === prompt.id
                ? "Copied!"
                : "Copy personalized prompt"}
          </button>
        </>
      )}
    </form>
  );
}
