// bd3-move-lab-5.15 (bd3-v2 logic): precache the latest build (index) once.
// Each older named version (5.3, 5.4, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11) is precached from its own versioned file.
// Older SW used cache.addAll on index.html + Brown_Dust_3_Move_Lab_5.3.html
// (the same file twice). addAll is all-or-nothing, so a failed install left
// the game online-only on iPhone Safari.
const CACHE_NAME = 'bd3-move-lab-5.15';

const PRECACHE_SMALL = [
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

const INDEX_ALIASES = [
  './',
  './index.html',
  './Brown_Dust_3_Move_Lab_5.12.html'
];

// Older named versions: precached from their own files (offline shows the real older build).
const OLD_VERSION_FILES = [
  './Brown_Dust_3_Move_Lab_5.11.html',
  './Brown_Dust_3_Move_Lab_5.10.html',
  './Brown_Dust_3_Move_Lab_5.9.html',
  './Brown_Dust_3_Move_Lab_5.8.html',
  './Brown_Dust_3_Move_Lab_5.7.html',
  './Brown_Dust_3_Move_Lab_5.6.html',
  './Brown_Dust_3_Move_Lab_5.4.html',
  './Brown_Dust_3_Move_Lab_5.3.html'
];

const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.all(PRECACHE_SMALL.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* keep installing even if an icon fails */ }
    }));

    await Promise.all(OLD_VERSION_FILES.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* keep installing even if an old version fails */ }
    }));

    try {
      const indexRes = await fetch('./index.html', { cache: 'reload' });
      if (indexRes.ok) {
        await Promise.all(INDEX_ALIASES.map((url) => cache.put(url, indexRes.clone())));
      }
    } catch (_) { /* install can still complete; runtime caching may fill this later */ }

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith('bd3-') && name !== CACHE_NAME)
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

function isNavigation(request) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  return request.method === 'GET' && accept.includes('text/html');
}

async function networkFirst(request) {
  try {
    const net = await Promise.race([
      fetch(request),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT_MS);
      })
    ]);
    if (net && net.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, net.clone());
      return net;
    }
    throw new Error('bad-network-response');
  } catch (_) {
    const hit = await caches.match(request, { ignoreSearch: true });
    if (hit) return hit;
    return (await caches.match('./index.html'))
      || (await caches.match('./'))
      || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const net = await fetch(request);
  if (net && (net.ok || net.type === 'opaque')) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, net.clone());
  }
  return net;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (isNavigation(request)) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});
