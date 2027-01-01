"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Trash2,
  Upload,
  Images,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import SessionLoader from "@/components/SessionLoader";
import { api } from "@/lib/api";
import {
  loadLibrary,
  mediaUrl,
  uploadMedia,
  type MediaItem,
  type Brand,
} from "@/lib/media";

const input =
  "mt-1 block w-full rounded-lg border border-zinc-200 bg-white p-2.5 font-normal";
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm font-semibold hover:bg-zinc-50 disabled:opacity-30";
export default function MediaPage() {
  const { account, authLoading } = useApp();
  if (authLoading) return <SessionLoader />;
  if (!account?.email_verified)
    return (
      <div className="p-10 text-center">
        <Link
          className="text-blue-700 underline"
          href={account ? "/profile" : "/login"}
        >
          {account ? "Verify your email" : "Sign in"} to use My Media
        </Link>
      </div>
    );
  return <LibraryPage key={account.id} business={account.business_name} />;
}

function LibraryPage({ business }: { business: string | null }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [brand, setBrand] = useState<Brand>({
    name: business,
    cta: "",
    primary_color: "#0038ff",
    secondary_color: "#09090b",
    logo_id: null,
  });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    loadLibrary()
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        if (data.brand) setBrand(data.brand);
        setReady(true);
      })
      .catch(() => {
        if (active) setError("Could not load your library. Refresh to retry.");
      });
    return () => {
      active = false;
    };
  }, []);
  async function run(message: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(message);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  function move(index: number, offset: number) {
    const next = [...items];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    run("Updating order…", async () => {
      await api.put("media/order", { ids: next.map((item) => item.id) });
      setItems(next);
    });
  }
  function remove(item: MediaItem) {
    if (
      !window.confirm(
        "Delete " +
          item.name +
          " permanently? This also clears it as a default logo.",
      )
    )
      return;
    run("Deleting…", async () => {
      await api.delete("media/" + item.id);
      setItems(items.filter((i) => i.id !== item.id));
      if (brand.logo_id === item.id) setBrand({ ...brand, logo_id: null });
    });
  }
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <h1 className="text-3xl font-bold tracking-tight">My Media</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Private to your account. Reuse your logo and photos when you customize
        an offer.
      </p>
      <div role="status" className="my-3 min-h-6 text-sm text-blue-700">
        {busy || notice || (!ready && !error ? "Loading library…" : "")}
      </div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {ready && (
        <fieldset
          disabled={!!busy}
          className="grid min-w-0 items-start gap-6 lg:grid-cols-[1fr_320px]"
        >
          <section className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-lg font-bold">
                Library{" "}
                <span className="text-sm font-normal text-zinc-500">
                  {items.length}/50
                </span>
              </h2>
              {(["logo", "photo"] as const).map((role) => (
                <label
                  key={role}
                  className={button + " cursor-pointer focus-within:ring-2"}
                >
                  <Upload size={16} />
                  Upload {role}
                  <input
                    className="sr-only"
                    type="file"
                    disabled={items.length >= 50}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file)
                        run("Uploading " + role + "…", async () => {
                          const item = await uploadMedia(file, role);
                          setItems([...items, item]);
                          setNotice("Added " + item.name);
                        });
                    }}
                  />
                </label>
              ))}
            </div>
            <p className="my-4 text-xs text-zinc-500">
              PNG, JPEG or WebP · Up to 2 MB and 4096 × 4096 pixels · Saved as
              WebP
            </p>
            {!items.length && (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-16 text-center text-sm text-zinc-600">
                <Images className="mx-auto mb-3" />
                Upload a logo or photo to get started.
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item, index) => (
                <article
                  key={item.id}
                  className="min-w-0 rounded-2xl border border-zinc-200 p-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaUrl(item.id)}
                    alt={item.name}
                    className="aspect-[4/3] w-full rounded-lg bg-zinc-100 object-contain"
                  />
                  <p className="mt-3 text-xs font-semibold capitalize text-blue-700">
                    {brand.logo_id === item.id ? "Default logo" : item.role}
                  </p>
                  <p className="my-1 truncate text-sm" title={item.name}>
                    {item.name}
                  </p>
                  <div className="flex justify-between [&>*]:grid [&>*]:size-10 [&>*]:place-items-center [&>*]:rounded-lg [&>*:hover]:bg-zinc-100 [&>button:disabled]:opacity-25">
                    <button
                      aria-label={"Move earlier " + item.name}
                      disabled={!index}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <button
                      aria-label={"Move later " + item.name}
                      disabled={index === items.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowRight size={18} />
                    </button>
                    <a
                      aria-label={"Download " + item.name}
                      href={mediaUrl(item.id, "download")}
                    >
                      <Download size={18} />
                    </a>
                    <button
                      className="text-red-600"
                      aria-label={"Delete " + item.name}
                      onClick={() => remove(item)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <form
            className="min-w-0 space-y-4 rounded-2xl border border-zinc-200 p-5 text-sm font-semibold [&>label]:block"
            onChange={() => setNotice("")}
            onSubmit={(e) => {
              e.preventDefault();
              run("Saving…", async () => {
                await api.put("brand", brand);
                setNotice("Brand profile saved.");
              });
            }}
          >
            <h2 className="text-lg font-bold">Brand profile</h2>
            <label>
              Brand name
              <input
                className={input}
                maxLength={100}
                value={brand.name ?? ""}
                onChange={(e) => setBrand({ ...brand, name: e.target.value })}
              />
            </label>
            <label>
              Default logo
              <select
                className={input}
                value={brand.logo_id ?? ""}
                onChange={(e) =>
                  setBrand({
                    ...brand,
                    logo_id: Number(e.target.value) || null,
                  })
                }
              >
                <option value="">No default logo</option>
                {items
                  .filter((i) => i.role === "logo")
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="flex gap-3">
              {(["primary_color", "secondary_color"] as const).map((key) => (
                <label className="flex-1" key={key}>
                  {key === "primary_color" ? "Primary" : "Secondary"}
                  <input
                    className="mt-1 block h-10 w-full cursor-pointer"
                    type="color"
                    value={brand[key]}
                    onChange={(e) =>
                      setBrand({ ...brand, [key]: e.target.value })
                    }
                  />
                  <span className="text-xs font-normal">{brand[key]}</span>
                </label>
              ))}
            </div>
            <label>
              Call to action
              <input
                className={input}
                placeholder="Order now"
                maxLength={200}
                value={brand.cta ?? ""}
                onChange={(e) => setBrand({ ...brand, cta: e.target.value })}
              />
            </label>
            <button className="w-full rounded-lg bg-[#0038ff] py-3 text-white hover:bg-blue-700">
              Save brand profile
            </button>
          </form>
        </fieldset>
      )}
    </main>
  );
}
