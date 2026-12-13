// PROPUESTA — Service worker para Ergonomía Multimétodo (NO está activo).
// Para activarlo: copiar este archivo a app/sw.js y registrar en app/index.html:
//   if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
// Revisar docs/AUDITORIA-2026-12-13.md (sección PWA) antes de hacerlo.
//
// Estrategia:
// - Código de la app (HTML/JS): "red primero"; si no hay conexión, usa la copia guardada.
//   Así una versión nueva desplegada en Vercel se ve en la siguiente carga.
// - MediaPipe (WASM y modelo, ~25 MB, versionados en la ruta): "caché primero",
//   se descargan una sola vez y quedan disponibles sin conexión.
// - /api/gemini nunca se guarda en caché: el análisis con IA requiere conexión.

const VERSION = 'ergo-v1';
const CACHE_APP = `${VERSION}-app`;
const CACHE_PESADOS = `${VERSION}-mediapipe`;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_APP).then(cache => cache.addAll(['./', './index.html', './manifest.webmanifest'])));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(c => !c.startsWith(VERSION)).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  const esPesado = url.pathname.includes('/vendor/') || url.pathname.includes('/models/');
  if (esPesado) {
    event.respondWith(
      caches.open(CACHE_PESADOS).then(async cache => {
        const guardado = await cache.match(request);
        if (guardado) return guardado;
        const respuesta = await fetch(request);
        if (respuesta.ok) cache.put(request, respuesta.clone());
        return respuesta;
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then(respuesta => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE_APP).then(cache => cache.put(request, copia));
        }
        return respuesta;
      })
      .catch(() => caches.match(request))
  );
});
