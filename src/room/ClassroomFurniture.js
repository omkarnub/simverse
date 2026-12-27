import * as THREE from 'three';
import { DESK_COLS, DESK_ROWS, ROOM } from '../config/room.js';
import { SIMS } from '../config/sims.js';
import { createContactShadowTexture } from '../core/Textures.js';

// Shared geometries & materials for lightweight procedural desk stationery (zero duplicate allocations)
const PENCIL_CASE_BODY_GEO = new THREE.BoxGeometry(0.185, 0.044, 0.068);
const PENCIL_CASE_ZIP_GEO = new THREE.BoxGeometry(0.175, 0.008, 0.012);
const PEN_GEO = new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 6);
const RULER_GEO = new THREE.BoxGeometry(0.16, 0.004, 0.026);
const TRAY_BOOK_GEO = new THREE.BoxGeometry(0.24, 0.028, 0.18);

const ZIP_MAT = new THREE.MeshStandardMaterial({ color: 0xc9a86a, metalness: 0.72, roughness: 0.32 });
const PEN_MAT = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.35 });
const RULER_MAT = new THREE.MeshStandardMaterial({ color: 0xd4a96a, roughness: 0.62 });
const PENCIL_CASE_MATS = [0x324a68, 0x7d3c3c, 0x3b614e, 0x56466b, 0x87683e, 0x2f3640].map(
  (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0.02 })
);
const TRAY_BOOK_MATS = [0x2e4a66, 0x7a3e38, 0x355c48, 0x5b4a6e].map(
  (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78 })
);

function createPencilCase(colorIdx = 0) {
  const g = new THREE.Group();

  const body = new THREE.Mesh(PENCIL_CASE_BODY_GEO, PENCIL_CASE_MATS[colorIdx % PENCIL_CASE_MATS.length]);
  body.position.y = 0.022;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const zip = new THREE.Mesh(PENCIL_CASE_ZIP_GEO, ZIP_MAT);
  zip.position.y = 0.046;
  g.add(zip);

  const pen = new THREE.Mesh(PEN_GEO, PEN_MAT);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.18;
  pen.position.set(0.01, 0.005, 0.055);
  g.add(pen);

  const ruler = new THREE.Mesh(RULER_GEO, RULER_MAT);
  ruler.rotation.y = -0.14;
  ruler.position.set(-0.02, 0.002, -0.056);
  g.add(ruler);

  return g;
}

/**
 * Full 4x4 = 16 GPU-instanced Japanese student desks & chairs + instanced contact shadows
 * (collapses ~110+ separate desk/chair/shadow draw calls down to ~6 GPU-instanced draw calls
 * so Lite & Standard run locked at 60 FPS on any low-end phone, laptop, or integrated GPU).
 * Clutter props are grouped into tier2Group (Standard+) and tier3Group (High) for live toggling.
 */
export async function buildClassroomFurniture(scene, loader, qualityConfig) {
  const group = new THREE.Group();
  group.name = 'ClassroomFurniture';

  const tier2Group = new THREE.Group();
  tier2Group.name = 'FurnitureClutterTier2';
  tier2Group.visible = qualityConfig.propTier >= 2;
  group.add(tier2Group);

  const tier3Group = new THREE.Group();
  tier3Group.name = 'FurnitureClutterTier3';
  tier3Group.visible = qualityConfig.propTier >= 3;
  group.add(tier3Group);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.92, 1.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.64,
  });

  // Keep ALL 9 experiment tables completely clear of student books/stationery so nothing merges with lab apparatus
  const liveHeroSet = new Set(
    SIMS.map((s) => `${s.deskRow},${s.deskCol}`)
  );

  let seed = 109;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const deskTransforms = [];
  const chairTransforms = [];
  const shadowTransforms = [];
  const openBookTransforms = [];
  const closedBookTransforms = [];
  const waterBottleTransforms = [];
  const backpackTransforms = [];

  for (let r = 0; r < DESK_ROWS.length; r++) {
    for (let c = 0; c < DESK_COLS.length; c++) {
      const dx = DESK_COLS[c];
      const dz = DESK_ROWS[r];
      const isLiveHero = liveHeroSet.has(`${r},${c}`);

      const jitterX = isLiveHero ? 0 : (rand() - 0.5) * 0.04;
      const jitterZ = isLiveHero ? 0 : (rand() - 0.5) * 0.04;
      const deskYaw = isLiveHero ? 0 : (rand() - 0.5) * 0.035;
      const chairYaw = (rand() - 0.5) * 0.14;
      const chairOffsetZ = 0.44 + (rand() - 0.5) * 0.07;

      const x = dx + jitterX;
      const z = dz + jitterZ;

      shadowTransforms.push({ position: [x, 0.003, z + 0.16] });
      deskTransforms.push({
        position: [x, 0, z],
        rotation: [0, Math.PI + deskYaw, 0],
      });
      chairTransforms.push({
        position: [x + (rand() - 0.5) * 0.03, 0, z + chairOffsetZ],
        rotation: [0, Math.PI + chairYaw, 0],
      });

      const desktopY = ROOM.deskHeight + 0.005;
      if (!isLiveHero) {
        const roll = rand();
        if (roll < 0.48) {
          openBookTransforms.push({
            position: [x - 0.07, desktopY, z + 0.02],
            rotation: [0, (rand() - 0.5) * 0.28, 0],
          });
          const pc = createPencilCase(r * 4 + c);
          pc.position.set(x + 0.16, desktopY, z - 0.06);
          pc.rotation.y = (rand() - 0.5) * 0.45;
          tier2Group.add(pc);
        } else if (roll < 0.78) {
          closedBookTransforms.push({
            position: [x + 0.06, desktopY, z - 0.02],
            rotation: [0, (rand() - 0.5) * 0.4, 0],
          });
          if (rand() > 0.45) {
            waterBottleTransforms.push({
              position: [x - 0.21, desktopY, z - 0.11],
              rotation: [0, rand() * Math.PI, 0],
            });
          }
        } else {
          const pc = createPencilCase(r + c);
          pc.position.set(x - 0.08, desktopY, z - 0.05);
          pc.rotation.y = 0.22;
          tier3Group.add(pc);
        }
      }

      // Backpacks beside selected desks (Standard+)
      if ((r === 1 && c === 3) || (r === 2 && c === 1) || (r === 0 && c === 2)) {
        const hangSide = c < 2 ? 1 : -1;
        backpackTransforms.push({
          position: [x + hangSide * 0.38, 0.0, z + 0.08],
          rotation: [0, hangSide > 0 ? Math.PI / 2 + 0.18 : -Math.PI / 2 - 0.18, 0],
        });
      }

      // Textbooks tucked inside under-desk cubby trays (Standard+)
      if ((r + c) % 2 === 0) {
        const trayBook = new THREE.Mesh(TRAY_BOOK_GEO, TRAY_BOOK_MATS[(r + c) % TRAY_BOOK_MATS.length]);
        trayBook.position.set(x + (rand() - 0.5) * 0.08, 0.595, z + 0.04);
        trayBook.rotation.y = (rand() - 0.5) * 0.18;
        tier2Group.add(trayBook);
      }
    }
  }

  // 1 single InstancedMesh for all 16 contact shadows (1 draw call!)
  const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowTransforms.length);
  const dummy = new THREE.Object3D();
  shadowTransforms.forEach((t, i) => {
    dummy.position.set(...t.position);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    shadowInst.setMatrixAt(i, dummy.matrix);
  });
  shadowInst.instanceMatrix.needsUpdate = true;
  group.add(shadowInst);

  let baseDeskGroup = null;
  let baseChairGroup = null;
  let highDeskGroup = null;
  let highChairGroup = null;
  let highSwapChecked = false;

  // GPU-instanced GLB batches (desks, chairs, open books, closed books, backpacks, water bottles)
  const tasks = [
    loader
      .createInstancedGroup('school-desk.glb', deskTransforms, {
        height: ROOM.deskHeight,
        castShadow: true,
        receiveShadow: true,
      })
      .then((g) => {
        baseDeskGroup = g;
        group.add(g);
      })
      .catch(() => {}),
    loader
      .createInstancedGroup('student-chair.glb', chairTransforms, {
        height: 0.78,
        castShadow: true,
        receiveShadow: true,
      })
      .then((g) => {
        baseChairGroup = g;
        group.add(g);
      })
      .catch(() => {}),
  ];

  let tier2Loaded = false;
  let tier3Loaded = false;

  async function ensureTier2Loaded() {
    if (tier2Loaded) return;
    tier2Loaded = true;
    const t2 = [];
    if (openBookTransforms.length) {
      t2.push(
        loader
          .createInstancedGroup('open_book.glb', openBookTransforms, {
            width: 0.29,
            castShadow: true,
            receiveShadow: true,
          })
          .then((g) => tier2Group.add(g))
          .catch(() => {})
      );
    }
    if (closedBookTransforms.length) {
      t2.push(
        loader
          .createInstancedGroup('book.glb', closedBookTransforms, {
            width: 0.22,
            castShadow: true,
            receiveShadow: true,
          })
          .then((g) => tier2Group.add(g))
          .catch(() => {})
      );
    }
    if (backpackTransforms.length) {
      t2.push(
        loader
          .createInstancedGroup('backpack.glb', backpackTransforms, {
            height: 0.42,
            castShadow: true,
            receiveShadow: true,
          })
          .then((g) => tier2Group.add(g))
          .catch(() => {})
      );
    }
    await Promise.all(t2);
  }

  async function ensureTier3Loaded() {
    if (tier3Loaded) return;
    tier3Loaded = true;
    if (waterBottleTransforms.length) {
      await loader
        .createInstancedGroup('water-bottle.glb', waterBottleTransforms, {
          height: 0.19,
          castShadow: true,
          receiveShadow: true,
        })
        .then((g) => tier3Group.add(g))
        .catch(() => {});
    }
  }

  if (qualityConfig.propTier >= 2) tasks.push(ensureTier2Loaded());
  if (qualityConfig.propTier >= 3) tasks.push(ensureTier3Loaded());

  await Promise.all(tasks);
  scene.add(group);

  async function syncHighModels(isHigh) {
    if (!isHigh) {
      if (baseDeskGroup) baseDeskGroup.visible = true;
      if (baseChairGroup) baseChairGroup.visible = true;
      if (highDeskGroup) highDeskGroup.visible = false;
      if (highChairGroup) highChairGroup.visible = false;
      return;
    }

    if (!highSwapChecked) {
      highSwapChecked = true;
      const [hasDesk, hasChair] = await Promise.all([
        loader.hasHighModel('school-desk.glb'),
        loader.hasHighModel('student-chair.glb'),
      ]);
      const swaps = [];
      if (hasDesk) {
        swaps.push(
          loader
            .createInstancedGroup('school-desk.glb', deskTransforms, {
              height: ROOM.deskHeight,
              castShadow: true,
              receiveShadow: true,
              useHighFallback: true,
            })
            .then((g) => {
              highDeskGroup = g;
              group.add(g);
            })
            .catch(() => {})
        );
      }
      if (hasChair) {
        swaps.push(
          loader
            .createInstancedGroup('student-chair.glb', chairTransforms, {
              height: 0.78,
              castShadow: true,
              receiveShadow: true,
              useHighFallback: true,
            })
            .then((g) => {
              highChairGroup = g;
              group.add(g);
            })
            .catch(() => {})
        );
      }
      if (swaps.length) await Promise.all(swaps);
    }

    if (highDeskGroup) {
      highDeskGroup.visible = true;
      if (baseDeskGroup) baseDeskGroup.visible = false;
    }
    if (highChairGroup) {
      highChairGroup.visible = true;
      if (baseChairGroup) baseChairGroup.visible = false;
    }
  }

  return {
    group,
    applyQuality(q) {
      tier2Group.visible = q.propTier >= 2;
      tier3Group.visible = q.propTier >= 3;
      if (q.propTier >= 2) ensureTier2Loaded();
      if (q.propTier >= 3) ensureTier3Loaded();
    },
    syncHighModels,
  };
}
