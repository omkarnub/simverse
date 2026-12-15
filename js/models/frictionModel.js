import * as THREE from 'three';
import { createWoodTexture, createProtractorTexture } from '../textures.js';

/**
 * STATION 01 — Coefficient of Friction Inclined Plane Apparatus
 * Rests directly on the continuous sunlit window-side oak lab counter (y = 0.84).
 * Zero dark sprite boxes — pure tactile physical mechanics hardware.
 */

export const TUNING = {
  muStatic: 0.45,
  muKinetic: 0.35,
  gravity: 9.81,
  tiltDuration: 3.4,
  holdDuration: 1.4,
  resetDuration: 1.1,
};

export function createFrictionModel(sim) {
  const root = new THREE.Group();
  const [sx, sy, sz] = sim.stationPosition;
  root.position.set(sx, sy, sz);
  // Face the apparatus cleanly inward toward the classroom aisle (+X)
  root.rotation.y = Math.PI * 0.5;

  const woodTex = createWoodTexture('#bd8248', 301);
  const darkWoodTex = createWoodTexture('#80502a', 305);
  const protractorTex = createProtractorTexture();

  const baseWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.58, metalness: 0.05 });
  const planeWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42, metalness: 0.06 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8ad56,
    roughness: 0.26,
    metalness: 0.86,
    emissive: sim.accentHex,
    emissiveIntensity: 0.03,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xaab4c0, roughness: 0.28, metalness: 0.86 });
  const copperBlockMat = new THREE.MeshStandardMaterial({
    color: 0xc86b3c,
    roughness: 0.32,
    metalness: 0.72,
    emissive: sim.accentHex,
    emissiveIntensity: 0.04,
  });

  // Heavy wooden apparatus base board
  const baseBoard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.026, 0.32), baseWoodMat);
  baseBoard.position.set(0, 0.013, 0);
  baseBoard.castShadow = true;
  baseBoard.receiveShadow = true;
  root.add(baseBoard);

  // Brass hinge pivot at -X end
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-0.33, 0.032, 0);
  root.add(hingePivot);

  const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 14), brassMat);
  hingePin.rotation.x = Math.PI / 2;
  hingePivot.add(hingePin);

  const planeLen = 0.66;
  const planeBoard = new THREE.Mesh(new THREE.BoxGeometry(planeLen, 0.020, 0.22), planeWoodMat);
  planeBoard.position.set(planeLen * 0.5, 0.010, 0);
  planeBoard.castShadow = true;
  planeBoard.receiveShadow = true;
  hingePivot.add(planeBoard);

  const bumper = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.032, 0.20),
    new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.88 })
  );
  bumper.position.set(0.022, 0.032, 0);
  hingePivot.add(bumper);

  // Top brass pulley
  const pulleyBracket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.036), steelMat);
  pulleyBracket.position.set(planeLen + 0.024, 0.026, 0);
  hingePivot.add(pulleyBracket);

  const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 24), brassMat);
  pulleyWheel.rotation.x = Math.PI / 2;
  pulleyWheel.position.set(planeLen + 0.048, 0.034, 0);
  pulleyWheel.castShadow = true;
  hingePivot.add(pulleyWheel);

  // Weighted friction block + brass calibration mass
  const blockGroup = new THREE.Group();
  const blockStartX = 0.44;
  const blockMinX = 0.09;
  blockGroup.position.set(blockStartX, 0.020, 0);
  hingePivot.add(blockGroup);

  const sliderBlock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.054, 0.088), copperBlockMat);
  sliderBlock.position.y = 0.027;
  sliderBlock.castShadow = true;
  sliderBlock.receiveShadow = true;
  blockGroup.add(sliderBlock);

  const blockWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.038, 18), brassMat);
  blockWeight.position.y = 0.073;
  blockWeight.castShadow = true;
  blockGroup.add(blockWeight);

  // Vertical brass protractor arc
  const protractorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.36),
    new THREE.MeshStandardMaterial({
      map: protractorTex,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      roughness: 0.32,
      metalness: 0.72,
    })
  );
  protractorMesh.position.set(-0.18, 0.185, -0.13);
  root.add(protractorMesh);

  // Telescoping lift screw
  const liftJack = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.36, 12), steelMat);
  liftJack.position.set(0.24, 0.02, 0);
  root.add(liftJack);

  // Hanging slotted weight pan
  const panGroup = new THREE.Group();
  root.add(panGroup);
  const panDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.008, 18), brassMat);
  panGroup.add(panDisc);
  for (let w = 0; w < 3; w++) {
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.011, 16), steelMat);
    wt.position.y = 0.010 + w * 0.013;
    panGroup.add(wt);
  }

  // Dynamic taut cord
  const cordGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const cordLine = new THREE.Line(cordGeo, new THREE.LineBasicMaterial({ color: 0xf2ebd8 }));
  root.add(cordLine);

  // Invisible raycast hit box
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.56, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.26, 0);
  hitMesh.userData.simId = sim.id;
  root.add(hitMesh);

  const slipAngle = Math.atan(TUNING.muStatic);
  let phase = 'tilting';
  let timer = 0;
  let angle = 0;
  let blockX = blockStartX;
  let blockV = 0;
  let hovered = false;
  let glowCurrent = 0.04;

  function setHovered(state) {
    hovered = state;
  }

  function update(dt) {
    const safeDt = Math.min(dt, 0.05);

    if (phase === 'tilting') {
      timer += safeDt;
      const t = Math.min(1, timer / TUNING.tiltDuration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      angle = eased * (slipAngle + 0.018);
      blockX = blockStartX;
      blockV = 0;
      if (t >= 1) {
        phase = 'sliding';
        timer = 0;
      }
    } else if (phase === 'sliding') {
      const accel = TUNING.gravity * (Math.sin(angle) - TUNING.muKinetic * Math.cos(angle));
      blockV += accel * safeDt * 0.55;
      blockX -= blockV * safeDt;
      pulleyWheel.rotation.y -= blockV * safeDt * 18;
      if (blockX <= blockMinX) {
        blockX = blockMinX;
        blockV = 0;
        phase = 'holding';
        timer = 0;
      }
    } else if (phase === 'holding') {
      timer += safeDt;
      if (timer >= TUNING.holdDuration) {
        phase = 'resetting';
        timer = 0;
      }
    } else if (phase === 'resetting') {
      timer += safeDt;
      const t = Math.min(1, timer / TUNING.resetDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      angle = (slipAngle + 0.018) * (1 - eased);
      blockX = blockMinX + (blockStartX - blockMinX) * eased;
      if (t >= 1) {
        angle = 0;
        blockX = blockStartX;
        phase = 'tilting';
        timer = 0;
      }
    }

    hingePivot.rotation.z = angle;
    blockGroup.position.x = blockX;

    const jackH = Math.max(0.02, Math.sin(angle) * 0.57);
    liftJack.scale.y = jackH / 0.36;
    liftJack.position.y = 0.026 + jackH * 0.5;

    const bx = -0.33 + Math.cos(angle) * (blockX + 0.055) - Math.sin(angle) * 0.048;
    const by = 0.032 + Math.sin(angle) * (blockX + 0.055) + Math.cos(angle) * 0.048;
    const px = -0.33 + Math.cos(angle) * (planeLen + 0.048) - Math.sin(angle) * 0.056;
    const py = 0.032 + Math.sin(angle) * (planeLen + 0.048) + Math.cos(angle) * 0.056;
    const dropLen = 0.16 + (blockStartX - blockX) * 0.42;
    const panY = Math.max(0.05, py - dropLen);

    panGroup.position.set(px + 0.018, panY, 0);
    const posArr = cordGeo.attributes.position.array;
    posArr[0] = bx; posArr[1] = by; posArr[2] = 0;
    posArr[3] = px + 0.018; posArr[4] = py; posArr[5] = 0;
    posArr[6] = px + 0.018; posArr[7] = panY + 0.04; posArr[8] = 0;
    cordGeo.attributes.position.needsUpdate = true;

    const targetGlow = hovered ? 0.34 : 0.04;
    glowCurrent += (targetGlow - glowCurrent) * Math.min(1, safeDt * 10);
    copperBlockMat.emissiveIntensity = glowCurrent;
    brassMat.emissiveIntensity = glowCurrent * 0.7;
  }

  return { group: root, hitMesh, update, setHovered, sim };
}
