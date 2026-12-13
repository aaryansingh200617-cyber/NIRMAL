const CACHE_VERSION = '__CACHE_VERSION__';
const CACHE_NAME = `nirmal-shell-${CACHE_VERSION}`;
const PRECACHE_URLS = __PRECACHE_URLS__;

const NETWORK_ONLY_HOSTS = [
  'supabase.co',
  'open-meteo.com',
  'openaq.org',
  'data.gov.in',
  'overpass-api.de',
  'openstreetmap.org',
  'allorigins.win',
  'corsproxy.io',
  'generativelanguage.googleapis.com',
];

function isNetworkOnly(urlString) {
  try {
    const u = new URL(urlString);
    if (u.pathname.startsWith('/api/')) return true;
    return NETWORK_ONLY_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return true;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {}),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function networkFirstWithTimeout(request, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(request, { signal: controller.signal });
    clearTimeout(timer);
    if (res && res.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put('/index.html', res.clone()).catch(() => {});
    }
    return res;
  } catch {
    clearTimeout(timer);
    const cached = (await caches.match('/index.html')) || (await caches.match('/'));
    return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (isNetworkOnly(request.url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstWithTimeout(request));
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.mp4')) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return res;
      });
    }),
  );
});
