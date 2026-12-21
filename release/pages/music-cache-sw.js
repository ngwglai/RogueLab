// RogueLab Pages: retire the former optional music cache; do not fetch or serve it.
const scope = self.registration.scope;
const audio = new URL("audio/", scope);
const ownedCaches = ["rogue-music-v1:" + scope, "rogue-playable-v1:" + scope];

function retiredTrack(value) {
  try {
    const url = new URL(value, scope);
    if (url.origin !== audio.origin || !url.pathname.startsWith(audio.pathname)) return;
    if (/^battle-(?:[1-9]|1[0-2])\.mp3$/i.test(decodeURIComponent(url.pathname.slice(audio.pathname.length)))) return url;
  } catch { /* Non-track URL. */ }
}
function retiredCacheEntry(value) {
  const url = retiredTrack(value);
  // Preserve unrecognized keys, even in our own caches.
  return url && (!url.search || (url.searchParams.size === 1 &&
    /^[A-Za-z0-9+/]{43}=$/.test(url.searchParams.get("v") || "")));
}
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  // CacheStorage is shared by origin, not SW scope. Never delete a whole cache.
  for (const name of ownedCaches) {
    try {
      if (!await caches.has(name)) continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) if (retiredCacheEntry(request.url)) await cache.delete(request);
    } catch { /* Preserve the playable app if CacheStorage is unavailable. */ }
  }
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  if (["GET", "HEAD"].includes(event.request.method) && retiredTrack(event.request.url)) {
    event.respondWith(new Response(null, { status: 410, headers: { "Cache-Control": "no-store" } }));
  }
});
