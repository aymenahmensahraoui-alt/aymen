// Minimal service worker: makes the app installable and shows an offline page.
// Never caches API responses or dashboard data (they contain personal data).
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => e.waitUntil(caches.open("rv-v1").then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
