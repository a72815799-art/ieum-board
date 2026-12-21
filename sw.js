// 현황판 화면 파일만 이 기기에 넣어 둔다(인터넷이 끊겨도 화면은 열리게).
// 늘 인터넷에서 먼저 받고, 안 될 때만 넣어 둔 것을 쓴다. GitHub 자료(api.github.com)는 넣어 두지 않는다.
const C = "ieum-board-v1";
const SHELL = ["./", "index.html", "gh-shim.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
