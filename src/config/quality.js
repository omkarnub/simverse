/**
 * Three explicit graphics modes: Lite, Standard, High.
 * - Lite: Ultra-fast 60fps on any laptop, phone, or integrated GPU (zero post-processing, clean bright daylight)
 * - Standard: Smooth everyday realism (1024px crisp shadows, fast multi-bounce fill, window bloom, wind-gust curtains)
 * - High: Physically-calibrated photographic rendering — 4x MSAA HalfFloat + SMAA, EV100 auto-exposure,
 *         contact-hardening PCSS sun shadows, denoised contact GTAO, 2K HDRI sky, 3D SH irradiance volume & Cycles GI
 */
export const QUALITY_PRESETS = {
  lite: {
    id: 'lite',
    label: 'Lite',
    description: 'Smooth 60fps on any device — sharp direct rendering, zero post-processing overhead',
    maxDpr: 1.5,
    antialias: true,
    shadows: false,
    shadowMapSize: 512,
    rectAreaLights: false,
    bloom: false,
    ao: false,
    filmGrain: false,
    envIntensity: 0.48,
    propTier: 1,
    curtainWave: false,
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced 60fps realism — crisp window shadows, soft daylight bounce, bloom & wind-gust curtains',
    maxDpr: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    rectAreaLights: false,
    bloom: true,
    ao: false,
    filmGrain: false,
    envIntensity: 0.44,
    propTier: 2,
    curtainWave: true,
  },
  high: {
    id: 'high',
    label: 'High',
    description: 'Photographic High mode — MSAA/SMAA, EV100 auto-exposure, PCSS contact shadows, denoised AO & Cycles GI',
    maxDpr: 2.0,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    rectAreaLights: true,
    bloom: true,
    ao: true,
    filmGrain: true,
    envIntensity: 0.36,
    propTier: 3,
    curtainWave: true,
    // Gate 1–3 High-only renderer & GI flags (never active in Lite or Standard)
    msaaSamples: 4,
    taa: true,
    smaa: true,
    autoExposure: true,
    dof: true,
    pcssShadows: true,
    adaptiveDpr: true,
    lensEffects: true,
    irradianceVolume: true,
    zoneReflectionProbes: true,
    propContactAO: true,
  },
};

const MANUAL_KEY = 'simverse_quality_v5';
const AUTO_CAP_KEY = 'simverse_quality_auto_cap'; // set when a device proved too slow
const ORDER = ['lite', 'standard', 'high'];

function readKey(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

/** Best guess from hardware hints. The frame-rate check corrects it if the guess is too high. */
export function detectQuality() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'lite';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const memory = navigator.deviceMemory || 4; // not reported by Safari or Firefox
  const cores = navigator.hardwareConcurrency || 4;
  const mobile = window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;
  const net = navigator.connection;
  const slowNet = !!net && (net.saveData || /2g|3g/.test(net.effectiveType || ''));

  const weakGpu = /swiftshader|llvmpipe|software|basic render|mali-(4|t|g3|g5[0-2])|adreno \(tm\) [345]\d\d|powervr|intel.*hd graphics/i.test(gpu);
  if (weakGpu || memory <= 3 || cores <= 3 || maxTexture < 4096) return 'lite';

  if (mobile) {
    const strong = /adreno \(tm\) (7[3-9]\d|8\d\d)|immortalis|mali-g(7[1-9]\d?)|apple/i.test(gpu);
    return strong && memory >= 4 && cores >= 6 ? 'standard' : 'lite';
  }
  const discrete = /nvidia|geforce|rtx|radeon rx|arc\(tm\) a|apple m\d/i.test(gpu);
  return discrete && memory >= 8 && cores >= 8 && !slowNet ? 'high' : 'standard';
}

export function isAutoQuality() {
  return !QUALITY_PRESETS[readKey(MANUAL_KEY)];
}

export function getAutoQuality() {
  const guess = detectQuality();
  const cap = readKey(AUTO_CAP_KEY);
  return ORDER.includes(cap) && ORDER.indexOf(cap) < ORDER.indexOf(guess) ? cap : guess;
}

export function getSavedQuality() {
  return isAutoQuality() ? getAutoQuality() : readKey(MANUAL_KEY);
}

export function useAutoQuality() {
  try {
    window.localStorage.removeItem(MANUAL_KEY);
    window.localStorage.removeItem(AUTO_CAP_KEY);
  } catch { /* ignore */ }
}

/** Watches real frame times and calls onSlow once per level that runs under about 40fps. */
export function watchFrameRate({ isBusy, getQuality, onSlow }) {
  let samples = [];
  let last = 0;
  let slowWindows = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    const gap = now - last;
    last = now;
    if (!isAutoQuality() || getQuality() === 'lite' || isBusy() || gap > 250) {
      samples = [];
      slowWindows = 0;
      return;
    }
    samples.push(gap);
    if (samples.length < 120) return;
    const median = samples.sort((a, b) => a - b)[60];
    samples = [];
    slowWindows = median > 25 ? slowWindows + 1 : 0;
    if (slowWindows < 2) return;
    slowWindows = 0;
    const lower = ORDER[ORDER.indexOf(getQuality()) - 1];
    try { window.localStorage.setItem(AUTO_CAP_KEY, lower); } catch { /* ignore */ }
    onSlow(lower);
  };
  requestAnimationFrame(tick);
}

export function saveQuality(mode) {
  try {
    window.localStorage.setItem('simverse_quality_v5', mode);
  } catch {
    // ignore storage errors
  }
}
