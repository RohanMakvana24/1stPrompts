"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useApp } from "./AppProvider";
import { openChat, type ChatTarget } from "@/lib/openChat";
import { posterSheet } from "./ChatImageCopy";
import type { Inputs } from "./OfferDrafts";

type Preview = { text: string; missing: string[] };
type Issued = { text: string; expires_at: string | null };
function isExpired(expiry: string) {
  return Date.parse(expiry) <= Date.now();
}
export function PersonalizedCopy({
  id,
  version,
  inputs,
  disabled,
  posterUrl,
}: {
  id: string;
  version: number;
  inputs: Inputs;
  disabled: boolean;
  posterUrl?: string;
}) {
  const { refreshUserActivity, setPricingModalOpen } = useApp();
  const poster = !!posterUrl;
  const [imageCopied, setImageCopied] = useState(false);
  const body = JSON.stringify({ version, ...inputs });
  const [preview, setPreview] = useState<{
    body: string;
    data?: Preview;
    error?: string;
  }>();
  const [result, setResult] = useState<{
    body: string;
    data: Issued;
    shared: boolean;
    manual: boolean;
  }>();
  const [consent, setConsent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState("");
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const lock = useRef(false);
  const share =
    poster || (consent === body && Object.keys(inputs.media).length > 0);
  const current = preview?.body === body ? preview : undefined;
  const issued =
    result?.body === body && result.shared === share ? result : undefined;
  const expiry = issued?.data.expires_at;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api.post<Preview>(
          "personalizations/" + id + "/preview",
          JSON.parse(body),
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) setPreview({ body, data });
      } catch (e) {
        if (!controller.signal.aborted)
          setPreview({
            body,
            error: e instanceof Error ? e.message : "Preview unavailable.",
          });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body, id]);
  useEffect(() => {
    if (!expiry) return;
    const timer = setTimeout(
      () => setExpired(expiry),
      Math.max(0, Date.parse(expiry) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiry]);
  const [chatStatus, setChatStatus] = useState("");
  const [destination, setDestination] = useState<ChatTarget>();
  const urls = {
    ChatGPT: "https://chatgpt.com/",
    Gemini: "https://gemini.google.com/app",
  };
  async function copy(asImage = false, target?: ChatTarget) {
    if (
      lock.current ||
      !current?.data ||
      current.data.missing.length ||
      disabled
    )
      return;
    lock.current = true;
    setBusy(true);
    setImageCopied(false);
    setChatStatus("");
    setDestination(undefined);
    setError("");
    try {
      if (attempt.current?.body !== body)
        attempt.current = { body, key: crypto.randomUUID() };
      if ((asImage || target) && posterUrl) {
        const key = attempt.current.key;
        const issue = async () => {
          const data = await api.post<Issued>("catalog/copies/" + id, {
            ...JSON.parse(body),
            request_key: key,
            share_links: false,
            consent: false,
          });
          void refreshUserActivity();
          return data.text;
        };
        if (target && document.documentElement.dataset.firstPrompt === "1") {
          setResult(undefined);
          setChatStatus("Preparing " + target + "…");
          const opened = await openChat(
            target,
            posterUrl,
            inputs.media.brand_logo,
            issue,
          );
          setChatStatus(
            opened
              ? "Check the prompt and both attachments in " +
                  target +
                  " before sending. If either is missing, copy it below."
              : "Could not prepare the chat. Check your sign-in or use the manual options below.",
          );
          return;
        }
        setResult(undefined);
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined")
          throw new Error(
            "Image copying is unavailable. Attach the two images separately.",
          );
        const image = posterSheet(posterUrl, inputs.media.brand_logo).then(
          async (blob) => {
            await issue();
            return blob;
          },
        );
        const write = navigator.clipboard.write([
          new ClipboardItem({ "image/png": image }),
        ]);
        await Promise.all([image, write]);
        if (target) {
          setDestination(target);
          window.open(urls[target], "_blank", "noopener,noreferrer");
        } else {
          setImageCopied(true);
        }
        return;
      }
      let data = issued?.data;
      if (
        (poster && !issued?.manual) ||
        !data ||
        (data.expires_at && isExpired(data.expires_at))
      ) {
        data = await api.post<Issued>("catalog/copies/" + id, {
          ...JSON.parse(body),
          request_key: attempt.current.key,
          share_links: share,
          consent: share,
        });
        void refreshUserActivity();
      }
      let manual = false;
      try {
        await navigator.clipboard.writeText(data.text);
      } catch {
        manual = true;
      }
      setResult({ body, data, manual, shared: share });
    } catch (e) {
      setChatStatus("");
      if (e instanceof ApiError && e.status === 429)
        setPricingModalOpen(true, true);
      setError(
        e instanceof Error ? e.message : "Unable to copy. Please retry.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const stale = !!expiry && expiry === expired;
  return (
    <section className="space-y-3 text-sm">
      {poster ? (
        <>
          <p className="font-semibold">Open a new chat</p>
          <p>
            We’ll copy your poster, logo and instructions as one image and open
            your chat. Paste the image, then send “Apply the edit shown.” If you
            have the extension, review the prepared draft instead.
          </p>
          <div className="flex flex-wrap gap-2">
            {(["ChatGPT", "Gemini"] as const).map((target) => (
              <button
                key={target}
                type="button"
                disabled={
                  busy ||
                  disabled ||
                  !current?.data ||
                  !!current.data.missing.length
                }
                className="min-h-12 grow rounded-full bg-blue-600 px-4 font-semibold text-white disabled:opacity-50"
                onClick={() => copy(false, target)}
              >
                Open in {target}
              </button>
            ))}
          </div>
          {destination && (
            <p role="status">
              Image copied.{" "}
              <a
                className="font-semibold text-blue-700 underline"
                href={urls[destination]}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open {destination}
              </a>{" "}
              if the tab was blocked, then paste and send.
            </p>
          )}
          <details>
            <summary className="cursor-pointer">
              Optional Chrome extension for automatic attachments
            </summary>
            <div role="status" className="rounded-xl bg-white p-3">
              <a
                className="font-semibold text-blue-700 underline"
                href="/1stprompt-extension.zip"
                download
              >
                Download 1stPrompt for Chrome
              </a>
              <p>
                Extract the ZIP. Open chrome://extensions, turn on Developer
                mode and choose Load unpacked. Select the extracted folder, then
                refresh this page.
              </p>
            </div>
          </details>
          {chatStatus && <p role="status">{chatStatus}</p>}
          <p className="font-semibold">Copy without opening a chat</p>
          <p>
            Copy the poster, logo and edit instructions as one image. Paste it
            into ChatGPT and send “Apply the edit shown.”
          </p>
          <button
            type="button"
            disabled={
              busy ||
              disabled ||
              !current?.data ||
              !!current.data.missing.length
            }
            className="min-h-12 w-full rounded-full border border-blue-300 px-4 font-semibold text-blue-700 disabled:opacity-50"
            onClick={() => copy(true)}
          >
            {busy ? "Preparing…" : "Copy for ChatGPT"}
          </button>
          {imageCopied && (
            <p role="status" className="font-semibold text-green-800">
              Image copied. Paste into ChatGPT now.
            </p>
          )}
          <p className="text-xs">
            Optional link sharing gives anyone with the links access to both
            images for 15 minutes.
          </p>
          {current?.error && <p role="alert">{current.error}</p>}
        </>
      ) : (
        <>
          <h3 className="font-bold">Live prompt preview</h3>
          <div
            className="whitespace-pre-wrap break-words rounded-xl bg-white p-4 leading-6"
            aria-busy={!current}
          >
            {current?.error ?? current?.data?.text ?? "Updating preview…"}
          </div>
          {!!current?.data?.missing.length && (
            <p className="text-amber-800">
              Complete before copying — {current.data.missing.join(", ")}
            </p>
          )}
          {Object.keys(inputs.media).length > 0 && (
            <>
              <p>
                Download and attach the numbered images in your image tool, or
                include temporary links.
              </p>
              <label className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
                <input
                  className="mt-1"
                  type="checkbox"
                  disabled={busy}
                  checked={share}
                  onChange={(e) => setConsent(e.target.checked ? body : "")}
                />
                <span>
                  Include private image links. Anyone with a link can access
                  that image for 15 minutes. Only use this with tools you trust.
                </span>
              </label>
            </>
          )}
        </>
      )}
      <button
        type="button"
        disabled={
          busy || disabled || !current?.data || !!current.data.missing.length
        }
        className={
          poster
            ? "font-semibold text-blue-700 underline disabled:opacity-50"
            : "min-h-12 w-full rounded-full bg-blue-600 px-4 font-semibold text-white disabled:opacity-50"
        }
        onClick={() => copy()}
      >
        {busy
          ? "Preparing…"
          : stale
            ? "Refresh links and copy"
            : issued
              ? "Copy again"
              : poster
                ? "Copy prompt with links"
                : "Copy personalized prompt"}
      </button>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {issued && (
        <div role="status" className="space-y-2">
          {expiry && (
            <p>
              {stale
                ? "Links expired. Refresh without using another copy."
                : "Links expire at " +
                  new Date(expiry).toLocaleTimeString() +
                  "."}
            </p>
          )}
          {!stale &&
            (issued.manual ? (
              <>
                <p>
                  Clipboard unavailable. Select and copy this text manually.
                </p>
                <textarea
                  className="w-full rounded-lg border p-3"
                  aria-label="Manual copy"
                  readOnly
                  rows={7}
                  onFocus={(e) => e.target.select()}
                  value={issued.data.text}
                />
              </>
            ) : (
              <p className="font-semibold text-green-800">
                Copied to clipboard.
              </p>
            ))}
        </div>
      )}
    </section>
  );
}
