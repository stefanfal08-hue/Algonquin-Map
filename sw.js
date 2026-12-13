// Saves the whole app and the park data on the phone so it works with no signal.
// Bump VERSION whenever any file changes, so phones pick up the new copy.
const VERSION='v11-2026-12-13';
const CACHE='algonquin-'+VERSION;
const FILES=[
 './','index.html','manifest.webmanifest','core.js','app.js',
 'leaflet.js','leaflet.css',
 'archivo-latin-400-normal.woff2','archivo-latin-600-normal.woff2',
 'archivo-latin-800-normal.woff2','archivo-narrow-latin-600-italic.woff2',
 'icon-180.png','icon-192.png','icon-512.png',
 'algonquin.js'
];
self.addEventListener('install',e=>{
 // cache:'reload' skips the browser's short-term copy, so an update never saves old files
 e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('algonquin-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin) return; // online map tiles go straight to the network
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request).catch(()=>caches.match('index.html'))));
});
