#!/usr/bin/env node
/**
 * Gate 9 — SimVerse High-Mode Download Budget Auditor (D4: <= 60 MB).
 * Run: node scripts/audit_high_budget.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BUDGET_MB = 60.0;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push({ rel: path.relative(ROOT, full).replace(/\\/g, '/'), bytes: fs.statSync(full).size });
  }
  return out;
}

const files = [
  ...walk(path.join(ROOT, 'public/high')),
  ...walk(path.join(ROOT, 'public/models_high')),
  ...walk(path.join(ROOT, 'public/basis')),
];

const mb = (b) => b / (1024 * 1024);

// Active initial hero load (Golden Afternoon only — Morning sky/lightmap/probes are lazy-loaded!)
const isMorningOnly = (rel) => /_morning/i.test(rel);
const hasThermosV2 = files.some((f) => /public\/high\/props\/thermos_v2\.glb$/i.test(f.rel));
const isLegacyUnused = (rel) =>
  /public\/high\/(classroom_high\.glb|lightmap_(golden|morning)\.(webp|hdr)|env_(golden|morning)\.hdr|pbr_.*\.png|.*_v3\.)/i.test(rel) ||
  (hasThermosV2 && /public\/high\/props\/thermos\.glb$/i.test(rel));

const initialGolden = files.filter((f) => !isMorningOnly(f.rel) && !isLegacyUnused(f.rel));
const morningToggleDelta = files.filter((f) => isMorningOnly(f.rel) && !isLegacyUnused(f.rel));
const legacyFallback = files.filter((f) => isLegacyUnused(f.rel));

const sum = (arr) => arr.reduce((a, f) => a + f.bytes, 0);
const initMb = mb(sum(initialGolden));
const toggleMb = mb(sum(morningToggleDelta));
const activeTotalMb = initMb + toggleMb;

console.log('=== SIMVERSE HIGH-MODE DOWNLOAD BUDGET AUDIT (D4 <= 60 MB) ===\n');
console.log(`Initial Hero Load (Golden Afternoon): ${initMb.toFixed(2)} MB  [${initMb <= BUDGET_MB ? 'PASS' : 'OVER BUDGET'}]`);
console.log(`Lazy-Loaded on Clear Morning Toggle : +${toggleMb.toFixed(2)} MB`);
console.log(`Combined Active High Assets (2 modes): ${activeTotalMb.toFixed(2)} MB`);
console.log(`Legacy v2/v3 Fallbacks on Disk      : ${mb(sum(legacyFallback)).toFixed(2)} MB (never downloaded in v4)\n`);

console.log('Largest Active Initial-Load Files:');
initialGolden
  .slice()
  .sort((a, b) => b.bytes - a.bytes)
  .slice(0, 12)
  .forEach((f) => {
    const flag = mb(f.bytes) > 3.0 ? '  <-- >3 MB (consider optimizing)' : '';
    console.log(`  ${mb(f.bytes).toFixed(2).padStart(6)} MB  ${f.rel}${flag}`);
  });
