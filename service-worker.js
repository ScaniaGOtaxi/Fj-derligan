/* One complete, versioned app shell. Never cache authentication or API replies. */
const CACHE='badminton-netlify-prod-offline-v1';
const FILES=['./index.html','./offline.js','./statistics-delete.js','./round-tips.js','./group-rename.js','./sync-v2.js','./group-players.js','./flag-visibility.js','./player-visibility.js','./player-motion.js','./shuttle-motion.js','./rotation-two-one.js','./results-v1.js','./statistics-ui.js','./daily-pdf.js','./daily-diploma.js','./diploma-template.png','./qr-local.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./bana.jpg','./nat.png',
 './spelare_kvinna_bla_bak.png','./spelare_kvinna_bla_bak_blond.png','./spelare_kvinna_bla_fram.png','./spelare_kvinna_rod_bak.png','./spelare_kvinna_rod_fram.png','./spelare_kvinna_rod_fram_blond.png','./spelare_man_bla_bak.png','./spelare_man_bla_bak_variant2.png','./spelare_man_bla_fram.png','./spelare_man_rod_bak.png','./spelare_man_rod_fram.png','./spelare_man_rod_fram_variant2.png'];
const shell=new URL('./index.html',self.registration.scope).href;
const paths=new Set(FILES.map(file=>new URL(file,self.registration.scope).pathname));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{await cache.addAll(FILES.map(file=>new Request(new URL(file,self.registration.scope),{cache:'reload'})));await self.skipWaiting();}
 catch(error){await caches.delete(CACHE);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('badminton-netlify-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type!=='BADMINTON_OFFLINE_READY')return;
 event.waitUntil((async()=>{const cache=await caches.open(CACHE),entries=await Promise.all(FILES.map(file=>cache.match(new URL(file,self.registration.scope).href)));if(entries.every(Boolean))event.source?.postMessage({type:'BADMINTON_OFFLINE_READY',version:CACHE});})());
});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),scope=new URL(self.registration.scope);
 if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const navigation=event.request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===new URL(shell).pathname);
 if(!navigation&&!paths.has(url.pathname))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),key=navigation?shell:new URL(url.pathname,url.origin).href;
  const cached=await cache.match(key);
  if(cached)return cached;
  return fetch(event.request);
 })());
});
