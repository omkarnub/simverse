# SimVerse Complete Mobile 60fps + GSAP Scroll + 100% Offline PWA Pack (v5)

Extract directly into your `simverse` repo root (overwrite existing files) and run `npm run build`.

## Full Offline Support Included in v5
- **`public/sw.js` (`simverse-offline-v2`)**:
  - Precaches the entire ~3.2 MB core classroom on install: app shell, manifest, icons, both `GorideSans` fonts, Draco WASM/JS decoders, both morning & golden sky `.webp` maps, and all 15 core `.glb` models.
  - Caches Vite hashed `/assets/*.js` & `/assets/*.css`, High-mode `/high/*` & `/models_high/*`, GSAP CDN (`cdn.jsdelivr.net`), and Google Fonts (`fonts.googleapis.com` + `.woff2` on `fonts.gstatic.com`) automatically.
  - Network-first HTML navigation so fresh deploys always load when online, falling back seamlessly to cached `/` when offline.
- **First-Visit Instant Offline Readiness (`src/main.js`, `index.html`)**:
  - As soon as `sw.js` activates on a user's very first visit, it warm-caches the active Vite JS/CSS bundles, GSAP (`crossorigin="anonymous"`), and Google Fonts stylesheet through the SW—so turning on Airplane Mode right after installing works 100% identically to online!
