/* خدمة العمل دون اتصال: تخزن هيكل التطبيق ومحتواه ليعمل بعد أول زيارة. */
const VERSION = "athar-v1";
const SHELL = [
  "./",
  "index.html",
  "css/styles.css",
  "js/app.js",
  "data/content.json",
  "manifest.webmanifest",
  "icons/favicon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2",
  "fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2",
  "fonts/ibm-plex-sans-arabic-latin-400-normal.woff2",
  "fonts/ibm-plex-sans-arabic-latin-600-normal.woff2",
  "fonts/amiri-quran-arabic-400-normal.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // المحتوى: الشبكة أولاً ليصل التحديث، ثم النسخة المخزنة عند انقطاع الاتصال.
  if (req.url.includes("/data/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // بقية الملفات: النسخة المخزنة أولاً، مع رجوع إلى الصفحة الرئيسية عند التنقل.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).catch(() =>
          req.mode === "navigate" ? caches.match("index.html") : Response.error()
        )
    )
  );
});
