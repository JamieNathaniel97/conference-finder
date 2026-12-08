// Keeps the app working offline. Bump CACHE when releasing a new version of the app files.
const CACHE = "conf-finder-v1";
const SHELL = ["./", "index.html", "styles.css", "app.js", "data/conferences.json",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Conference data: network first so new listings show up straight away; cache when offline.
  if (url.pathname.endsWith("/data/conferences.json")) {
    event.respondWith(fetch(req).then(res => {
      if (res.ok) caches.open(CACHE).then(c => c.put("data/conferences.json", res.clone()));
      return res;
    }).catch(() => caches.match("data/conferences.json")));
    return;
  }

  // App files: serve from cache instantly, refresh in the background.
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { event.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    if (req.mode === "navigate") return cache.match("index.html");
    return new Response("", { status: 504, statusText: "Offline" });
  }));
});
