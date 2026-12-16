/* CroquiFluvial PRO — cache offline reforçado para GitHub Pages.
   Escopo: diretório onde este arquivo está publicado (/croquifluvial/). */
const CACHE_VERSION = 'croquifluvial-offline-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './croqui-icon-512.png'];
const EXTERNAL_STATIC = [
  'https://cdn.tailwindcss.com/',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap',
  'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'
];
const STATIC_HOSTS = new Set(['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(SHELL.map(path => new Request(path, {cache: 'reload'})));
    await Promise.allSettled(EXTERNAL_STATIC.map(async url => {
      const request = new Request(url, {mode: 'cors', credentials: 'omit', cache: 'reload'});
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque')) await cache.put(request, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('croquifluvial-') && key !== CACHE_VERSION).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isAllowedExternalStatic(url, request) {
  if (request.method !== 'GET' || url.protocol !== 'https:') return false;
  if (STATIC_HOSTS.has(url.hostname)) return true;
  return url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/11.6.1/');
}

async function cacheFirstWithRefresh(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request, {ignoreVary: true});
  if (cached) {
    fetch(request).then(response => {
      if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
    }).catch(() => {});
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) await cache.put(request, response.clone());
    return response;
  } catch (_) {
    return new Response('', {status: 504, statusText: 'Recurso ainda não guardado para uso offline'});
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith((async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const response = await fetch(request);
          if (response && response.ok) await cache.put('./index.html', response.clone());
          return response;
        } catch (_) {
          return (await cache.match(request)) || (await cache.match('./index.html')) ||
            new Response('Abra o CroquiFluvial uma vez com internet para preparar o acesso offline.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
        }
      })());
      return;
    }
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      if (cached) {
        fetch(request).then(response => { if (response && response.ok) cache.put(request, response.clone()); }).catch(() => {});
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) { return new Response('', {status: 504, statusText: 'Offline'}); }
    })());
    return;
  }
  if (isAllowedExternalStatic(url, request)) event.respondWith(cacheFirstWithRefresh(request));
});
