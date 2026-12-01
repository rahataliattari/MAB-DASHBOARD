/* Security: do not cache authentication or cross-origin API requests. */
const C='analytics-v3';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k!==C).map(k=>caches.delete(k)));
  await clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  const u=new URL(r.url);
  if(r.method!=='GET')return;
  // Never cache Apps Script/API traffic or requests carrying login parameters.
  if(u.origin!==self.location.origin ||
     /(?:^|[?&])(?:n|p|a|d|t)=/i.test(u.search)) {
    e.respondWith(fetch(r));
    return;
  }
  e.respondWith(fetch(r).then(response=>{
    if(response.ok && response.type==='basic'){
      const copy=response.clone();
      caches.open(C).then(cache=>cache.put(r,copy)).catch(()=>{});
    }
    return response;
  }).catch(()=>caches.match(r)));
});
