// Minimal service worker so VibeSpace is installable as an Android PWA
// without caching dynamic Supabase API or auth requests.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Network-first passthrough for live social feed & realtime DMs
});
