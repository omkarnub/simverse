import * as THREE from 'three';
import { createRulerTexture } from '../textures.js';

/**
 * STATION 02 — Coefficient of Restitution Drop Rig
 * Rests directly on the continuous sunlit window-side oak lab counter (y = 0.84).
 * Zero dark sprite boxes — pure tactile physical mechanics hardware.
 */

export const TUNING = {
  dropHeight: 0.78,
  restitution: 0.72,
  gravity: 4.8,
  ballRadius: 0.031,
  squashMs: 0.068,
};

export function createRestitutionModel(sim) {
  const root = new THREE.Group();
  const [sx, sy, sz] = sim.stationPosition;
  root.position.set(sx, sy, sz);
  // Face the drop rig cleanly inward toward the classroom (+X)
  root.rotation.y = Math.PI * 0.5;

  const { ballRadius } = TUNING;
  const rulerTex = createRulerTexture();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xbac4cf, roughness: 0.24, metalness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.5, metalness: 0.74 });

  // Cast-iron circular base + hardened rebound anvil
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.185, 0.026, 28), ironMat);
  basePlate.position.y = 0.013;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  root.add(basePlate);

  const anvilPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.105, 0.008, 24),
    new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.32, metalness: 0.82 })
  );
  anvilPad.position.y = 0.028;
  root.add(anvilPad);

  // Vertical stainless-steel support rod + electromagnetic release clamp
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.92, 14), steelMat);
  rod.position.set(-0.12, 0.47, -0.02);
  rod.castShadow = true;
  root.add(rod);

  const clampArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.032), ironMat);
  clampArm.position.set(-0.055, 0.87, -0.02);
  clampArm.castShadow = true;
  root.add(clampArm);

  const releaseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.034, 16), steelMat);
  releaseCollar.position.set(0.0, 0.85, 0);
  root.add(releaseCollar);

  // Vertical 1.0m cm steel ruler
  const rulerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.86, 0.008),
    new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.34, metalness: 0.48 })
  );
  rulerMesh.position.set(-0.06, 0.46, -0.08);
  rulerMesh.castShadow = true;
  root.add(rulerMesh);

  // Glossy orange-red collision sphere
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xff5a2c,
    roughness: 0.18,
    metalness: 0.14,
    emissive: 0xff4518,
    emissiveIntensity: 0.06,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 24, 24), ballMat);
  ball.castShadow = true;
  root.add(ball);

  // Expanding impact ripple ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: sim.accentHex,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const impactRing = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.044, 28), ringMat);
  impactRing.rotation.x = -Math.PI / 2;
  impactRing.position.set(0, 0.034, 0);
  root.add(impactRing);

  // 3 Peak-height glowing markers along ruler
  const peakMarkers = [];
  const peakMat = new THREE.MeshStandardMaterial({
    color: sim.accentHex,
    emissive: sim.accentHex,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  for (let i = 0; i < 3; i++) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.014), peakMat.clone());
    const h = TUNING.dropHeight * Math.pow(TUNING.restitution, 2 * (i + 1));
    marker.position.set(-0.01, 0.032 + ballRadius + h, -0.07);
    marker.visible = false;
    root.add(marker);
    peakMarkers.push(marker);
  }

  // Invisible raycast hit box
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.98, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.48, 0);
  hitMesh.userData.simId = sim.id;
  root.add(hitMesh);

  const floorY = 0.032 + ballRadius;
  let y = TUNING.dropHeight;
  let vy = 0;
  let bounceCount = 0;
  let squashTimer = 0;
  let ringProgress = 1;
  let state = 'dropping';
  let stateTimer = 0;
  let hovered = false;
  let glowCurrent = 0.06;

  function setHovered(v) {
    hovered = v;
  }

  function update(dt) {
    const safeDt = Math.min(dt, 0.045);

    if (state === 'dropping') {
      if (squashTimer > 0) {
        squashTimer = Math.max(0, squashTimer - safeDt);
        const s = Math.sin((squashTimer / TUNING.squashMs) * Math.PI);
        ball.scale.set(1 + s * 0.18, 1 - s * 0.26, 1 + s * 0.18);
      } else {
        ball.scale.set(1, 1, 1);
        vy -= TUNING.gravity * safeDt;
        y += vy * safeDt;
        if (y <= 0) {
          y = 0;
          bounceCount++;
          vy = Math.abs(vy) * TUNING.restitution;
          squashTimer = TUNING.squashMs;
          ringProgress = 0;
          if (bounceCount <= peakMarkers.length) {
            peakMarkers[bounceCount - 1].visible = true;
          }
          if (vy < 0.35 || bounceCount >= 5) {
            state = 'pause';
            stateTimer = 0;
            vy = 0;
          }
        }
      }
    } else if (state === 'pause') {
      ball.scale.set(1, 1, 1);
      stateTimer += safeDt;
      if (stateTimer > 0.95) {
        state = 'lifting';
        stateTimer = 0;
      }
    } else if (state === 'lifting') {
      stateTimer += safeDt;
      const t = Math.min(1, stateTimer / 0.72);
      const eased = 1 - Math.pow(1 - t, 3);
      y = eased * TUNING.dropHeight;
      if (t >= 1) {
        y = TUNING.dropHeight;
        vy = 0;
        bounceCount = 0;
        peakMarkers.forEach((m) => (m.visible = false));
        state = 'dropping';
      }
    }

    ball.position.set(0, floorY + y, 0);

    if (ringProgress < 1) {
      ringProgress = Math.min(1, ringProgress + safeDt * 2.4);
      const sc = 1 + ringProgress * 2.6;
      impactRing.scale.set(sc, sc, 1);
      ringMat.opacity = (1 - ringProgress) * 0.85;
    } else {
      ringMat.opacity = 0;
    }

    const targetGlow = hovered ? 0.34 : 0.06;
    glowCurrent += (targetGlow - glowCurrent) * Math.min(1, safeDt * 10);
    ballMat.emissiveIntensity = glowCurrent;
  }

  return { group: root, hitMesh, update, setHovered, sim };
}
