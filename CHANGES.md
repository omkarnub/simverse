# SimVerse Mobile 60fps + GSAP Scroll + PWA Install App Pack (v4)

Extract directly into your `simverse` repo root (overwrite existing files) and run `npm run build`.
Includes all v1–v3 mobile 60fps & GSAP soft-smooth scroll fixes PLUS full PWA "Install app" support.

## What v4 Adds
- **Frosted Glass Menu ("Install app")** (`index.html`, `src/main.js`, `src/styles/main.css`):
  - Adds an **Install app** option directly inside the frosted glass `.top-menu` below Contributors.
  - **Android / Chrome / Edge / Desktop Chrome**: Triggers the native OS install dialog (`beforeinstallprompt.prompt()`).
  - **iOS Safari**: Displays a clean inline hint (`Tap Share (↑) → Add to Home Screen`).
  - **Already installed / Standalone mode**: Automatically displays `App installed ✓`.
- **Full PWA Assets** (`public/manifest.webmanifest`, `public/sw.js`, `public/icons/`):
  - Valid Web App Manifest (`standalone`, theme `#14110e`, 192px, 512px, and 512px maskable icons matching your `SV` monogram).
  - Lightweight network-first Service Worker (`sw.js`) so Chrome/Android immediately enables native app install while always serving fresh deployments.
