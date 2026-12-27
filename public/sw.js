const CACHE_VERSION = 'simverse-offline-v2';
const CORE_CACHE = `${CACHE_VERSION}-core`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Complete ~3.2 MB core classroom precache so Lite & Standard work 100% offline immediately
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/fonts/GorideSans-Regular.otf',
  '/fonts/GorideSans-Extended.otf',
  '/draco/draco_decoder.wasm',
  '/draco/draco_wasm_wrapper.js',
  '/draco/draco_decoder.js',
  '/textures/sky_golden_std.webp',
  '/textures/sky_morning_std.webp',
  '/models/ac.glb',
  '/models/backpack.glb',
  '/models/book-stack.glb',
  '/models/book.glb',
  '/models/fire-extinguisher.glb',
  '/models/indoor_plants.glb',
  '/models/maple_tree.glb',
  '/models/open_book.glb',
  '/models/pen-holder.glb',
  '/models/projector.glb',
  '/models/school-desk.glb',
  '/models/student-chair.glb',
  '/models/trash-can.glb',
  '/models/wall-clock.glb',
  '/models/water-bottle.glb',
];

const CACHEABLE_CDN_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

function isImmutablePath(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/models/') ||
    pathname.startsWith('/models_high/') ||
    pathname.startsWith('/high/') ||
    pathname.startsWith('/draco/') ||
    pathname.startsWith('/basis/') ||
    pathname.startsWith('/textures/') ||
    pathname.startsWith('/fonts/') ||
    pathname.startsWith('/icons/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CORE_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CORE_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function cachePutSafe(cacheName, request, response) {
  if (!response) return;
  if (response.ok || response.type === 'opaque') {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(request, response.clone());
    } catch {
      // Ignore quota errors on very low-storage devices
    }
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedCdn = CACHEABLE_CDN_HOSTS.has(url.hostname);

  if (!isSameOrigin && !isAllowedCdn) return;

  // 1. HTML Navigation: Network-first (keeps deployments fresh) with instant offline fallback to cached '/'
  if (isSameOrigin && req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          cachePutSafe(CORE_CACHE, '/', res);
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match(req)) || (await caches.match('/'));
          return cached || Response.error();
        })
    );
    return;
  }

  // 2. Immutable static assets (Vite hashed JS/CSS, GLBs, Draco, WebP skies, fonts, icons): Cache-first
  if (isSameOrigin && isImmutablePath(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          cachePutSafe(RUNTIME_CACHE, req, res);
          return res;
        });
      })
    );
    return;
  }

  // 3. External GSAP CDN & Google Fonts (CSS + .woff2): Cache-first with background refresh
  if (isAllowedCdn) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netPromise = fetch(req)
          .then((res) => {
            cachePutSafe(RUNTIME_CACHE, req, res);
            return res;
          })
          .catch(() => null);
        return cached || netPromise;
      })
    );
    return;
  }

  // 4. Other same-origin GETs (manifest, favicon, etc.): Network-first with cache fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        cachePutSafe(RUNTIME_CACHE, req, res);
        return res;
      })
      .catch(() => caches.match(req))
  );
});
