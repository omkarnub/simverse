/**
 * SIMVERSE — Rich Saturated Morning & GTA-6 Vice-Sunset Presets + RTX Ultra Quality Tiers
 */

export const HUB_NAME = 'SimVerse';
export const HUB_BRAND_MARK = 'SimVerse®';
export const HUB_TAGLINE = 'Walk in. Pick an experiment. Run it.';

export const ROOM = {
  width: 7.8,
  length: 9.6,
  height: 3.25,
  halfW: 3.9,
  halfL: 4.8,
  wainscotY: 1.05,
  stageH: 0.14,
  boardZ: -4.74,
  counterY: 0.84,
  counterX: -3.28,
};

export const LIGHTING_MODES = {
  morning: {
    id: 'morning',
    label: 'MORNING',
    bg: 0x8ec5f4,
    fogColor: 0xbcdcf7,
    fogNear: 20,
    fogFar: 48,
    exposure: 1.07,
    sunColor: 0xffe9c2,
    sunIntensity: 5.9,
    sunPos: [-12.5, 8.4, 2.2],
    sunTarget: [1.1, 0.2, -0.5],
    hemiSky: 0x8bc0ff,
    hemiGround: 0x5a3b1e,
    hemiIntensity: 0.44,
    windowFillColor: 0xaad2ff,
    windowFillIntensity: 0.25,
    bounceColor: 0xffc87c,
    bounceIntensity: 1.38,
    boardLightColor: 0xf4f9ff,
    boardLightIntensity: 3.2,
    sunbeamColor: 0xffefcc,
    sunbeamOpacity: 0.22,
    bloomStrength: 0.14,
    bloomThreshold: 1.06,
    curtainEmissive: 0xffe8c2,
    curtainEmissiveIntensity: 0.16,
    envIntensity: 0.68,
    envIntensityUltra: 1.15,
    gradeVibrance: 1.16,
    gradeContrast: 1.06,
    shadowTint: [0.97, 0.99, 1.03],
    highlightTint: [1.03, 1.01, 0.97],
  },
  sunset: {
    id: 'sunset',
    label: 'GTA-6 SUNSET',
    // Vice-City / Leonida golden-hour dual-temperature palette:
    // Molten tangerine-coral sun vs deep twilight indigo-violet ambient bounce
    bg: 0x241236,
    fogColor: 0x4b2248,
    fogNear: 18,
    fogFar: 44,
    exposure: 1.12,
    sunColor: 0xff6e2e,            // Molten Vice tangerine-gold sun
    sunIntensity: 7.4,             // Dramatic long golden-hour beams
    sunPos: [-14.2, 2.75, 1.65],   // Low grazing golden-hour angle
    sunTarget: [2.1, 0.15, -0.4],
    hemiSky: 0x7c52b8,             // Cool twilight violet sky fill (zero muddy brown!)
    hemiGround: 0x6b2c22,          // Warm sunset floor bounce
    hemiIntensity: 0.42,
    windowFillColor: 0xff5a7a,     // Magenta-coral sunset horizon bounce
    windowFillIntensity: 0.48,
    bounceColor: 0xff7b34,         // Hot golden floor bounce
    bounceIntensity: 2.45,
    boardLightColor: 0xffc99e,
    boardLightIntensity: 3.4,
    sunbeamColor: 0xff8a3d,        // Molten amber god-rays
    sunbeamOpacity: 0.38,
    bloomStrength: 0.28,
    bloomThreshold: 0.88,
    curtainEmissive: 0xff6536,     // Sun-drenched backlit curtains
    curtainEmissiveIntensity: 0.46,
    envIntensity: 0.72,
    envIntensityUltra: 1.32,
    gradeVibrance: 1.28,
    gradeContrast: 1.11,
    shadowTint: [0.90, 0.86, 1.16],    // Rich Vice-City twilight violet shadows
    highlightTint: [1.14, 0.97, 0.84], // Molten golden-coral sunlit highlights
  },
};

export const TUNING = {
  pixelRatioDesktop: 1.5,
  pixelRatioUltra: 2.0,
  pixelRatioMobile: 1.15,
  mobileBreakpoint: 768,
  loaderCounterDuration: 3.0,
  loaderExitDelayAfterComplete: 0.12,
  loaderExitDuration: 0.65,
  prefersReducedMotion:
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};
