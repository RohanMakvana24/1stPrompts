import { png } from "@/components/ChatImageCopy";
import { mediaUrl } from "./media";

export type ChatTarget = "ChatGPT" | "Gemini";

async function dataUrl(url: string) {
  const blob = await png(url);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Could not prepare the attachment."));
    reader.readAsDataURL(blob);
  });
}

export async function openChat(
  target: ChatTarget,
  poster: string,
  logo: number,
  issue: () => Promise<string>,
) {
  const files = await Promise.all([
    dataUrl(mediaUrl(logo, "download")),
    dataUrl(poster),
  ]);
  const text =
    "Attachment 1 is the replacement logo (logo.png). Attachment 2 is the original poster (poster.png).\n\n" +
    (await issue());
  const id = crypto.randomUUID();
  return new Promise<boolean>((resolve) => {
    function finish(ok: boolean) {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      resolve(ok);
    }
    function receive(event: MessageEvent) {
      if (
        event.source === window &&
        event.origin === location.origin &&
        event.data?.type === "1stprompt:result" &&
        event.data.id === id
      )
        finish(event.data.result === true);
    }
    const timer = setTimeout(() => finish(false), 40000);
    window.addEventListener("message", receive);
    window.postMessage(
      { type: "1stprompt:open", id, payload: { target, text, files } },
      location.origin,
    );
  });
}
