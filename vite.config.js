import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig } from 'vite';

/**
 * Automatically injects the exact list of built files (including hashed Vite JS/CSS bundles,
 * all 15 core GLBs, Draco WASM, textures, fonts, icons, and local GSAP) into dist/sw.js
 * on every `npm run build` so the installed PWA works 100% offline with zero missing assets.
 */
function simverseOfflinePrecachePlugin() {
  const CORE_PREFIXES = [
    'assets/',
    'vendor/',
    'icons/',
    'fonts/',
    'draco/',
    'textures/',
    'models/',
    'sims/',
  ];
  const CORE_ROOT_FILES = new Set([
    'index.html',
    'manifest.webmanifest',
    'favicon.svg',
  ]);

  function walk(dir, baseDir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        // Skip 60MB+ optional High-mode bakes from initial install precache (they cache on demand)
        if (rel === 'high' || rel === 'models_high' || rel === 'basis') continue;
        walk(full, baseDir, out);
      } else if (
        CORE_ROOT_FILES.has(rel) ||
        CORE_PREFIXES.some((p) => rel.startsWith(p))
      ) {
        out.push(`./${rel}`);
      }
    }
    return out;
  }

  return {
    name: 'simverse-offline-precache',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const files = ['./', ...walk(distDir, distDir).sort()];
      const hash = crypto
        .createHash('sha1')
        .update(files.join('|') + '|' + Date.now())
        .digest('hex')
        .slice(0, 10);

      let swCode = fs.readFileSync(swPath, 'utf-8');
      swCode = swCode
        .replace('__SIMVERSE_BUILD_VERSION__', `simverse-offline-${hash}`)
        .replace('["__SIMVERSE_PRECACHE_MANIFEST__"]', JSON.stringify(files, null, 2));
      fs.writeFileSync(swPath, swCode, 'utf-8');
      console.log(`[simverse-pwa] Injected ${files.length} precache entries into dist/sw.js (${hash})`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [simverseOfflinePrecachePlugin()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three-vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    open: true,
  },
});
