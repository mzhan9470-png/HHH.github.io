const CACHE='stock-calculator-v2-20261129-1';
const ROOT=new URL('./',self.location.href).href;
const SHELL=['./','./index.html','./styles.css','./app.js','./core.js','./rates.js','./storage.js','./ocr.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('stock-calculator-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(ROOT)||url.search)return;
  // Keep HTML and modules from one shell version together. A new worker activates
  // after all old tabs close. Never cache rates, uploads or recognition results.
  if(event.request.mode==='navigate')event.respondWith(caches.match(new URL('./index.html',ROOT).href).then(hit=>hit||fetch(event.request)));
  else if(SHELL.map(p=>new URL(p,ROOT).href).includes(url.href))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
