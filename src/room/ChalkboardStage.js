import * as THREE from 'three';
import { mergeStaticMeshes } from '../core/MeshMerge.js';
import { ROOM } from '../config/room.js';
import { ChalkboardWriter } from './ChalkboardWriter.js';
import { TeacherRegister } from './TeacherRegister.js';
import {
  createNoticeBoardTexture,
  createContributorsBoardTexture,
  createCalligraphyTexture,
  createWoodPanelTexture,
  createContactShadowTexture,
  createBackBoardTexture,
} from '../core/Textures.js';

/**
 * Helper to build a low Japanese wooden classroom cubby / bookcase
 * filled with colorful textbooks, binders, and storage boxes.
 */
function createClassroomCubby(w, h, d, shelves = 3, cols = 3) {
  const g = new THREE.Group();
  const woodTex = createWoodPanelTexture('#9e6c41', '#875832');
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.52, metalness: 0.02 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x6e4829, roughness: 0.72 });

  const t = 0.032;
  // Back panel
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), backMat);
  back.position.set(0, h / 2, -d / 2 + 0.01);
  back.castShadow = true;
  back.receiveShadow = true;
  g.add(back);

  // Outer sides, top, bottom
  const sideGeo = new THREE.BoxGeometry(t, h, d);
  [-w / 2 + t / 2, w / 2 - t / 2].forEach((sx) => {
    const s = new THREE.Mesh(sideGeo, woodMat);
    s.position.set(sx, h / 2, 0);
    s.castShadow = true;
    s.receiveShadow = true;
    g.add(s);
  });

  // Horizontal shelves (bottom + intermediate + top)
  const shelfGeo = new THREE.BoxGeometry(w - t * 2, t, d);
  for (let i = 0; i <= shelves; i++) {
    const sy = i === 0 ? 0.05 : i === shelves ? h - t / 2 : 0.05 + ((h - 0.06) / shelves) * i;
    const sh = new THREE.Mesh(shelfGeo, woodMat);
    sh.position.set(0, sy, 0);
    sh.castShadow = true;
    sh.receiveShadow = true;
    g.add(sh);
  }

  // Vertical dividers
  const divGeo = new THREE.BoxGeometry(0.024, h - 0.08, d - 0.02);
  for (let c = 1; c < cols; c++) {
    const dx = -w / 2 + (w / cols) * c;
    const div = new THREE.Mesh(divGeo, woodMat);
    div.position.set(dx, h / 2, 0);
    div.castShadow = true;
    g.add(div);
  }

  // Populate cubbies with varied colorful Japanese textbooks & folders
  const bookPalette = [0x4b5c6b, 0x7c504a, 0x4f6356, 0x9a825c, 0x5f5a68, 0xc7bfb0, 0x3b444d, 0x79614d, 0xb2a898];
  let seed = Math.round(w * 100 + h * 37);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cellW = (w - t * 2) / cols;
  const cellH = (h - 0.06) / shelves;

  // Merge cubby wood panels into 1 draw call before adding instanced books
  mergeStaticMeshes(g);

  // Render all textbooks in this cubby via a SINGLE InstancedMesh (1 draw call vs ~80)
  const bookTransforms = [];
  const bookColors = [];
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  for (let r = 0; r < shelves; r++) {
    const shelfTopY = 0.05 + r * cellH + t / 2;
    for (let c = 0; c < cols; c++) {
      if (rand() < 0.15) continue; // leave occasional airy gap
      const startX = -w / 2 + t + c * cellW + 0.03;
      let cursorX = startX;
      const limitX = startX + cellW - 0.07;

      while (cursorX < limitX - 0.035) {
        const bw = 0.022 + rand() * 0.024;
        const bh = cellH * (0.58 + rand() * 0.28);
        const bd = d * (0.64 + rand() * 0.22);
        const hex = bookPalette[Math.floor(rand() * bookPalette.length)];
        dummy.position.set(cursorX + bw / 2, shelfTopY + bh / 2, (rand() - 0.5) * 0.03);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(bw, bh, bd);
        dummy.updateMatrix();
        bookTransforms.push(dummy.matrix.clone());
        bookColors.push(tmpCol.setHex(hex).clone());
        cursorX += bw + 0.004;
      }
    }
  }

  if (bookTransforms.length > 0) {
    const bookGeo = new THREE.BoxGeometry(1, 1, 1);
    const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.84 });
    const bookInst = new THREE.InstancedMesh(bookGeo, bookMat, bookTransforms.length);
    bookInst.castShadow = true;
    bookInst.receiveShadow = true;
    for (let i = 0; i < bookTransforms.length; i++) {
      bookInst.setMatrixAt(i, bookTransforms[i]);
      bookInst.setColorAt(i, bookColors[i]);
    }
    bookInst.instanceMatrix.needsUpdate = true;
    if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
    g.add(bookInst);
  }

  return g;
}

/**
 * Authentic Japanese light-wood teacher's podium (lectern) replacing the Victorian desk.
 */
function createWornPodiumTopTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');

  // Deep aged walnut base
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#5e3a1f');
  grad.addColorStop(0.5, '#53331b');
  grad.addColorStop(1, '#472a15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Organic wood grain streaks
  for (let y = 0; y < 320; y += 2) {
    const shade = Math.sin(y * 0.17) * 8 + Math.cos(y * 0.05) * 6;
    ctx.fillStyle = shade > 0 ? `rgba(116, 76, 42, ${(shade / 120).toFixed(3)})` : `rgba(28, 14, 6, ${(-shade / 110).toFixed(3)})`;
    ctx.fillRect(0, y, 512, 2);
  }

  // Worn lighter elbow-rest patina patches along front edge
  const wearL = ctx.createRadialGradient(145, 225, 12, 145, 225, 95);
  wearL.addColorStop(0, 'rgba(138, 96, 58, 0.24)');
  wearL.addColorStop(1, 'rgba(138, 96, 58, 0)');
  ctx.fillStyle = wearL;
  ctx.fillRect(40, 120, 220, 190);

  const wearR = ctx.createRadialGradient(370, 215, 12, 370, 215, 88);
  wearR.addColorStop(0, 'rgba(132, 92, 54, 0.20)');
  wearR.addColorStop(1, 'rgba(132, 92, 54, 0)');
  ctx.fillStyle = wearR;
  ctx.fillRect(270, 120, 210, 190);

  // Subtle chalk dust smudge near chalk box & fine surface scratches
  const chalkDust = ctx.createRadialGradient(405, 130, 6, 405, 130, 58);
  chalkDust.addColorStop(0, 'rgba(232, 230, 220, 0.14)');
  chalkDust.addColorStop(1, 'rgba(232, 230, 220, 0)');
  ctx.fillStyle = chalkDust;
  ctx.fillRect(340, 65, 130, 130);

  ctx.strokeStyle = 'rgba(165, 122, 82, 0.22)';
  ctx.lineWidth = 1;
  [
    [82, 188, 144, 172],
    [290, 244, 342, 250],
    [195, 112, 232, 124],
    [358, 165, 396, 152],
  ].forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });

  // Darkened edge vignette (aged varnish)
  ctx.strokeStyle = 'rgba(24, 12, 5, 0.42)';
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, 512, 320);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTeacherPodium() {
  const g = new THREE.Group();
  const woodTex = createWoodPanelTexture('#7b5130', '#633e23');
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.60, metalness: 0.03 });
  const topMat = new THREE.MeshStandardMaterial({ map: createWornPodiumTopTexture(), roughness: 0.56, metalness: 0.03 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4e311b, roughness: 0.64, metalness: 0.04 });
  const lipBevelMat = new THREE.MeshStandardMaterial({ color: 0x966841, roughness: 0.50, metalness: 0.03 });
  const kickMat = new THREE.MeshStandardMaterial({ color: 0x2b1b10, roughness: 0.78 });

  const w = 0.96;
  const h = 0.96;
  const d = 0.54;

  // Front modesty panel + recessed architectural frame molding (breaks up flat box look)
  const front = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.08, 0.035), woodMat);
  front.position.set(0, h / 2, d / 2 - 0.04);
  front.castShadow = true;
  front.receiveShadow = true;
  g.add(front);

  const panelInset = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, h - 0.24, 0.016), trimMat);
  panelInset.position.set(0, h / 2 + 0.01, d / 2 - 0.02);
  panelInset.receiveShadow = true;
  g.add(panelInset);

  // Molding stiles & rails around front panel
  [
    [w - 0.12, 0.032, 0.022, 0, h - 0.11, d / 2 - 0.016],
    [w - 0.12, 0.032, 0.022, 0, 0.13, d / 2 - 0.016],
    [0.032, h - 0.22, 0.022, -(w - 0.15) / 2, h / 2 + 0.01, d / 2 - 0.016],
    [0.032, h - 0.22, 0.022, (w - 0.15) / 2, h / 2 + 0.01, d / 2 - 0.016],
  ].forEach(([mw, mh, md, mx, my, mz]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, md), woodMat);
    m.position.set(mx, my, mz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  });

  // Left & right side panels
  [-w / 2 + 0.02, w / 2 - 0.02].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.035, h - 0.04, d - 0.06), woodMat);
    side.position.set(sx, (h - 0.04) / 2 + 0.02, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    g.add(side);
  });

  // Inner shelf for teacher's notes/chalk
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.028, d - 0.12), trimMat);
  shelf.position.set(0, 0.62, -0.02);
  shelf.receiveShadow = true;
  g.add(shelf);

  // Scuffed dark base plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.065, d - 0.04), kickMat);
  base.position.set(0, 0.032, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Worn aged-walnut overhanging desktop
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.038, d + 0.06), topMat);
  top.position.set(0, h, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Raised front lip rail + lighter beveled wood edge strip on podium top
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.042, 0.022), trimMat);
  lip.position.set(0, h + 0.035, d / 2 + 0.01);
  lip.castShadow = true;
  g.add(lip);
  const topBevelEdge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.085, 0.014, 0.018), lipBevelMat);
  topBevelEdge.position.set(0, h + 0.016, d / 2 + 0.032);
  topBevelEdge.receiveShadow = true;
  g.add(topBevelEdge);

  const surfaceY = h + 0.019;

  // === LIVED-IN TEACHER ITEMS ON PODIUM (leaving center clear for TeacherRegister) ===

  // 1. Aged wooden chalk box on far right edge (well clear of open register)
  const chalkBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.04, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x7b5230, roughness: 0.72 })
  );
  chalkBox.position.set(0.41, surfaceY + 0.02, -0.05);
  chalkBox.rotation.y = -0.14;
  chalkBox.castShadow = true;
  chalkBox.receiveShadow = true;
  g.add(chalkBox);

  // 2. Red grading pen resting cleanly on far left edge (no overlapping paper stack)
  const redPen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.004, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: 0xa62c2b, roughness: 0.35, metalness: 0.1 })
  );
  redPen.rotation.z = Math.PI / 2;
  redPen.rotation.y = 1.28;
  redPen.position.set(-0.41, surfaceY + 0.005, 0.08);
  redPen.castShadow = true;
  g.add(redPen);

  // 3. Matte ceramic Japanese teacher's tea cup (yunomi) on dark wooden coaster (far back-left)
  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.006, 16),
    trimMat
  );
  coaster.position.set(-0.43, surfaceY + 0.003, -0.15);
  coaster.receiveShadow = true;
  g.add(coaster);

  const cupMat = new THREE.MeshStandardMaterial({ color: 0x3b4942, roughness: 0.52, metalness: 0.06 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.082, 18), cupMat);
  cup.position.set(-0.43, surfaceY + 0.047, -0.15);
  cup.castShadow = true;
  cup.receiveShadow = true;
  g.add(cup);

  const tea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.004, 16),
    new THREE.MeshStandardMaterial({ color: 0x3d3b1e, roughness: 0.18 })
  );
  tea.position.set(-0.43, surfaceY + 0.078, -0.15);
  g.add(tea);

  // 4. Wooden 30cm ruler resting along front-right edge
  const ruler = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.005, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x9b7244, roughness: 0.62 })
  );
  ruler.position.set(0.36, surfaceY + 0.003, 0.21);
  ruler.rotation.y = -0.08;
  ruler.castShadow = true;
  g.add(ruler);

  // 5. Felt chalkboard duster + 2 loose chalk sticks near far right edge
  const duster = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.032, 0.044),
    new THREE.MeshStandardMaterial({ color: 0x343a46, roughness: 0.9 })
  );
  duster.position.set(0.41, surfaceY + 0.016, 0.08);
  duster.rotation.y = 0.22;
  duster.castShadow = true;
  g.add(duster);

  [
    [0.33, 0.14, 0xf2f1e8, 0.35],
    [0.35, 0.17, 0xf4db88, -0.22],
  ].forEach(([cx, cz, hex, ry]) => {
    const ch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.068, 8),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92 })
    );
    ch.rotation.z = Math.PI / 2;
    ch.rotation.y = ry;
    ch.position.set(cx, surfaceY + 0.006, cz);
    g.add(ch);
  });

  return g;
}

/**
 * Classic Japanese classroom front stage, wide green chalkboard, flanking pinned notice boards,
 * centered PA speaker, framed calligraphy, clock, light-wood podium, cubby shelves, and room fixtures.
 */
export async function buildChalkboardStage(scene, loader, qualityConfig) {
  const group = new THREE.Group();
  group.name = 'ChalkboardStage';

  const { halfW, halfL, stageH, height } = ROOM;
  const frontZ = -halfL + 0.045;
  const shadowTex = createContactShadowTexture();

  const addContactShadow = (w, d, x, y, z) => {
    const sm = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 })
    );
    sm.rotation.x = -Math.PI / 2;
    sm.position.set(x, y + 0.004, z);
    group.add(sm);
  };

  // 1. Wide Deep-Green Chalkboard (4.0m x 1.24m)
  const boardW = 4.0;
  const boardH = 1.24;
  const boardY = 1.72;

  const chalkboardWriter = new ChalkboardWriter();
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(boardW, boardH),
    chalkboardWriter.material
  );
  boardMesh.position.set(0, boardY, frontZ + 0.018);
  boardMesh.receiveShadow = true;
  group.add(boardMesh);
  group.userData.chalkboardWriter = chalkboardWriter;

  // Dark oak chalkboard frame
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x4b311c, roughness: 0.48 });
  const addFrame = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };
  addFrame(boardW + 0.12, 0.055, 0.05, 0, boardY + boardH / 2 + 0.02, frontZ + 0.02);
  addFrame(boardW + 0.12, 0.06, 0.055, 0, boardY - boardH / 2 - 0.02, frontZ + 0.02);
  addFrame(0.055, boardH + 0.08, 0.05, -boardW / 2 - 0.025, boardY, frontZ + 0.02);
  addFrame(0.055, boardH + 0.08, 0.05, boardW / 2 + 0.025, boardY, frontZ + 0.02);

  // Aluminum chalk tray + chalk pieces + felt eraser
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, metalness: 0.65, roughness: 0.32 });
  const tray = new THREE.Mesh(new THREE.BoxGeometry(boardW, 0.024, 0.10), trayMat);
  tray.position.set(0, boardY - boardH / 2 - 0.04, frontZ + 0.065);
  tray.castShadow = true;
  group.add(tray);

  const eraser = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.042, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.85 })
  );
  eraser.position.set(0.75, boardY - boardH / 2 - 0.01, frontZ + 0.075);
  group.add(eraser);

  [0xf5f5f0, 0xffe08a, 0x9ae6c0, 0xf5f5f0].forEach((cHex, i) => {
    const chalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.075, 8),
      new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.9 })
    );
    chalk.rotation.z = Math.PI / 2;
    chalk.position.set(-0.5 + i * 0.12, boardY - boardH / 2 - 0.02, frontZ + 0.075);
    group.add(chalk);
  });

  // Soft reusable wall-contact shadow backing planes for upper-wall framed props
  const makeWallShadowTex = (isRound = false) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    if (isRound) {
      const rg = ctx.createRadialGradient(64, 64, 34, 64, 64, 62);
      rg.addColorStop(0.0, 'rgba(18, 14, 12, 0.44)');
      rg.addColorStop(0.68, 'rgba(18, 14, 12, 0.26)');
      rg.addColorStop(1.0, 'rgba(18, 14, 12, 0.0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 128, 128);
    } else {
      // Feathered rectangular drop shadow via layered soft strokes
      ctx.fillStyle = 'rgba(18, 14, 12, 0.38)';
      ctx.fillRect(14, 14, 100, 100);
      for (let i = 1; i <= 12; i++) {
        const alpha = (1 - i / 13) * 0.045;
        ctx.strokeStyle = `rgba(18, 14, 12, ${alpha.toFixed(3)})`;
        ctx.lineWidth = i * 2;
        ctx.strokeRect(14, 14, 100, 100);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const rectWallShadowMat = new THREE.MeshBasicMaterial({
    map: makeWallShadowTex(false),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roundWallShadowMat = new THREE.MeshBasicMaterial({
    map: makeWallShadowTex(true),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const addWallContactShadow = (w, h, x, y, dx = 0.02, dy = -0.024, isRound = false) => {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      isRound ? roundWallShadowMat : rectWallShadowMat
    );
    sh.position.set(x + dx, y + dy, frontZ + 0.004);
    sh.renderOrder = 1;
    sh.userData.noMerge = true;
    group.add(sh);
  };

  // 2. Flanking Pinned-Paper Notice Boards (left: lab memos, right: messy lived-in Contributors corkboard + real 3D pushpins)
  const buildNoticeBoard = (x, variant) => {
    const nw = 1.18;
    const nh = 1.18;
    const isContrib = variant === 'right';
    const contribData = isContrib ? createContributorsBoardTexture() : null;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(nw, nh),
      new THREE.MeshStandardMaterial({
        map: isContrib ? contribData.map : createNoticeBoardTexture(variant),
        bumpMap: isContrib ? contribData.bumpMap : null,
        bumpScale: isContrib ? 0.014 : 0,
        roughness: isContrib ? 0.91 : 0.86,
        envMapIntensity: isContrib ? 0.25 : 0.6,
      })
    );
    panel.position.set(x, boardY, frontZ + 0.016);
    panel.receiveShadow = true;
    panel.name = isContrib ? 'ContributorsNoticeBoard' : 'LeftNoticeBoard';
    if (isContrib) {
      panel.userData = { interaction: 'contributors-board' };
      group.userData.contributorsBoardMesh = panel;

      // Mount real 3D glossy thumbtacks at exact matching poster coordinates
      const pinHeadGeo = new THREE.CylinderGeometry(0.0085, 0.0072, 0.007, 12);
      pinHeadGeo.rotateX(Math.PI / 2);
      const pinShaftGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.010, 6);
      pinShaftGeo.rotateX(Math.PI / 2);
      const shaftMat = new THREE.MeshStandardMaterial({ color: 0xb0b6bd, metalness: 0.85, roughness: 0.28 });

      const pinHeadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.14 });
      const headInst = new THREE.InstancedMesh(pinHeadGeo, pinHeadMat, contribData.pins.length);
      const shaftInst = new THREE.InstancedMesh(pinShaftGeo, shaftMat, contribData.pins.length);
      headInst.castShadow = true;
      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();

      contribData.pins.forEach((p, idx) => {
        const px = x + (p.u - 0.5) * nw;
        const py = boardY + (p.v - 0.5) * nh;
        dummy.position.set(px, py, frontZ + 0.025);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        headInst.setMatrixAt(idx, dummy.matrix);
        tmpColor.setHex(p.color);
        headInst.setColorAt(idx, tmpColor);

        dummy.position.set(px, py, frontZ + 0.019);
        dummy.updateMatrix();
        shaftInst.setMatrixAt(idx, dummy.matrix);
      });
      headInst.instanceMatrix.needsUpdate = true;
      if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
      shaftInst.instanceMatrix.needsUpdate = true;
      group.add(shaftInst);
      group.add(headInst);
    }
    group.add(panel);

    addWallContactShadow(nw + 0.18, nh + 0.18, x, boardY, 0.022, -0.026, false);
    addFrame(nw + 0.08, 0.04, 0.036, x, boardY + nh / 2 + 0.015, frontZ + 0.015);
    addFrame(nw + 0.08, 0.04, 0.036, x, boardY - nh / 2 - 0.015, frontZ + 0.015);
    addFrame(0.04, nh + 0.06, 0.036, x - nw / 2 - 0.018, boardY, frontZ + 0.015);
    addFrame(0.04, nh + 0.06, 0.036, x + nw / 2 + 0.018, boardY, frontZ + 0.015);
  };
  buildNoticeBoard(-2.74, 'left');
  buildNoticeBoard(2.74, 'right');

  // 3. Above Chalkboard: Centered Classic PA Wall Speaker (woven acoustic grille) + Framed Calligraphy + Wall Clock
  const spkCanvas = document.createElement('canvas');
  spkCanvas.width = 256;
  spkCanvas.height = 160;
  const spkCtx = spkCanvas.getContext('2d');
  spkCtx.fillStyle = '#252320';
  spkCtx.fillRect(0, 0, 256, 160);
  // Subtle dark woven speaker cloth crosshatch
  spkCtx.strokeStyle = 'rgba(215, 205, 190, 0.11)';
  spkCtx.lineWidth = 1;
  for (let x = 0; x < 256; x += 4) {
    spkCtx.beginPath();
    spkCtx.moveTo(x, 0);
    spkCtx.lineTo(x, 160);
    spkCtx.stroke();
  }
  for (let y = 0; y < 160; y += 4) {
    spkCtx.beginPath();
    spkCtx.moveTo(0, y);
    spkCtx.lineTo(256, y);
    spkCtx.stroke();
  }
  // Faint circular acoustic driver silhouette behind cloth
  const coneGrad = spkCtx.createRadialGradient(128, 80, 12, 128, 80, 62);
  coneGrad.addColorStop(0, 'rgba(8, 7, 6, 0.55)');
  coneGrad.addColorStop(0.75, 'rgba(12, 11, 10, 0.25)');
  coneGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  spkCtx.fillStyle = coneGrad;
  spkCtx.fillRect(0, 0, 256, 160);
  // Recessed inner border shadow
  spkCtx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  spkCtx.lineWidth = 8;
  spkCtx.strokeRect(4, 4, 248, 152);
  const spkGrilleTex = new THREE.CanvasTexture(spkCanvas);
  spkGrilleTex.colorSpace = THREE.SRGBColorSpace;
  spkGrilleTex.anisotropy = 4;

  addWallContactShadow(0.54, 0.42, 0, 2.66, 0.028, -0.032, false);
  const speakerBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.30, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x6f553d, roughness: 0.60 })
  );
  speakerBox.position.set(0, 2.66, frontZ + 0.07);
  speakerBox.castShadow = true;
  group.add(speakerBox);

  const speakerGrille = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.23),
    new THREE.MeshStandardMaterial({ map: spkGrilleTex, roughness: 0.92, metalness: 0.02 })
  );
  speakerGrille.position.set(0, 2.66, frontZ + 0.142);
  group.add(speakerGrille);

  // Framed English Engineering Mechanics Plaque above chalkboard
  addWallContactShadow(0.94, 0.54, -1.35, 2.66, 0.018, -0.022, false);
  const calligTex = createCalligraphyTexture('MECHANICS', 'STATICS · KINEMATICS · KINETICS');
  const calligPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.36),
    new THREE.MeshStandardMaterial({ map: calligTex, roughness: 0.78 })
  );
  calligPanel.position.set(-1.35, 2.66, frontZ + 0.022);
  group.add(calligPanel);
  addFrame(0.82, 0.42, 0.032, -1.35, 2.66, frontZ + 0.004);

  // 3b. Subconscious Realism Details: Thin metal conduit pipes to PA speaker & clock + ribbed wall radiator
  const conduitMat = new THREE.MeshStandardMaterial({ color: 0x8d939c, metalness: 0.55, roughness: 0.42 });
  // Vertical conduit from ceiling down to PA speaker + horizontal branch to wall clock
  const spkPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.36, 8), conduitMat);
  spkPipe.position.set(0, 2.97, frontZ + 0.025);
  group.add(spkPipe);
  const clockBranchH = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.56, 8), conduitMat);
  clockBranchH.rotation.z = Math.PI / 2;
  clockBranchH.position.set(0.78, 2.94, frontZ + 0.025);
  group.add(clockBranchH);
  const clockDropV = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.28, 8), conduitMat);
  clockDropV.position.set(1.55, 2.80, frontZ + 0.025);
  group.add(clockDropV);

  // Clean oak wainscoting below chalkboard (no floating radiator grid)

  // 6b. Back Wall Classroom Architecture (Student Lockers, Back Bulletin Board, Cleaning Closet + Broom)
  const backZ = halfL - 0.045;
  const backLockers = createClassroomCubby(4.2, 0.88, 0.36, 2, 7);
  backLockers.rotation.y = Math.PI;
  backLockers.position.set(0.25, 0, halfL - 0.22);
  group.add(backLockers);
  addContactShadow(4.4, 0.56, 0.25, 0, halfL - 0.22);

  // Long back-wall bulletin board with student calligraphy & mechanics sketches
  const bbW = 3.4;
  const bbH = 1.12;
  const bbY = 1.78;
  const bbPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(bbW, bbH),
    new THREE.MeshStandardMaterial({ map: createBackBoardTexture(), roughness: 0.86 })
  );
  bbPanel.rotation.y = Math.PI;
  bbPanel.position.set(0.25, bbY, backZ - 0.018);
  bbPanel.receiveShadow = true;
  group.add(bbPanel);
  addFrame(bbW + 0.08, 0.045, 0.038, 0.25, bbY + bbH / 2 + 0.018, backZ - 0.015);
  addFrame(bbW + 0.08, 0.045, 0.038, 0.25, bbY - bbH / 2 - 0.018, backZ - 0.015);
  addFrame(0.045, bbH + 0.07, 0.038, 0.25 - bbW / 2 - 0.018, bbY, backZ - 0.015);
  addFrame(0.045, bbH + 0.07, 0.038, 0.25 + bbW / 2 + 0.018, bbY, backZ - 0.015);

  // Traditional Japanese cleaning-closet locker + leaning broom in back-left corner
  const closetWood = new THREE.MeshStandardMaterial({
    map: createWoodPanelTexture('#8b5f3c', '#744c2d'),
    roughness: 0.55,
  });
  const closet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.72, 0.44), closetWood);
  closet.position.set(-3.35, 0.86, halfL - 0.26);
  closet.castShadow = true;
  closet.receiveShadow = true;
  group.add(closet);
  // Subtle closet door handles
  [-0.05, 0.05].forEach((ox) => {
    const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.10, 0.025), conduitMat);
    hdl.position.set(-3.35 + ox, 0.96, halfL - 0.49);
    group.add(hdl);
  });
  // Leaning wooden classroom broom beside cleaning closet
  const broomStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xb58855, roughness: 0.65 })
  );
  broomStick.position.set(-2.82, 0.62, halfL - 0.24);
  broomStick.rotation.z = 0.14;
  broomStick.castShadow = true;
  group.add(broomStick);
  const broomHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.045),
    new THREE.MeshStandardMaterial({ color: 0x5c4734, roughness: 0.92 })
  );
  broomHead.position.set(-2.90, 0.08, halfL - 0.24);
  broomHead.rotation.z = 0.14;
  group.add(broomHead);

  // 4. Procedural Authentic Japanese Light-Wood Teacher's Podium on Stage
  const podium = createTeacherPodium();
  podium.position.set(0.05, stageH, -3.72);
  group.add(podium);
  addContactShadow(1.22, 0.78, 0.05, stageH, -3.72);

  // 5. Front-Left Low Wooden Classroom Bookcase + Classic Upper-Left Classroom TV
  const frontCubby = createClassroomCubby(1.18, 1.04, 0.36, 3, 3);
  frontCubby.position.set(-3.32, stageH, -4.48);
  group.add(frontCubby);
  addContactShadow(1.36, 0.56, -3.32, stageH, -4.48);

  // Classic wall-mounted classroom TV/monitor in front-left corner (raised bezel + glossy CRT glass)
  const tvGroup = new THREE.Group();
  tvGroup.position.set(-3.35, 2.46, -4.42);
  tvGroup.rotation.y = 0.26;
  const tvBodyMat = new THREE.MeshStandardMaterial({ color: 0x353a42, roughness: 0.46, metalness: 0.22 });
  const tvBezelMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.34, metalness: 0.26 });
  const tvBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.24), tvBodyMat);
  tvBody.castShadow = true;
  tvGroup.add(tvBody);

  // Subtle diagonal window-glass sheen baked onto dark CRT screen
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 256;
  tvCanvas.height = 160;
  const tvCtx = tvCanvas.getContext('2d');
  const tvGrad = tvCtx.createLinearGradient(0, 0, 256, 160);
  tvGrad.addColorStop(0, '#202a36');
  tvGrad.addColorStop(0.32, '#131922');
  tvGrad.addColorStop(1, '#0b0f15');
  tvCtx.fillStyle = tvGrad;
  tvCtx.fillRect(0, 0, 256, 160);
  tvCtx.fillStyle = 'rgba(220, 232, 245, 0.06)';
  tvCtx.beginPath();
  tvCtx.moveTo(14, 10);
  tvCtx.lineTo(118, 10);
  tvCtx.lineTo(64, 150);
  tvCtx.lineTo(14, 150);
  tvCtx.closePath();
  tvCtx.fill();
  const tvScreenTex = new THREE.CanvasTexture(tvCanvas);
  tvScreenTex.colorSpace = THREE.SRGBColorSpace;

  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.34),
    new THREE.MeshPhysicalMaterial({
      map: tvScreenTex,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.10,
      envMapIntensity: 0.9,
    })
  );
  tvScreen.position.z = 0.122;
  tvGroup.add(tvScreen);

  // Raised 4-sided front bezel framing the screen + tiny standby LED
  [
    [0.66, 0.04, 0.018, 0, 0.195, 0.126],
    [0.66, 0.055, 0.018, 0, -0.192, 0.126],
    [0.045, 0.36, 0.018, -0.305, 0.005, 0.126],
    [0.045, 0.36, 0.018, 0.305, 0.005, 0.126],
  ].forEach(([bw, bh, bd, bx, by, bz]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), tvBezelMat);
    b.position.set(bx, by, bz);
    tvGroup.add(b);
  });
  const tvLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshBasicMaterial({ color: 0xc94a3a })
  );
  tvLed.position.set(0.25, -0.192, 0.136);
  tvGroup.add(tvLed);
  const tvMount = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.48, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c626b, metalness: 0.6, roughness: 0.35 })
  );
  tvMount.position.set(0, 0.44, -0.02);
  tvGroup.add(tvMount);
  group.add(tvGroup);

  // 6. Low Wooden Student Cubbies along Right Corridor Wall (between the sliding doors)
  const rightCubby = createClassroomCubby(2.65, 0.86, 0.34, 2, 5);
  rightCubby.rotation.y = -Math.PI / 2;
  rightCubby.position.set(halfW - 0.19, 0, 0.0);
  group.add(rightCubby);
  addContactShadow(0.56, 2.85, halfW - 0.19, 0, 0.0);

  // 7. Load Matched GLB Fixtures & Props
  const tasks = [];

  // Wall clock above right side of chalkboard (clickable shortcut: Afternoon <-> Morning)
  const clockHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  clockHitMesh.name = 'WallClockHitTarget';
  clockHitMesh.position.set(1.55, 2.67, frontZ + 0.06);
  clockHitMesh.userData = { interaction: 'toggle-lighting' };
  group.add(clockHitMesh);
  group.userData.clockHitMesh = clockHitMesh;

  addWallContactShadow(0.48, 0.48, 1.55, 2.67, 0.022, -0.026, true);
  // Subtle diagonal glass reflection lens texture for wall clock face
  const clkGlassCanvas = document.createElement('canvas');
  clkGlassCanvas.width = 128;
  clkGlassCanvas.height = 128;
  const cgCtx = clkGlassCanvas.getContext('2d');
  cgCtx.clearRect(0, 0, 128, 128);
  const cgGrad = cgCtx.createLinearGradient(16, 12, 112, 116);
  cgGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  cgGrad.addColorStop(0.24, 'rgba(255, 254, 248, 0.36)');
  cgGrad.addColorStop(0.42, 'rgba(255, 254, 248, 0.06)');
  cgGrad.addColorStop(0.62, 'rgba(245, 250, 255, 0.16)');
  cgGrad.addColorStop(0.78, 'rgba(255, 255, 255, 0.0)');
  cgGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  cgCtx.fillStyle = cgGrad;
  cgCtx.beginPath();
  cgCtx.arc(64, 64, 60, 0, Math.PI * 2);
  cgCtx.fill();
  const clkGlassTex = new THREE.CanvasTexture(clkGlassCanvas);
  clkGlassTex.colorSpace = THREE.SRGBColorSpace;

  tasks.push(
    loader
      .createInstance('wall-clock.glb', {
        height: 0.38,
        position: [1.55, 2.48, frontZ + 0.05],
        rotation: [0, Math.PI, 0],
        castShadow: true,
      })
      .then((m) => {
        group.add(m);
        m.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const glassRadius = Math.max(0.14, Math.min(size.x, size.y) * 0.44);
        const clockGlass = new THREE.Mesh(
          new THREE.CircleGeometry(glassRadius, 28),
          new THREE.MeshPhysicalMaterial({
            map: clkGlassTex,
            color: 0xffffff,
            transparent: true,
            opacity: 0.62,
            roughness: 0.07,
            metalness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
            depthWrite: false,
          })
        );
        clockGlass.position.set(center.x, center.y, box.max.z + 0.002);
        clockGlass.userData.noMerge = true;
        group.add(clockGlass);
      })
      .catch(() => {})
  );

  // Animated 3D Hardcover Lab Register on teacher's podium (scales cleanly across Lite/Standard/High)
  const teacherRegister = new TeacherRegister(qualityConfig);
  teacherRegister.group.position.set(0.02, stageH + 0.98, -3.72);
  group.add(teacherRegister.group);
  group.userData.teacherRegister = teacherRegister;
  if (qualityConfig.id === 'lite') {
    // Crisp low-poly wooden pen cup + 3 pens (saves 23,976 tris & 8 draw calls in Hero->Board view)
    const phX = 0.34;
    const phY = stageH + 0.98;
    const phZ = -3.86;
    const cupMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.72 });
    const cupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.095, 12), cupMat);
    cupMesh.position.set(phX, phY + 0.0475, phZ);
    group.add(cupMesh);
    [
      [0x2854a8, -0.01, 0.008, 0.14],
      [0xb83a2d, 0.012, -0.006, -0.18],
      [0xd8a832, 0.0, 0.011, 0.08],
    ].forEach(([hex, ox, oz, tilt]) => {
      const pen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 6),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 })
      );
      pen.position.set(phX + ox, phY + 0.072, phZ + oz);
      pen.rotation.z = tilt;
      group.add(pen);
    });
  } else {
    tasks.push(
      loader
        .createInstance('pen-holder.glb', {
          height: 0.12,
          position: [0.34, stageH + 0.98, -3.86],
          castShadow: true,
        })
        .then((m) => group.add(m))
        .catch(() => {})
    );
  }

  // Trash can tucked beside front-right stage corner
  tasks.push(
    loader
      .createInstance('trash-can.glb', {
        height: 0.44,
        position: [3.55, stageH, -4.35],
        castShadow: true,
      })
      .then((m) => group.add(m))
      .catch(() => {})
  );

  // Wall AC mounted high on central right wall
  tasks.push(
    loader
      .createInstance('ac.glb', {
        width: 1.05,
        position: [halfW - 0.14, 2.38, 0.0],
        rotation: [0, -Math.PI / 2, 0],
        castShadow: true,
      })
      .then((m) => group.add(m))
      .catch(() => {})
  );

  // Potted indoor classroom plant resting naturally on the front wooden stage
  addContactShadow(0.56, 0.56, 2.38, stageH, frontZ + 0.46);
  tasks.push(
    loader
      .createInstance('indoor_plants.glb', {
        height: 1.05,
        position: [2.38, stageH, frontZ + 0.46],
        rotation: [0, -0.45, 0],
        castShadow: true,
        receiveShadow: true,
      })
      .then((m) => group.add(m))
      .catch(() => {})
  );

  // Ceiling projector mounted neatly along center aisle
  if (qualityConfig.propTier >= 2) {
    tasks.push(
      loader
        .createInstance('projector.glb', {
          width: 0.36,
          position: [0.0, height - 0.38, -1.75],
          rotation: [0, Math.PI, 0],
          castShadow: false,
        })
        .then((m) => {
          group.add(m);
          const mount = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8),
            new THREE.MeshStandardMaterial({ color: 0x454a52, metalness: 0.6, roughness: 0.35 })
          );
          mount.position.set(0, height - 0.19, -1.75);
          group.add(mount);
        })
        .catch(() => {})
    );

    // Fire extinguisher near back-right door
    tasks.push(
      loader
        .createInstance('fire-extinguisher.glb', {
          height: 0.54,
          position: [3.76, 0, 4.32],
          castShadow: true,
        })
        .then((m) => group.add(m))
        .catch(() => {})
    );

    // Book stack on top of right cubby
    tasks.push(
      loader
        .createInstance('book-stack.glb', {
          height: 0.19,
          position: [halfW - 0.18, 0.86, -0.82],
          rotation: [0, -0.35, 0],
          castShadow: true,
        })
        .then((m) => group.add(m))
        .catch(() => {})
    );
  }

  await Promise.all(tasks);
  // Protect dynamic/interactive children before lossless static merge
  if (boardMesh) boardMesh.userData.noMerge = true;
  if (clockHitMesh) clockHitMesh.userData.noMerge = true;
  if (bbPanel) bbPanel.userData.noMerge = true;
  if (teacherRegister?.group) teacherRegister.group.userData.noMerge = true;
  mergeStaticMeshes(group);
  scene.add(group);
  return group;
}
