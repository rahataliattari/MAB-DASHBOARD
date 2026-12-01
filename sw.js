/* Security: cache only same-origin, query-free GET assets. */
const C='analytics-v4';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k!==C).map(k=>caches.delete(k)));
  await clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);

  // Cross-origin requests and every query-string request bypass Cache Storage.
  // no-store also asks the browser's HTTP cache not to reuse a stored response.
  if(u.origin!==self.location.origin || u.search) {
    e.respondWith(fetch(new Request(r,{cache:'no-store'})));
    return;
  }

  e.respondWith(fetch(r).then(response=>{
    if(response.ok && response.type==='basic') {
      const copy=response.clone();
      caches.open(C).then(cache=>cache.put(r,copy)).catch(()=>{});
    }
    return response;
  }).catch(()=>caches.match(r)));
});
