// SERVICE WORKER (PWA): simpan halaman untuk luar talian, cache gambar/model,
// terima notifikasi push dan buka pautan apabila notifikasi diklik.
/*
 * Lakoh Sport service worker (PWA).
 *
 * - Pages: network first. A page that can't load (no internet) falls back to the
 *   copy saved on an earlier visit, or to /offline.
 * - Built files (/_next/static, hashed names never change): cache first.
 * - Images, 3D models and fonts in /public: served from the cache, refreshed in the background.
 * - Never cached: other sites (the API, Stripe, Google), non-GET requests, the
 *   office, admin, print and payment pages. Prices, stock, orders and payments
 *   always come from the server.
 *
 * Bump VERSION to drop old caches after a change here.
 */
// VERSION: tukar nombor ini bila fail ini berubah; cache lama dengan versi lain akan dibuang semasa 'activate'.
const VERSION = "v4";
const PAGES = `lakoh-pages-${VERSION}`;
const STATIC = `lakoh-static-${VERSION}`;
const ASSETS = `lakoh-assets-${VERSION}`;
const OFFLINE_URL = "/offline";
const START_URL = "/";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/brand/logo-white.png"];
const KEEP = new Set([...PRECACHE, START_URL]);

// NO_CACHE_PAGES: halaman yang TIDAK PERNAH disimpan (Office, admin, cetak, bayaran, API), supaya data sensitif dan bayaran sentiasa terkini.
const NO_CACHE_PAGES = /^\/(office|admin|print|payment|api)(\/|$)/;
// ASSET_PATHS: folder fail statik (gambar, ikon, model 3D, tekstur, cahaya) yang boleh disimpan untuk dibuka lebih pantas.
const ASSET_PATHS = /^\/(images|brand|icons|models|textures|hdri)\//;
// MAX_ASSETS dan MAX_PAGES: had bilangan fail yang disimpan, supaya cache tidak membesar tanpa had di telefon pengguna.
const MAX_ASSETS = 120;
const MAX_PAGES = 40;

/**
 * Save the offline page and the home page (where the app opens), with the
 * styles, scripts and fonts they need, so both work with no internet, even
 * on the very first time the app is opened offline.
 */
// Simpan fail penting semasa service worker dipasang.
/**
 * FUNGSI: precache
 * APA: Semasa service worker dipasang, simpan halaman luar talian, laman utama dan fail yang diperlukan,
 *   supaya aplikasi masih boleh dibuka tanpa internet.
 */
async function precache() {
  const pages = await caches.open(PAGES);
  await pages.addAll(PRECACHE);
  await pages.add(START_URL).catch(() => undefined);
  const files = new Set();
  for (const url of [OFFLINE_URL, START_URL]) {
    const saved = await pages.match(url);
    const html = saved ? await saved.text() : "";
    for (const file of html.match(/\/_next\/static\/[^"'\s)\\]+/g) || []) files.add(file);
  }
  const assets = await caches.open(STATIC);
  await Promise.all([...files].map((file) => assets.add(file).catch(() => undefined)));
}

// ACARA install: service worker baru dipasang -> simpan fail penting (precache), kemudian terus aktif.
self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

// ACARA activate: buang cache versi lama, dan ambil alih semua tab yang terbuka.
self.addEventListener("activate", (event) => {
  const keep = new Set([PAGES, STATIC, ASSETS]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("lakoh-") && !keep.has(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

/** Keep a cache from growing without end: drop the oldest entries. */
// FUNGSI: trim - buang fail tersimpan yang paling lama bila melebihi had (kecuali halaman luar talian, laman utama dan ikon).
async function trim(name, max) {
  const cache = await caches.open(name);
  // The offline page, home page and icons saved on install always stay.
  const keys = (await cache.keys()).filter((request) => !KEEP.has(new URL(request.url).pathname));
  for (let index = 0; index < keys.length - max; index++) await cache.delete(keys[index]);
}

// Halaman: cuba rangkaian dahulu; jika tiada internet, guna salinan tersimpan atau /offline.
/**
 * FUNGSI: pageRequest (strategi "network first" untuk halaman)
 * APA: Cuba ambil halaman dari internet dahulu (supaya sentiasa terkini) dan simpan salinannya.
 *   Tiada internet -> guna salinan tersimpan; tiada salinan -> bawa ke halaman /offline.
 */
async function pageRequest(request, url) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic" && !NO_CACHE_PAGES.test(url.pathname)) {
      cache.put(request, response.clone()).then(() => trim(PAGES, MAX_PAGES));
    }
    return response;
  } catch {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    // Go to the offline page itself (its own address, so the app's router stays in step);
    // it remembers the page that was asked for, to open it again once back online.
    if (url.pathname !== OFFLINE_URL) return Response.redirect(`${OFFLINE_URL}?from=${encodeURIComponent(url.pathname + url.search)}`, 302);
    return (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

/**
 * FUNGSI: cacheFirst (untuk fail build /_next/static)
 * APA: Guna salinan tersimpan jika ada, jika tidak ambil dari internet. Selamat kerana nama fail build mengandungi
 *   hash; fail yang berubah sentiasa mendapat nama baru.
 */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

/**
 * FUNGSI: staleWhileRevalidate (untuk gambar, model 3D dan fon)
 * APA: Pulangkan salinan tersimpan SERTA-MERTA (pantas), dan pada masa yang sama ambil versi baru dari internet
 *   untuk lawatan seterusnya.
 */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS);
  // Any of our caches: the offline page logo and icons are saved on install.
  const cached = await caches.match(request);
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone()).then(() => trim(ASSETS, MAX_ASSETS));
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || fresh;
}

// Pilih strategi cache bagi setiap permintaan.
/**
 * ACARA fetch: setiap permintaan dari laman melalui sini. Hanya GET dari laman kita sendiri yang dikendalikan;
 * API, Stripe, Google dan permintaan tulis (POST dll.) terus ke internet tanpa disimpan.
 *   - Halaman -> pageRequest; fail build -> cacheFirst; gambar/model/fon -> staleWhileRevalidate.
 */
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(pageRequest(request, url));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (ASSET_PATHS.test(url.pathname) || /\.(woff2?|png|jpe?g|webp|svg|glb|hdr)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});


// --- Phone notifications (web push) ------------------------------------------------
// The backend (src/services/web-push.ts) sends { title, body, url, tag }: the same
// message as the bell. Tapping it opens that page in the app.

// Terima notifikasi push dan paparkannya.
// ACARA push: notifikasi dari server (web-push.ts) tiba -> paparkan dengan tajuk, teks dan ikon Lakoh Sport.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    lang: "en-MY",
    data: { url: typeof data.url === "string" ? data.url : "/" },
  };
  if (data.tag) {
    options.tag = data.tag;
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(data.title || "Lakoh Sport", options));
});

// Buka halaman berkaitan apabila notifikasi diklik.
// ACARA notificationclick: pengguna menekan notifikasi -> buka atau fokus tab laman pada pautan notifikasi itu.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target = new URL(event.notification.data?.url || "/", self.location.origin);
  // Only ever open pages of this site.
  if (target.origin !== self.location.origin) target = new URL("/", self.location.origin);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ("navigate" in open) {
          try {
            await open.navigate(target.href);
            return;
          } catch {
            // Not controlled by this worker yet: open a new window below.
          }
        } else {
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })()
  );
});
