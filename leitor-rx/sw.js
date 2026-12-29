/* Uso sem internet. Mude a VERSAO sempre que trocar o modelo ou a pasta vendor. */
const VERSAO = 'rx-1';
const BASE = ['./', 'estilo.css', 'app.js', 'hipoteses.js', 'worker.js', 'icone.svg', 'manifest.webmanifest'];
const PESADOS = ['modelo/torax.onnx', 'vendor/ort.wasm.min.js', 'vendor/ort-wasm-simd-threaded.mjs', 'vendor/ort-wasm-simd-threaded.wasm'];
self.addEventListener('message', e => {
  if (e.data !== 'guardar') return;
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(PESADOS.map(async u => { if (!await c.match(u)) await c.add(u); }))).catch(() => {}));
});
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('rx-') && k !== VERSAO) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const pesado = /\/(modelo|vendor)\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(VERSAO);
    if (pesado) { const h = await c.match(e.request); if (h) return h; }
    try {
      const r = await fetch(e.request);
      if (r.status === 200) e.waitUntil(c.put(e.request, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      const h = await c.match(e.request, { ignoreSearch: true });
      if (h) return h;
      throw err;
    }
  })());
});
