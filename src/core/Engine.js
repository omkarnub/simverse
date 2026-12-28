import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { installHighModePCSS } from './PCSS.js';

/**
 * Standard-mode finishing pass (UNTOUCHED — preserves approved Standard mode look).
 */
const PhotographicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    grainAmount: { value: 0.0 },
    vignetteDarkness: { value: 0.08 },
    saturation: { value: 1.14 },
    contrast: { value: 1.07 },
    blackLift: { value: -0.008 },
    uFocusBlur: { value: 0.0 },
    uFocusCenter: { value: new THREE.Vector2(0.46, 0.48) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float grainAmount;
    uniform float vignetteDarkness;
    uniform float saturation;
    uniform float contrast;
    uniform float blackLift;
    uniform float uFocusBlur;
    uniform vec2 uFocusCenter;
    varying vec2 vUv;

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 sampleSoftFocus(sampler2D tex, vec2 uv, float blurAmt, vec2 center) {
      vec2 d = (uv - center) * vec2(1.0, 1.32);
      float dist = length(d);
      float mask = smoothstep(0.19, 0.72, dist) * blurAmt;
      if (mask < 0.001) return texture2D(tex, uv).rgb;
      float r1 = mask * 0.0046;
      float r2 = mask * 0.0092;
      vec2 asp = vec2(1.0, 1.48);
      vec3 acc = texture2D(tex, uv).rgb * 0.16;
      // Inner 6-tap ring
      acc += texture2D(tex, clamp(uv + vec2( 1.000,  0.000) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2( 0.500,  0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-0.500,  0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-1.000,  0.000) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-0.500, -0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2( 0.500, -0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      // Outer 6-tap ring rotated 30 deg for smooth circular bokeh
      acc += texture2D(tex, clamp(uv + vec2( 0.866,  0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.000,  1.000) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2(-0.866,  0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2(-0.866, -0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.000, -1.000) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.866, -0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      return acc;
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = uFocusBlur > 0.001
        ? sampleSoftFocus(tDiffuse, vUv, uFocusBlur, uFocusCenter)
        : texel.rgb;
      col = max(col, vec3(0.0));
      col = max((col - 0.18) * contrast + 0.18 + blackLift, vec3(0.0));
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, saturation);
      vec2 uv = (vUv - vec2(0.5)) * 1.06;
      float vig = clamp(1.0 - dot(uv, uv) * vignetteDarkness, 0.0, 1.0);
      col *= vig;
      if (grainAmount > 0.0001) {
        float n = hash(vUv * 1280.0 + fract(time * 5.7) * 100.0) - 0.5;
        col += vec3(n * grainAmount);
      }
      gl_FragColor = vec4(max(col, vec3(0.0)), texel.a);
    }
  `,
};

/**
 * High-mode-only restrained camera optics shader (Gate 1):
 * - Very slight radial chromatic aberration at frame edges (0 at center)
 * - Faint directional veiling glare only when camera faces the sunlit windows
 * - Luminance-weighted fine CMOS sensor shot noise (subtle in shadows, clean in highlights)
 * - Subtle natural lens vignette & optical contrast
 */

/**
 * Prevents any single NaN or HalfFloat Infinity pixel (e.g. from NVIDIA D3D11 pow(0,x) or
 * extreme speculars) from ever entering UnrealBloomPass's blur pyramid and smearing black boxes.
 */
const SanitizeHDRShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 c = texel.rgb;
      if (any(isnan(c)) || any(isinf(c))) {
        c = vec3(0.0);
      }
      gl_FragColor = vec4(clamp(c, vec3(0.0), vec3(48.0)), clamp(texel.a, 0.0, 1.0));
    }
  `,
};

const HighPhotographicShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    caAmount: { value: 0.00012 },
    veilingGlare: { value: 0.0 },
    glareColor: { value: new THREE.Color(0xfff1dc) },
    sensorNoise: { value: 0.0038 },
    vignetteDarkness: { value: 0.065 },
    saturation: { value: 1.10 },
    vibrance: { value: 0.14 },
    contrast: { value: 1.10 },
    uFocusBlur: { value: 0.0 },
    uFocusCenter: { value: new THREE.Vector2(0.46, 0.48) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float caAmount;
    uniform float veilingGlare;
    uniform vec3 glareColor;
    uniform float sensorNoise;
    uniform float vignetteDarkness;
    uniform float saturation;
    uniform float vibrance;
    uniform float contrast;
    uniform float uFocusBlur;
    uniform vec2 uFocusCenter;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 sampleSoftFocus(sampler2D tex, vec2 uv, float blurAmt, vec2 center) {
      vec2 d = (uv - center) * vec2(1.0, 1.32);
      float dist = length(d);
      float mask = smoothstep(0.19, 0.72, dist) * blurAmt;
      if (mask < 0.001) return texture2D(tex, uv).rgb;
      float r1 = mask * 0.0046;
      float r2 = mask * 0.0092;
      vec2 asp = vec2(1.0, 1.48);
      vec3 acc = texture2D(tex, uv).rgb * 0.16;
      // Inner 6-tap ring
      acc += texture2D(tex, clamp(uv + vec2( 1.000,  0.000) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2( 0.500,  0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-0.500,  0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-1.000,  0.000) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2(-0.500, -0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      acc += texture2D(tex, clamp(uv + vec2( 0.500, -0.866) * r1 * asp, 0.0, 1.0)).rgb * 0.08;
      // Outer 6-tap ring rotated 30 deg for smooth circular bokeh
      acc += texture2D(tex, clamp(uv + vec2( 0.866,  0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.000,  1.000) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2(-0.866,  0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2(-0.866, -0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.000, -1.000) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      acc += texture2D(tex, clamp(uv + vec2( 0.866, -0.500) * r2 * asp, 0.0, 1.0)).rgb * 0.06;
      return acc;
    }

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float r2 = dot(centered, centered);

      vec2 caOffset = centered * (r2 * caAmount * 4.0);
      vec4 baseTex = texture2D(tDiffuse, vUv);
      vec3 col;
      if (uFocusBlur > 0.001) {
        col = sampleSoftFocus(tDiffuse, vUv, uFocusBlur, uFocusCenter);
      } else if (caAmount > 0.00001 && r2 > 0.02) {
        col.r = texture2D(tDiffuse, clamp(vUv + caOffset, 0.0, 1.0)).r;
        col.g = baseTex.g;
        col.b = texture2D(tDiffuse, clamp(vUv - caOffset, 0.0, 1.0)).b;
      } else {
        col = baseTex.rgb;
      }
      col = max(col, vec3(0.0));

      if (veilingGlare > 0.001) {
        float glareFalloff = exp(-r2 * 2.4);
        col += glareColor * (veilingGlare * glareFalloff * 0.03);
      }

      col = max((col - 0.18) * contrast + 0.18, vec3(0.0));

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Filmic vibrance: lifts muted mid-chroma wood, brass & foliage without clipping bright highlights
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float chroma = maxC - minC;
      float vibAmt = vibrance * (1.0 - clamp(chroma * 1.4, 0.0, 1.0)) * (1.0 - smoothstep(0.68, 0.96, luma));
      col = mix(vec3(luma), col, saturation + vibAmt);

      // Subtle architectural split-tone: sunlit warmth in highlights + crisp cool depth in deep shadows
      float hiMask = smoothstep(0.42, 0.90, luma);
      float shMask = (1.0 - smoothstep(0.04, 0.34, luma)) * smoothstep(0.005, 0.04, luma);
      col += vec3(0.009, 0.0035, -0.005) * hiMask;
      col += vec3(-0.004, 0.001, 0.007) * shMask;
      col = max(col, vec3(0.0));

      vec2 vigUv = centered * 1.08;
      float vig = clamp(1.0 - dot(vigUv, vigUv) * vignetteDarkness, 0.0, 1.0);
      col *= vig;

      if (sensorNoise > 0.0001) {
        float n = hash12(gl_FragCoord.xy + fract(time * 7.13) * 256.0) - 0.5;
        float shadowWeight = mix(1.2, 0.3, clamp(luma, 0.0, 1.0));
        col += vec3(n * sensorNoise * shadowWeight);
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), baseTex.a);
    }
  `,
};

function buildClassroomEnvScene() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xc8c2b8);

  const wallMat = new THREE.MeshBasicMaterial({ color: 0xd6d0c6, side: THREE.BackSide });
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 10), wallMat);
  envScene.add(box);

  const floorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0x9b744b })
  );
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -1.98;
  envScene.add(floorPlane);

  const windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 4.0, 3.6) });
  [-2.6, 0.0, 2.6].forEach((wz) => {
    const winPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.2), windowMat);
    winPanel.rotation.y = Math.PI / 2;
    winPanel.position.set(-4.95, 0.25, wz);
    envScene.add(winPanel);
  });

  const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.9, 3.0) });
  [-1.8, 1.8].forEach((tx) => {
    [-2.0, 1.6].forEach((tz) => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.28), tubeMat);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(tx, 1.96, tz);
      envScene.add(strip);
    });
  });

  const corridorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 0.75),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.4, 1.55) })
  );
  corridorPanel.rotation.y = -Math.PI / 2;
  corridorPanel.position.set(4.95, 1.2, 0);
  envScene.add(corridorPanel);

  return envScene;
}

export class Engine {
  constructor(canvas, qualityConfig) {
    // Patch SHADOWMAP_TYPE_PCF for High-mode PCSS ONLY (Standard PCFSoftShadowMap is 100% untouched)
    installHighModePCSS();

    this.canvas = canvas;
    this.quality = qualityConfig;
    const isCoarseMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768);
    this.isMobileLite = qualityConfig.id === 'lite' && isCoarseMobile;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // Mobile Lite disables 4x MSAA tile resolve for 3x GPU fill-rate at crisp fixed DPR
      antialias: this.isMobileLite ? false : qualityConfig.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isMobileLite
      ? THREE.ACESFilmicToneMapping
      : THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = qualityConfig.id === 'lite' ? 1.12 : 1.06;
    this.renderer.shadowMap.enabled = qualityConfig.shadows;
    this.renderer.shadowMap.type = qualityConfig.pcssShadows
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 80);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const envScene = buildClassroomEnvScene();
    this.defaultEnvRT = this.pmrem.fromScene(envScene, 0.04);
    this.customEnvRT = null;
    this.scene.environment = this.defaultEnvRT.texture;
    this.scene.environmentIntensity = qualityConfig.envIntensity;

    // -------------------------------------------------------------------------
    // Standard EffectComposer (lazy-built only when Standard is active so Lite never
    // allocates unused bloom/composer GPU framebuffers)
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.gradePass = null;
    this.outputPass = null;
    if (qualityConfig.id === 'standard') {
      this._ensureStandardPipeline();
    }

    // -------------------------------------------------------------------------
    // High-mode dedicated EffectComposer (lazy-built only when High is active)
    // Uses HalfFloat 4x MSAA + SMAA (zero TAA/Bokeh viewport-clipping bugs!)
    // -------------------------------------------------------------------------
    this.highComposer = null;
    this.highRenderPass = null;
    this.highGtaoPass = null;
    this.highBloomPass = null;
    this.highGradePass = null;
    this.highSmaaPass = null;
    this.highOutputPass = null;

    // High-mode EV100 physical camera auto-exposure state
    this.baseEV100 = 7.85;
    this.currentEV100 = 7.85;
    this.sunDirection = new THREE.Vector3(-0.92, 0.25, 0.28).normalize();
    this._viewDir = new THREE.Vector3();
    this._windowWallDir = new THREE.Vector3(-1.0, 0.12, 0.0).normalize();
    this.emaFrameMs = 16.0;
    this.lastSceneCalls = 0;
    this.lastSceneTriangles = 0;

    if (qualityConfig.id === 'high') {
      this._ensureHighPipeline();
    }

    this.applySize();

    this.onContextLost = (e) => {
      e.preventDefault();
    };
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  _ensureStandardPipeline() {
    if (this.composer) return;
    this.composer = new EffectComposer(this.renderer);
    const stdSamples = Math.min(4, this.renderer.capabilities.maxSamples || 0);
    this.composer.renderTarget1.samples = 0;
    this.composer.renderTarget2.samples = stdSamples;

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.28,
      0.64,
      1.28
    );
    this.bloomPass.enabled = !!this.quality.bloom;

    this.gradePass = new ShaderPass(PhotographicGradeShader);
    this.gradePass.enabled = !!this.quality.bloom;
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }

  _ensureHighPipeline() {
    if (this.highComposer) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxSamples = Math.min(
      this.quality.msaaSamples || 4,
      this.renderer.capabilities.maxSamples || 0
    );

    // Let EffectComposer own its HalfFloat render targets with exact CSS size -> zero double-DPR bug!
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);

    this.highComposer = new EffectComposer(this.renderer);
    this.highComposer.renderTarget1.samples = maxSamples;
    this.highComposer.renderTarget2.samples = maxSamples;

    // 1. Clean MSAA 4x Scene RenderPass (zero viewport/scissor/resolve corruption)
    this.highRenderPass = new RenderPass(this.scene, this.camera);
    const origHighRender = this.highRenderPass.render.bind(this.highRenderPass);
    this.highRenderPass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
      origHighRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      this.lastSceneCalls = renderer.info.render.calls;
      this.lastSceneTriangles = renderer.info.render.triangles;
    };

    // 2. Upgraded GTAO with tuned Poisson-Disk Denoise respecting thin chair legs & desk frames
    this.highGtaoPass = new GTAOPass(this.scene, this.camera, Math.floor(w * dpr), Math.floor(h * dpr));
    this.highGtaoPass.output = GTAOPass.OUTPUT.Default;
    this.highGtaoPass.updateGtaoMaterial({
      radius: 0.28,
      distanceExponent: 2.1,
      thickness: 0.48,
      scale: 1.0,
      samples: 16,
    });
    this.highGtaoPass.updatePdMaterial({
      lumaPhi: 8.0,
      depthPhi: 2.0,
      normalPhi: 3.0,
      radius: 6,
      radiusExponent: 1.5,
      rings: 2,
      samples: 12,
    });
    this.highGtaoPass.blendIntensity = 0.38;
    this.highGtaoPass.enabled = !!this.quality.ao;

    // 3. Restrained highlight-only Bloom (only genuine overexposed windows/tubes)
    this.highBloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(w * dpr), Math.floor(h * dpr)),
      0.08,
      0.44,
      2.15
    );
    this.highBloomPass.enabled = !!this.quality.bloom;

    // 4. Restrained photographic optics (edge CA, window veiling glare, fine CMOS noise)
    this.highGradePass = new ShaderPass(HighPhotographicShader);
    this.highGradePass.enabled = !!this.quality.lensEffects;

    // 5. SMAA post-process edge AA on top of 4x MSAA (zero motion ghosting)
    this.highSmaaPass = new SMAAPass(Math.floor(w * dpr), Math.floor(h * dpr));
    this.highSmaaPass.enabled = !!this.quality.smaa;

    // 6. AgX tone mapping + sRGB conversion
    this.highOutputPass = new OutputPass();

    this.highSanitizePass = new ShaderPass(SanitizeHDRShader);
    this.highComposer.addPass(this.highRenderPass);
    this.highComposer.addPass(this.highGtaoPass);
    this.highComposer.addPass(this.highSanitizePass);
    this.highComposer.addPass(this.highBloomPass);
    this.highComposer.addPass(this.highGradePass);
    this.highComposer.addPass(this.highSmaaPass);
    this.highComposer.addPass(this.highOutputPass);
  }

  resetTemporalAccumulation() {}

  setSunLight(light) {
    if (!light) return;
    this.sunDirection.copy(light.position).sub(light.target.position).normalize();
  }

  setBaseEV100(ev100, isMorning = false) {
    this.baseEV100 = ev100;
    this.currentEV100 = ev100;
    if (this.highGradePass) {
      this.highGradePass.uniforms.glareColor.value.setHex(isMorning ? 0xeef5ff : 0xffe8c8);
    }
  }

  setVolumetricParams(_colorHex, _density, _scatteringG) {}

  setCustomEnvironment(hdrEquirectTex) {
    if (!hdrEquirectTex) {
      this.scene.environment = this.defaultEnvRT.texture;
      return;
    }
    const nextRT = this.pmrem.fromEquirectangular(hdrEquirectTex);
    if (this.customEnvRT) this.customEnvRT.dispose();
    this.customEnvRT = nextRT;
    this.scene.environment = this.customEnvRT.texture;
  }

  setBloomParams(strength, radius, threshold) {
    if (this.quality.id === 'high') {
      if (this.highBloomPass) {
        this.highBloomPass.strength = strength;
        this.highBloomPass.radius = radius;
        this.highBloomPass.threshold = threshold;
      }
      return;
    }
    if (!this.bloomPass) return;
    this.bloomPass.strength = strength;
    this.bloomPass.radius = radius;
    this.bloomPass.threshold = threshold;
  }

  updateOptics(_focusDistance, dt, elapsed, targetFocusBlur = 0.0, focusCenterUv = null) {
    // Smooth subtle radial lens focus blur around the active project desk (Standard & High modes)
    this._currentFocusBlur = this._currentFocusBlur ?? 0.0;
    const blurLerp = 1.0 - Math.exp(-dt * 4.5);
    this._currentFocusBlur += (targetFocusBlur - this._currentFocusBlur) * blurLerp;
    if (this._currentFocusBlur < 0.002) this._currentFocusBlur = 0.0;

    if (this.gradePass) {
      this.gradePass.uniforms.uFocusBlur.value = this._currentFocusBlur;
      if (focusCenterUv) this.gradePass.uniforms.uFocusCenter.value.copy(focusCenterUv);
    }
    if (this.highGradePass) {
      this.highGradePass.uniforms.uFocusBlur.value = this._currentFocusBlur;
      if (focusCenterUv) this.highGradePass.uniforms.uFocusCenter.value.copy(focusCenterUv);
    }

    if (this.quality.id !== 'high') return;

    this.emaFrameMs = this.emaFrameMs * 0.92 + dt * 1000.0 * 0.08;

    // Physical EV100 eye-adaptation / auto-exposure
    if (this.quality.autoExposure) {
      this.camera.getWorldDirection(this._viewDir);
      const windowDot = Math.max(0, this._viewDir.dot(this._windowWallDir));
      const shadeDot = Math.max(0, -this._viewDir.x);
      const sunDot = Math.max(0, this._viewDir.dot(this.sunDirection));

      const targetEV =
        this.baseEV100 +
        Math.pow(windowDot, 1.4) * 0.55 +
        Math.pow(sunDot, 3.0) * 0.16 -
        Math.pow(1.0 - shadeDot, 2.0) * 0.22;

      const adaptTau = targetEV > this.currentEV100 ? 0.35 : 0.7;
      const alpha = 1.0 - Math.exp(-dt / adaptTau);
      this.currentEV100 += (targetEV - this.currentEV100) * alpha;

      const exposure = Math.pow(2.0, 7.85 - this.currentEV100) * 0.96;
      this.renderer.toneMappingExposure = THREE.MathUtils.clamp(exposure, 0.68, 1.2);

      if (this.highGradePass) {
        this.highGradePass.uniforms.veilingGlare.value =
          Math.pow(windowDot, 2.2) * 0.5 + Math.pow(sunDot, 4.0) * 0.4;
      }
    }

    if (this.highGradePass?.enabled) {
      this.highGradePass.uniforms.time.value = elapsed;
    }
  }

  applyQuality(qualityConfig) {
    const prevPcss = !!this.quality.pcssShadows;
    this.quality = qualityConfig;

    this.renderer.shadowMap.enabled = qualityConfig.shadows;
    const nextShadowType = qualityConfig.pcssShadows
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    if (this.renderer.shadowMap.type !== nextShadowType || prevPcss !== !!qualityConfig.pcssShadows) {
      this.renderer.shadowMap.type = nextShadowType;
      this.scene.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => (m.needsUpdate = true));
          } else {
            obj.material.needsUpdate = true;
          }
        }
      });
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.environmentIntensity = qualityConfig.envIntensity;

    if (qualityConfig.id === 'high') {
      this._ensureHighPipeline();
      if (this.highGtaoPass) this.highGtaoPass.enabled = !!qualityConfig.ao;
      if (this.highBloomPass) this.highBloomPass.enabled = !!qualityConfig.bloom;
      if (this.highGradePass) this.highGradePass.enabled = !!qualityConfig.lensEffects;
      if (this.highSmaaPass) this.highSmaaPass.enabled = !!qualityConfig.smaa;
    } else if (qualityConfig.id === 'standard') {
      this._ensureStandardPipeline();
      const stdSamples = Math.min(4, this.renderer.capabilities.maxSamples || 0);
      if (this.composer.renderTarget2.samples !== stdSamples) {
        this.composer.renderTarget2.samples = stdSamples;
        this.composer.renderTarget2.dispose();
      }
      if (this.bloomPass) this.bloomPass.enabled = !!qualityConfig.bloom;
      if (this.gradePass) this.gradePass.enabled = !!qualityConfig.bloom;
      this.renderer.toneMappingExposure = 1.06;
      this.scene.environment = this.defaultEnvRT.texture;
    } else {
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.gradePass) this.gradePass.enabled = false;
      this.renderer.toneMappingExposure = 1.12;
      this.scene.environment = this.defaultEnvRT.texture;
    }
    this.applySize();
  }

  applySize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.quality.id === 'high' && this.highComposer) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.highComposer.setPixelRatio(dpr);
      this.highComposer.setSize(w, h);
    } else if (this.quality.id === 'lite') {
      // Lite: crisp fixed pixel budget — never reallocates WebGL backbuffer mid-scroll
      const isCoarse =
        window.matchMedia?.('(pointer: coarse)').matches || w <= 768;
      const pixelBudget = isCoarse ? 650000 : 1250000;
      const maxLiteDpr = isCoarse ? 1.35 : this.quality.maxDpr;
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        maxLiteDpr,
        Math.sqrt(pixelBudget / Math.max(1, w * h))
      );
      this.renderer.setPixelRatio(Math.max(1, dpr));
      this.renderer.setSize(w, h, false);
    } else {
      this._ensureStandardPipeline();
      const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.bloomPass.resolution.set(w, h);
    }
  }

  /**
   * Pre-compiles ALL scene shaders and uploads EVERY texture to GPU memory behind the preloader
   * so scrolling to the Register, Notice Board, or any table causes ZERO mid-tour stalls.
   */
  prewarmScene(tempVisibleObjects = [], extraTextures = [], onBeforeWarmRender = null, onAfterWarmRender = null) {
    const prevVis = tempVisibleObjects.map((obj) => (obj ? obj.visible : false));
    tempVisibleObjects.forEach((obj) => {
      if (obj) obj.visible = true;
    });
    if (onBeforeWarmRender) onBeforeWarmRender();

    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // ignore shader compile quirks on exotic drivers
    }

    // Pre-upload every unique texture across VISIBLE subtrees only (never uploads hidden High/tier2 groups in Lite)
    const seen = new Set();
    const mapKeys = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
    const visitVisible = (obj) => {
      if (!obj || !obj.visible) return;
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const key of mapKeys) {
            const tex = m[key];
            if (tex && tex.isTexture && !seen.has(tex)) {
              seen.add(tex);
              try {
                this.renderer.initTexture(tex);
              } catch {
                // ignore individual texture init errors
              }
            }
          }
        }
      }
      for (let i = 0; i < obj.children.length; i++) {
        visitVisible(obj.children[i]);
      }
    };
    visitVisible(this.scene);

    // Explicitly upload custom shader uniform textures (e.g. ChalkboardWriter art/reveal maps)
    for (const tex of extraTextures) {
      if (tex && tex.isTexture && !seen.has(tex)) {
        seen.add(tex);
        try {
          this.renderer.initTexture(tex);
        } catch {
          // ignore
        }
      }
    }

    // Render 2 silent warm-up frames while still behind the preloader curtain
    this.render();
    this.render();

    if (onAfterWarmRender) onAfterWarmRender();
    tempVisibleObjects.forEach((obj, i) => {
      if (obj) obj.visible = prevVis[i];
    });
  }

  render() {
    // Standard: the sun is fixed and only gentle motion casts changing shadows,
    // so refreshing the shadow map on every second frame looks the same.
    const standard = this.quality.id === 'standard';
    this.renderer.shadowMap.autoUpdate = !standard;
    if (standard) {
      this._shadowFrame = !this._shadowFrame;
      if (this._shadowFrame) this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.quality.id === 'high' && this.highComposer) {
      this.highComposer.render();
    } else if (this.quality.bloom && this.composer) {
      // Keep the scene on the same (multisampled) buffer every frame.
      this.composer.writeBuffer = this.composer.renderTarget1;
      this.composer.readBuffer = this.composer.renderTarget2;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  getRenderStats() {
    const info = this.renderer.info;
    const useHighSceneStats = this.quality.id === 'high' && this.highComposer && this.lastSceneCalls > 0;
    return {
      quality: this.quality.id,
      dpr: this.renderer.getPixelRatio(),
      exposure: Number(this.renderer.toneMappingExposure.toFixed(3)),
      ev100: Number(this.currentEV100.toFixed(2)),
      calls: useHighSceneStats ? this.lastSceneCalls : info.render.calls,
      triangles: useHighSceneStats ? this.lastSceneTriangles : info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      emaFrameMs: Number(this.emaFrameMs.toFixed(2)),
    };
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.highGtaoPass?.dispose?.();
    this.highComposer?.dispose();
    this.composer?.dispose();
    this.defaultEnvRT?.dispose();
    this.customEnvRT?.dispose();
    this.pmrem?.dispose();
    this.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose?.());
        } else {
          obj.material?.dispose?.();
        }
      }
    });
    this.renderer.dispose();
  }
}
