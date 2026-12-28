// Permite instalar o app e usá-lo sem internet. Ao trocar os modelos 3D ou o rastreador, mude o número da versão;
// nos modelos, mude também o ?v= (aqui e em src/main.js), para quem já tem o app não misturar versões.
const CACHE = 'raiox-2', BIG = ['models/anatomia.json?v=2', 'models/anatomia.bin?v=2', 'mediapipe/face_landmarker.task', 'mediapipe/hand_landmarker.task', 'mediapipe/pose_landmarker_lite.task', 'mediapipe/wasm/vision_wasm_module_internal.js', 'mediapipe/wasm/vision_wasm_module_internal.wasm'];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('raiox-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
// depois que o app abre, guarda tudo o que ele usa
self.addEventListener('message', e => { if (e.data?.keep) e.waitUntil((async () => { const c = await caches.open(CACHE); for (const u of [...BIG, ...e.data.keep]) { const r = new URL(u, self.registration.scope).href; if (r.startsWith(self.registration.scope) && !await c.match(r)) await c.add(r).catch(() => {}); } e.source?.postMessage({ kept: true }); })()); });
self.addEventListener('fetch', e => {
  const u = e.request.url, scope = self.registration.scope; if (e.request.method !== 'GET' || !u.startsWith(scope)) return;
  const big = BIG.some(b => u === scope + b);
  e.respondWith((async () => {
    const c = await caches.open(CACHE), old = await c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }); if (big && old) return old;
    try { const r = await (e.request.mode === 'navigate' ? fetch(u, { cache: 'no-cache' }) : fetch(e.request)); if (r.status === 200) e.waitUntil(c.put(e.request, r.clone())); return r; } catch (err) { if (old) return old; throw err; }
  })());
});
