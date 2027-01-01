if (
  ["http://localhost:3000", "https://1stprompts.com"].includes(location.origin)
) {
  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const { type, id, payload } = event.data || {};
    if (type !== "1stprompt:open" || typeof id !== "string") return;
    let result = false;
    try {
      result = await chrome.runtime.sendMessage(payload);
    } catch {
      // An updated or disabled extension needs a page refresh.
    }
    window.postMessage(
      { type: "1stprompt:result", id, result },
      location.origin,
    );
  });
  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.dataset.firstPrompt = "1";
  });
}
