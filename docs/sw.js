const version="atlas-trip-7a3c26ef218a",files=["./atlas.svg","./Figtree-OFL.txt","./icon-192.png","./icon-512.png","./index.html","./Lora-OFL.txt","./manifest.webmanifest","./assets/figtree-latin-400-normal-BD4aNku5.woff","./assets/figtree-latin-400-normal-g7Dtegnw.woff2","./assets/figtree-latin-500-normal-BWnGEVsr.woff2","./assets/figtree-latin-500-normal-B_yy1phn.woff","./assets/figtree-latin-600-normal-BM_oTo4n.woff","./assets/figtree-latin-600-normal-Cv_xCTDl.woff2","./assets/figtree-latin-700-normal-BCCt2T1q.woff","./assets/figtree-latin-700-normal-th6qEP7c.woff2","./assets/index-Bmu58A0K.js","./assets/index-D4gdd27G.css","./assets/itinerary-Mm6aDJrc.js","./assets/lora-latin-500-normal-Dbc_1yrl.woff","./assets/lora-latin-500-normal-Dh16O2IA.woff2","./assets/lora-latin-600-normal-B-3RcLOQ.woff2","./assets/lora-latin-600-normal-Dc3EneHn.woff","./assets/rail.worker-BzF2JYHL.js","./data/airports.json","./data/cities.json","./data/land.json","./data/rail.json","./data/rivers.json"];self.addEventListener("install", (e) =>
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
