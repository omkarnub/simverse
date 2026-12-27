const CACHE_VERSION = '__SIMVERSE_BUILD_VERSION__';
const CORE_CACHE = `${CACHE_VERSION}-core`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Automatically populated by vite.config.js at build time with exact hashed JS/CSS + all 3D assets
const RAW_PRECACHE = ["__SIMVERSE_PRECACHE_MANIFEST__"];

const PRECACHE_URLS =
  RAW_PRECACHE.length === 1 && RAW_PRECACHE[0] === '__SIMVERSE_PRECACHE_MANIFEST__'
    ? ['./', './index.html', './manifest.webmanifest', './favicon.svg']
    : RAW_PRECACHE;

const CACHEABLE_CDN_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
]);

function toScopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).href;
}

function isStaticAssetPath(pathname) {
  return (
    pathname.includes('/assets/') ||
    pathname.includes('/vendor/') ||
    pathname.includes('/models/') ||
    pathname.includes('/models_high/') ||
    pathname.includes('/high/') ||
    pathname.includes('/draco/') ||
    pathname.includes('/basis/') ||
    pathname.includes('/textures/') ||
    pathname.includes('/fonts/') ||
    pathname.includes('/icons/') ||
    pathname.includes('/sims/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CORE_CACHE)
      .then(async (cache) => {
        const urls = PRECACHE_URLS.map(toScopedUrl);
        // Fetch & cache every asset individually so one hiccup never aborts the rest
        await Promise.allSettled(
          urls.map(async (url) => {
            try {
              const res = await fetch(new Request(url, { cache: 'reload' }));
              if (res && res.ok) {
                await cache.put(url, res);
              }
            } catch {
              // ignore single-file error in dev
            }
          })
        );
      })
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

/**
 * Clones `response` SYNCHRONOUSLY before returning it to the browser,
 * then stores the clone inside `event.waitUntil` so the body is never already consumed.
 */
function saveToCache(event, cacheName, key, response) {
  if (!response || (!response.ok && response.type !== 'opaque')) return;
  let copy;
  try {
    copy = response.clone();
  } catch {
    return;
  }
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.put(key, copy))
      .catch(() => {})
  );
}

async function matchAppShell() {
  const scopeUrl = toScopedUrl('./');
  const indexUrl = toScopedUrl('./index.html');
  return (
    (await caches.match(scopeUrl, { ignoreSearch: true })) ||
    (await caches.match(indexUrl, { ignoreSearch: true }))
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedCdn = CACHEABLE_CDN_HOSTS.has(url.hostname);

  if (!isSameOrigin && !isAllowedCdn) return;

  // 1. HTML Navigation: Keep /sims/ iframe navigations isolated from the root app shell
  if (isSameOrigin && req.mode === 'navigate') {
    const isSimPage = url.pathname.includes('/sims/');
    event.respondWith(
      fetch(req)
        .then((res) => {
          saveToCache(event, CORE_CACHE, isSimPage ? req.url : toScopedUrl('./'), res);
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(req, { ignoreSearch: true });
          if (exact) return exact;
          if (!isSimPage) {
            const shell = await matchAppShell();
            if (shell) return shell;
          }
          return Response.error();
        })
    );
    return;
  }

  // 2. Same-origin static assets (JS, CSS, GSAP, GLBs, Draco, WebP, fonts, icons): Cache-first
  if (isSameOrigin && isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          saveToCache(event, RUNTIME_CACHE, req.url, res);
          return res;
        });
      })
    );
    return;
  }

  // 3. Google Fonts (CSS + .woff2): Cache-first with background refresh
  if (isAllowedCdn) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const net = fetch(req)
          .then((res) => {
            saveToCache(event, RUNTIME_CACHE, req.url, res);
            return res;
          })
          .catch(() => null);
        return cached || net;
      })
    );
    return;
  }

  // 4. Other same-origin GETs (manifest, favicon): Network-first with cache fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        saveToCache(event, RUNTIME_CACHE, req.url, res);
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
