// Deja la app disponible sin conexión. Primero la red, sin la caché del navegador, para tener siempre la última versión; si no responde, lo guardado.
const V='v3',BASE=['./','index.html','app.css','app.js','animaciones.js','almacen.js','fondos.json','manifest.webmanifest','iconos/icono.svg','iconos/icono-192.png','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(BASE.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x.startsWith('v')).map(x=>caches.delete(x)))).then(()=>clients.claim())));
const guarda=async(q,r)=>{if(r.ok)await(await caches.open(V)).put(q,r.clone());return r};
const propio=async q=>{const g=await caches.match(q,{ignoreSearch:true});const red=fetch(q,{cache:'no-cache'}).then(r=>guarda(q,r));if(!g)return red;red.catch(()=>{});
  return Promise.race([red.catch(()=>g),new Promise(ok=>setTimeout(()=>ok(g),2500))])};
const fijo=async q=>await caches.match(q)||guarda(q,await fetch(q));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  if(u.origin===location.origin)e.respondWith(u.pathname.includes('/vendor/')?fijo(e.request):propio(e.request));
  else if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))e.respondWith(fijo(e.request))});
