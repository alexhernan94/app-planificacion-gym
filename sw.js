const CACHE_NAME = "fuerza-8s-v3.4.0";

const APP_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-maskable.svg",
  "./js/app.js",
  "./js/utils.js",
  "./js/metrics.js",
  "./js/defaultPlan.js",
  "./js/state.js",
  "./js/api.js",
  "./js/views/entreno.js",
  "./js/views/progreso.js",
  "./js/views/discos.js",
  "./js/views/sync.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  // Activación inmediata para que clientes en versiones anteriores no queden atascados en caché
  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nunca cachear llamadas externas de API (Apps Script, etc.)
  if (url.origin !== self.location.origin) return;

  // Network-First con respaldo offline: con cobertura siempre entrega la última versión;
  // sin cobertura en el gimnasio devuelve la copia cacheada al instante.
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          const cacheKey = req.mode === "navigate" ? "./index.html" : req;
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req.mode === "navigate" ? "./index.html" : req)
      )
  );
});
