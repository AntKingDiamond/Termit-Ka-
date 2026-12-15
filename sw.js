const C='termit-kacisi-v4.9.14-online';
const FILES=['./','index.html','net.js','manifest.webmanifest','icon-192.png','icon-512.png','cover.png'];
const OPTIONAL=['muzik.mp3'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES).then(()=>Promise.all(OPTIONAL.map(f=>c.add(f).catch(()=>{}))))));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  const fresh=e.request.mode==='navigate'||/\.(html|js|webmanifest)$/.test(u.pathname)&&u.origin===location.origin;
  if(fresh){e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request)));return;}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
