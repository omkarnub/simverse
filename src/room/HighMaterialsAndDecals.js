import * as THREE from 'three';
import { ROOM, DESK_COLS, DESK_ROWS, getDeskPosition } from '../config/room.js';
import { SIMS } from '../config/sims.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gate 8 (upgraded from Gate 4): High-Mode-Only Surface Wear, Lived-In Decals & Material Micro-Detail.
 *
 * Adds physical classroom wear that separates a real photographed Japanese classroom from a clean CG
 * render — gated 100% to High mode (cleanly hidden/restored in Lite & Standard):
 *  1. Greenboard kept 100% clean (no chalk-dust haze overlay per user lock)
 *  2. Physically lit (MeshStandardMaterial, receiveShadow=true, matte) chair-leg drag arcs under all 16 chairs (1 InstancedMesh)
 *  3. Physically lit desktop micro-wear overlays (faint pencil marks, eraser smudges, ring wear) on all 16 desks (1 InstancedMesh)
 *  4. Matte shoe-scuff & walkway wear decals along center aisle, teacher stage front, and corridor doorway thresholds
 *  5. Subtle physical baseboard/skirting dirt & ceiling-wall cove grime strips (calibrated to complement v4 Cycles AO)
 *  6. Linear (NoColorSpace) wood palm-wear roughness map & brushed-steel roughness map on desks/chairs + dusty window glass
 */
export class HighMaterialsAndDecals {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.group = new THREE.Group();
    this.group.name = 'HighGate8WearAndDecals';
    this.group.visible = false;

    this._rand = mulberry32(20260801);
    this._savedMats = new Map();
    this._textures = [];
    this._stats = {
      active: false,
      chairScuffInstances: 0,
      deskWearInstances: 0,
      floorWearPatches: 0,
      wallGrimeStrips: 0,
      upgradedMaterials: 0,
      greenboardClean: true,
    };

    this._glassSmudgeTex = this._trackTex(this._createGlassSmudgeTexture());
    this._deskWearRoughTex = this._trackTex(this._createDeskWearRoughnessTexture());
    this._steelWearRoughTex = this._trackTex(this._createBrushedSteelRoughnessTexture());
    this._buildDecals();
    this.scene.add(this.group);
  }

  _trackTex(tex) {
    if (tex) this._textures.push(tex);
    return tex;
  }

  _createContactAoPadTexture(innerAlpha = 0.56) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
    g.addColorStop(0.0, `rgba(10, 7, 4, ${innerAlpha})`);
    g.addColorStop(0.45, `rgba(12, 8, 5, ${(innerAlpha * 0.62).toFixed(3)})`);
    g.addColorStop(0.78, `rgba(14, 10, 6, ${(innerAlpha * 0.22).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(14, 10, 6, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createChalkSpillTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    for (let i = 0; i < 140; i++) {
      const x = 24 + rand() * 464;
      const y = 16 + rand() * 88;
      const r = 4 + rand() * 18;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
      g.addColorStop(0, `rgba(235, 232, 224, ${(0.04 + rand() * 0.08).toFixed(3)})`);
      g.addColorStop(1, 'rgba(235, 232, 224, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createGrimeStripTexture(invert = false) {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = invert
      ? ctx.createLinearGradient(0, 0, 0, c.height)
      : ctx.createLinearGradient(0, c.height, 0, 0);
    grad.addColorStop(0, 'rgba(22, 16, 12, 0.62)');
    grad.addColorStop(0.38, 'rgba(28, 21, 15, 0.24)');
    grad.addColorStop(1, 'rgba(28, 21, 15, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    for (let i = 0; i < 55; i++) {
      const x = rand() * c.width;
      const y = invert ? rand() * 44 : c.height - rand() * 44;
      const r = 10 + rand() * 24;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(20, 15, 11, 0.22)');
      g.addColorStop(1, 'rgba(22, 17, 13, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createFloorScuffTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Matte rubber shoe scuffs & heel marks (clearly legible on sunlit oak planks)
    for (let i = 0; i < 85; i++) {
      const x = 28 + rand() * 456;
      const y = 28 + rand() * 456;
      const len = 18 + rand() * 58;
      const ang = rand() * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = `rgba(20, 12, 7, ${0.26 + rand() * 0.34})`;
      ctx.lineWidth = 2.4 + rand() * 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.quadraticCurveTo(0, (rand() - 0.5) * 12, len / 2, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Worn walkway traffic darkening + lighter scuffed varnish patches
    for (let i = 0; i < 26; i++) {
      const x = 56 + rand() * 400;
      const y = 56 + rand() * 400;
      const r = 40 + rand() * 82;
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      if (i % 3 === 0) {
        g.addColorStop(0, 'rgba(182, 146, 108, 0.22)');
        g.addColorStop(1, 'rgba(182, 146, 108, 0)');
      } else {
        g.addColorStop(0, 'rgba(26, 17, 10, 0.28)');
        g.addColorStop(1, 'rgba(26, 17, 10, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createChairDragScuffTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // Four leg-zone clusters with curved chair slide-back arcs
    const legs = [
      [78, 84],
      [178, 84],
      [74, 178],
      [182, 178],
    ];
    legs.forEach(([lx, ly]) => {
      const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, 42);
      halo.addColorStop(0, 'rgba(22, 14, 8, 0.44)');
      halo.addColorStop(1, 'rgba(22, 14, 8, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, ly, 42, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 7; k++) {
        const dx = (rand() - 0.5) * 24;
        const dy = (rand() - 0.5) * 32;
        ctx.strokeStyle = `rgba(18, 11, 6, ${0.34 + rand() * 0.34})`;
        ctx.lineWidth = 2.0 + rand() * 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx + dx - 8, ly + dy - 18);
        ctx.quadraticCurveTo(lx + dx + (rand() - 0.5) * 14, ly + dy, lx + dx + 7, ly + dy + 20);
        ctx.stroke();
      }
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createDeskSurfaceWearTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);

    // Worn front edge & forearm rubbing darkened band
    const frontGrad = ctx.createLinearGradient(0, c.height * 0.58, 0, c.height);
    frontGrad.addColorStop(0, 'rgba(34, 21, 12, 0)');
    frontGrad.addColorStop(1, 'rgba(34, 21, 12, 0.42)');
    ctx.fillStyle = frontGrad;
    ctx.fillRect(0, c.height * 0.58, c.width, c.height * 0.42);

    // Compass/ruler scratches & graphite pencil marks
    for (let i = 0; i < 48; i++) {
      const x = 14 + rand() * (c.width - 28);
      const y = 14 + rand() * (c.height - 28);
      const len = 12 + rand() * 34;
      const ang = (rand() - 0.5) * 1.6;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle =
        i % 3 === 0
          ? `rgba(38, 38, 42, ${0.28 + rand() * 0.24})`
          : `rgba(226, 202, 166, ${0.22 + rand() * 0.20})`;
      ctx.lineWidth = 1.2 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.lineTo(len / 2, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Eraser smudges & worn patches
    for (let i = 0; i < 9; i++) {
      const x = 28 + rand() * (c.width - 56);
      const y = 24 + rand() * (c.height - 48);
      const r = 14 + rand() * 24;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(46, 36, 28, 0.26)');
      g.addColorStop(1, 'rgba(46, 36, 28, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this._trackTex(tex);
  }

  _createDeskWearRoughnessTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    // Mid-matte laminate/wood baseline (~0.56 roughness)
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle palm/forearm satin polish in center-front writing area (lower roughness)
    const wear = ctx.createRadialGradient(128, 154, 12, 128, 154, 96);
    wear.addColorStop(0, 'rgba(92, 92, 92, 0.45)');
    wear.addColorStop(1, 'rgba(144, 144, 144, 0)');
    ctx.fillStyle = wear;
    ctx.fillRect(0, 0, 256, 256);

    // Front-edge chamfer hand-polished satin band (lower roughness along worn desk lip)
    const edgeWear = ctx.createLinearGradient(0, 218, 0, 256);
    edgeWear.addColorStop(0, 'rgba(144, 144, 144, 0)');
    edgeWear.addColorStop(0.65, 'rgba(84, 84, 84, 0.52)');
    edgeWear.addColorStop(1, 'rgba(72, 72, 72, 0.65)');
    ctx.fillStyle = edgeWear;
    ctx.fillRect(0, 218, 256, 38);

    // Fine wood-grain / micro-scratch roughness variation
    for (let i = 0; i < 90; i++) {
      const y = rand() * 256;
      const v = Math.floor(118 + rand() * 58);
      ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.25)`;
      ctx.fillRect(0, y, 256, 1 + rand() * 2.5);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace; // Linear roughness data (Rule A5)
    tex.needsUpdate = true;
    return tex;
  }

  _createBrushedSteelRoughnessTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#686868';
    ctx.fillRect(0, 0, 128, 128);

    // Fine directional brushed metal & scuff chips
    for (let i = 0; i < 65; i++) {
      const v = Math.floor(72 + rand() * 75);
      ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.32)`;
      ctx.fillRect(0, rand() * 128, 128, 1);
    }
    for (let i = 0; i < 16; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const r = 3 + rand() * 7;
      ctx.fillStyle = 'rgba(170, 170, 170, 0.35)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace; // Linear roughness data (Rule A5)
    tex.needsUpdate = true;
    return tex;
  }

  _createGlassSmudgeTexture() {
    const rand = this._rand;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, 256, 256);

    const edgeGrad = ctx.createLinearGradient(0, 180, 0, 256);
    edgeGrad.addColorStop(0, 'rgba(130, 130, 130, 0)');
    edgeGrad.addColorStop(1, 'rgba(145, 145, 145, 0.55)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 180, 256, 76);

    for (let i = 0; i < 24; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 12 + rand() * 26;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(110, 110, 110, 0.35)');
      g.addColorStop(1, 'rgba(110, 110, 110, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _buildDecals() {
    const { width, length, height, halfW, halfL, stageH, stageDepth, deskHeight } = ROOM;
    const rand = this._rand;

    // 1. Ceiling-wall cove grime & baseboard skirting dirt (physically lit, subtle to complement v4 Cycles AO)
    const coveMat = new THREE.MeshStandardMaterial({
      map: this._createGrimeStripTexture(true),
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const skirtMat = new THREE.MeshStandardMaterial({
      map: this._createGrimeStripTexture(false),
      transparent: true,
      depthWrite: false,
      opacity: 0.36,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    let wallStripCount = 0;
    const addWallStrip = (w, h, x, y, z, ry, mat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      m.castShadow = false;
      this.group.add(m);
      wallStripCount++;
    };

    // Upper ceiling-wall corner grime
    addWallStrip(width, 0.32, 0, height - 0.16, -halfL + 0.016, 0, coveMat);
    addWallStrip(width, 0.32, 0, height - 0.16, halfL - 0.016, Math.PI, coveMat);
    addWallStrip(length, 0.30, -halfW + 0.016, height - 0.15, 0, Math.PI / 2, coveMat);
    addWallStrip(length, 0.30, halfW - 0.016, height - 0.15, 0, -Math.PI / 2, coveMat);

    // Baseboard/skirting dirt along walls & stage front riser
    addWallStrip(length, 0.22, -halfW + 0.045, 0.11, 0, Math.PI / 2, skirtMat);
    addWallStrip(4.32, 0.22, halfW - 0.045, 0.11, 0, -Math.PI / 2, skirtMat);
    addWallStrip(width, 0.22, 0, 0.11, halfL - 0.045, Math.PI, skirtMat);
    addWallStrip(width - 0.06, 0.14, 0, stageH / 2, -halfL + stageDepth + 0.012, 0, skirtMat);
    this._stats.wallGrimeStrips = wallStripCount;

    // 2. Matte shoe-scuff & walkway wear decals (physically lit, zero plastic shine)
    const scuffMat = new THREE.MeshStandardMaterial({
      map: this._createFloorScuffTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const floorPatches = [
      // Center aisle main walkway
      [2.05, 4.5, -0.08, 0.003, 0.35, 0],
      // Teacher stage step-off wear zone
      [3.3, 1.35, 0.0, 0.003, -2.55, 0],
      // Front corridor sliding-door entry wear
      [1.35, 1.45, halfW - 0.72, 0.003, -2.95, 0.12],
      // Back corridor sliding-door entry wear
      [1.35, 1.45, halfW - 0.72, 0.003, 2.95, -0.1],
      // Window-side aisle scuff strip
      [1.1, 4.2, -3.35, 0.003, 0.2, 0],
    ];
    floorPatches.forEach(([pw, pd, px, py, pz, rz]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), scuffMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rz;
      m.position.set(px, py, pz);
      m.receiveShadow = true;
      m.castShadow = false;
      this.group.add(m);
    });
    this._stats.floorWearPatches = floorPatches.length;

    // 3. GPU-instanced chair-leg drag arcs under all 16 student chairs (1 draw call)
    const chairScuffGeo = new THREE.PlaneGeometry(0.76, 0.78);
    chairScuffGeo.rotateX(-Math.PI / 2);
    const chairScuffMat = new THREE.MeshStandardMaterial({
      map: this._createChairDragScuffTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const totalDesks = DESK_ROWS.length * DESK_COLS.length;
    const chairInst = new THREE.InstancedMesh(chairScuffGeo, chairScuffMat, totalDesks);
    chairInst.receiveShadow = true;
    chairInst.castShadow = false;
    chairInst.name = 'HighChairDragScuffs';

    // 4. GPU-instanced desktop micro-wear overlays (faint pencil/eraser wear) on all 16 desks (1 draw call)
    const deskWearGeo = new THREE.PlaneGeometry(0.58, 0.39);
    deskWearGeo.rotateX(-Math.PI / 2);
    const deskWearMat = new THREE.MeshStandardMaterial({
      map: this._createDeskSurfaceWearTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const deskInst = new THREE.InstancedMesh(deskWearGeo, deskWearMat, totalDesks);
    deskInst.receiveShadow = true;
    deskInst.castShadow = false;
    deskInst.name = 'HighDeskSurfaceWear';

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < DESK_ROWS.length; r++) {
      for (let c = 0; c < DESK_COLS.length; c++) {
        const x = DESK_COLS[c];
        const z = DESK_ROWS[r];

        // Chair drag arc centered under each student chair
        dummy.position.set(x + (rand() - 0.5) * 0.04, 0.0035, z + 0.44 + (rand() - 0.5) * 0.04);
        dummy.rotation.set(0, (rand() - 0.5) * 0.25, 0);
        const s = 0.92 + rand() * 0.16;
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        chairInst.setMatrixAt(idx, dummy.matrix);

        // Desktop micro-wear sitting cleanly on ClassroomFurniture desktopY (deskHeight + 0.005)
        dummy.position.set(x, deskHeight + 0.0055, z);
        dummy.rotation.set(0, (rand() - 0.5) * 0.04, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        deskInst.setMatrixAt(idx, dummy.matrix);

        idx++;
      }
    }
    chairInst.instanceMatrix.needsUpdate = true;
    deskInst.instanceMatrix.needsUpdate = true;
    this.group.add(chairInst);
    this.group.add(deskInst);



    // 5. GPU-instanced grounded Contact AO shadows under all 16 student desks + teacher podium
    const deskAoGeo = new THREE.PlaneGeometry(0.92, 0.72);
    deskAoGeo.rotateX(-Math.PI / 2);
    const deskAoMat = new THREE.MeshBasicMaterial({
      map: this._createContactAoPadTexture(0.54),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const deskAoInst = new THREE.InstancedMesh(deskAoGeo, deskAoMat, totalDesks);
    deskAoInst.name = 'HighDeskContactAO';
    let aoIdx = 0;
    for (let r = 0; r < DESK_ROWS.length; r++) {
      for (let c = 0; c < DESK_COLS.length; c++) {
        dummy.position.set(DESK_COLS[c], 0.0025, DESK_ROWS[r] + 0.05);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        deskAoInst.setMatrixAt(aoIdx++, dummy.matrix);
      }
    }
    deskAoInst.instanceMatrix.needsUpdate = true;
    this.group.add(deskAoInst);

    // Teacher's podium grounded Contact AO shadow on the wooden stage
    const podiumAo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.92),
      deskAoMat
    );
    podiumAo.rotation.x = -Math.PI / 2;
    podiumAo.position.set(0.0, stageH + 0.003, -3.72);
    this.group.add(podiumAo);

    // 6. GPU-instanced Tabletop Contact AO pads directly beneath all 9 machined lab apparatus
    const appAoGeo = new THREE.PlaneGeometry(0.46, 0.34);
    appAoGeo.rotateX(-Math.PI / 2);
    const appAoMat = new THREE.MeshBasicMaterial({
      map: this._createContactAoPadTexture(0.48),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const appAoInst = new THREE.InstancedMesh(appAoGeo, appAoMat, SIMS.length);
    appAoInst.name = 'HighApparatusContactAO';
    SIMS.forEach((sim, i) => {
      const [dx, dz] = getDeskPosition(sim.deskRow, sim.deskCol);
      dummy.position.set(dx, deskHeight + 0.0075, dz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      appAoInst.setMatrixAt(i, dummy.matrix);
    });
    appAoInst.instanceMatrix.needsUpdate = true;
    this.group.add(appAoInst);

    // 7. Faint chalk-tray floor dust spill along the front stage below the greenboard (greenboard stays 100% clean)
    const chalkSpill = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.55),
      new THREE.MeshStandardMaterial({
        map: this._createChalkSpillTexture(),
        transparent: true,
        depthWrite: false,
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    chalkSpill.rotation.x = -Math.PI / 2;
    chalkSpill.position.set(0, stageH + 0.0035, -halfL + 0.46);
    chalkSpill.receiveShadow = true;
    this.group.add(chalkSpill);

    this._stats.chairScuffInstances = totalDesks;
    this._stats.deskWearInstances = totalDesks;
  }

  /**
   * Upgrades window glass, curtains, and desk/chair wood/metal materials in High mode
   * and cleanly restores their exact original values when switching back to Lite/Standard.
   */
  setActive(active) {
    this.active = !!active;
    this.group.visible = this.active;
    this._stats.active = this.active;

    if (this.active) {
      this._applyHighMaterialUpgrades();
    } else {
      this._restoreOriginalMaterials();
    }
  }

  getStats() {
    return { ...this._stats };
  }

  _saveIfNeeded(mat) {
    if (this._savedMats.has(mat)) return;
    this._savedMats.set(mat, {
      color: mat.color ? mat.color.clone() : null,
      roughness: mat.roughness,
      metalness: mat.metalness,
      opacity: mat.opacity,
      envMapIntensity: mat.envMapIntensity,
      roughnessMap: mat.roughnessMap,
      sheen: mat.sheen,
      sheenRoughness: mat.sheenRoughness,
      sheenColor: mat.sheenColor ? mat.sheenColor.clone() : null,
    });
  }

  _hasAncestorName(obj, substr) {
    let cur = obj;
    while (cur) {
      if ((cur.name || '').toLowerCase().includes(substr)) return true;
      cur = cur.parent;
    }
    return false;
  }

  _applyHighMaterialUpgrades() {
    let upgradedCount = 0;
    this.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const objName = (obj.name || '').toLowerCase();
      const inWindows = this._hasAncestorName(obj, 'windowsandsky');
      const inFurniture = this._hasAncestorName(obj, 'classroomfurniture');
      const inLabStations = this._hasAncestorName(obj, 'labstations');

      mats.forEach((mat) => {
        if (!mat || !mat.isMeshStandardMaterial) return;
        const mName = (mat.name || '').toLowerCase();

        // 1. Left window glass panes: faint dust/smudge roughness + realistic reflection
        if (mat.isMeshPhysicalMaterial && mat.transparent && mat.opacity <= 0.14 && inWindows) {
          this._saveIfNeeded(mat);
          mat.roughness = 0.09;
          mat.roughnessMap = this._glassSmudgeTex;
          mat.opacity = 0.14;
          mat.envMapIntensity = 0.72;
          mat.needsUpdate = true;
          upgradedCount++;
          return;
        }

        // 2. Sheer curtains: fabric sheen
        if (inWindows && mat.transparent && mat.opacity > 0.5 && mat.opacity < 0.95) {
          this._saveIfNeeded(mat);
          if ('sheen' in mat) {
            mat.sheen = 0.6;
            mat.sheenRoughness = 0.7;
          }
          mat.roughness = 0.92;
          mat.needsUpdate = true;
          upgradedCount++;
          return;
        }

        // 4. Machined Lab Apparatus: crisp studio metallic reflections on brass/steel/iron instruments
        if (inLabStations && mat.metalness >= 0.45) {
          this._saveIfNeeded(mat);
          mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1.0, 1.32);
          mat.roughness = Math.max(0.16, (mat.roughness ?? 0.32) * 0.88);
          mat.needsUpdate = true;
          upgradedCount++;
          return;
        }

        // 3. Desks & chairs: micro-roughness palm wear on wood + brushed-steel wear on legs
        if (inFurniture || objName.includes('desk') || objName.includes('chair')) {
          if (mat.metalness > 0.3 || /metal|steel|frame|leg/i.test(mName)) {
            this._saveIfNeeded(mat);
            mat.metalness = 0.64;
            mat.roughness = 0.44;
            if (!mat.roughnessMap) mat.roughnessMap = this._steelWearRoughTex;
            mat.envMapIntensity = 0.82;
            mat.needsUpdate = true;
            upgradedCount++;
          } else if (mat.color) {
            this._saveIfNeeded(mat);
            const orig = this._savedMats.get(mat);
            mat.color.copy(orig.color).multiply(new THREE.Color(1.03, 0.94, 0.84));
            mat.roughness = Math.min(orig.roughness ?? 0.58, 0.54);
            if (!mat.roughnessMap) mat.roughnessMap = this._deskWearRoughTex;
            mat.envMapIntensity = 0.42;
            mat.needsUpdate = true;
            upgradedCount++;
          }
        }
      });
    });
    this._stats.upgradedMaterials = upgradedCount;
  }

  _restoreOriginalMaterials() {
    for (const [mat, orig] of this._savedMats.entries()) {
      if (orig.color && mat.color) mat.color.copy(orig.color);
      mat.roughness = orig.roughness;
      mat.metalness = orig.metalness;
      mat.opacity = orig.opacity;
      mat.envMapIntensity = orig.envMapIntensity;
      mat.roughnessMap = orig.roughnessMap;
      if ('sheen' in mat && orig.sheen !== undefined) mat.sheen = orig.sheen;
      if ('sheenRoughness' in mat && orig.sheenRoughness !== undefined) mat.sheenRoughness = orig.sheenRoughness;
      if (orig.sheenColor && mat.sheenColor) mat.sheenColor.copy(orig.sheenColor);
      mat.needsUpdate = true;
    }
    this._stats.upgradedMaterials = 0;
  }

  dispose() {
    this._restoreOriginalMaterials();
    this._savedMats.clear();
    this._textures.forEach((t) => t?.dispose?.());
    this._textures = [];
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        obj.material?.dispose();
      }
    });
  }
}
