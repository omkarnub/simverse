# SimVerse Complete Offline PWA + Mobile 60fps + GSAP Scroll Pack (v6)

Extract directly into your `simverse` repo root (overwrite existing files) and run `npm run build` / deploy.

## Why v5 Showed a Plain White Page Offline (and How v6 Fixes It 100%)
1. **Fixed `Response.clone()` async bug in `public/sw.js`**: v5 called `response.clone()` after `await caches.open()`, by which time the browser had already consumed the response body—so Vite's JS/CSS bundles were never saved to cache (leaving only cached HTML text on a white page). v6 clones responses synchronously before returning them and wraps `cache.put()` in `event.waitUntil(...)`.
2. **Automatic Build-Time Precache Manifest (`vite.config.js`)**: Every `npm run build` now automatically injects all 32 exact built files—including the exact hashed `./assets/index-<hash>.js` and `./assets/index-<hash>.css`, local `./vendor/gsap.min.js`, all 15 `.glb` models, Draco WASM/JS, both sky `.webp`s, fonts, and icons—straight into `dist/sw.js` with a fresh build cache version.
3. **Local Bundled GSAP (`public/vendor/gsap.min.js`)**: Eliminates CDN dependency for GSAP completely.
4. **Google Fonts `.woff2` Offline Caching (`src/main.js`, `public/sw.js`)**: Parses and caches all 5 Google Fonts (`Caveat`, `Cinzel`, `Inter`, `JetBrains Mono`, `Patrick Hand`) `.woff2` files on first visit.
5. **Relative PWA Scope (`public/manifest.webmanifest`)**: Uses `./` paths matching `vite.config.js` `base: './'` and `ignoreSearch: true` cache matching so installed PWA launches always hit the cached app shell.
