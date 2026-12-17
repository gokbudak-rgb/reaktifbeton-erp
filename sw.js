/* ReaktifTakip service worker: uygulama dosyalarını önbelleğe alır, internet yokken son sürümle açılır.
   Veri istekleri (Supabase) önbelleğe alınmaz. */
const C="rt-v1";
const ON=["./","index.html","sb.js","uretim.js","uretim2.js","arayuz.js","hesaplar.js","fatura.js","ekstre.js","purify.min.js","manifest.webmanifest","ikon-192.png"];
self.addEventListener("install",e=>{ e.waitUntil(caches.open(C).then(c=>c.addAll(ON).catch(()=>{}))); self.skipWaiting(); });
self.addEventListener("activate",e=>{ e.waitUntil(caches.keys().then(K=>Promise.all(K.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener("fetch",e=>{
  const r=e.request; if(r.method!=="GET") return;
  const u=new URL(r.url);
  const kendi=u.origin===location.origin, cdn=/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com/.test(u.host);
  if(!kendi && !cdn) return;
  e.respondWith(fetch(r).then(res=>{ if(res && (res.ok||res.type==="opaque")){ const k=res.clone(); caches.open(C).then(c=>c.put(r,k)); } return res; })
    .catch(()=>caches.match(r).then(m=>m||(r.mode==="navigate"?caches.match("index.html"):undefined))));
});
