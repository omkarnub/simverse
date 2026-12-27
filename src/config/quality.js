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

export function getSavedQuality() {
  try {
    const saved = window.localStorage.getItem('simverse_quality_v5');
    if (saved && QUALITY_PRESETS[saved]) return saved;
  } catch {
    // ignore storage errors
  }
  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth <= 768 || window.matchMedia?.('(pointer: coarse)').matches);
  return isMobile ? 'lite' : 'standard';
}

export function saveQuality(mode) {
  try {
    window.localStorage.setItem('simverse_quality_v5', mode);
  } catch {
    // ignore storage errors
  }
}
