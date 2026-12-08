// Keeps the app working offline. Bump CACHE when releasing a new version of the app files.
const CACHE = "conf-finder-v14";
const SHELL = ["./", "index.html", "styles.css", "app.js", "data/conferences.json",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", event => {
  // cache: "reload" skips the browser's HTTP cache, so old and new files never get mixed.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Network first (checking with the server so files are always the latest),
// falling back to the saved copy when offline.
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: "no-cache" });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
      return new Response("", { status: 504, statusText: "Offline" });
    }
  })());
});
