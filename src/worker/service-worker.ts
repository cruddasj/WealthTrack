declare const APP_VERSION: string;
const worker = self as unknown as ServiceWorkerGlobalScope;
const CACHE_VERSION = APP_VERSION && APP_VERSION.endsWith("-dev")
  ? "dev"
  : APP_VERSION;
const CACHE_NAME = `wealthtrack-cache-${CACHE_VERSION}`;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/styles.css",
  "./assets/fonts/open-sans-latin-wght-normal.woff2",
  "./assets/fonts/roboto-latin-wght-normal.woff2",
  "./assets/fonts/dm-sans-latin-wght-normal.woff2",
  "./assets/fonts/lato-latin-400-normal.woff2",
  "./assets/fonts/lato-latin-700-normal.woff2",
  "./src/js/utilities.js",
  "./src/js/forecast.js",
  "./src/js/app.js",
  "./assets/icons/app-logo.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-256.png",
  "./assets/icons/icon-384.png",
  "./assets/icons/icon-192-maskable.png",
  "./assets/icons/icon-256-maskable.png",
  "./assets/icons/icon-384-maskable.png",
  "./assets/icons/icon-512-maskable.png"
];

worker.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(
      CORE_ASSETS.map(path => new Request(new URL(path, worker.location.href), { cache: "reload" }))
    )).then(() => worker.skipWaiting())
  );
});

worker.addEventListener("message", (event) => {
  const { data } = event || {};
  if (!data || typeof data.type !== "string") {
    return;
  }

  if (data.type === "SKIP_WAITING") {
    worker.skipWaiting();
    return;
  }

  if (data.type === "GET_VERSION") {
    const port = event.ports && event.ports[0] ? event.ports[0] : null;
    const target = port || event.source;
    if (target && typeof target.postMessage === "function") {
      target.postMessage({ type: "VERSION", version: APP_VERSION });
    }
  }
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => worker.clients.claim())
  );
});

worker.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestURL = new URL(event.request.url);

  if (requestURL.origin !== worker.location.origin) {
    return;
  }

  const isHTMLRequest =
    requestURL.pathname === "/" || requestURL.pathname.endsWith(".html");
  const isVersionRequest = /\/assets\/version\.json$/.test(requestURL.pathname);

  // Manual checks must never fall back to an offline copy or cache unique URLs.
  if (isVersionRequest && requestURL.searchParams.has("check")) return;
  if (isVersionRequest) {
    event.respondWith(
      fetch(event.request.clone())
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(event.request, clone))
            );
          }
          return response;
        })
        .catch(() => caches.match(event.request).then(hit => hit ?? Response.error()))
    );
    return;
  }

  const networkFetch = () =>
    fetch(event.request)
      .then((response) => {
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }
        const responseClone = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone))
        );
        return response;
      })
      .catch(() => null);

  if (isHTMLRequest) {
    event.respondWith(
      networkFetch().then((response) => {
        if (response) {
          return response;
        }
        return caches.match(event.request).then((cached) => cached || caches.match("./index.html").then(hit => hit ?? Response.error()));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        event.waitUntil(networkFetch());
        return cachedResponse;
      }

      return networkFetch().then((response) => {
        if (response) {
          return response;
        }
        return caches.match("./index.html").then(hit => hit ?? Response.error());
      });
    })
  );
});
