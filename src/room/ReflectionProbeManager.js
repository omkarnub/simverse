import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { ROOM } from '../config/room.js';

/**
 * High-mode-only Gate 3 Multi-Zone Reflection Probe Manager + Parallax Box Projection.
 *
 * - Loads 3 Cycles-baked interior reflection probes per lighting mode:
 *   1. `front`  (chalkboard / stage area:  [0.0, 1.45, -2.8])
 *   2. `window` (sunlit window row:       [-2.1, 1.45,  0.2])
 *   3. `back`   (corridor / rear desks:   [ 1.5, 1.45,  2.8])
 * - Switches smoothly between zone probes as the camera moves across the room (with
 *   hysteresis so boundary crossings never flicker), while keeping `scene.background`
 *   locked to the crisp 2K outdoor HDRI sky.
 * - Provides `applyBoxProjection(material)` for parallax-correct room reflections on
 *   glass and metallic surfaces (floor & ceiling remain strictly matte per user lock).
 * - Completely inactive in Lite and Standard modes.
 */
export class ReflectionProbeManager {
  constructor(engine) {
    this.engine = engine;
    this.active = false;
    this.currentMode = 'golden';
    this.loaded = false;
    this.hasBakedProbes = false;
    this.loadingPromise = null;
    this.activeZoneId = null;

    this.zones = [
      { id: 'front', pos: new THREE.Vector3(0.0, 1.45, -2.8) },
      { id: 'window', pos: new THREE.Vector3(-2.1, 1.45, 0.2) },
      { id: 'back', pos: new THREE.Vector3(1.5, 1.45, 2.8) },
    ];

    this.pmremTargets = {
      golden: { front: null, window: null, back: null },
      morning: { front: null, window: null, back: null },
    };
    this.modePromises = { golden: null, morning: null };
    this._rgbe = new RGBELoader();
    this._rgbe.setDataType(THREE.HalfFloatType);

    // Shared uniforms for box-projected reflections (BPCEM) on glass/metal
    this.boxUniforms = {
      uProbeBoxMin: { value: new THREE.Vector3(-ROOM.halfW, 0.0, -ROOM.halfL) },
      uProbeBoxMax: { value: new THREE.Vector3(ROOM.halfW, ROOM.height, ROOM.halfL) },
      uProbePos: { value: new THREE.Vector3(0.0, 1.45, 0.0) },
    };
  }

  _loadModeProbes(modeId) {
    const mode = modeId === 'morning' ? 'morning' : 'golden';
    if (this.modePromises[mode]) return this.modePromises[mode];

    const loadProbe = (url) =>
      new Promise((resolve) => {
        this._rgbe.load(
          url,
          (tex) => {
            tex.mapping = THREE.EquirectangularReflectionMapping;
            const rt = this.engine.pmrem.fromEquirectangular(tex);
            tex.dispose();
            resolve(rt);
          },
          undefined,
          () => resolve(null)
        );
      });

    this.modePromises[mode] = Promise.all(
      this.zones.map((z) =>
        loadProbe(`./high/probe_${z.id}_${mode}_v4.hdr`)
          .then((rt) => rt || loadProbe(`./high/probe_${z.id}_${mode}_v3.hdr`))
          .then((rt) => {
            this.pmremTargets[mode][z.id] = rt;
          })
      )
    ).then(() => {
      const okGolden = this.zones.every((z) => Boolean(this.pmremTargets.golden[z.id]));
      const okMorning = this.zones.every((z) => Boolean(this.pmremTargets.morning[z.id]));
      this.hasBakedProbes = okGolden || okMorning;
    });

    return this.modePromises[mode];
  }

  async ensureLoaded(initialMode = 'golden') {
    this.currentMode = initialMode === 'morning' ? 'morning' : 'golden';
    if (this.loaded) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      await this._loadModeProbes(this.currentMode);
      if (!this.hasBakedProbes) {
        console.warn(
          '[SimVerse High] Gate 3 multi-zone reflection probes not found — using 2K outdoor HDRI reflection fallback.'
        );
      }
      this.loaded = true;
    })();

    return this.loadingPromise;
  }

  setActive(active) {
    this.active = !!active;
    if (!this.active) {
      this.activeZoneId = null;
    }
  }

  async ensureModeProbes(modeId) {
    if (!this.loaded) return;
    await this._loadModeProbes(modeId);
  }

  applyLighting(modeId) {
    const mode = modeId === 'morning' ? 'morning' : 'golden';
    this.currentMode = mode;
    this.activeZoneId = null;
    if (!this.modePromises[mode]) {
      this._loadModeProbes(mode).then(() => {
        if (this.active && this.currentMode === mode) {
          this.activeZoneId = null;
        }
      });
    }
  }

  update(cameraPos) {
    if (!this.active || !this.loaded || !this.hasBakedProbes) return;

    let bestZone = this.zones[0];
    let bestDistSq = cameraPos.distanceToSquared(bestZone.pos);

    for (let i = 1; i < this.zones.length; i++) {
      const d2 = cameraPos.distanceToSquared(this.zones[i].pos);
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestZone = this.zones[i];
      }
    }

    // Hysteresis: require being meaningfully closer before switching zones
    if (this.activeZoneId && this.activeZoneId !== bestZone.id) {
      const currentZone = this.zones.find((z) => z.id === this.activeZoneId);
      if (currentZone) {
        const curDistSq = cameraPos.distanceToSquared(currentZone.pos);
        if (bestDistSq > curDistSq - 0.65) {
          return;
        }
      }
    }

    if (this.activeZoneId !== bestZone.id) {
      const rt = this.pmremTargets[this.currentMode]?.[bestZone.id];
      if (rt) {
        this.activeZoneId = bestZone.id;
        this.boxUniforms.uProbePos.value.copy(bestZone.pos);
        this.engine.scene.environment = rt.texture;
        this.engine.scene.environmentRotation.set(0, 0, 0);
      }
    }
  }

  /**
   * Optional parallax-correct (box-projected) reflection patch for glass/metal materials
   * in High mode. Never applied to matte floor or ceiling.
   */
  applyBoxProjection(material) {
    if (!material || material.userData?.hasBoxProjection) return;
    material.userData = { ...(material.userData || {}), hasBoxProjection: true };
    const uniforms = this.boxUniforms;

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uProbeBoxMin = uniforms.uProbeBoxMin;
      shader.uniforms.uProbeBoxMax = uniforms.uProbeBoxMax;
      shader.uniforms.uProbePos = uniforms.uProbePos;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vBpcemWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vBpcemWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uProbeBoxMin;
           uniform vec3 uProbeBoxMax;
           uniform vec3 uProbePos;
           varying vec3 vBpcemWorldPos;
           vec3 bpcemDir(vec3 reflectVec, vec3 worldPos) {
             vec3 nrdir = normalize(reflectVec);
             vec3 rbmax = (uProbeBoxMax - worldPos) / max(abs(nrdir), vec3(0.0001)) * sign(nrdir);
             vec3 rbmin = (uProbeBoxMin - worldPos) / max(abs(nrdir), vec3(0.0001)) * sign(nrdir);
             vec3 rbminmax = vec3(
               (nrdir.x > 0.0) ? rbmax.x : rbmin.x,
               (nrdir.y > 0.0) ? rbmax.y : rbmin.y,
               (nrdir.z > 0.0) ? rbmax.z : rbmin.z
             );
             float fa = min(min(rbminmax.x, rbminmax.y), rbminmax.z);
             vec3 posonbox = worldPos + nrdir * max(fa, 0.0);
             return normalize(posonbox - uProbePos);
           }`
        )
        .replace(
          'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
          `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
           reflectVec = bpcemDir( reflectVec, vBpcemWorldPos );`
        );
    };
    material.needsUpdate = true;
  }

  dispose() {
    for (const mode of ['golden', 'morning']) {
      for (const z of this.zones) {
        this.pmremTargets[mode][z.id]?.dispose();
        this.pmremTargets[mode][z.id] = null;
      }
    }
  }
}
