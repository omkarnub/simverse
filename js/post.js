import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LIGHTING_MODES } from './config.js';

/**
 * SIMVERSE — Post-Processing Pipeline + GTA-6 Filmic Split-Tone Grade & RTX Ultra Optics
 * - Synchronized pixelRatio between renderer and EffectComposer
 * - Split-tone color grading (twilight violet shadows + molten golden highlights in Sunset)
 * - RTX Ultra adds subtle anamorphic edge chromatic micro-fringe, cinema film grain, and richer bloom
 */

export const TUNING = {
  bloomRadius: 0.48,
  bloomRadiusUltra: 0.68,
  fpsThreshold: 38,
  governorWindowSec: 2.0,
};

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVibrance: { value: 1.16 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.18 },
    uShadowTint: { value: new THREE.Vector3(0.97, 0.99, 1.03) },
    uHighlightTint: { value: new THREE.Vector3(1.03, 1.01, 0.97) },
    uUltra: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVibrance;
    uniform float uContrast;
    uniform float uVignette;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uUltra;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Ultra-mode subtle cinema lens micro-chromatic aberration at frame edges only
      vec3 col;
      if (uUltra > 0.5) {
        vec2 caOffset = centered * r2 * 0.0042;
        float r = texture2D(tDiffuse, vUv + caOffset).r;
        float g = texture2D(tDiffuse, vUv).g;
        float b = texture2D(tDiffuse, vUv - caOffset).b;
        col = vec3(r, g, b);
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Filmic midtone contrast
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, 0.0);

      // Split-tone grade (e.g. GTA-6 twilight violet shadows + molten gold highlights)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 splitTint = mix(uShadowTint, uHighlightTint, smoothstep(0.12, 0.82, luma));
      col *= mix(vec3(1.0), splitTint, uUltra > 0.5 ? 0.85 : 0.65);

      // Vibrance boost
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC - minC;
      col = mix(vec3(luma), col, 1.0 + (uVibrance - 1.0) * (1.0 - sat * 0.52));

      // Subtle cinema vignette
      float vig = 1.0 - r2 * uVignette * 2.15;
      col *= clamp(vig, 0.72, 1.0);

      // Ultra-mode delicate 35mm organic film grain
      if (uUltra > 0.5) {
        float grain = (hash12(vUv * 960.0 + fract(uTime * 17.3)) - 0.5) * 0.018;
        col += grain;
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export function createPostPipeline(renderer, scene, camera, { isUltra = false } = {}) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    LIGHTING_MODES.morning.bloomStrength,
    isUltra ? TUNING.bloomRadiusUltra : TUNING.bloomRadius,
    LIGHTING_MODES.morning.bloomThreshold
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(FilmicGradeShader);
  gradePass.uniforms.uUltra.value = isUltra ? 1.0 : 0.0;
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());

  let degradeLevel = 0;
  let frames = 0;
  let elapsedAcc = 0;
  let totalTime = 0;

  function applyLightingMode(modeKey) {
    const m = LIGHTING_MODES[modeKey] || LIGHTING_MODES.morning;
    bloomPass.strength = isUltra ? m.bloomStrength * 1.48 : m.bloomStrength;
    bloomPass.threshold = isUltra ? m.bloomThreshold * 0.92 : m.bloomThreshold;
    renderer.toneMappingExposure = isUltra ? m.exposure * 1.05 : m.exposure;
    gradePass.uniforms.uVibrance.value = isUltra ? m.gradeVibrance + 0.06 : m.gradeVibrance;
    gradePass.uniforms.uContrast.value = isUltra ? m.gradeContrast + 0.04 : m.gradeContrast;
    gradePass.uniforms.uVignette.value = isUltra ? 0.28 : 0.16;
    if (m.shadowTint) gradePass.uniforms.uShadowTint.value.set(...m.shadowTint);
    if (m.highlightTint) gradePass.uniforms.uHighlightTint.value.set(...m.highlightTint);
  }

  function resize(w, h) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
  }

  function render(dt, isThrottled = false) {
    totalTime += Math.min(dt, 0.05);
    gradePass.uniforms.uTime.value = totalTime;

    if (!isUltra && !isThrottled && degradeLevel < 2 && dt > 0 && dt < 0.25) {
      frames++;
      elapsedAcc += dt;
      if (elapsedAcc >= TUNING.governorWindowSec) {
        const avgFps = frames / elapsedAcc;
        frames = 0;
        elapsedAcc = 0;
        if (avgFps < TUNING.fpsThreshold) {
          degradeLevel++;
          if (degradeLevel === 1) {
            bloomPass.enabled = false;
          } else if (degradeLevel === 2) {
            renderer.setPixelRatio(1.0);
            composer.setPixelRatio(1.0);
          }
        }
      }
    }

    composer.render();
  }

  function dispose() {
    composer.dispose();
  }

  applyLightingMode('morning');

  return { applyLightingMode, resize, render, dispose };
}
