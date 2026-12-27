import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { LIGHTING_MODES, DEFAULT_LIGHTING_MODE } from '../config/lighting.js';
import { ROOM, getDeskPosition } from '../config/room.js';

let rectAreaInited = false;

/**
 * Physically based multi-bounce classroom lighting rig:
 * - High mode (Gates 1 & 2): Balanced, realistic photographic daylight — warm golden afternoon sun
 *   and crisp cool-sky clear morning sun, calibrated window portals, warm inverse-square floor bounce,
 *   soft 4500–5800K ceiling tube spill, PCSS contact-hardening shadows, and EV100 auto-exposure.
 * - Standard mode: Crisp 1024x1024 PCFSoft shadows, fast multi-bounce window & ceiling PointLights (untouched).
 * - Lite mode: Calibrated bright daylight balance with zero shadow/area-light overhead (untouched).
 */
export class LightingRig {
  constructor(scene, engine, qualityConfig) {
    this.scene = scene;
    this.engine = engine;
    this.quality = qualityConfig;
    this.modeId = DEFAULT_LIGHTING_MODE;

    if (qualityConfig.rectAreaLights && !rectAreaInited) {
      RectAreaLightUniformsLib.init();
      rectAreaInited = true;
    }

    const { halfW, height, windowSillY, windowTopY } = ROOM;
    const winH = windowTopY - windowSillY;
    const winMidY = (windowSillY + windowTopY) / 2;

    // 1. Key Sunlight (casts crisp diagonal window-frame shadows across desks & matte wood floor)
    this.sun = new THREE.DirectionalLight(0xffe4bc, 5.8);
    this.sun.castShadow = qualityConfig.shadows;
    this.sun.shadow.mapSize.set(qualityConfig.shadowMapSize, qualityConfig.shadowMapSize);
    this.sun.shadow.camera.near = 4;
    this.sun.shadow.camera.far = 30;
    this.sun.shadow.camera.left = -6.8;
    this.sun.shadow.camera.right = 6.8;
    this.sun.shadow.camera.top = 5.4;
    this.sun.shadow.camera.bottom = -5.4;
    this.sun.shadow.bias = -0.00028;
    this.sun.shadow.normalBias = 0.018;
    this.sun.shadow.radius = qualityConfig.pcssShadows ? 1.85 : 1.0;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // 2. Airy Multi-Bounce Indoor Hemisphere GI
    this.hemi = new THREE.HemisphereLight(0xebeef2, 0xa68362, 1.12);
    this.scene.add(this.hemi);

    // 3. Physical Window Portal RectAreaLights (High mode only)
    this.windowPortals = [-2.0, 2.0].map((wz) => {
      const rect = new THREE.RectAreaLight(0xfff5e6, 2.2, 3.75, winH - 0.12);
      rect.position.set(-halfW + 0.06, winMidY, wz);
      rect.lookAt(1.5, 0.85, wz);
      rect.visible = !!qualityConfig.rectAreaLights;
      this.scene.add(rect);
      return rect;
    });

    // 4. Physical Overhead Fluorescent Strip RectAreaLights (High mode only)
    this.fluorescentAreaLights = [[0.0, height - 0.09, 0.25]].map(([fx, fy, fz]) => {
      const rect = new THREE.RectAreaLight(0xf4f8ff, 1.1, 4.4, 4.2);
      rect.position.set(fx, fy, fz);
      rect.lookAt(fx, 0, fz);
      rect.visible = !!qualityConfig.rectAreaLights;
      this.scene.add(rect);
      return rect;
    });

    // 5. Fast Window Fill Lights (Lite & Standard)
    this.fastWindowFills = [-2.0, 1.8].map((wz) => {
      const pl = new THREE.PointLight(0xfff4e2, 1.35, 11.5, 1.25);
      pl.position.set(-halfW + 0.85, winMidY + 0.1, wz);
      pl.visible = !qualityConfig.rectAreaLights;
      this.scene.add(pl);
      return pl;
    });

    // 6. Warm Sunlit Floor-Bounce GI
    this.floorBounce = new THREE.PointLight(0xffd5a6, 1.65, 12.0, 1.3);
    this.floorBounce.position.set(-1.6, 0.55, 0.4);
    this.scene.add(this.floorBounce);

    this.frontBounce = new THREE.PointLight(0xffddb8, 1.15, 10.5, 1.35);
    this.frontBounce.position.set(-1.4, 0.82, -2.5);
    this.scene.add(this.frontBounce);

    // 7. Overhead Ceiling Fluorescent PointLight Bounce
    this.ceilingBounceLights = [
      [0.0, height - 0.28, -1.15],
      [0.0, height - 0.28, 1.95],
    ].map(([fx, fy, fz]) => {
      const pl = new THREE.PointLight(0xf4f8ff, 1.45, 9.5, 1.35);
      pl.position.set(fx, fy, fz);
      this.scene.add(pl);
      return pl;
    });

    // 8. Soft Corridor Daylight Bleed from Right-Side Transom Windows
    this.corridorFill = new THREE.DirectionalLight(0xdce8f5, 0.62);
    this.corridorFill.position.set(8.5, 2.9, 0.5);
    this.corridorFill.target.position.set(-1.5, 1.0, -0.5);
    this.scene.add(this.corridorFill);
    this.scene.add(this.corridorFill.target);

    // 9. Soft Chalkboard & Front-Wall GI Fill
    this.boardFill = new THREE.PointLight(0xfff6ea, 0.45, 8.5, 1.4);
    this.boardFill.position.set(0.0, 2.35, -3.2);
    this.scene.add(this.boardFill);

    // 10. Dynamic Studio Accent Rim Light (zero-shadow; glides gently onto the active Table 01-09 apparatus)
    this.tableStudioRim = new THREE.PointLight(0xfff4e0, 0.0, 2.1, 2.0);
    this.tableStudioRim.position.set(0, ROOM.deskHeight + 0.48, 0);
    // Keep visibility constant per quality mode so Three.js NEVER recompiles shaders mid-scroll
    this.tableStudioRim.visible = qualityConfig.id !== 'lite';
    this.scene.add(this.tableStudioRim);
    this._rimTargetPos = new THREE.Vector3(0, ROOM.deskHeight + 0.48, 0);

    this.applyMode(this.modeId);
  }

  applyMode(modeId) {
    const preset = LIGHTING_MODES[modeId] || LIGHTING_MODES[DEFAULT_LIGHTING_MODE];
    this.modeId = preset.id;
    const isLite = this.quality.id === 'lite';
    const isHigh = this.quality.id === 'high';
    const isMorning = preset.id === 'morning';
    const useArea = !!this.quality.rectAreaLights;

    if (isHigh) {
      // -----------------------------------------------------------------------
      // HIGH MODE (Gate 7): Photographic Sun/Window Contrast Rebuild
      // Hard directional sun + blown-out daylight windows + real v4 Cycles GI
      // carrying indirect bounce (redundant fake-GI fill lights trimmed ~70%)
      // -----------------------------------------------------------------------
      this.scene.fog = new THREE.Fog(
        isMorning ? 0xd2e2f2 : 0xdcd0c0,
        isMorning ? 30 : 28,
        isMorning ? 72 : 66
      );
      // Crisp speculars on steel desk legs/glass while floor (0.14) & ceiling (0.08) stay matte
      this.scene.environmentIntensity = isMorning ? 0.42 : 0.36;

      // EV100 physical camera exposure + gentle optical halation on blown-out windows (> 1.55)
      this.engine.setBaseEV100(isMorning ? 7.82 : 7.88, isMorning);
      this.engine.renderer.toneMappingExposure = isMorning ? 0.96 : 0.94;
      this.engine.setBloomParams(0.14, 0.52, 1.55);

      // Sun: Hard Warm Golden Afternoon (~3700K) vs. Crisp Clear Morning (~5800K)
      this.sun.color.setHex(isMorning ? 0xfff6e8 : 0xffcb80);
      this.sun.intensity = isMorning ? 15.5 : 17.5;
      if (isMorning) {
        this.sun.position.set(-14.2, 5.4, 2.1);
        this.sun.target.position.set(1.3, 0.35, -1.2);
      } else {
        this.sun.position.set(-15.8, 4.1, 2.9);
        this.sun.target.position.set(1.2, 0.35, -1.6);
      }
      this.sun.target.updateMatrixWorld();
      this.sun.shadow.radius = this.quality.pcssShadows ? 1.65 : 1.0;
      this.sun.shadow.bias = -0.00045;
      this.sun.shadow.normalBias = 0.032;
      this.engine.setSunLight(this.sun);

      // Subtle sky-to-floor ambient support (v4 4K HDR lightmap + 24-pt SH carry main GI)
      this.hemi.color.setHex(isMorning ? 0xdcebfa : 0xd6dfe8);
      this.hemi.groundColor.setHex(isMorning ? 0x94806a : 0x8a6646);
      this.hemi.intensity = isMorning ? 0.26 : 0.18;

      // Restrained window portal RectAreaLights for soft directional wrap near windows
      this.windowPortals.forEach((rect) => {
        rect.color.setHex(isMorning ? 0xedf6ff : 0xffe8ca);
        rect.intensity = isMorning ? 0.65 : 0.55;
        rect.visible = true;
      });

      // Subtle overhead fluorescent tube fill
      this.fluorescentAreaLights.forEach((rect) => {
        rect.color.setHex(isMorning ? 0xf2f7ff : 0xfff5e6);
        rect.intensity = isMorning ? 0.14 : 0.12;
        rect.visible = true;
      });

      this.fastWindowFills.forEach((pl) => {
        pl.visible = false;
        pl.intensity = 0;
      });

      // Restrained warm floor bounce (no longer double-counting baked Cycles GI)
      this.floorBounce.color.setHex(isMorning ? 0xffe5c2 : 0xffce94);
      this.floorBounce.intensity = isMorning ? 0.20 : 0.22;
      this.floorBounce.distance = 11.5;
      this.floorBounce.decay = 1.6;
      this.floorBounce.visible = true;

      this.frontBounce.color.setHex(isMorning ? 0xffe8ca : 0xffd6a4);
      this.frontBounce.intensity = isMorning ? 0.10 : 0.12;
      this.frontBounce.distance = 10.0;
      this.frontBounce.decay = 1.6;
      this.frontBounce.visible = true;

      // Minimal ceiling fill so acoustic tiles keep natural tonal falloff
      this.ceilingBounceLights.forEach((pl) => {
        pl.color.setHex(isMorning ? 0xf2f7ff : 0xfff4e4);
        pl.intensity = isMorning ? 0.12 : 0.08;
        pl.visible = true;
      });

      // Subtle cool corridor daylight bleed from right transoms
      this.corridorFill.color.setHex(isMorning ? 0xd6e8fa : 0xcadcf0);
      this.corridorFill.intensity = isMorning ? 0.14 : 0.10;
      this.corridorFill.visible = true;

      // Minimal chalkboard readability fill
      this.boardFill.color.setHex(isMorning ? 0xf2f7ff : 0xfff3e2);
      this.boardFill.intensity = isMorning ? 0.08 : 0.06;
      this.boardFill.visible = true;
      return;
    }

    // -------------------------------------------------------------------------
    // LITE & STANDARD MODES: 100% UNTOUCHED
    // -------------------------------------------------------------------------
    this.scene.background = new THREE.Color(preset.bgHex);
    this.scene.fog = new THREE.Fog(preset.fogHex, preset.fogNear, preset.fogFar);

    this.engine.renderer.toneMappingExposure = isLite ? preset.liteExposure : preset.exposure * 0.91;
    this.engine.setBloomParams(preset.bloomStrength, preset.bloomRadius, preset.bloomThreshold);

    this.sun.color.setHex(preset.sunColor);
    this.sun.intensity = isLite ? preset.liteSunIntensity : preset.sunIntensity;
    this.sun.position.set(...preset.sunPosition);
    this.sun.target.position.set(...preset.sunTarget);
    this.sun.target.updateMatrixWorld();
    this.sun.shadow.radius = 1.0;
    this.sun.shadow.bias = -0.00028;
    this.sun.shadow.normalBias = 0.018;
    this.engine.setSunLight(this.sun);

    this.hemi.color.setHex(preset.hemiSky);
    this.hemi.groundColor.setHex(preset.hemiGround);
    this.hemi.intensity = isLite ? preset.liteHemiIntensity : preset.hemiIntensity * 0.88;

    this.windowPortals.forEach((rect) => {
      rect.color.setHex(preset.windowPortalColor);
      rect.intensity = preset.windowPortalIntensity;
      rect.visible = useArea;
    });

    this.fluorescentAreaLights.forEach((rect) => {
      rect.color.setHex(preset.fluorescentColor);
      rect.intensity = preset.fluorescentAreaIntensity;
      rect.visible = useArea;
    });

    this.fastWindowFills.forEach((pl, idx) => {
      pl.color.setHex(preset.windowPortalColor);
      if (isLite) {
        pl.visible = idx === 0;
        pl.intensity = idx === 0 ? preset.fastWindowFillIntensity * 1.15 : 0;
      } else {
        pl.visible = !useArea;
        pl.intensity = preset.fastWindowFillIntensity;
      }
    });

    this.floorBounce.color.setHex(preset.floorBounceColor);
    this.floorBounce.intensity = isLite ? 0 : preset.floorBounceIntensity;
    this.floorBounce.distance = 12.0;
    this.floorBounce.decay = 1.3;
    this.floorBounce.visible = !isLite;

    this.frontBounce.color.setHex(preset.floorBounceColor);
    this.frontBounce.intensity = useArea ? preset.floorBounceIntensity * 0.38 : 0;
    this.frontBounce.distance = 10.5;
    this.frontBounce.decay = 1.35;
    this.frontBounce.visible = useArea;

    this.ceilingBounceLights.forEach((pl, idx) => {
      pl.color.setHex(preset.fluorescentColor);
      if (isLite) {
        pl.intensity = 0;
        pl.visible = false;
      } else if (!useArea) {
        pl.visible = idx === 0;
        pl.intensity = idx === 0 ? preset.fluorescentPointIntensity * 1.25 : 0;
      } else {
        pl.visible = true;
        pl.intensity = preset.fluorescentPointIntensity * 0.32;
      }
    });

    this.corridorFill.color.setHex(preset.corridorFillColor);
    this.corridorFill.intensity = isLite ? 0 : preset.corridorFillIntensity;
    this.corridorFill.visible = !isLite;

    this.boardFill.color.setHex(preset.boardFillColor);
    this.boardFill.intensity = isLite ? 0.18 : preset.boardFillIntensity;
    this.boardFill.visible = true;
  }


  /**
   * Smoothly positions and fades a subtle studio 3/4 rim light behind the active lab apparatus
   * so brass, steel, and cast-iron instruments catch crisp studio edge highlights in close-up.
   */
  updateTableStudioLight(activeSim, dt) {
    if (!this.tableStudioRim || !this.tableStudioRim.visible) return;
    const isLite = this.quality.id === 'lite';
    const targetIntensity = activeSim
      ? (isLite ? 0.45 : (this.modeId === 'morning' ? 0.56 : 0.64))
      : 0.0;
    const damp = 1 - Math.exp(-5.5 * dt);

    if (activeSim) {
      const [dx, dz] = getDeskPosition(activeSim.deskRow, activeSim.deskCol);
      this._rimTargetPos.set(dx - 0.34, ROOM.deskHeight + 0.46, dz - 0.34);
      if (this.tableStudioRim.intensity < 0.02) {
        this.tableStudioRim.position.copy(this._rimTargetPos);
      } else {
        this.tableStudioRim.position.lerp(this._rimTargetPos, damp);
      }
      this.tableStudioRim.color.setHex(this.modeId === 'morning' ? 0xf2f7ff : 0xffeacc);
    }

    this.tableStudioRim.intensity += (targetIntensity - this.tableStudioRim.intensity) * damp;
    if (this.tableStudioRim.intensity < 0.002) this.tableStudioRim.intensity = 0;
  }

  applyQuality(qualityConfig) {
    this.quality = qualityConfig;
    if (this.tableStudioRim) {
      this.tableStudioRim.visible = qualityConfig.id !== 'lite';
      if (qualityConfig.id === 'lite') this.tableStudioRim.intensity = 0;
    }
    if (qualityConfig.rectAreaLights && !rectAreaInited) {
      RectAreaLightUniformsLib.init();
      rectAreaInited = true;
    }
    this.sun.castShadow = qualityConfig.shadows;
    if (this.sun.shadow.mapSize.width !== qualityConfig.shadowMapSize) {
      this.sun.shadow.mapSize.set(qualityConfig.shadowMapSize, qualityConfig.shadowMapSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.applyMode(this.modeId);
  }
}
