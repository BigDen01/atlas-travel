self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(files))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks
            .filter((k) => k.startsWith("atlas-trip-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== "GET" || !url.href.startsWith(self.registration.scope))
    return;
  const key =
    req.mode === "navigate"
      ? new URL("index.html", self.registration.scope).href
      : req.url;
  e.respondWith(
    caches.open(version).then(async (c) => (await c.match(key)) || fetch(req)),
  );
});
