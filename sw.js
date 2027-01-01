// เปิดแอปได้แม้ไม่มีเน็ต: ลองโหลดของใหม่ก่อน ถ้าช้าหรือไม่มีเน็ตใช้ของที่เก็บไว้
const C = "life-rank-shell";
const FILES = ["./", "theme.css", "app.css", "config.js", "manifest.webmanifest", "js/ui.js", "js/store.js", "js/rules.js", "js/areas.js", "js/art.js", "js/steady.js", "js/stats.js", "js/calendar.js", "js/textimport.js", "js/mira.js", "icons/icon-192.png",
  ...["iron", "bronze", "silver", "gold", "platinum", "diamond", "ascendant", "immortal", "radiant"].map(r => `ranks/3d-${r}.webp`),
  ...["ibm-plex-sans-thai-thai-400", "ibm-plex-sans-thai-latin-400", "ibm-plex-sans-thai-thai-600", "ibm-plex-sans-thai-latin-600", "cormorant-garamond-latin-600"].map(f => `fonts/${f}-normal.woff2`)];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // ข้อมูลส่วนตัวไม่ผ่านแคชนี้
  e.respondWith((async () => {
    const c = await caches.open(C), old = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === "navigate" ? await c.match("./") : undefined);
    const net = fetch(e.request).then(r => { if (r.ok && !u.search) c.put(e.request, r.clone()); return r; });
    if (!old) return net;
    e.waitUntil(net.catch(() => {}));
    return Promise.race([net.catch(() => old), new Promise(r => setTimeout(r, 2500, old))]);
  })());
});
