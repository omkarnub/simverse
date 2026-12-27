import * as THREE from 'three';
import { mergeStaticMeshes } from '../core/MeshMerge.js';
import { ROOM } from '../config/room.js';
import {
  createWoodFloorTextures,
  createWoodPanelTexture,
  createWallPlasterTextures,
  createCeilingTileTextures,
} from '../core/Textures.js';

/**
 * Photorealistic Japanese school classroom shell:
 * - Dark-walnut parquet floor with plank bevels, wear scuffs & sunlit window glare streaks
 * - Matte porous plaster walls (diffuse + bump + roughness micro-pores) & rich walnut wainscoting
 * - Left window wall with recessed bays + double horizontal aluminum safety guard rails
 * - Right corridor wall with 2 authentic sliding wooden doors, frosted glass, upper transoms & exterior hallway
 * - Acoustic mineral-fiber ceiling tiles with deep pinhole bump, 3 structural cross-beams,
 *   2 recessed 4-way ceiling cassette AC units, and 6 crisp glowing fluorescent tube fixtures
 *
 * In High mode, `setBakedShellActive(true)` swaps ONLY `baseShellGroup` (floor, stage, walls,
 * wainscoting, trim, ceiling & beams) for the Blender Cycles GPU-baked GI shell while keeping
 * doors, transoms, corridor hallway, guard rails, switches, cassette ACs & fluorescent tubes visible.
 */
export function buildRoomShell(scene, isMobileLite = false) {
  const group = new THREE.Group();
  group.name = 'RoomShell';

  const baseShellGroup = new THREE.Group();
  baseShellGroup.name = 'RoomShellBase';
  group.add(baseShellGroup);

  const detailGroup = new THREE.Group();
  detailGroup.name = 'RoomShellDetails';
  group.add(detailGroup);

  const { width, length, height, halfW, halfL, wainscotH, stageH, stageDepth, windowSillY, windowTopY } = ROOM;

  const floorTex = createWoodFloorTextures();
  const wainscotTex = createWoodPanelTexture('#7c5334', '#6b452a');
  wainscotTex.repeat.set(6, 1);
  const wallTex = createWallPlasterTextures();
  const ceilingTex = createCeilingTileTextures();

  // 1. Dark-walnut varnished parquet floorboards (catches blazing sunlit window glare streaks)
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    roughnessMap: floorTex.roughnessMap,
    bumpMap: isMobileLite ? null : floorTex.bumpMap,
    bumpScale: 0.014,
    roughness: 0.56,
    metalness: 0.04,
    envMapIntensity: 0.88,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  baseShellGroup.add(floor);

  // Shared materials (porous matte plaster, walnut wainscoting, dark wood trim)
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: isMobileLite ? null : wallTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: wallTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
  });
  const wainscotMat = new THREE.MeshStandardMaterial({
    map: wainscotTex,
    roughness: 0.62,
    metalness: 0.02,
  });
  const trimWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b472b,
    roughness: 0.52,
    metalness: 0.03,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: 0x382213,
    roughness: 0.6,
  });

  // Helper to create solid shadow-casting architectural blocks
  const addBoxTo = (target, w, h, d, x, y, z, mat, cast = true, receive = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    target.add(m);
    return m;
  };
  const addBaseBox = (w, h, d, x, y, z, mat, cast = true, receive = true) =>
    addBoxTo(baseShellGroup, w, h, d, x, y, z, mat, cast, receive);
  const addDetailBox = (w, h, d, x, y, z, mat, cast = true, receive = true) =>
    addBoxTo(detailGroup, w, h, d, x, y, z, mat, cast, receive);

  // 2. Front Wall (Z = -halfL) + Raised wooden teaching stage
  addBaseBox(width + 0.3, height, 0.24, 0, height / 2, -halfL - 0.12, wallMat, true, true);
  // Front wainscoting below chalkboard
  addBaseBox(width, 1.06, 0.04, 0, 0.53, -halfL + 0.02, wainscotMat, false, true);
  addBaseBox(width, 0.045, 0.06, 0, 1.06, -halfL + 0.03, trimWoodMat, true, true);

  // Raised wooden teaching stage platform (14cm step) with properly scaled plank UVs
  const stageMap = floorTex.map.clone();
  stageMap.needsUpdate = true;
  stageMap.repeat.set(3.2, 0.62);
  const stageTopMat = new THREE.MeshStandardMaterial({
    map: stageMap,
    roughness: 0.38,
    metalness: 0.03,
    envMapIntensity: 0.72,
  });
  addBaseBox(width - 0.04, stageH, stageDepth, 0, stageH / 2, -halfL + stageDepth / 2, stageTopMat, true, true);
  // Stage bullnose front trim edge
  addBaseBox(width - 0.04, 0.035, 0.05, 0, stageH - 0.015, -halfL + stageDepth + 0.015, trimWoodMat, true, true);

  // 3. Back Wall (Z = +halfL)
  addBaseBox(width + 0.3, height, 0.24, 0, height / 2, halfL + 0.12, wallMat, true, true);
  addBaseBox(width, wainscotH, 0.04, 0, wainscotH / 2, halfL - 0.02, wainscotMat, false, true);
  addBaseBox(width, 0.04, 0.06, 0, wainscotH, halfL - 0.03, trimWoodMat, false, true);
  addBaseBox(width, 0.11, 0.03, 0, 0.055, halfL - 0.015, baseboardMat, false, true);

  // 4. Left Window Wall (X = -halfW) — Recessed sunlit bays + double horizontal safety guard rails
  const wallT = 0.28;
  // Lower wall below windows
  addBaseBox(wallT, windowSillY, length, -halfW - wallT / 2, windowSillY / 2, 0, wallMat, true, true);
  // Wainscoting under windows
  addBaseBox(0.035, windowSillY - 0.04, length, -halfW + 0.018, (windowSillY - 0.04) / 2, 0, wainscotMat, false, true);
  // Deep beveled warm wooden window sill running full length
  addBaseBox(0.36, 0.045, length, -halfW - 0.06, windowSillY + 0.01, 0, trimWoodMat, true, true);
  // Baseboard on left wall
  addBaseBox(0.03, 0.11, length, -halfW + 0.015, 0.055, 0, baseboardMat, false, true);

  // Upper header beam above windows
  const headerH = height - windowTopY;
  addBaseBox(wallT, headerH, length, -halfW - wallT / 2, windowTopY + headerH / 2, 0, wallMat, true, true);

  // Structural piers/pilasters between the 4 tall window bays
  const pierZs = [-4.35, -2.02, 0.0, 2.02, 4.35];
  const pierWidths = [0.92, 0.28, 0.28, 0.28, 0.92];
  pierZs.forEach((pz, idx) => {
    const pw = pierWidths[idx];
    addBaseBox(wallT + 0.08, windowTopY - windowSillY, pw, -halfW - wallT / 2 + 0.04, (windowSillY + windowTopY) / 2, pz, wallMat, true, true);
    // Inner structural column reveal
    if (idx === 0 || idx === 2 || idx === 4) {
      addBaseBox(0.14, height, 0.26, -halfW + 0.05, height / 2, pz, wallMat, true, true);
    }
  });

  // 4b. Double horizontal aluminum safety guard rails across lower third of left windows (kept in all modes)
  const guardRailMat = new THREE.MeshStandardMaterial({
    color: 0xb6bbc2,
    metalness: 0.72,
    roughness: 0.3,
  });
  const railYs = [windowSillY + 0.19, windowSillY + 0.37];
  const railX = -halfW - 0.015;
  railYs.forEach((ry) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 8.02, 10), guardRailMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(railX, ry, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    detailGroup.add(bar);
  });
  // Mounting brackets anchoring guard rails to the window piers
  [-3.88, -2.02, 0.0, 2.02, 3.88].forEach((bz) => {
    railYs.forEach((ry) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.032, 0.032), guardRailMat);
      bracket.position.set(railX - 0.035, ry, bz);
      detailGroup.add(bracket);
    });
  });

  // 5. Right Corridor Wall (X = +halfW) — Sliding Japanese wooden doors + upper transom windows
  const doorHeight = 2.18;
  const transomTop = 2.86;
  const doorOpenings = [
    { zCenter: -2.95, width: 1.55 },
    { zCenter: 2.95, width: 1.55 },
  ];

  // Solid base wall sections (replaced by Cycles baked shell in High mode)
  addBaseBox(0.24, height - transomTop, length, halfW + 0.12, transomTop + (height - transomTop) / 2, 0, wallMat, true, true);
  addBaseBox(0.24, doorHeight, 4.36, halfW + 0.12, doorHeight / 2, 0, wallMat, true, true);
  addBaseBox(0.24, height, 1.08, halfW + 0.12, height / 2, -4.26, wallMat, true, true);
  addBaseBox(0.24, height, 1.08, halfW + 0.12, height / 2, 4.26, wallMat, true, true);

  // Wainscoting & baseboard on central right wall
  addBaseBox(0.035, wainscotH, 4.34, halfW - 0.018, wainscotH / 2, 0, wainscotMat, false, true);
  addBaseBox(0.05, 0.04, 4.34, halfW - 0.025, wainscotH, 0, trimWoodMat, false, true);
  addBaseBox(0.03, 0.11, 4.34, halfW - 0.015, 0.055, 0, baseboardMat, false, true);

  // Horizontal wooden transom sill rail across corridor wall (kept visible in all modes)
  addDetailBox(0.28, 0.07, 7.55, halfW + 0.10, doorHeight + 0.035, 0, trimWoodMat, true, true);
  addDetailBox(0.28, 0.06, 7.55, halfW + 0.10, transomTop, 0, trimWoodMat, true, true);

  // Frosted glass vertical corridor gradient (recessed hallway depth instead of flat white slabs)
  const frostC = document.createElement('canvas');
  frostC.width = 128;
  frostC.height = 256;
  const fCtx = frostC.getContext('2d');
  const fGrad = fCtx.createLinearGradient(0, 0, 0, 256);
  fGrad.addColorStop(0.0, '#dce5ef');
  fGrad.addColorStop(0.55, '#c2cedb');
  fGrad.addColorStop(0.85, '#9eaab8');
  fGrad.addColorStop(1.0, '#8591a0');
  fCtx.fillStyle = fGrad;
  fCtx.fillRect(0, 0, 128, 256);
  // Subtle recessed edge vignette along glass perimeter
  fCtx.strokeStyle = 'rgba(32, 40, 50, 0.26)';
  fCtx.lineWidth = 10;
  fCtx.strokeRect(5, 5, 118, 246);
  const frostedGlassTex = new THREE.CanvasTexture(frostC);
  frostedGlassTex.colorSpace = THREE.SRGBColorSpace;

  // Frosted glass upper transom & door panes letting diffused corridor light through
  const corridorGlassMat = new THREE.MeshStandardMaterial({
    map: frostedGlassTex,
    color: 0xd8e2ec,
    emissive: 0x8ea8c7,
    emissiveIntensity: 0.26,
    roughness: 0.32,
    metalness: 0.04,
    transparent: true,
    opacity: 0.68,
  });
  addDetailBox(0.03, transomTop - doorHeight - 0.08, 7.4, halfW + 0.12, (doorHeight + transomTop) / 2, 0, corridorGlassMat, false, false);

  // Vertical mullions along transom windows
  for (let tz = -3.6; tz <= 3.61; tz += 0.9) {
    addDetailBox(0.07, transomTop - doorHeight, 0.045, halfW + 0.10, (doorHeight + transomTop) / 2, tz, trimWoodMat, true, true);
  }

  // Authentic Japanese Sliding Wooden Doors (wood grain, recessed glass bead, sliding tracks & pulls)
  const doorWoodMat = new THREE.MeshStandardMaterial({
    map: createWoodPanelTexture('#8b5f3d', '#744c2e'),
    roughness: 0.58,
    metalness: 0.03,
  });
  const doorTrackMat = new THREE.MeshStandardMaterial({
    color: 0x868c94,
    metalness: 0.62,
    roughness: 0.38,
  });
  const metalPullMat = new THREE.MeshStandardMaterial({
    color: 0x2d3138,
    metalness: 0.70,
    roughness: 0.30,
  });
  const pullPlateMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a8,
    metalness: 0.72,
    roughness: 0.32,
  });

  doorOpenings.forEach(({ zCenter, width: dw }) => {
    addDetailBox(0.26, doorHeight, 0.06, halfW + 0.10, doorHeight / 2, zCenter - dw / 2, trimWoodMat, true, true);
    addDetailBox(0.26, doorHeight, 0.06, halfW + 0.10, doorHeight / 2, zCenter + dw / 2, trimWoodMat, true, true);
    // Top & bottom aluminum sliding door tracks
    addDetailBox(0.14, 0.014, dw, halfW + 0.09, 0.007, zCenter, doorTrackMat, false, true);
    addDetailBox(0.14, 0.022, dw, halfW + 0.09, doorHeight - 0.011, zCenter, doorTrackMat, false, true);

    const leafW = dw / 2 + 0.03;
    [-1, 1].forEach((side, li) => {
      const lz = zCenter + side * (dw / 4 - 0.01);
      const lx = halfW + (li === 0 ? 0.06 : 0.12);
      addDetailBox(0.042, 1.02, leafW, lx, 0.51, lz, doorWoodMat, true, true);
      addDetailBox(0.042, doorHeight, 0.08, lx, doorHeight / 2, lz - leafW / 2 + 0.04, doorWoodMat, true, true);
      addDetailBox(0.042, doorHeight, 0.08, lx, doorHeight / 2, lz + leafW / 2 - 0.04, doorWoodMat, true, true);
      addDetailBox(0.042, 0.10, leafW, lx, doorHeight - 0.05, lz, doorWoodMat, true, true);
      // Recessed mid-glazing horizontal mullion bar + frosted pane
      addDetailBox(0.028, 0.026, leafW - 0.14, lx, 1.58, lz, trimWoodMat, false, true);
      addDetailBox(0.016, 1.06, leafW - 0.16, lx + 0.008, 1.56, lz, corridorGlassMat, false, false);
      // Recessed metallic finger-pull surround + dark pocket
      const pullZ = lz - side * (leafW / 2 - 0.11);
      addDetailBox(0.046, 0.145, 0.038, lx - 0.006, 1.04, pullZ, pullPlateMat, false, false);
      addDetailBox(0.048, 0.105, 0.020, lx - 0.008, 1.04, pullZ, metalPullMat, false, false);
    });
  });

  // 5a-2. Protruding 3D wooden chair-rail cap molding along wainscot/plaster seam (visible in all modes)
  const chairRailMat = new THREE.MeshStandardMaterial({
    color: 0x764f30,
    roughness: 0.56,
    metalness: 0.02,
  });
  // Front wall chair rail
  addDetailBox(width - 0.04, 0.034, 0.046, 0, wainscotH + 0.005, -halfL + 0.022, chairRailMat, false, true);
  // Back wall chair rail
  addDetailBox(width - 0.04, 0.034, 0.046, 0, wainscotH + 0.005, halfL - 0.022, chairRailMat, false, true);
  // Right central wall chair rail (between corridor doors)
  addDetailBox(0.046, 0.034, 4.34, halfW - 0.022, wainscotH + 0.005, 0, chairRailMat, false, true);

  // 5b. Real Exterior Corridor Hallway behind right sliding doors & transoms (kept visible in all modes)
  const hallW = 2.2;
  const hallFloorMat = new THREE.MeshStandardMaterial({ color: 0x62442e, roughness: 0.55 });
  const hallWallMat = new THREE.MeshStandardMaterial({ color: 0xbec2ca, roughness: 0.9 });
  addDetailBox(hallW, 0.08, length + 0.6, halfW + hallW / 2 + 0.12, -0.04, 0, hallFloorMat, false, true);
  addDetailBox(hallW, 0.12, length + 0.6, halfW + hallW / 2 + 0.12, height + 0.06, 0, hallWallMat, false, false);
  addDetailBox(0.18, height, length + 0.6, halfW + hallW + 0.2, height / 2, 0, hallWallMat, false, true);
  const hallGlowMat = new THREE.MeshBasicMaterial({ color: 0xdbe6f4 });
  [-2.8, 0.0, 2.8].forEach((hz) => {
    addDetailBox(0.05, 1.45, 1.5, halfW + hallW + 0.08, 1.75, hz, hallGlowMat, false, false);
  });

  // Light switch plate & wall power outlet beside front sliding door
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe6e3db, roughness: 0.44 });
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.125, 0.078), plateMat);
  switchPlate.position.set(halfW - 0.008, 1.24, -1.96);
  detailGroup.add(switchPlate);
  [-0.025, 0, 0.025].forEach((oy) => {
    const rocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.018, 0.036),
      new THREE.MeshStandardMaterial({ color: 0xd4d1c9, roughness: 0.38 })
    );
    rocker.position.set(halfW - 0.012, 1.24 + oy, -1.96);
    detailGroup.add(rocker);
  });
  const outletPlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.105, 0.068), plateMat);
  outletPlate.position.set(halfW - 0.008, 0.34, -1.96);
  detailGroup.add(outletPlate);

  // 6. Ceiling (Porous acoustic mineral-fiber grid + 3 architectural cross-beams)
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: ceilingTex.map,
    bumpMap: isMobileLite ? null : ceilingTex.bumpMap,
    bumpScale: 0.014,
    roughness: 0.95,
    metalness: 0.0,
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, length), ceilingMat);
  ceiling.position.y = height;
  ceiling.rotation.x = Math.PI / 2;
  ceiling.receiveShadow = true;
  baseShellGroup.add(ceiling);

  // Structural ceiling beams spanning X across the room
  const beamMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: isMobileLite ? null : wallTex.bumpMap,
    bumpScale: 0.009,
    color: 0xe6e3dc,
    roughness: 0.92,
  });
  [-2.6, 0.45, 3.3].forEach((bz) => {
    addBaseBox(width, 0.22, 0.28, 0, height - 0.11, bz, beamMat, true, true);
  });

  // 7. Two Recessed 4-Way Ceiling Cassette AC Units (kept visible in all modes)
  const acBezelMat = new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.46, metalness: 0.06 });
  const acVentDarkMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.72, metalness: 0.12 });
  const acGrilleMat = new THREE.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.58, metalness: 0.08 });
  const acLedMat = new THREE.MeshBasicMaterial({ color: 0x52e088 });

  [-0.70, 2.05].forEach((acz) => {
    const acGroup = new THREE.Group();
    acGroup.position.set(0, height - 0.022, acz);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.044, 0.94), acBezelMat);
    bezel.receiveShadow = true;
    acGroup.add(bezel);

    const ventPositions = [
      [0, -0.024, -0.35, 0.62, 0.012, 0.07],
      [0, -0.024, 0.35, 0.62, 0.012, 0.07],
      [-0.35, -0.024, 0, 0.07, 0.012, 0.62],
      [0.35, -0.024, 0, 0.07, 0.012, 0.62],
    ];
    ventPositions.forEach(([vx, vy, vz, vw, vh, vd]) => {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, vd), acVentDarkMat);
      slot.position.set(vx, vy, vz);
      acGroup.add(slot);
      const vane = new THREE.Mesh(
        new THREE.BoxGeometry(vw > vd ? vw * 0.94 : 0.024, 0.008, vd > vw ? vd * 0.94 : 0.024),
        acBezelMat
      );
      vane.position.set(vx, vy - 0.004, vz);
      acGroup.add(vane);
    });

    const intakeBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.01, 0.52), acVentDarkMat);
    intakeBack.position.set(0, -0.023, 0);
    acGroup.add(intakeBack);

    for (let s = -0.22; s <= 0.221; s += 0.044) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.012, 0.016), acGrilleMat);
      slat.position.set(0, -0.026, s);
      acGroup.add(slat);
    }

    const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.018), acLedMat);
    led.position.set(0.38, -0.025, 0.38);
    acGroup.add(led);

    detailGroup.add(acGroup);
  });

  // 8. 6 Flush-Mounted Dual Fluorescent Tube Fixtures with soft cool-tinted glow halo
  const fixtureBodyMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.48, metalness: 0.16 });
  const socketMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.52, metalness: 0.25 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xeaf4ff,
    emissive: 0xd8ecff,
    emissiveIntensity: 1.55,
    roughness: 0.22,
  });

  // Procedural soft elliptical cool-white glow halo texture for tube fixtures
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 128;
  const gCtx = glowCanvas.getContext('2d');
  const gGrad = gCtx.createRadialGradient(128, 64, 6, 128, 64, 122);
  gGrad.addColorStop(0.0, 'rgba(214, 234, 255, 0.42)');
  gGrad.addColorStop(0.38, 'rgba(204, 228, 255, 0.16)');
  gGrad.addColorStop(0.75, 'rgba(196, 224, 255, 0.04)');
  gGrad.addColorStop(1.0, 'rgba(196, 224, 255, 0.0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 256, 128);
  const tubeGlowTex = new THREE.CanvasTexture(glowCanvas);
  tubeGlowTex.colorSpace = THREE.SRGBColorSpace;
  const tubeGlowMat = new THREE.MeshBasicMaterial({
    map: tubeGlowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const fixturePositions = [
    [-1.85, -1.15],
    [1.85, -1.15],
    [-1.85, 1.95],
    [1.85, 1.95],
    [-1.85, -3.55],
    [1.85, -3.55],
  ];

  fixturePositions.forEach(([fx, fz]) => {
    const fGroup = new THREE.Group();
    const mountY = height - 0.045;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.042, 0.16), fixtureBodyMat);
    body.position.set(fx, mountY, fz);
    fGroup.add(body);
    [-0.042, 0.042].forEach((oz) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 1.22, 10), tubeMat);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(fx, mountY - 0.029, fz + oz);
      fGroup.add(tube);
      // Small metallic end-cap sockets at both ends of each tube
      [-0.625, 0.625].forEach((ox) => {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 0.032), socketMat);
        cap.position.set(fx + ox, mountY - 0.025, fz + oz);
        fGroup.add(cap);
      });
    });
    // Subtle metallic diffuser louver ribs spanning across the dual tubes
    for (let rx = -0.52; rx <= 0.521; rx += 0.13) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.145), fixtureBodyMat);
      rib.position.set(fx + rx, mountY - 0.032, fz);
      fGroup.add(rib);
    }
    // Soft cool-white glow plane right beneath tubes
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.56), tubeGlowMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(fx, mountY - 0.052, fz);
    fGroup.add(halo);
    detailGroup.add(fGroup);
  });

  // Losslessly merge static room architecture by material (~110 draw calls -> ~14)
  mergeStaticMeshes(baseShellGroup);
  baseShellGroup.userData.noMerge = true;
  mergeStaticMeshes(group);

  scene.add(group);

  return {
    group,
    setBakedShellActive(active) {
      baseShellGroup.visible = !active;
    },
    applyHighModeLook(isHigh, modeId = 'golden') {
      const isMorning = modeId === 'morning';
      if (isHigh) {
        // ZERO reflection on floor and ceiling — pure matte natural wood & acoustic tiles
        floorMat.roughness = 0.96;
        floorMat.metalness = 0.0;
        floorMat.envMapIntensity = 0.0;
        floorMat.color.setHex(isMorning ? 0xf2ece4 : 0xf4e8d8);

        stageTopMat.roughness = 0.95;
        stageTopMat.metalness = 0.0;
        stageTopMat.envMapIntensity = 0.0;

        ceilingMat.roughness = 0.98;
        ceilingMat.metalness = 0.0;
        ceilingMat.envMapIntensity = 0.0;
        ceilingMat.color.setHex(isMorning ? 0xf5f4f0 : 0xf4efe6);

        beamMat.roughness = 0.96;
        beamMat.envMapIntensity = 0.0;

        wallMat.roughness = 0.96;
        wallMat.envMapIntensity = 0.04;

        // Dim ceiling tubes in Golden Afternoon so natural window sunlight dominates; crisp in Morning
        tubeMat.emissiveIntensity = isMorning ? 1.45 : 0.72;
        tubeMat.color.setHex(isMorning ? 0xeaf4ff : 0xf4eee4);
        tubeMat.emissive.setHex(isMorning ? 0xd6ebff : 0xe8dcc8);
        tubeGlowMat.opacity = isMorning ? 0.58 : 0.24;

        corridorGlassMat.emissiveIntensity = isMorning ? 0.28 : 0.20;
        hallGlowMat.color.setHex(isMorning ? 0xd4e4f6 : 0xd8d0c4);
      } else {
        // Restore exact Lite & Standard materials untouched
        floorMat.roughness = 0.56;
        floorMat.metalness = 0.04;
        floorMat.envMapIntensity = 0.88;
        floorMat.color.setHex(0xffffff);

        stageTopMat.roughness = 0.38;
        stageTopMat.metalness = 0.03;
        stageTopMat.envMapIntensity = 0.72;

        ceilingMat.roughness = 0.95;
        ceilingMat.metalness = 0.0;
        ceilingMat.envMapIntensity = 1.0;
        ceilingMat.color.setHex(0xffffff);

        beamMat.roughness = 0.92;
        beamMat.envMapIntensity = 1.0;

        wallMat.roughness = 0.94;
        wallMat.envMapIntensity = 1.0;

        tubeMat.emissiveIntensity = 2.2;
        tubeMat.color.setHex(0xffffff);
        tubeMat.emissive.setHex(0xf4f8ff);

        corridorGlassMat.emissiveIntensity = 0.36;
        hallGlowMat.color.setHex(0xdbe6f4);
      }
    },
    update() {
      // Ceiling cassette ACs and flush fluorescent fixtures are static architectural hardware
    },
  };
}
