self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(files.map((path) => new Request(path, { cache: "reload" }))),
      )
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
    (async () => {
      const cache = await caches.open(version);
      if (req.mode === "navigate") {
        // Always try the latest shell. Never send invitation fragments or login codes in a cache lookup.
        try {
          const response = await fetch(key, {
            cache: "no-store",
            signal: AbortSignal.timeout(3200),
          });
          if (response.ok) return response;
        } catch {
          // The precached shell and versioned modules still work offline.
        }
      }
      return (await cache.match(key)) || fetch(req);
    })(),
  );
});
