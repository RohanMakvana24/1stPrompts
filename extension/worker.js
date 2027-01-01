const targets = {
  ChatGPT: "https://chatgpt.com/",
  Gemini: "https://gemini.google.com/app",
};

chrome.runtime.onMessage.addListener((payload, sender, respond) => {
  if (
    !sender.tab ||
    sender.frameId !== 0 ||
    !["http://localhost:3000", "https://1stprompts.com"].includes(
      sender.origin,
    ) ||
    !Object.hasOwn(targets, payload?.target) ||
    typeof payload.text !== "string" ||
    !payload.text.trim() ||
    payload.text.length > 30000 ||
    !Array.isArray(payload.files) ||
    payload.files.length !== 2 ||
    !payload.files.every(
      (file) =>
        typeof file === "string" &&
        file.startsWith("data:image/png;base64,") &&
        file.length < 20000000,
    )
  )
    return;
  prepare(payload).then(respond, () => respond(false));
  return true;
});

async function prepare(payload) {
  const url = targets[payload.target];
  const tab = await chrome.tabs.create({ url });
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const current = await chrome.tabs.get(tab.id);
    if (current.status !== "complete") continue;
    const destination = new URL(current.url);
    if (destination.origin + destination.pathname !== url) return false;
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fillDraft,
      args: [payload, url],
    });
    return frame.result === true;
  }
  return false;
}

// Runs only in the new tab. Never submit, or replace a draft already in progress.
async function fillDraft({ target, text, files }, url) {
  const selector =
    target === "ChatGPT"
      ? "#prompt-textarea"
      : 'rich-textarea [contenteditable="true"], .ql-editor[contenteditable="true"]';
  const transfer = new DataTransfer();
  files.forEach((src, i) => {
    const bytes = Uint8Array.from(atob(src.split(",")[1]), (c) =>
      c.charCodeAt(0),
    );
    transfer.items.add(
      new File([bytes], i ? "poster.png" : "logo.png", { type: "image/png" }),
    );
  });
  for (let i = 0; i < 60; i++) {
    if (location.origin + location.pathname !== url) return false;
    const editor = document.querySelector(selector);
    if (editor?.getClientRects().length && editor.isContentEditable) {
      if (editor.innerText.trim()) return false;
      editor.focus();
      document.execCommand("insertText", false, text);
      if (!editor.innerText.trim()) return false;
      const input = document.querySelector(
        'input[type=file][multiple][accept*="image"], input#upload-files[multiple]',
      );
      if (input && !input.disabled && !input.files.length) {
        input.files = transfer.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        editor.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: transfer,
            bubbles: true,
            cancelable: true,
            composed: true,
          }),
        );
      }
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}
