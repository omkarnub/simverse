#!/usr/bin/env node
/**
 * Gate 5B Asset Pipeline: assets_incoming/*.glb -> public/models_high/*_hi.glb
 *
 * Uses @gltf-transform/cli (pre-approved devDependency) to:
 *  - Cap textures to 2048px
 *  - Compress textures with KTX2 (when `toktx` is installed) or WebP fallback
 *  - Compress geometry with Meshopt (supported natively by ModelLoader.js)
 *  - Auto-update public/models_high/manifest.json
 *  - Verify total High-mode download budget stays <= 60 MB (Master Directive D4)
 *
 * Never touches or overwrites public/models/ or public/high/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const IN_DIR = path.join(ROOT, 'assets_incoming');
const OUT_DIR = path.join(ROOT, 'public', 'models_high');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const BUDGET_MB = 60;

fs.mkdirSync(IN_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function hasCommand(cmd) {
  const probe = spawnSync(cmd, ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' });
  return probe.status === 0;
}

const useKtx2 = hasCommand('toktx');
const texFormat = useKtx2 ? 'ktx2' : 'webp';
console.log(`[Gate 5B] Texture compression mode: ${texFormat.toUpperCase()} (toktx ${useKtx2 ? 'found' : 'not found -> WebP fallback'})`);

const inputs = fs
  .readdirSync(IN_DIR)
  .filter((f) => f.toLowerCase().endsWith('.glb'))
  .sort();

if (inputs.length === 0) {
  console.log('[Gate 5B] No .glb files found in assets_incoming/. Drop PBR .glb files there and re-run.');
  process.exit(0);
}

let existing = { version: 1, models: {} };
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    existing = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    existing = { version: 1, models: {} };
  }
}
const modelsMap = { ...(existing.models || {}) };

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

for (const file of inputs) {
  const inPath = path.join(IN_DIR, file);
  const base = file.replace(/\.glb$/i, '');
  const outName = `${base}_hi.glb`;
  const outPath = path.join(OUT_DIR, outName);

  const inMB = (fs.statSync(inPath).size / (1024 * 1024)).toFixed(2);
  console.log(`\n[Gate 5B] Optimizing ${file} (${inMB} MB) -> public/models_high/${outName} ...`);

  const args = [
    '--yes',
    '@gltf-transform/cli',
    'optimize',
    inPath,
    outPath,
    '--compress',
    'meshopt',
    '--texture-compress',
    texFormat,
    '--texture-size',
    '2048',
  ];

  // Simplify overly dense raw scans (> 3 MB) gently while preserving silhouette
  if (fs.statSync(inPath).size > 3 * 1024 * 1024) {
    args.push('--simplify', 'true', '--simplify-ratio', '0.35', '--simplify-error', '0.002');
  }

  execFileSync(npxCmd, args, { stdio: 'inherit' });

  const outMB = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(`[Gate 5B] Done: ${outName} (${outMB} MB)`);
  modelsMap[file] = outName;
}

const nextManifest = {
  version: 1,
  updatedAt: new Date().toISOString().slice(0, 10),
  textureFormat: texFormat,
  models: modelsMap,
};
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');

// Audit total High-only asset weight against 60 MB D4 budget
function dirBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirBytes(full) : fs.statSync(full).size;
  }
  return total;
}

const totalHighMB = (dirBytes(OUT_DIR) + dirBytes(path.join(ROOT, 'public', 'high'))) / (1024 * 1024);
console.log(`\n[Gate 5B] Updated public/models_high/manifest.json (${Object.keys(modelsMap).length} High overrides).`);
console.log(`[Gate 5B] Total High-only assets: ${totalHighMB.toFixed(2)} MB / ${BUDGET_MB} MB budget.`);
if (totalHighMB > BUDGET_MB) {
  console.warn(`[Gate 5B] WARNING: High-only assets exceed ${BUDGET_MB} MB budget! Trim textures or simplify meshes.`);
}
