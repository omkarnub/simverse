import * as THREE from 'three';
import { DESK_COLS, DESK_ROWS, ROOM } from '../config/room.js';
import { SIMS } from '../config/sims.js';

/**
 * Deterministic 32-bit PRNG (Mulberry32) so High-mode clutter placement
 * is 100% reproducible across reloads and camera presets.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gate 5.4: Verified Three.js 0.169.0 MeshStandardMaterial micro-wear & settled-dust hook.
 * Uses verified ShaderChunks (#include <common>, #include <begin_vertex>,
 * #include <color_fragment>, #include <roughnessmap_fragment>) and supports InstancedMesh.
 */
function applyPropWearShader(material, { dustStrength = 0.08, roughVar = 0.14 } = {}) {
  if (!material || !material.isMeshStandardMaterial || material.userData?.__highWearPatched) return;
  material.userData = material.userData || {};
  material.userData.__highWearPatched = true;

  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    shader.uniforms.uWearDust = { value: dustStrength };
    shader.uniforms.uWearRoughVar = { value: roughVar };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWearWorldPos;
        varying vec3 vWearWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wearLocalPos = vec4( transformed, 1.0 );
        vec3 wearLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          wearLocalPos = instanceMatrix * wearLocalPos;
          wearLocalNorm = mat3( instanceMatrix ) * wearLocalNorm;
        #endif
        vWearWorldPos = ( modelMatrix * wearLocalPos ).xyz;
        vWearWorldNormal = normalize( mat3( modelMatrix ) * wearLocalNorm );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWearDust;
        uniform float uWearRoughVar;
        varying vec3 vWearWorldPos;
        varying vec3 vWearWorldNormal;
        float wearHash( vec3 p ) {
          p = fract( p * 0.3183099 + vec3( 0.1, 0.2, 0.3 ) );
          p *= 17.0;
          return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
        }
        float wearNoise( vec3 p ) {
          vec3 i = floor( p );
          vec3 f = fract( p );
          f = f * f * ( 3.0 - 2.0 * f );
          float n000 = wearHash( i + vec3(0.0,0.0,0.0) );
          float n100 = wearHash( i + vec3(1.0,0.0,0.0) );
          float n010 = wearHash( i + vec3(0.0,1.0,0.0) );
          float n110 = wearHash( i + vec3(1.0,1.0,0.0) );
          float n001 = wearHash( i + vec3(0.0,0.0,1.0) );
          float n101 = wearHash( i + vec3(1.0,0.0,1.0) );
          float n011 = wearHash( i + vec3(0.0,1.0,1.0) );
          float n111 = wearHash( i + vec3(1.0,1.0,1.0) );
          float nx00 = mix( n000, n100, f.x );
          float nx10 = mix( n010, n110, f.x );
          float nx01 = mix( n001, n101, f.x );
          float nx11 = mix( n011, n111, f.x );
          float nxy0 = mix( nx00, nx10, f.y );
          float nxy1 = mix( nx01, nx11, f.y );
          return mix( nxy0, nxy1, f.z );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wearMacro = wearNoise( vWearWorldPos * 9.5 );
        float wearMicro = wearNoise( vWearWorldPos * 38.0 );
        float wearUp = smoothstep( 0.62, 0.96, vWearWorldNormal.y );
        float wearDustMask = wearUp * ( 0.45 + 0.55 * wearMacro ) * uWearDust;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.70, 0.65 ), wearDustMask );
        diffuseColor.rgb *= ( 0.96 + 0.08 * wearMicro );`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wearRNoise = ( wearNoise( vWearWorldPos * 16.0 ) - 0.5 ) * uWearRoughVar;
        float wearRDust = smoothstep( 0.65, 0.96, vWearWorldNormal.y ) * uWearDust * 0.65;
        roughnessFactor = clamp( roughnessFactor + wearRNoise + wearRDust, 0.24, 0.98 );`
      );
  };
  material.customProgramCacheKey = () => `simverse_high_prop_wear_${dustStrength}_${roughVar}`;
  material.needsUpdate = true;
}

/**
 * Gate 5.1–5.4: High-Mode-Only Seeded, Raycast-Snapped, GPU-Instanced & Micro-Worn Classroom Props.
 *
 * Lazy-loaded ONLY when High mode is selected (zero download & zero draw calls in Lite/Standard).
 * Honors user locks: zero ceiling fans, zero people, clean English labels (no Japanese text everywhere).
 */
export class HighLivedInProps {
  constructor(scene, loader) {
    this.scene = scene;
    this.loader = loader;
    this.group = new THREE.Group();
    this.group.name = 'HighGate5Props';
    this.group.visible = false;
    this.scene.add(this.group);

    this.loaded = false;
    this.loadingPromise = null;
    this.active = false;
    this.seed = 20260501;

    this._raycaster = new THREE.Raycaster();
    this._rayOrigin = new THREE.Vector3();
    this._downDir = new THREE.Vector3(0, -1, 0);
    this._ownedGeometries = new Set();
    this._ownedMaterials = new Set();
    this._ownedTextures = new Set();

    this.stats = {
      seed: this.seed,
      totalPlaced: 0,
      raySnapped: 0,
      fallbackPlaced: 0,
      deskStates: { active: 0, tidy: 0, messy: 0, empty: 0 },
      heroExtras: 0,
      instancedBatches: 0,
      wearPatchedMaterials: 0,
    };
  }

  _trackGeo(geo) {
    if (geo) this._ownedGeometries.add(geo);
    return geo;
  }

  _trackMat(mat, wearOpts = null) {
    if (mat) {
      this._ownedMaterials.add(mat);
      if (wearOpts) {
        applyPropWearShader(mat, wearOpts);
        this.stats.wearPatchedMaterials += 1;
      }
    }
    return mat;
  }

  _trackTex(tex) {
    if (tex) this._ownedTextures.add(tex);
    return tex;
  }

  _loadGlb(url) {
    return new Promise((resolve) => {
      if (!this.loader?.gltfLoader) {
        resolve(null);
        return;
      }
      this.loader.gltfLoader.load(
        url,
        (gltf) => resolve(gltf.scene || null),
        undefined,
        () => {
          console.warn(`[SimVerse High] Gate 5 prop missing: ${url}`);
          resolve(null);
        }
      );
    });
  }

  /**
   * Normalizes a loaded GLB prototype into a clean centered, floor-snapped (minY = 0) wrapper
   * scaled to a target real-world size (either height or max dimension in meters).
   */
  _normalizePrototype(rawScene, targetSize, mode = 'max') {
    const wrapper = new THREE.Group();
    rawScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const ref = mode === 'height' ? Math.max(size.y, 0.0001) : Math.max(size.x, size.y, size.z, 0.0001);
    const scale = targetSize / ref;

    rawScene.scale.multiplyScalar(scale);
    rawScene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    rawScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      this._trackGeo(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        this._ownedMaterials.add(m);
        if (!m.isMeshStandardMaterial) return;
        m.envMapIntensity = Math.min(m.envMapIntensity ?? 0.6, 0.55);
        m.roughness = Math.max(m.roughness ?? 0.65, 0.32);
        applyPropWearShader(m, { dustStrength: 0.065, roughVar: 0.14 });
        this.stats.wearPatchedMaterials += 1;
      });
    });

    wrapper.add(rawScene);
    wrapper.updateMatrixWorld(true);
    return wrapper;
  }

  /**
   * Gate 5.3: Converts a normalized GLB prototype + array of world transforms into
   * GPU-instanced meshes (1 draw call per unique sub-mesh across all placements).
   */
  _addInstancedPrototype(proto, transforms) {
    if (!proto || !transforms.length) return;
    proto.updateMatrixWorld(true);

    const parts = [];
    proto.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.material) return;
      parts.push({
        geometry: obj.geometry,
        material: obj.material,
        localMatrix: obj.matrixWorld.clone(),
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
      });
    });

    const dummy = new THREE.Object3D();
    const combined = new THREE.Matrix4();

    parts.forEach((part) => {
      const inst = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
      inst.castShadow = part.castShadow;
      inst.receiveShadow = part.receiveShadow;

      transforms.forEach((t, idx) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(t.rotX || 0, t.rotY || 0, t.rotZ || 0);
        dummy.scale.setScalar(t.scaleMul ?? 1.0);
        dummy.updateMatrix();
        combined.multiplyMatrices(dummy.matrix, part.localMatrix);
        inst.setMatrixAt(idx, combined);
      });

      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.group.add(inst);
      this.stats.instancedBatches += 1;
    });

    this.stats.totalPlaced += transforms.length;
  }

  /**
   * Helper to build an InstancedMesh for simple procedural geometry with optional per-instance colors.
   */
  _addInstancedProcedural(geometry, material, transforms, { castShadow = true, receiveShadow = true } = {}) {
    if (!transforms.length) return null;
    const inst = new THREE.InstancedMesh(geometry, material, transforms.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    let hasColors = false;

    transforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.rotX || 0, t.rotY || 0, t.rotZ || 0);
      if (Array.isArray(t.scale)) {
        dummy.scale.set(t.scale[0], t.scale[1], t.scale[2]);
      } else {
        dummy.scale.setScalar(t.scale ?? 1.0);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      if (t.color !== undefined) {
        tmpColor.setHex(t.color);
        inst.setColorAt(idx, tmpColor);
        hasColors = true;
      }
    });

    inst.instanceMatrix.needsUpdate = true;
    if (hasColors && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    this.group.add(inst);
    this.stats.instancedBatches += 1;
    return inst;
  }

  /**
   * Collects support meshes already in the scene for vertical raycast snapping.
   * Excludes clutter sub-groups so desktop items snap to actual desk surfaces.
   */
  _collectSupportTargets() {
    this.scene.updateMatrixWorld(true);
    const deskTargets = [];
    const stageTargets = [];
    const floorTargets = [];

    const furniture = this.scene.getObjectByName('ClassroomFurniture');
    if (furniture) {
      furniture.traverse((obj) => {
        if (!obj.isMesh) return;
        let p = obj.parent;
        while (p && p !== furniture) {
          if (p.name === 'FurnitureClutterTier2' || p.name === 'FurnitureClutterTier3') return;
          p = p.parent;
        }
        deskTargets.push(obj);
      });
    }

    const stage = this.scene.getObjectByName('ChalkboardStage');
    if (stage) {
      stage.traverse((obj) => {
        if (obj.isMesh) stageTargets.push(obj);
      });
    }

    const shell = this.scene.getObjectByName('RoomShell');
    if (shell) {
      shell.traverse((obj) => {
        if (obj.isMesh) floorTargets.push(obj);
      });
    }

    return { deskTargets, stageTargets, floorTargets };
  }

  /**
   * Casts a downward ray from (x, probeY, z) onto target meshes and returns the highest hit
   * within [minY, maxY], falling back to fallbackY when no surface is hit.
   */
  _snapY(x, z, probeY, targets, minY, maxY, fallbackY, yBias = 0.0008) {
    if (targets && targets.length > 0) {
      this._rayOrigin.set(x, probeY, z);
      this._raycaster.set(this._rayOrigin, this._downDir);
      this._raycaster.near = 0;
      this._raycaster.far = Math.max(0.2, probeY - minY + 0.15);
      const hits = this._raycaster.intersectObjects(targets, false);
      for (let i = 0; i < hits.length; i++) {
        const hy = hits[i].point.y;
        if (hy >= minY && hy <= maxY) {
          this.stats.raySnapped += 1;
          return hy + yBias;
        }
      }
    }
    this.stats.fallbackPlaced += 1;
    return fallbackY;
  }

  _createRuledSheetTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f2efe6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(120, 110, 95, 0.035)';
    for (let i = 0; i < 180; i++) {
      ctx.fillRect((i * 53) % 256, (i * 97) % 360, 2, 2);
    }

    ctx.strokeStyle = 'rgba(72, 102, 138, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 42);
    ctx.lineTo(238, 42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 120, 152, 0.24)';
    ctx.lineWidth = 1;
    for (let y = 58; y < 340; y += 16) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(238, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(182, 82, 76, 0.30)';
    ctx.beginPath();
    ctx.moveTo(36, 16);
    ctx.lineTo(36, 344);
    ctx.stroke();

    ctx.fillStyle = '#3c4048';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('MECH LAB — NOTES', 44, 34);
    ctx.strokeStyle = 'rgba(55, 60, 68, 0.55)';
    ctx.lineWidth = 1.2;
    const lineLengths = [150, 132, 164, 98, 145, 112, 156, 86];
    lineLengths.forEach((len, idx) => {
      const y = 69 + idx * 16;
      ctx.beginPath();
      ctx.moveTo(44, y);
      ctx.lineTo(44 + len, y + (idx % 2 === 0 ? -1 : 1));
      ctx.stroke();
    });

    ctx.strokeStyle = 'rgba(48, 56, 68, 0.65)';
    ctx.beginPath();
    ctx.moveTo(56, 252);
    ctx.lineTo(156, 252);
    ctx.lineTo(156, 204);
    ctx.closePath();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  _createNoticeCardTexture(title, lines, bgHex = '#f5f1e4', accentHex = '#2e4a66') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = accentHex;
    ctx.fillRect(14, 14, 228, 30);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(title, 22, 34);

    ctx.fillStyle = '#2d3138';
    ctx.font = '12px sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 20, 72 + idx * 24);
    });

    ctx.strokeStyle = 'rgba(45, 49, 56, 0.22)';
    ctx.beginPath();
    ctx.moveTo(18, 290);
    ctx.lineTo(238, 290);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._trackTex(tex);
  }

  async ensureLoaded() {
    if (this.loaded) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const [
        rawBag,
        rawTote,
        rawOutlets,
        rawPencil,
        rawChalk,
        rawBook,
        rawThermos,
      ] = await Promise.all([
        this._loadGlb('./high/props/school_bag.glb'),
        this._loadGlb('./high/props/tote_bag.glb'),
        this._loadGlb('./high/props/wall_outlets.glb'),
        this._loadGlb('./high/props/pencil.glb'),
        this._loadGlb('./high/props/chalk.glb'),
        this._loadGlb('./high/props/open_book_hi.glb'),
        this._loadGlb('./high/props/thermos_v2.glb').then((g) => g || this._loadGlb('./high/props/thermos.glb')),
      ]);

      const schoolBag = rawBag ? this._normalizePrototype(rawBag, 0.42, 'height') : null;
      const toteBag = rawTote ? this._normalizePrototype(rawTote, 0.36, 'height') : null;
      const outlets = rawOutlets ? this._normalizePrototype(rawOutlets, 0.16, 'max') : null;
      const pencil = rawPencil ? this._normalizePrototype(rawPencil, 0.175, 'max') : null;
      const chalk = rawChalk ? this._normalizePrototype(rawChalk, 0.085, 'max') : null;
      const openBook = rawBook ? this._normalizePrototype(rawBook, 0.32, 'max') : null;
      const thermos = rawThermos ? this._normalizePrototype(rawThermos, 0.245, 'height') : null;

      const rand = mulberry32(this.seed);
      const jitter = (amp) => (rand() - 0.5) * 2 * amp;

      const { deskTargets, stageTargets, floorTargets } = this._collectSupportTargets();

      // Collect transforms per GLB prototype for GPU instancing (Gate 5.3)
      const bagTransforms = [];
      const toteTransforms = [];
      const outletTransforms = [];
      const pencilTransforms = [];
      const chalkTransforms = [];
      const bookTransforms = [];
      const thermosTransforms = [];
      const ruledSheetTransforms = [];
      const underlayTransforms = [];

      const ruledTex = this._createRuledSheetTexture();
      const ruledSheetGeo = this._trackGeo(new THREE.BoxGeometry(0.185, 0.0025, 0.255));
      const ruledSheetMat = this._trackMat(
        new THREE.MeshStandardMaterial({ map: ruledTex, roughness: 0.92, metalness: 0.0 }),
        { dustStrength: 0.04, roughVar: 0.08 }
      );
      const underlayGeo = this._trackGeo(new THREE.BoxGeometry(0.24, 0.0018, 0.175));
      const underlayMat = this._trackMat(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.44, metalness: 0.02 }),
        { dustStrength: 0.05, roughVar: 0.12 }
      );
      const underlayColors = [0x3b6e68, 0x455873, 0x8f6b47];

      // Identify non-hero desks so we never collide with the 9 interactive lab stations
      const heroSet = new Set(SIMS.map((s) => `${s.deskRow},${s.deskCol}`));
      const freeDesks = [];
      for (let r = 0; r < DESK_ROWS.length; r++) {
        for (let c = 0; c < DESK_COLS.length; c++) {
          if (!heroSet.has(`${r},${c}`)) {
            freeDesks.push({ r, c, x: DESK_COLS[c], z: DESK_ROWS[r] });
          }
        }
      }

      const fallbackDeskY = ROOM.deskHeight + 0.002;
      const stageY = ROOM.stageH;
      const fallbackPodiumY = stageY + 0.979;
      const podiumX = 0.05;
      const podiumZ = -3.72;

      // 1. Weighted desk states across non-hero desks (35% active, 25% tidy, 25% messy, 15% empty)
      freeDesks.forEach((d, idx) => {
        const roll = rand();
        let state = 'empty';
        if (roll < 0.35) state = 'active';
        else if (roll < 0.60) state = 'tidy';
        else if (roll < 0.85) state = 'messy';
        this.stats.deskStates[state] += 1;

        if (state === 'empty') return;

        if (state === 'active' || state === 'messy') {
          const bx = d.x + 0.04 + jitter(0.03);
          const bz = d.z + 0.04 + jitter(0.03);
          const by = this._snapY(bx, bz, 1.2, deskTargets, 0.65, 0.80, fallbackDeskY);
          bookTransforms.push({ x: bx, y: by, z: bz, rotY: Math.PI + jitter(0.24) });

          const px = bx + 0.14 + jitter(0.025);
          const pz = bz + 0.04 + jitter(0.03);
          const py = this._snapY(px, pz, 1.2, deskTargets, 0.65, 0.80, fallbackDeskY) + 0.004;
          pencilTransforms.push({ x: px, y: py, z: pz, rotX: Math.PI / 2, rotY: jitter(1.1) });

          const sx = d.x - 0.16 + jitter(0.02);
          const sz = d.z + 0.02 + jitter(0.025);
          const sy = this._snapY(sx, sz, 1.2, deskTargets, 0.65, 0.80, fallbackDeskY);
          ruledSheetTransforms.push({ x: sx, y: sy + 0.0014, z: sz, rotY: jitter(0.22) });
        }

        if (state === 'tidy' || (state === 'active' && rand() < 0.55)) {
          const tx = d.x + (rand() < 0.5 ? 0.21 : -0.20) + jitter(0.02);
          const tz = d.z - 0.11 + jitter(0.02);
          const ty = this._snapY(tx, tz, 1.2, deskTargets, 0.65, 0.80, fallbackDeskY);
          thermosTransforms.push({ x: tx, y: ty, z: tz, rotY: rand() * Math.PI * 2 });
        }

        if (state === 'tidy') {
          const ux = d.x + jitter(0.02);
          const uz = d.z + 0.02 + jitter(0.02);
          const uy = this._snapY(ux, uz, 1.2, deskTargets, 0.65, 0.80, fallbackDeskY);
          underlayTransforms.push({
            x: ux,
            y: uy + 0.001,
            z: uz,
            rotY: jitter(0.08),
            color: underlayColors[idx % underlayColors.length],
          });
        }

        if (state === 'messy') {
          const side = d.c < 2 ? -1 : 1;
          const bagX = d.x + side * (0.37 + rand() * 0.04);
          const bagZ = d.z + 0.10 + jitter(0.06);
          const bagY = this._snapY(bagX, bagZ, 0.8, floorTargets, -0.02, 0.20, 0.0);
          const entry = { x: bagX, y: bagY, z: bagZ, rotY: jitter(0.9) };
          if (rand() < 0.55) bagTransforms.push(entry);
          else toteTransforms.push(entry);
        }
      });

      // 2. Additional seeded floor bags beside select aisles
      const aisleBagSpots = [
        [DESK_COLS[0] - 0.38, DESK_ROWS[1] + 0.12, 0.45, 'bag'],
        [DESK_COLS[2] - 0.38, DESK_ROWS[0] + 0.18, 0.28, 'bag'],
        [DESK_COLS[2] + 0.39, DESK_ROWS[2] + 0.22, 0.85, 'tote'],
        [0.68, podiumZ + 0.08, -0.55, 'tote'],
      ];
      aisleBagSpots.forEach(([x, z, baseYaw, kind]) => {
        const px = x + jitter(0.025);
        const pz = z + jitter(0.025);
        const py = this._snapY(px, pz, 0.9, floorTargets, -0.02, 0.22, z < -3.0 ? stageY : 0.0);
        const entry = { x: px, y: py, z: pz, rotY: baseYaw + jitter(0.18) };
        if (kind === 'bag') bagTransforms.push(entry);
        else toteTransforms.push(entry);
      });

      // 3. Teacher podium props (non-overlapping with ChalkboardStage)
      const podThermosX = podiumX - 0.34 + jitter(0.015);
      const podThermosZ = podiumZ - 0.12 + jitter(0.015);
      const podThermosY = this._snapY(podThermosX, podThermosZ, 1.5, stageTargets, 1.02, 1.24, fallbackPodiumY);
      thermosTransforms.push({ x: podThermosX, y: podThermosY, z: podThermosZ, rotY: -0.6 + jitter(0.3), scaleMul: 0.96 });

      const podPenX = podiumX + 0.36 + jitter(0.01);
      const podPenZ = podiumZ + 0.16 + jitter(0.01);
      const podPenY = this._snapY(podPenX, podPenZ, 1.5, stageTargets, 1.02, 1.24, fallbackPodiumY) + 0.004;
      pencilTransforms.push({ x: podPenX, y: podPenY, z: podPenZ, rotX: Math.PI / 2, rotY: -0.35 + jitter(0.25) });

      // 4. Chalk sticks resting flush on aluminum chalkboard tray (top y = 1.072, z = -4.69)
      const fallbackTrayY = 1.074;
      const trayZ = -ROOM.halfL + 0.11;
      [-0.85, -0.32, 0.42, 0.78].forEach((cx) => {
        const px = cx + jitter(0.04);
        const py = this._snapY(px, trayZ, 1.32, stageTargets, 1.00, 1.16, fallbackTrayY);
        chalkTransforms.push({ x: px, y: py, z: trayZ, rotY: jitter(0.22), rotZ: Math.PI / 2 });
      });

      // 5. Wall Outlets & Switch Plates
      outletTransforms.push(
        { x: -2.25, y: 0.42, z: -ROOM.halfL + 0.05, rotY: 0 },
        { x: 2.55, y: 0.42, z: -ROOM.halfL + 0.05, rotY: 0 },
        { x: ROOM.halfW - 0.04, y: 1.18, z: -1.85, rotY: -Math.PI / 2 },
        { x: ROOM.halfW - 0.04, y: 0.42, z: 0.45, rotY: -Math.PI / 2 }
      );

      // Materialize all GPU-instanced GLB batches (Gate 5.3)
      this._addInstancedPrototype(schoolBag, bagTransforms);
      this._addInstancedPrototype(toteBag, toteTransforms);
      this._addInstancedPrototype(outlets, outletTransforms);
      this._addInstancedPrototype(pencil, pencilTransforms);
      this._addInstancedPrototype(chalk, chalkTransforms);
      this._addInstancedPrototype(openBook, bookTransforms);
      this._addInstancedPrototype(thermos, thermosTransforms);

      // Materialize instanced desktop sheets & underlays
      if (ruledSheetTransforms.length) {
        this._addInstancedProcedural(ruledSheetGeo, ruledSheetMat, ruledSheetTransforms, { castShadow: false, receiveShadow: true });
        this.stats.totalPlaced += ruledSheetTransforms.length;
        this.stats.heroExtras += ruledSheetTransforms.length;
      }
      if (underlayTransforms.length) {
        this._addInstancedProcedural(underlayGeo, underlayMat, underlayTransforms, { castShadow: false, receiveShadow: true });
        this.stats.totalPlaced += underlayTransforms.length;
        this.stats.heroExtras += underlayTransforms.length;
      }

      // 6. Micro clutter + Gate 5.2 hero-view props (instanced where repeated)
      this._buildMicroClutter(fallbackPodiumY, podiumX, podiumZ, stageY, stageTargets, floorTargets, rand, ruledSheetMat);
      this._buildDeskSidePouchesInstanced(rand);
      this._buildEraserCleanerBox(stageTargets);
      this._buildLayeredEnglishNotices(rand);
      this._buildUmbrellaStand(floorTargets);

      this.loaded = true;
      this.group.visible = this.active;
    })();

    return this.loadingPromise;
  }

  _buildDeskSidePouchesInstanced(rand) {
    // 6 hanging cloth drawstring pouches collapsed from 24 draw calls -> 4 InstancedMesh draw calls
    const hookMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.75, roughness: 0.34 }),
      { dustStrength: 0.04, roughVar: 0.1 }
    );
    const cordMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.9 }));
    const fabricMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 }),
      { dustStrength: 0.06, roughVar: 0.12 }
    );

    const hookGeo = this._trackGeo(new THREE.TorusGeometry(0.015, 0.0032, 6, 12, Math.PI * 1.25));
    const pouchGeo = this._trackGeo(new THREE.BoxGeometry(0.052, 0.23, 0.175));
    const neckGeo = this._trackGeo(new THREE.CylinderGeometry(0.016, 0.028, 0.042, 8));
    const cordGeo = this._trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, 0.085, 6));

    const fabricColors = [0x2f4156, 0x5c4a3d, 0x3d5446, 0x6b3a3a, 0x4b4659, 0x7c6f5b];
    const pouchDesks = [
      { r: 0, c: 0, side: -1 },
      { r: 1, c: 0, side: 1 },
      { r: 1, c: 2, side: -1 },
      { r: 2, c: 1, side: 1 },
      { r: 2, c: 3, side: -1 },
      { r: 3, c: 1, side: -1 },
    ];

    const hooks = [];
    const cords = [];
    const necks = [];
    const bodies = [];

    pouchDesks.forEach((slot, idx) => {
      const hx = DESK_COLS[slot.c] + slot.side * 0.318;
      const hy = 0.575;
      const hz = DESK_ROWS[slot.r] + 0.03;
      const tiltZ = slot.side * (-0.06 - rand() * 0.05);
      const yaw = (rand() - 0.5) * 0.14;
      const col = fabricColors[idx % fabricColors.length];

      hooks.push({ x: hx, y: hy + 0.006, z: hz, rotY: Math.PI / 2 + yaw, rotZ: tiltZ });
      cords.push({ x: hx + slot.side * 0.012, y: hy - 0.036, z: hz, rotY: yaw, rotZ: tiltZ });
      necks.push({ x: hx + slot.side * 0.016, y: hy - 0.082, z: hz, rotY: yaw, rotZ: tiltZ, color: col });
      bodies.push({ x: hx + slot.side * 0.022, y: hy - 0.205, z: hz, rotY: yaw, rotZ: tiltZ, color: col });
    });

    this._addInstancedProcedural(hookGeo, hookMat, hooks, { castShadow: false, receiveShadow: false });
    this._addInstancedProcedural(cordGeo, cordMat, cords, { castShadow: false, receiveShadow: false });
    this._addInstancedProcedural(neckGeo, fabricMat, necks, { castShadow: true, receiveShadow: true });
    this._addInstancedProcedural(pouchGeo, fabricMat, bodies, { castShadow: true, receiveShadow: true });

    this.stats.totalPlaced += pouchDesks.length;
    this.stats.heroExtras += pouchDesks.length;
  }

  _buildEraserCleanerBox(stageTargets) {
    const bx = -2.98;
    const bz = -4.46;
    const by = this._snapY(bx, bz, 1.45, stageTargets, 1.08, 1.28, ROOM.stageH + 1.04);

    const cleaner = new THREE.Group();
    cleaner.position.set(bx, by, bz);
    cleaner.rotation.y = 0.14;

    const bodyMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.46, metalness: 0.28 }),
      { dustStrength: 0.12, roughVar: 0.16 }
    );
    const grilleMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.35, metalness: 0.72 }),
      { dustStrength: 0.16, roughVar: 0.12 }
    );
    const switchMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0xb84a39, roughness: 0.45 }));

    const body = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.24, 0.145, 0.155)), bodyMat);
    body.position.y = 0.0725;
    body.castShadow = true;
    body.receiveShadow = true;
    cleaner.add(body);

    const topPlate = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.18, 0.012, 0.095)), grilleMat);
    topPlate.position.set(-0.015, 0.148, 0);
    cleaner.add(topPlate);

    const rocker = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.024, 0.016, 0.018)), switchMat);
    rocker.position.set(0.092, 0.148, 0.032);
    cleaner.add(rocker);

    this.group.add(cleaner);
    this.stats.totalPlaced += 1;
    this.stats.heroExtras += 1;
  }

  _buildLayeredEnglishNotices(rand) {
    const frontZ = -ROOM.halfL + 0.045;
    const noticeZ = frontZ + 0.024;
    const pinGeo = this._trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 8));
    pinGeo.rotateX(Math.PI / 2);
    const pinMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.2 }));
    const pinColors = [0xc24a3e, 0x3b6e8c, 0xc99c3e, 0x427053];

    const cards = [
      {
        x: -2.96,
        y: 1.92,
        w: 0.29,
        h: 0.36,
        rotZ: 0.035,
        title: 'LAB SAFETY',
        lines: ['1. Inspect ramp lock', '2. Zero scale first', '3. Log 3 trials', '4. Reset apparatus'],
        bg: '#f4efe2',
        accent: '#7a3c35',
      },
      {
        x: -2.52,
        y: 1.48,
        w: 0.27,
        h: 0.33,
        rotZ: -0.042,
        title: 'WEEK 12 LABS',
        lines: ['Mon: Friction Lab', 'Wed: Restitution', 'Fri: Force Polygon', 'Report due: 17:00'],
        bg: '#f2f3ed',
        accent: '#2f4e6b',
      },
      {
        x: 2.54,
        y: 1.94,
        w: 0.28,
        h: 0.35,
        rotZ: -0.028,
        title: 'STATICS REF',
        lines: ['Sum Fx = 0', 'Sum Fy = 0', 'Sum M  = 0', 'f_max = u * N'],
        bg: '#f5f1e4',
        accent: '#355c48',
      },
      {
        x: 2.96,
        y: 1.50,
        w: 0.26,
        h: 0.32,
        rotZ: 0.048,
        title: 'OFFICE HOURS',
        lines: ['Mechanics Dept.', 'Tue / Thu 14:00', 'Room 204-B', 'Bring lab sheet'],
        bg: '#f2eee3',
        accent: '#5c4b6e',
      },
    ];

    const pinTransforms = [];
    cards.forEach((c, idx) => {
      const tex = this._createNoticeCardTexture(c.title, c.lines, c.bg, c.accent);
      const mat = this._trackMat(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.0 }),
        { dustStrength: 0.03, roughVar: 0.08 }
      );
      const sheet = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(c.w, c.h, 0.003)), mat);
      sheet.position.set(c.x, c.y, noticeZ);
      sheet.rotation.z = c.rotZ;
      sheet.castShadow = true;
      sheet.receiveShadow = true;
      this.group.add(sheet);

      pinTransforms.push({ x: c.x, y: c.y + c.h * 0.43, z: noticeZ + 0.004, color: pinColors[idx % pinColors.length] });
      this.stats.totalPlaced += 1;
      this.stats.heroExtras += 1;
    });
    this._addInstancedProcedural(pinGeo, pinMat, pinTransforms, { castShadow: false, receiveShadow: false });

    // Sticky notes batched into 1 InstancedMesh
    const stickyGeo = this._trackGeo(new THREE.BoxGeometry(0.088, 0.088, 0.002));
    const stickyMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
    const stickyColors = [0xebe09a, 0xd4e6c3, 0xf2d5b8, 0xcfe0ec];
    const stickySpots = [
      [-2.42, 2.04],
      [-3.04, 1.42],
      [3.04, 2.02],
      [2.44, 1.40],
    ];
    const stickyTransforms = stickySpots.map(([sx, sy], idx) => ({
      x: sx,
      y: sy,
      z: noticeZ + 0.002,
      rotZ: (rand() - 0.5) * 0.18,
      color: stickyColors[idx % stickyColors.length],
    }));
    this._addInstancedProcedural(stickyGeo, stickyMat, stickyTransforms, { castShadow: true, receiveShadow: false });
    this.stats.totalPlaced += stickyTransforms.length;
    this.stats.heroExtras += stickyTransforms.length;
  }

  _buildUmbrellaStand(floorTargets) {
    const ux = ROOM.halfW - 0.28;
    const uz = -3.56;
    const uy = this._snapY(ux, uz, 0.8, floorTargets, -0.02, 0.22, 0.0);

    const stand = new THREE.Group();
    stand.position.set(ux, uy, uz);

    const frameMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.45, metalness: 0.65 }),
      { dustStrength: 0.07, roughVar: 0.14 }
    );
    const baseTray = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.24, 0.032, 0.20)), frameMat);
    baseTray.position.y = 0.016;
    baseTray.castShadow = true;
    baseTray.receiveShadow = true;
    stand.add(baseTray);

    // 4 vertical posts batched into 1 InstancedMesh in world space
    const postGeo = this._trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.46, 6));
    const postTransforms = [
      [-0.105, -0.085],
      [0.105, -0.085],
      [-0.105, 0.085],
      [0.105, 0.085],
    ].map(([px, pz]) => ({ x: ux + px, y: uy + 0.245, z: uz + pz }));
    this._addInstancedProcedural(postGeo, frameMat, postTransforms, { castShadow: true, receiveShadow: false });

    const topRing = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.24, 0.018, 0.20)), frameMat);
    topRing.position.y = 0.475;
    stand.add(topRing);

    const fabricGeo = this._trackGeo(new THREE.CylinderGeometry(0.022, 0.012, 0.62, 8));
    const handleGeo = this._trackGeo(new THREE.TorusGeometry(0.032, 0.007, 6, 12, Math.PI));
    const woodHandleMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7c5433, roughness: 0.55 }),
      { dustStrength: 0.04, roughVar: 0.1 }
    );

    [
      { x: -0.045, z: -0.02, tiltX: 0.07, tiltZ: -0.05, color: 0x2a3b4f },
      { x: 0.048, z: 0.025, tiltX: -0.06, tiltZ: 0.08, color: 0x3b3f45 },
    ].forEach((u) => {
      const umb = new THREE.Group();
      umb.position.set(u.x, 0.032, u.z);
      umb.rotation.set(u.tiltX, 0.4, u.tiltZ);
      const fabricMat = this._trackMat(
        new THREE.MeshStandardMaterial({ color: u.color, roughness: 0.82 }),
        { dustStrength: 0.05, roughVar: 0.1 }
      );
      const shaft = new THREE.Mesh(fabricGeo, fabricMat);
      shaft.position.y = 0.31;
      shaft.castShadow = true;
      umb.add(shaft);

      const handle = new THREE.Mesh(handleGeo, woodHandleMat);
      handle.position.set(0.032, 0.68, 0);
      umb.add(handle);

      stand.add(umb);
    });

    this.group.add(stand);
    this.stats.totalPlaced += 1;
    this.stats.heroExtras += 1;
  }

  _buildMicroClutter(fallbackPodiumY, podiumX, podiumZ, stageY, stageTargets, floorTargets, rand, ruledSheetMat) {
    const dusterGroup = new THREE.Group();
    const woodMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8a613b, roughness: 0.78 }),
      { dustStrength: 0.14, roughVar: 0.14 }
    );
    const feltMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.96 }));
    const topGeo = this._trackGeo(new THREE.BoxGeometry(0.13, 0.022, 0.046));
    const feltGeo = this._trackGeo(new THREE.BoxGeometry(0.132, 0.014, 0.048));

    const dusterTop = new THREE.Mesh(topGeo, woodMat);
    dusterTop.position.y = 0.021;
    const dusterFelt = new THREE.Mesh(feltGeo, feltMat);
    dusterFelt.position.y = 0.007;
    dusterGroup.add(dusterTop, dusterFelt);

    const dusterZ = -ROOM.halfL + 0.11;
    const dusterY = this._snapY(0.12, dusterZ, 1.32, stageTargets, 1.00, 1.16, 1.074);
    dusterGroup.position.set(0.12, dusterY, dusterZ);
    dusterGroup.rotation.y = 0.08 + (rand() - 0.5) * 0.12;
    this.group.add(dusterGroup);
    this.stats.totalPlaced += 1;

    // Podium left side intentionally kept clear so the open 3D Teacher Lab Register never clips

    const pointerGeo = this._trackGeo(new THREE.CylinderGeometry(0.0045, 0.007, 0.62, 8));
    pointerGeo.rotateZ(Math.PI / 2);
    const pointer = new THREE.Mesh(pointerGeo, woodMat);
    const ptrY = this._snapY(podiumX, podiumZ + 0.21, 1.5, stageTargets, 1.02, 1.24, fallbackPodiumY);
    pointer.position.set(podiumX + 0.04, ptrY + 0.007, podiumZ + 0.21);
    pointer.rotation.y = 0.03;
    pointer.castShadow = true;
    this.group.add(pointer);
    this.stats.totalPlaced += 1;
    this.stats.heroExtras += 1;

    // 4 crumpled floor paper scraps batched into 1 InstancedMesh
    const paperMat = this._trackMat(new THREE.MeshStandardMaterial({ color: 0xedeae0, roughness: 0.94, side: THREE.DoubleSide }));
    const scrapGeo = this._trackGeo(new THREE.DodecahedronGeometry(0.022, 0));
    const scrapSpots = [
      [3.02, -ROOM.halfL + 0.78, 1.18, stageY],
      [3.42, -ROOM.halfL + 0.64, 0.95, stageY],
      [-0.45, 2.75, 1.0, 0.0],
      [1.35, 1.92, 0.86, 0.0],
    ];
    const scrapTransforms = scrapSpots.map(([x, z, s, fallbackFloor]) => {
      const sy = this._snapY(x, z, 0.6, floorTargets, -0.02, 0.22, fallbackFloor) + 0.012 * s;
      return {
        x,
        y: sy,
        z,
        rotX: rand() * Math.PI,
        rotY: rand() * Math.PI,
        rotZ: rand() * Math.PI,
        scale: [1.2 * s, 0.65 * s, 0.95 * s],
      };
    });
    this._addInstancedProcedural(scrapGeo, paperMat, scrapTransforms, { castShadow: true, receiveShadow: true });
    this.stats.totalPlaced += scrapTransforms.length;
  }

  getStats() {
    return {
      loaded: this.loaded,
      active: this.active,
      ...this.stats,
      deskStates: { ...this.stats.deskStates },
    };
  }

  setActive(active) {
    this.active = !!active;
    this.group.visible = this.active && this.loaded;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.clear();
    this._ownedGeometries.forEach((g) => g?.dispose?.());
    this._ownedMaterials.forEach((m) => m?.dispose?.());
    this._ownedTextures.forEach((t) => t?.dispose?.());
    this._ownedGeometries.clear();
    this._ownedMaterials.clear();
    this._ownedTextures.clear();
    this.loaded = false;
    this.loadingPromise = null;
    this.active = false;
  }
}
