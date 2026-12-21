// Replaces the offline music downloader in the public Pages build only.
let checked = false;
async function updateExistingWorker() {
  if (checked) return;
  checked = true;
  const service = navigator.serviceWorker;
  if (!service || !globalThis.isSecureContext) return;
  // These two Pages entries and the retirement worker share the same directory.
  const script = new URL("./music-cache-sw.js", document.baseURI);
  const scope = new URL("./", script).href;
  const registration = await service.getRegistration(scope);
  const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
  // No registration for new players, and no changes to a different worker.
  if (registration?.scope === scope && worker?.scriptURL === script.href) await registration.update();
}
customElements.define("offline-music", class extends HTMLElement {
  connectedCallback() {
    this.textContent = "此发行版暂停提供旧背景音乐；战斗音效仍可用。";
    void updateExistingWorker().catch(() => {});
  }
});
