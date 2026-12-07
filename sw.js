// アトイクラ Service Worker
// アプリのファイルをキャッシュして、オフラインでも開けるようにする
// ※ファイルを更新したら CACHE_NAME の番号を上げること（例: v2）
const CACHE_NAME = "atoikura-v12";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./manifest.webmanifest",
  "./atoikura_icon.png",
  "./icon-192.png",
  "./icon-512.png"
];

// インストール時：必要なファイルをキャッシュに入れる
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// 有効化時：古いキャッシュを消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// 取得時：全部ネット優先（普通のリロードでも常に最新版が出るように）。
// ネットが無いときだけキャッシュから出す（オフライン対応）
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) =>
          cached || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error())
        )
      )
  );
});
