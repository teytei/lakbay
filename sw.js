// Offline support. Files from this site are fetched from the network first, so a new version shows as soon as
// the phone is online; the last good copy is served when it is not. Map tiles and Supabase are not cached here.
const CACHE = "lakbay-v15";
const SHELL = [
  "./", "index.html", "config.js", "manifest.webmanifest",
  "css/app.css", "js/icons.js", "js/places.js", "js/store.js", "js/app.js",
  "vendor/leaflet.css", "vendor/leaflet.js", "vendor/Sortable.min.js", "vendor/supabase.js",
  "icons/logo.png", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const key = url.origin + url.pathname;
  event.respondWith(
    // "no-cache" asks the server every time, so a new version is not held back by the browser's own copy.
    fetch(request, { cache: "no-cache" }).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(key, copy)); }
      return response;
    }).catch(() => caches.match(key).then(hit => hit || caches.match("index.html")))
  );
});
