const CACHE_NAME = "loopsticker-shell-v3";
const SHELL = ["./", "./manifest.webmanifest", "./app.js", "./media.js", "./engine.js", "./mp4.js", "./config.js", "./vendor/ffmpeg/index.js", "./vendor/ffmpeg/classes.js", "./vendor/ffmpeg/const.js", "./vendor/ffmpeg/utils.js", "./vendor/ffmpeg/errors.js", "./vendor/ffmpeg/worker.js", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("loopsticker-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !/^https?:$/.test(new URL(request.url).protocol) || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).then((response) => {
    if (response.ok && (request.mode === "navigate" || SHELL.some((path) => new URL(request.url).pathname === new URL(path, self.registration.scope).pathname))) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
    }
    return response;
  }).catch(async () => (await caches.match(request)) || (await caches.match("./"))));
});
