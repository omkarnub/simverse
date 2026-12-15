import * as THREE from 'three';
import { ROOM, LIGHTING_MODES, HUB_TAGLINE } from './config.js';
import { SIMS } from './data/sims.js';
import {
  createParquetFloorTextures,
  createWoodTexture,
  createPlasterWallTexture,
  createCeilingTileTexture,
  createClockFaceTexture,
  createBulletinBoardTexture,
  createMottoPlaqueTexture,
  createNotebookPageTexture,
  createMorningSkyTexture,
  createSunsetSkyTexture,
  createDustTexture,
  createContactShadowTexture,
} from './textures.js';
import { createChalkboardEngine } from './chalkboard.js';
import { createFrictionModel } from './models/frictionModel.js';
import { createRestitutionModel } from './models/restitutionModel.js';
import { createPolygonForcesModel } from './models/polygonForcesModel.js';
import { createEmptyModel } from './models/emptyModel.js';
import { createIndexBookModel } from './models/indexBookModel.js';

/**
 * SIMVERSE — High-Craft Classroom World (Standard 60fps + Full RTX 5050 ULTRA Mode)
 * - Soft feathered Gaussian volumetric God-Ray shader (ZERO hard rectangular boxes!)
 * - Rich saturated AgX-tuned materials (warm honey-walnut oak, deep emerald slate)
 * - Overhead lab-counter accent lighting so all 4 stations shine against bright windows
 * - ULTRA Mode unlocks: 4096 shadows, Physical Clearcoat varnish sheen on oak/parquet,
 *   articulated brass lab desk lamps with warm light pools, etched brass station plates,
 *   3D teacher's meter stick + chalk box, hanging student backpacks, and 180 golden dust motes.
 */

export const TUNING = {
  dustCountStandard: 42,
  dustCountUltra: 280,
  dustSize: 0.011,
};

function worldMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRoundedDesktopGeometry(w, d, thickness) {
  const r = 0.024;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, thickness * 0.5, 0);
  return geo;
}

// Soft Feathered Volumetric Sunbeam Shader — ZERO hard rectangular box edges!
function createSoftSunbeamMaterial(hexColor, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        // Soft Gaussian fade along X (across width of beam) and Y (source -> floor fade)
        float edgeX = sin(vUv.x * 3.14159265);
        edgeX = pow(max(0.0, edgeX), 2.4);
        float fadeY = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        // Grazing-angle Fresnel fade so the plane never pops as a flat card
        float viewFade = pow(abs(dot(vNormalW, vViewDir)), 0.75);
        float alpha = edgeX * fadeY * viewFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createBrassPlateTexture(indexStr) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c89b3c';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#6e4e14';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 56);
  ctx.fillStyle = '#241806';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(indexStr, 64, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildClassroomWorld(scene, { isUltra = false } = {}) {
  const { width: W, length: L, height: H, halfW, halfL, wainscotY, stageH, boardZ, counterY, counterX } = ROOM;
  const rand = worldMulberry32(2049);

  // Richer, saturated procedural textures (no pale/washed-out colors!)
  const parquet = createParquetFloorTextures(4, 5);
  const deskWoodTex = createWoodTexture('#b06f34', 21);
  const counterWoodTex = createWoodTexture('#8f5726', 33);
  const darkWoodTex = createWoodTexture('#5e3618', 44);
  const trimWoodTex = createWoodTexture('#8a5426', 57);
  const plasterTex = createPlasterWallTexture();
  const ceilingTex = createCeilingTileTexture();
  const clockTex = createClockFaceTexture();
  const bulletinTex = createBulletinBoardTexture();
  const mottoTex = createMottoPlaqueTexture();
  const notebookTex = createNotebookPageTexture();
  const morningSkyTex = createMorningSkyTexture();
  const sunsetSkyTex = createSunsetSkyTexture();
  const dustTex = createDustTexture();
  const contactTex = createContactShadowTexture();

  // Floor & Wood Materials: ULTRA mode upgrades to Physical Clearcoat Varnish Sheen!
  const floorMat = isUltra
    ? new THREE.MeshPhysicalMaterial({
        map: parquet.map,
        roughnessMap: parquet.roughnessMap,
        bumpMap: parquet.roughnessMap,
        bumpScale: 0.012,
        roughness: 0.44,
        metalness: 0.06,
        clearcoat: 0.62,
        clearcoatRoughness: 0.22,
      })
    : new THREE.MeshStandardMaterial({
        map: parquet.map,
        roughnessMap: parquet.roughnessMap,
        bumpMap: parquet.roughnessMap,
        bumpScale: 0.004,
        roughness: 0.54,
        metalness: 0.05,
      });

  const counterTopMat = isUltra
    ? new THREE.MeshPhysicalMaterial({
        map: counterWoodTex,
        bumpMap: counterWoodTex,
        bumpScale: 0.010,
        roughness: 0.36,
        metalness: 0.06,
        clearcoat: 0.58,
        clearcoatRoughness: 0.20,
      })
    : new THREE.MeshStandardMaterial({
        map: counterWoodTex,
        bumpMap: counterWoodTex,
        bumpScale: 0.003,
        roughness: 0.44,
        metalness: 0.06,
      });

  const plasterMat = new THREE.MeshStandardMaterial({
    map: plasterTex,
    bumpMap: plasterTex,
    bumpScale: isUltra ? 0.009 : 0.002,
    color: 0xe8dcc8,
    roughness: 0.9,
    metalness: 0.0,
  });
  const wainscotMat = new THREE.MeshStandardMaterial({
    map: trimWoodTex,
    roughness: 0.58,
    metalness: 0.05,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    map: darkWoodTex,
    roughness: 0.52,
    metalness: 0.06,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: ceilingTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x7a8490,
    roughness: isUltra ? 0.24 : 0.34,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8a846,
    roughness: isUltra ? 0.20 : 0.30,
    metalness: 0.88,
  });
  const whiteMetalMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.42,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ff,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.65,
    transparent: true,
    opacity: 0.34,
  });

  // =========================================================================
  // 1. ARCHITECTURAL SHELL
  // =========================================================================
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, L), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  scene.add(ceiling);

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), plasterMat);
  frontWall.position.set(0, H * 0.5, -halfL);
  frontWall.receiveShadow = true;
  scene.add(frontWall);

  const frontWainscot = new THREE.Mesh(new THREE.BoxGeometry(W, wainscotY, 0.04), wainscotMat);
  frontWainscot.position.set(0, wainscotY * 0.5, -halfL + 0.02);
  frontWainscot.receiveShadow = true;
  scene.add(frontWainscot);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), plasterMat);
  backWall.rotation.y = Math.PI;
  backWall.position.set(0, H * 0.5, halfL);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(L, H), plasterMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(halfW, H * 0.5, 0);
  rightWall.receiveShadow = true;
  scene.add(rightWall);

  const rightWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.04, wainscotY, L), wainscotMat);
  rightWainscot.position.set(halfW - 0.02, wainscotY * 0.5, 0);
  rightWainscot.receiveShadow = true;
  scene.add(rightWainscot);

  // Continuous dark-oak skirting boards
  const skirtH = 0.11;
  const skirtD = 0.028;
  const skirtFront = new THREE.Mesh(new THREE.BoxGeometry(W, skirtH, skirtD), darkTrimMat);
  skirtFront.position.set(0, skirtH * 0.5, -halfL + 0.042);
  scene.add(skirtFront);

  const skirtBack = new THREE.Mesh(new THREE.BoxGeometry(W, skirtH, skirtD), darkTrimMat);
  skirtBack.position.set(0, skirtH * 0.5, halfL - skirtD * 0.5);
  scene.add(skirtBack);

  const skirtRight = new THREE.Mesh(new THREE.BoxGeometry(skirtD, skirtH, L), darkTrimMat);
  skirtRight.position.set(halfW - 0.042, skirtH * 0.5, 0);
  scene.add(skirtRight);

  const crownFront = new THREE.Mesh(new THREE.BoxGeometry(W, 0.075, 0.065), darkTrimMat);
  crownFront.position.set(0, H - 0.037, -halfL + 0.03);
  scene.add(crownFront);

  // =========================================================================
  // 2. WINDOW WALL (-X) + CONTINUOUS SUNLIT OAK LAB COUNTER + 3D EXTERIOR
  // =========================================================================
  const sillY = 0.94;
  const headerY = 2.82;
  const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, sillY, L), wainscotMat);
  lowWall.position.set(-halfW, sillY * 0.5, 0);
  lowWall.receiveShadow = true;
  scene.add(lowWall);

  const sillLedge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, L), darkTrimMat);
  sillLedge.position.set(-halfW + 0.05, sillY + 0.022, 0);
  sillLedge.castShadow = true;
  sillLedge.receiveShadow = true;
  scene.add(sillLedge);

  const topWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, H - headerY, L), plasterMat);
  topWall.position.set(-halfW, headerY + (H - headerY) * 0.5, 0);
  scene.add(topWall);

  for (const pz of [-4.45, -1.52, 1.52, 4.45]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.24, H, 0.42), plasterMat);
    pier.position.set(-halfW + 0.02, H * 0.5, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    scene.add(pier);
  }

  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xb5afa2, roughness: 0.46, metalness: 0.3 });
  for (const [z0, z1] of [[-4.24, -1.73], [-1.31, 1.31], [1.73, 4.24]]) {
    const bw = z1 - z0;
    const bz = (z0 + z1) * 0.5;
    const transom = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, bw), winFrameMat);
    transom.position.set(-halfW, 2.30, bz);
    transom.castShadow = true;
    scene.add(transom);
    for (let m = 1; m <= 2; m++) {
      const mz = z0 + (bw * m) / 3;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, headerY - sillY, 0.042), winFrameMat);
      mullion.position.set(-halfW, (headerY + sillY) * 0.5, mz);
      mullion.castShadow = true;
      scene.add(mullion);
    }
    for (const hy of [1.48, 1.92, 2.55]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.024, bw), winFrameMat);
      bar.position.set(-halfW, hy, bz);
      scene.add(bar);
    }
  }

  // Continuous Architectural Sunlit Oak Lab Counter along the -X Window Wall
  const counterLen = 6.25;
  const counterCenterZ = 0.28;
  const counterDepth = 0.92;
  const counterGroup = new THREE.Group();
  counterGroup.position.set(counterX, 0, counterCenterZ);

  const cTop = new THREE.Mesh(new THREE.BoxGeometry(counterDepth, 0.052, counterLen), counterTopMat);
  cTop.position.y = counterY - 0.026;
  cTop.castShadow = true;
  cTop.receiveShadow = true;
  counterGroup.add(cTop);

  const cBody = new THREE.Mesh(
    new THREE.BoxGeometry(counterDepth - 0.08, counterY - 0.13, counterLen - 0.08),
    wainscotMat
  );
  cBody.position.set(-0.02, 0.08 + (counterY - 0.13) * 0.5, 0);
  cBody.castShadow = true;
  cBody.receiveShadow = true;
  counterGroup.add(cBody);

  const toeKick = new THREE.Mesh(
    new THREE.BoxGeometry(counterDepth - 0.16, 0.08, counterLen - 0.12),
    darkTrimMat
  );
  toeKick.position.set(-0.05, 0.04, 0);
  counterGroup.add(toeKick);

  for (let d = 0; d < 8; d++) {
    const dz = -counterLen * 0.5 + 0.42 + d * 0.76;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.008, counterY - 0.17, 0.012), darkTrimMat);
    seam.position.set(counterDepth * 0.5 - 0.055, 0.44, dz - 0.38);
    counterGroup.add(seam);

    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.11, 0.014), brassMat);
    pull.position.set(counterDepth * 0.5 - 0.048, 0.64, dz);
    counterGroup.add(pull);
  }

  // Etched Brass Bay Number Plates (01 - 04) mounted cleanly on the oak counter front edge
  for (const sim of SIMS) {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.036, 0.072),
      new THREE.MeshStandardMaterial({
        map: createBrassPlateTexture(sim.index),
        roughness: 0.32,
        metalness: 0.78,
      })
    );
    plate.position.set(counterDepth * 0.5 + 0.003, counterY - 0.026, sim.stationPosition[2] - counterCenterZ);
    counterGroup.add(plate);
  }

  const counterShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(counterDepth * 1.55, counterLen + 0.35),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.5, depthWrite: false })
  );
  counterShadow.rotation.x = -Math.PI / 2;
  counterShadow.position.set(0.12, 0.003, 0);
  counterGroup.add(counterShadow);

  scene.add(counterGroup);

  // Soft sheer curtains
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xf4eadc,
    roughness: 0.88,
    transparent: true,
    opacity: 0.84,
    emissive: 0xffe8c2,
    emissiveIntensity: 0.16,
    side: THREE.DoubleSide,
  });
  const curtains = [];
  for (const cz of [-4.18, -1.60, 1.60, 4.18]) {
    const cMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 2.22, 6, 8), curtainMat);
    cMesh.rotation.y = Math.PI / 2;
    cMesh.position.set(-halfW + 0.16, 1.76, cz);
    scene.add(cMesh);
    curtains.push({ mesh: cMesh, phase: rand() * Math.PI * 2 });
  }

  // 3D Exterior Parallax (eave, distant academic wing roofline, 3D swaying sunlit trees)
  const eave = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.12, L + 2),
    new THREE.MeshStandardMaterial({ color: 0xc2beb4, roughness: 0.88 })
  );
  eave.position.set(-halfW - 0.6, headerY + 0.25, 0);
  scene.add(eave);

  const campusRoof = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 3.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.85 })
  );
  campusRoof.position.set(-halfW - 7.8, 0.2, -1.2);
  scene.add(campusRoof);

  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.24, 16.2),
    new THREE.MeshStandardMaterial({ color: 0x2c5e56, roughness: 0.72 })
  );
  roofCap.position.set(-halfW - 7.8, 1.92, -1.2);
  scene.add(roofCap);

  const exteriorTrees = [];
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x437c34, roughness: 0.8 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x5c9a46, roughness: 0.78 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3522, roughness: 0.9 });
  for (const [tx, tz, scale] of [
    [-halfW - 3.4, -2.9, 1.05],
    [-halfW - 4.1, 0.5, 1.25],
    [-halfW - 3.6, 3.4, 0.98],
  ]) {
    const tree = new THREE.Group();
    tree.position.set(tx, -0.5, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.8, 8), trunkMat);
    trunk.position.y = 1.4;
    tree.add(trunk);
    for (const [px, py, pz, pr, mat] of [
      [0, 3.0, 0, 1.05, leafMatA],
      [0.4, 2.7, 0.5, 0.78, leafMatB],
      [-0.3, 2.8, -0.55, 0.82, leafMatB],
      [0.15, 3.55, -0.1, 0.72, leafMatA],
    ]) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(pr * scale, 1), mat);
      puff.position.set(px * scale, py, pz * scale);
      tree.add(puff);
    }
    scene.add(tree);
    exteriorTrees.push({ group: tree, phase: rand() * Math.PI * 2 });
  }

  const skyMat = new THREE.MeshBasicMaterial({ map: morningSkyTex });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), skyMat);
  skyPlane.rotation.y = Math.PI / 2;
  skyPlane.position.set(-halfW - 11.5, 2.4, 0);
  scene.add(skyPlane);

  // =========================================================================
  // 3. CORRIDOR DOORS (+X), RECESSED CASINGS & LIGHT SWITCH
  // =========================================================================
  for (const dz of [-3.45, 3.25]) {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(halfW - 0.02, 0, dz);
    const jambGeo = new THREE.BoxGeometry(0.09, 2.18, 0.085);
    const jambL = new THREE.Mesh(jambGeo, darkTrimMat);
    jambL.position.set(-0.02, 1.09, -0.52);
    doorGroup.add(jambL);
    const jambR = new THREE.Mesh(jambGeo, darkTrimMat);
    jambR.position.set(-0.02, 1.09, 0.52);
    doorGroup.add(jambR);
    const headCasing = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.12), darkTrimMat);
    headCasing.position.set(-0.02, 2.18, 0);
    doorGroup.add(headCasing);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.12, 0.96), wainscotMat);
    doorLeaf.position.set(-0.01, 1.06, 0);
    doorLeaf.receiveShadow = true;
    doorGroup.add(doorLeaf);
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.72), glassMat);
    doorGlass.rotation.y = -Math.PI / 2;
    doorGlass.position.set(-0.036, 1.54, 0);
    doorGroup.add(doorGlass);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.022), steelMat);
    handle.position.set(-0.045, 1.02, 0.36);
    doorGroup.add(handle);
    scene.add(doorGroup);
  }

  const switchPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.12, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.35 })
  );
  switchPlate.position.set(halfW - 0.008, 1.24, -2.72);
  switchPlate.userData = { miniAction: 'toggleCeilingLights', label: 'Click · Toggle Classroom Lights' };
  scene.add(switchPlate);

  // =========================================================================
  // 4. BIGGER GREEN CHALKBOARD (5.0m x 1.56m), TEACHER DESK + OPEN INDEX FILE
  // =========================================================================
  const stage = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, stageH, 1.58), darkTrimMat);
  stage.position.set(0, stageH * 0.5, -halfL + 0.79);
  stage.receiveShadow = true;
  scene.add(stage);

  const chalkboard = createChalkboardEngine({ tagline: HUB_TAGLINE });
  const boardW = 5.0;
  const boardH = 1.56;
  const boardY = 1.72;

  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(boardW, boardH),
    new THREE.MeshStandardMaterial({
      map: chalkboard.texture,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  boardMesh.position.set(0, boardY, boardZ);
  boardMesh.receiveShadow = true;
  scene.add(boardMesh);

  const frameT = 0.06;
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(boardW + frameT * 2, frameT, 0.055), darkTrimMat);
  fTop.position.set(0, boardY + boardH * 0.5 + frameT * 0.5, boardZ + 0.018);
  scene.add(fTop);

  const fLedge = new THREE.Mesh(new THREE.BoxGeometry(boardW + frameT * 2, 0.052, 0.12), darkTrimMat);
  fLedge.position.set(0, boardY - boardH * 0.5 - 0.026, boardZ + 0.048);
  fLedge.castShadow = true;
  scene.add(fLedge);

  for (const sx of [-1, 1]) {
    const fSide = new THREE.Mesh(new THREE.BoxGeometry(frameT, boardH + frameT * 2, 0.055), darkTrimMat);
    fSide.position.set(sx * (boardW * 0.5 + frameT * 0.5), boardY, boardZ + 0.018);
    scene.add(fSide);
  }

  const activeChalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.010, 0.085, 10),
    new THREE.MeshStandardMaterial({ color: 0xf7f5ee, roughness: 0.92 })
  );
  activeChalk.rotation.z = 0.72;
  activeChalk.rotation.x = 0.52;
  activeChalk.visible = false;
  scene.add(activeChalk);

  // Teacher's Wide Oak Demonstration Desk in front of the Greenboard
  const teacherDeskZ = -3.62;
  const teacherDeskH = 0.92;
  const teacherDesk = new THREE.Group();
  teacherDesk.position.set(0, stageH, teacherDeskZ);

  const tdBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, teacherDeskH - 0.04, 0.72), wainscotMat);
  tdBody.position.y = (teacherDeskH - 0.04) * 0.5;
  tdBody.castShadow = true;
  tdBody.receiveShadow = true;
  teacherDesk.add(tdBody);

  const tdTop = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.046, 0.82), counterTopMat);
  tdTop.position.y = teacherDeskH - 0.023;
  tdTop.castShadow = true;
  tdTop.receiveShadow = true;
  teacherDesk.add(tdTop);

  // Wooden chalk box + meter stick on left side of teacher's desk (grounds the Index File composition)
  const chalkBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.09), darkTrimMat);
  chalkBox.position.set(-0.56, teacherDeskH + 0.027, -0.18);
  chalkBox.rotation.y = 0.18;
  chalkBox.castShadow = true;
  teacherDesk.add(chalkBox);

  const meterStick = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.008, 0.032),
    new THREE.MeshStandardMaterial({ color: 0xd8a858, roughness: 0.5 })
  );
  meterStick.position.set(-0.48, teacherDeskH + 0.004, 0.24);
  meterStick.rotation.y = -0.06;
  teacherDesk.add(meterStick);

  const tdShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 1.12),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.52, depthWrite: false })
  );
  tdShadow.rotation.x = -Math.PI / 2;
  tdShadow.position.y = 0.004;
  teacherDesk.add(tdShadow);
  scene.add(teacherDesk);

  // OPEN HANDWRITTEN LAB INDEX FILE + INTERACTIVE #2 WOODEN PENCIL
  const indexBook = createIndexBookModel(SIMS, [0.02, stageH + teacherDeskH, teacherDeskZ + 0.02]);
  scene.add(indexBook.group);

  // Wall Clock, Motto Frame, Bulletin Board, Rear Lockers
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.04, 28),
    new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.45 })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(-3.08, 2.58, -halfL + 0.03);
  clockFace.userData = { miniAction: 'toggleLighting', label: 'Click · Switch Morning / GTA-6 Sunset' };
  scene.add(clockFace);

  const mottoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.34, 0.03),
    new THREE.MeshStandardMaterial({ map: mottoTex, roughness: 0.6 })
  );
  mottoMesh.position.set(0, 2.82, -halfL + 0.025);
  scene.add(mottoMesh);

  const bulletinMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.92, 0.035),
    new THREE.MeshStandardMaterial({ map: bulletinTex, roughness: 0.86 })
  );
  bulletinMesh.position.set(3.22, 1.72, -halfL + 0.025);
  scene.add(bulletinMesh);

  const lockerBank = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.12, 0.44), wainscotMat);
  lockerBank.position.set(0.3, 0.56, halfL - 0.24);
  lockerBank.castShadow = true;
  lockerBank.receiveShadow = true;
  scene.add(lockerBank);

  // Suspended Fluorescent Ceiling Fixtures (toggleable via Corridor Light Switch!)
  const ceilingTubeMats = [];
  let ceilingLightsOn = true;
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf4f8ff,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  for (const fx of [-1.75, 1.75]) {
    for (const fz of [-2.4, 0.3, 2.8]) {
      const fix = new THREE.Group();
      fix.position.set(fx, H - 0.24, fz);
      fix.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 1.38), whiteMetalMat));
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 8), tubeMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.y = -0.032;
      fix.add(tube);
      for (const rodZ of [-0.52, 0.52]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 6), steelMat);
        rod.position.set(0, 0.12, rodZ);
        fix.add(rod);
      }
      scene.add(fix);
    }
  }

  // =========================================================================
  // 5. NATURAL UNINTERRUPTED 4x4 STUDENT DESK ROWS (InstancedMesh)
  // =========================================================================
  const deskSlots = [];
  const colXs = [-1.15, 0.85, 2.05, 3.05];
  const rowZs = [-1.55, -0.25, 1.05, 2.35];

  for (const gx of colXs) {
    for (const gz of rowZs) {
      deskSlots.push({
        x: gx + (rand() - 0.5) * 0.07,
        z: gz + (rand() - 0.5) * 0.08,
        yaw: (rand() - 0.5) * 0.11,
        chairPull: 0.04 + rand() * 0.11,
        chairYaw: (rand() - 0.5) * 0.20,
        hasBook: rand() > 0.35,
        tint: 0.90 + rand() * 0.16,
      });
    }
  }

  const N = deskSlots.length;
  const deskTopGeo = createRoundedDesktopGeometry(0.68, 0.46, 0.024);
  const deskBoxGeo = new THREE.BoxGeometry(0.56, 0.11, 0.36);
  const legSingleGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.70, 8);
  const chairSeatGeo = createRoundedDesktopGeometry(0.40, 0.38, 0.018);
  const chairBackGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.21, 10, 1, true, -0.58, 1.16);
  const contactGeo = new THREE.PlaneGeometry(0.95, 1.12);
  contactGeo.rotateX(-Math.PI / 2);
  const bookGeo = new THREE.BoxGeometry(0.21, 0.016, 0.27);

  const deskTopMat = isUltra
    ? new THREE.MeshPhysicalMaterial({
        map: deskWoodTex,
        roughness: 0.38,
        metalness: 0.05,
        clearcoat: 0.5,
        clearcoatRoughness: 0.24,
      })
    : new THREE.MeshStandardMaterial({ map: deskWoodTex, roughness: 0.44, metalness: 0.05 });

  const chairBackMat = new THREE.MeshStandardMaterial({
    map: deskWoodTex,
    roughness: 0.46,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const bookMat = new THREE.MeshStandardMaterial({ map: notebookTex, roughness: 0.78 });

  const instTop = new THREE.InstancedMesh(deskTopGeo, deskTopMat, N);
  const instBox = new THREE.InstancedMesh(deskBoxGeo, steelMat, N);
  const instDeskLegs = new THREE.InstancedMesh(legSingleGeo, steelMat, N * 4);
  const instChairSeat = new THREE.InstancedMesh(chairSeatGeo, deskTopMat, N);
  const instChairBack = new THREE.InstancedMesh(chairBackGeo, chairBackMat, N);
  const instChairLegs = new THREE.InstancedMesh(legSingleGeo, steelMat, N * 4);
  const instContactAO = new THREE.InstancedMesh(contactGeo, contactMat, N);
  const instBooks = new THREE.InstancedMesh(bookGeo, bookMat, N);

  [instTop, instBox, instDeskLegs, instChairSeat, instChairBack].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
  });
  instChairLegs.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let deskLegIdx = 0;
  let chairLegIdx = 0;

  for (let i = 0; i < N; i++) {
    const s = deskSlots[i];
    const cosY = Math.cos(s.yaw);
    const sinY = Math.sin(s.yaw);

    dummy.position.set(s.x, 0.72, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instTop.setMatrixAt(i, dummy.matrix);
    colorTmp.setRGB(s.tint, s.tint, s.tint);
    instTop.setColorAt(i, colorTmp);

    dummy.position.set(s.x, 0.64, s.z);
    dummy.updateMatrix();
    instBox.setMatrixAt(i, dummy.matrix);

    for (const [lx, lz] of [[-0.29, -0.18], [0.29, -0.18], [-0.29, 0.18], [0.29, 0.18]]) {
      dummy.position.set(s.x + lx * cosY + lz * sinY, 0.35, s.z - lx * sinY + lz * cosY);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instDeskLegs.setMatrixAt(deskLegIdx++, dummy.matrix);
    }

    const cx = s.x + Math.sin(s.yaw) * (0.34 + s.chairPull);
    const cz = s.z + Math.cos(s.yaw) * (0.34 + s.chairPull);
    const cYaw = s.yaw + s.chairYaw;
    const cCos = Math.cos(cYaw);
    const cSin = Math.sin(cYaw);

    dummy.position.set(cx, 0.44, cz);
    dummy.rotation.set(0, cYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instChairSeat.setMatrixAt(i, dummy.matrix);
    instChairSeat.setColorAt(i, colorTmp);

    dummy.position.set(cx - Math.sin(cYaw) * 0.11, 0.71, cz - Math.cos(cYaw) * 0.11);
    dummy.rotation.set(0, cYaw + Math.PI, 0);
    dummy.updateMatrix();
    instChairBack.setMatrixAt(i, dummy.matrix);
    instChairBack.setColorAt(i, colorTmp);

    for (const [lx, lz] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]]) {
      dummy.position.set(cx + lx * cCos + lz * cSin, 0.22, cz - lx * cSin + lz * cCos);
      dummy.rotation.set(0, cYaw, 0);
      dummy.scale.set(0.85, 0.62, 0.85);
      dummy.updateMatrix();
      instChairLegs.setMatrixAt(chairLegIdx++, dummy.matrix);
    }

    dummy.position.set(s.x, 0.0025, s.z + 0.16);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    instContactAO.setMatrixAt(i, dummy.matrix);

    if (s.hasBook) {
      dummy.position.set(s.x + (rand() - 0.5) * 0.14, 0.742, s.z + (rand() - 0.5) * 0.06);
      dummy.rotation.set(0, s.yaw + (rand() - 0.5) * 0.35, 0);
      dummy.scale.set(1, 1, 1);
    } else {
      dummy.position.set(0, -10, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
    }
    dummy.updateMatrix();
    instBooks.setMatrixAt(i, dummy.matrix);
  }

  [instTop, instBox, instDeskLegs, instChairSeat, instChairBack, instChairLegs, instContactAO, instBooks].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    scene.add(m);
  });

  // =========================================================================
  // 6. MOUNT ALL 4 LAB STATIONS ALONG THE SUNLIT WINDOW COUNTER
  // =========================================================================
  const factories = {
    createFrictionModel,
    createRestitutionModel,
    createPolygonForcesModel,
    createEmptyModel,
  };
  const stationModels = [];
  const hitMeshes = [];

  for (const sim of SIMS) {
    const factory = factories[sim.modelFactory];
    if (!factory) continue;
    const model = factory(sim);
    scene.add(model.group);
    model.simId = sim.id;
    model.baseY = sim.counterPos[1];
    stationModels.push(model);
    if (model.hitMesh) hitMeshes.push(model.hitMesh);
  }

  // =========================================================================
  // 7. RTX 5050 ULTRA-EXCLUSIVE HERO DETAILS (Clickable Brass Lamps, Backpacks, Contact AO)
  // =========================================================================
  const ultraLamps = [];
  const miniInteractables = [switchPlate, clockFace];

  if (isUltra) {
    // Contact AO Shadow Decals under teacher podium & student desk grid so zero furniture floats
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 128;
    aoCanvas.height = 128;
    const actx = aoCanvas.getContext('2d');
    const ag = actx.createRadialGradient(64, 64, 8, 64, 64, 60);
    ag.addColorStop(0, 'rgba(12, 8, 5, 0.52)');
    ag.addColorStop(0.6, 'rgba(12, 8, 5, 0.22)');
    ag.addColorStop(1, 'rgba(12, 8, 5, 0)');
    actx.fillStyle = ag;
    actx.fillRect(0, 0, 128, 128);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
    });
    const aoGeo = new THREE.PlaneGeometry(0.95, 0.72);
    for (const dx of [-1.45, -0.35, 0.85, 1.95]) {
      for (const dz of [-1.55, -0.25, 1.05, 2.35]) {
        const ao = new THREE.Mesh(aoGeo, aoMat);
        ao.rotation.x = -Math.PI / 2;
        ao.position.set(dx, 0.004, dz);
        scene.add(ao);
      }
    }

    // 4 Articulated Brass Lab Task Lamps along the counter (CLICKABLE to toggle ON/OFF!)
    const coneMatBase = new THREE.MeshBasicMaterial({
      color: 0xffd58a,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const lampZs = [-2.48, -0.92, 0.70, 2.22];
    lampZs.forEach((lz, idx) => {
      const lamp = new THREE.Group();
      lamp.position.set(counterX - 0.24, counterY, lz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.024, 22), brassMat);
      base.position.y = 0.012;
      base.castShadow = true;
      lamp.add(base);

      const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.40, 12), brassMat);
      arm1.position.set(0.04, 0.20, 0);
      arm1.rotation.z = -0.22;
      lamp.add(arm1);

      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.11, 20, 1, true), brassMat);
      shade.position.set(0.15, 0.37, 0.08);
      shade.rotation.z = 0.45;
      shade.rotation.x = 0.35;
      shade.castShadow = true;
      shade.userData = { miniAction: 'toggleLamp', lampIndex: idx, label: 'Click · Toggle Brass Lab Lamp' };
      lamp.add(shade);
      miniInteractables.push(shade);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff3d4,
        emissive: 0xffcc6b,
        emissiveIntensity: 3.0,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 14), bulbMat);
      bulb.position.set(0.16, 0.35, 0.09);
      lamp.add(bulb);

      const lightCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 18, 1, true), coneMatBase.clone());
      lightCone.position.set(0.22, 0.17, 0.14);
      lightCone.rotation.z = 0.32;
      lightCone.rotation.x = 0.25;
      lamp.add(lightCone);

      const poolLight = new THREE.PointLight(0xffcf7d, 1.85, 3.0, 1.7);
      poolLight.position.set(0.24, 0.28, 0.18);
      lamp.add(poolLight);

      scene.add(lamp);
      ultraLamps.push({ on: true, bulbMat, poolLight, lightCone, baseIntensity: 1.85 });
    });

    // 3D Student Backpacks slung naturally beside desks
    for (const [bx, bz, hex] of [[1.22, 1.15, 0x264166], [-0.78, -0.15, 0x7c342b], [2.15, -0.30, 0x2a4d3c]]) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.34, 0.14),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 })
      );
      bag.position.set(bx, 0.17, bz);
      bag.rotation.y = 0.4;
      bag.castShadow = true;
      bag.receiveShadow = true;
      scene.add(bag);
    }
  }

  // =========================================================================
  // 8. CINEMATIC LIGHTING + SOFT FEATHERED GOD-RAYS (ZERO HARD BOXES!)
  // =========================================================================
  const sunLight = new THREE.DirectionalLight(0xffe9c2, 5.8);
  sunLight.castShadow = true;
  const shadowRes = isUltra ? 4096 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 26;
  sunLight.shadow.camera.left = -6.8;
  sunLight.shadow.camera.right = 6.8;
  sunLight.shadow.camera.top = 5.6;
  sunLight.shadow.camera.bottom = -5.6;
  sunLight.shadow.bias = -0.00038;
  sunLight.shadow.normalBias = 0.018;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x8bc0ff, 0x5a3b1e, 0.44);
  scene.add(hemiLight);

  const windowFill = new THREE.DirectionalLight(0xaad2ff, 0.24);
  windowFill.position.set(-5.0, 2.2, 0.5);
  scene.add(windowFill);

  const floorBounce = new THREE.PointLight(0xffc87c, 1.35, 11, 1.6);
  floorBounce.position.set(-0.6, 0.75, 0.4);
  scene.add(floorBounce);

  // Subtle warm counter-top accent lighting so apparatus pop against the bright windows!
  const counterKeyA = new THREE.PointLight(0xfff0d6, 1.45, 5.0, 1.6);
  counterKeyA.position.set(-2.35, 1.95, -1.25);
  scene.add(counterKeyA);

  const counterKeyB = new THREE.PointLight(0xfff0d6, 1.45, 5.0, 1.6);
  counterKeyB.position.set(-2.35, 1.95, 1.85);
  scene.add(counterKeyB);

  // Dedicated warm spotlight on the Teacher's Desk & Open Index File
  const deskLight = new THREE.SpotLight(0xfff2dc, isUltra ? 3.2 : 2.2, 5.5, Math.PI * 0.34, 0.72, 1.5);
  deskLight.position.set(0.35, 2.68, -2.95);
  deskLight.target.position.set(0.02, 1.08, -3.60);
  scene.add(deskLight);
  scene.add(deskLight.target);

  const boardLight = new THREE.SpotLight(0xf4f9ff, 3.2, 9.5, Math.PI * 0.46, 0.65, 1.4);
  boardLight.position.set(0, 3.05, -2.55);
  boardLight.target.position.set(0, boardY, boardZ);
  scene.add(boardLight);
  scene.add(boardLight.target);

  // Dedicated GSAP-trackable Hero Station Focus Spotlight (makes each focused project pop!)
  const focusSpot = new THREE.SpotLight(0xffe6bd, 0.0, 4.2, Math.PI * 0.24, 0.72, 1.4);
  focusSpot.position.set(-2.35, 2.05, -2.05);
  focusSpot.target.position.set(-3.28, 0.96, -2.05);
  scene.add(focusSpot);
  scene.add(focusSpot.target);

  // Soft Feathered Gaussian God-Ray Shaders (ZERO ugly sharp rectangular edges!)
  const sunbeamMat = createSoftSunbeamMaterial(0xffefcc, isUltra ? 0.26 : 0.18);
  for (const bz of [-2.85, 0.0, 2.85]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.6), sunbeamMat);
    beam.position.set(-1.75, 1.55, bz);
    beam.rotation.z = -0.48;
    beam.rotation.y = 0.10;
    scene.add(beam);
    if (isUltra) {
      const beam2 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4), sunbeamMat);
      beam2.position.set(-1.35, 1.38, bz + 0.42);
      beam2.rotation.z = -0.56;
      beam2.rotation.y = -0.08;
      scene.add(beam2);
    }
  }

  // Shimmering Micro-Dust Motes
  const dustCount = isUltra ? TUNING.dustCountUltra : TUNING.dustCountStandard;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = -3.4 + rand() * 4.8;
    dustPositions[i * 3 + 1] = 0.5 + rand() * 2.2;
    dustPositions[i * 3 + 2] = -3.8 + rand() * 7.4;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: dustTex,
      size: TUNING.dustSize,
      color: 0xfff2cc,
      transparent: true,
      opacity: isUltra ? 0.42 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(dustPoints);

  function setLightingMode(modeKey) {
    const m = LIGHTING_MODES[modeKey] || LIGHTING_MODES.morning;
    scene.background = new THREE.Color(m.bg);
    // Distant linear fog only — ZERO indoor haze washing out the classroom!
    scene.fog = new THREE.Fog(m.fogColor, m.fogNear, m.fogFar);

    sunLight.color.setHex(m.sunColor);
    sunLight.intensity = isUltra ? m.sunIntensity * 1.08 : m.sunIntensity;
    sunLight.position.set(...m.sunPos);
    sunLight.target.position.set(...m.sunTarget);

    hemiLight.color.setHex(m.hemiSky);
    hemiLight.groundColor.setHex(m.hemiGround);
    hemiLight.intensity = m.hemiIntensity;

    windowFill.color.setHex(m.windowFillColor);
    windowFill.intensity = m.windowFillIntensity;

    floorBounce.color.setHex(m.bounceColor);
    floorBounce.intensity = m.bounceIntensity;

    boardLight.color.setHex(m.boardLightColor);
    boardLight.intensity = m.boardLightIntensity;

    sunbeamMat.uniforms.uColor.value.setHex(m.sunbeamColor);
    sunbeamMat.uniforms.uOpacity.value = isUltra ? m.sunbeamOpacity * 1.2 : m.sunbeamOpacity;

    curtainMat.emissive.setHex(m.curtainEmissive);
    curtainMat.emissiveIntensity = m.curtainEmissiveIntensity;

    skyMat.map = modeKey === 'sunset' ? sunsetSkyTex : morningSkyTex;
    skyMat.needsUpdate = true;

    const isSunset = modeKey === 'sunset';
    dustPoints.material.color.setHex(isSunset ? 0xffae52 : 0xfff2cc);
    dustPoints.material.opacity = isUltra ? (isSunset ? 0.62 : 0.44) : (isSunset ? 0.34 : 0.24);
    counterKeyA.color.setHex(isSunset ? 0xffb370 : 0xfff0d6);
    counterKeyB.color.setHex(isSunset ? 0xffb370 : 0xfff0d6);
    counterKeyA.intensity = isSunset ? 1.85 : 1.45;
    counterKeyB.intensity = isSunset ? 1.85 : 1.45;
  }

  // Mini-Interaction Handlers
  function toggleCeilingLights() {
    ceilingLightsOn = !ceilingLightsOn;
    boardLight.visible = ceilingLightsOn;
    counterKeyA.intensity = ceilingLightsOn ? 1.6 : 0.55;
    counterKeyB.intensity = ceilingLightsOn ? 1.6 : 0.55;
    scene.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.emissive && obj.position.y > 2.8) {
        obj.material.emissiveIntensity = ceilingLightsOn ? 1.35 : 0.04;
      }
    });
    return ceilingLightsOn;
  }

  function toggleLamp(idx) {
    const lamp = ultraLamps[idx];
    if (!lamp) return false;
    lamp.on = !lamp.on;
    lamp.poolLight.intensity = lamp.on ? lamp.baseIntensity : 0;
    lamp.bulbMat.emissiveIntensity = lamp.on ? 3.0 : 0.08;
    lamp.lightCone.visible = lamp.on;
    return lamp.on;
  }

  function setFocusedStation(sim) {
    if (!sim) {
      focusSpot.intensity = 0;
      return;
    }
    focusSpot.position.set(-2.32, 2.02, sim.counterPos[2] + 0.16);
    focusSpot.target.position.set(sim.counterPos[0], sim.counterPos[1] + 0.14, sim.counterPos[2]);
    focusSpot.color.set(sim.accent || '#ffe6bd');
    focusSpot.intensity = isUltra ? 2.85 : 1.75;
  }

  // Live mechanical impulse on the 3D apparatus!
  const impulseTimers = new Map();
  function triggerStationImpulse(simId) {
    impulseTimers.set(simId, 1.0);
  }

  function updateChalk(progress) {
    const tip = chalkboard.setProgress(progress);
    if (tip.active) {
      activeChalk.visible = true;
      activeChalk.position.set(
        (tip.u - 0.5) * boardW + 0.028,
        boardY + (tip.v - 0.5) * boardH - 0.014,
        boardZ + 0.038
      );
    } else {
      activeChalk.visible = false;
    }
  }

  function update(dt, elapsed) {
    for (let i = 0; i < stationModels.length; i++) {
      const sm = stationModels[i];
      const imp = impulseTimers.get(sm.simId) || 0;
      if (imp > 0) {
        const nextImp = Math.max(0, imp - dt * 1.15);
        impulseTimers.set(sm.simId, nextImp);
        // Accelerated live mechanical demo burst + subtle physical bounce!
        sm.update(dt * (1 + imp * 3.8), elapsed + imp * 1.8);
        sm.group.position.y = sm.baseY + Math.sin(imp * Math.PI * 2) * 0.008 * imp;
      } else {
        sm.group.position.y = sm.baseY;
        sm.update(dt, elapsed);
      }
    }
    indexBook.update(dt);
    for (let i = 0; i < curtains.length; i++) {
      curtains[i].mesh.rotation.z = Math.sin(elapsed * 0.9 + curtains[i].phase) * 0.018;
    }
    for (let i = 0; i < exteriorTrees.length; i++) {
      exteriorTrees[i].group.rotation.z = Math.sin(elapsed * 0.65 + exteriorTrees[i].phase) * 0.022;
    }
    dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.04;
  }

  setLightingMode('morning');

  return {
    stationModels,
    hitMeshes,
    miniInteractables,
    indexBook,
    setLightingMode,
    toggleCeilingLights,
    toggleLamp,
    setFocusedStation,
    triggerStationImpulse,
    updateChalk,
    update,
  };
}
