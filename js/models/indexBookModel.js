import * as THREE from 'three';

/**
 * OPEN HANDWRITTEN LAB INDEX FILE + INTERACTIVE #2 GRAPHITE PENCIL
 * - Squarely readable 1280x840 cream notebook spread resting on the Teacher's Desk
 * - Dedicated offscreen scribble layer so pencil notes persist across hover redraws
 * - Realistic 3D hexagonal wooden pencil resting beside the file: click it (or the UI
 *   button) to pick it up, glide it across the paper in 3D, and scribble real graphite notes!
 */

export const TUNING = {
  folderW: 0.72,
  folderD: 0.48,
  texW: 1280,
  texH: 840,
};

function createPencilMesh() {
  const g = new THREE.Group();
  // Origin is at the graphite TIP (0, 0, 0) pointing along -Y so placing g.position at a
  // surface contact point makes the pencil tip kiss the paper cleanly!
  const graphiteMat = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.55, metalness: 0.25 });
  const woodConeMat = new THREE.MeshStandardMaterial({ color: 0xddb682, roughness: 0.75 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe8b228, roughness: 0.36, metalness: 0.08 });
  const ferruleMat = new THREE.MeshStandardMaterial({ color: 0xd4ad52, roughness: 0.26, metalness: 0.88 });
  const eraserMat = new THREE.MeshStandardMaterial({ color: 0xdc8888, roughness: 0.85 });

  // Tip cone (graphite)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.008, 8), graphiteMat);
  tip.rotation.x = Math.PI;
  tip.position.y = 0.004;
  g.add(tip);

  // Sharpened wood cone
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.022, 6), woodConeMat);
  cone.rotation.x = Math.PI;
  cone.position.y = 0.015;
  g.add(cone);

  // Hexagonal yellow cedar shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.135, 6), yellowMat);
  shaft.position.y = 0.093;
  shaft.castShadow = true;
  g.add(shaft);

  // Brass ferrule
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0044, 0.014, 12), ferruleMat);
  ferrule.position.y = 0.167;
  g.add(ferrule);

  // Pink rubber eraser
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.0041, 0.0042, 0.012, 12), eraserMat);
  eraser.position.y = 0.179;
  g.add(eraser);

  return g;
}

export function createIndexBookModel(sims, deskPosition = [0.02, 1.06, -3.60]) {
  const root = new THREE.Group();
  root.position.set(...deskPosition);

  const { folderW, folderD, texW, texH } = TUNING;
  const pageW = folderW - 0.036;
  const pageD = folderD - 0.032;

  // Rich leather-bound dark brown folder cover
  const cover = new THREE.Mesh(
    new THREE.BoxGeometry(folderW, 0.012, folderD),
    new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.68, metalness: 0.08 })
  );
  cover.position.y = 0.006;
  cover.castShadow = true;
  cover.receiveShadow = true;
  root.add(cover);

  // Offscreen base/display canvas + persistent graphite scribble layer
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = texW;
  displayCanvas.height = texH;
  const ctx = displayCanvas.getContext('2d');

  const scribbleCanvas = document.createElement('canvas');
  scribbleCanvas.width = texW;
  scribbleCanvas.height = texH;
  const sctx = scribbleCanvas.getContext('2d');

  const pageTex = new THREE.CanvasTexture(displayCanvas);
  pageTex.colorSpace = THREE.SRGBColorSpace;
  pageTex.anisotropy = 8;

  let hoveredSimId = null;
  let scribbled = false;
  let lastPt = null;

  function redrawPages() {
    // Warm cream notebook paper
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(0, 0, texW, texH);

    // Subtle paper grain & center binding crease
    const spine = ctx.createLinearGradient(texW * 0.46, 0, texW * 0.54, 0);
    spine.addColorStop(0, 'rgba(65, 44, 24, 0)');
    spine.addColorStop(0.48, 'rgba(55, 36, 18, 0.28)');
    spine.addColorStop(0.52, 'rgba(55, 36, 18, 0.16)');
    spine.addColorStop(1, 'rgba(65, 44, 24, 0)');
    ctx.fillStyle = spine;
    ctx.fillRect(texW * 0.45, 0, texW * 0.1, texH);

    // Ruled blue horizontal notebook lines
    ctx.strokeStyle = 'rgba(72, 118, 174, 0.24)';
    ctx.lineWidth = 1.6;
    for (let y = 128; y < texH - 40; y += 42) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(texW * 0.485, y);
      ctx.moveTo(texW * 0.515, y);
      ctx.lineTo(texW - 36, y);
      ctx.stroke();
    }

    // Classic red vertical margins
    ctx.strokeStyle = 'rgba(198, 72, 66, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(106, 26);
    ctx.lineTo(106, texH - 26);
    ctx.moveTo(texW * 0.515 + 62, 26);
    ctx.lineTo(texW * 0.515 + 62, texH - 26);
    ctx.stroke();

    // === LEFT PAGE ===
    ctx.fillStyle = '#1b2234';
    ctx.font = '700 56px "Caveat", cursive';
    ctx.fillText('SimVerse Register', 124, 112);

    ctx.fillStyle = '#5c4e3e';
    ctx.font = '600 34px "Caveat", cursive';
    ctx.fillText('Engineering Mechanics · Lab 204', 124, 166);
    ctx.fillText('Practical Demonstration File', 124, 208);

    ctx.fillStyle = '#253452';
    ctx.font = '600 32px "Caveat", cursive';
    ctx.fillText('Instructions:', 124, 294);
    ctx.fillText('• Click any project on the right', 124, 338);
    ctx.fillText('  page to move straight to its rig.', 124, 378);
    ctx.fillText('• Pick up the yellow pencil beside', 124, 434);
    ctx.fillText('  this file to scribble lab notes.', 124, 474);

    // Hand-drawn mechanics triangle doodle
    ctx.strokeStyle = 'rgba(28, 42, 74, 0.58)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(155, 700);
    ctx.lineTo(365, 700);
    ctx.lineTo(365, 595);
    ctx.closePath();
    ctx.stroke();
    ctx.font = '600 30px "Caveat", cursive';
    ctx.fillText('μs = tan θ    ·    ΣF = 0', 142, 756);

    // === RIGHT PAGE: Clickable Handwritten Project Index ===
    const rx = texW * 0.515 + 78;
    ctx.fillStyle = '#161e32';
    ctx.font = '700 54px "Caveat", cursive';
    ctx.fillText('INDEX  —  Projects', rx, 110);

    ctx.strokeStyle = '#161e32';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rx, 124);
    ctx.lineTo(texW - 64, 124);
    ctx.stroke();

    sims.forEach((sim, i) => {
      const rowY = 222 + i * 144;
      const isHov = hoveredSimId === sim.id;

      if (isHov) {
        ctx.fillStyle = 'rgba(255, 202, 88, 0.36)';
        ctx.fillRect(rx - 18, rowY - 50, texW - rx - 32, 116);
      }

      ctx.fillStyle = isHov ? '#0b3882' : '#16223e';
      ctx.font = '700 44px "Caveat", cursive';
      ctx.fillText(`${sim.index}.  ${sim.title}`, rx, rowY);

      if (isHov) {
        ctx.strokeStyle = '#0b3882';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(rx, rowY + 10);
        ctx.lineTo(texW - 72, rowY + 10);
        ctx.stroke();
      }

      ctx.fillStyle = '#564b3e';
      ctx.font = '600 30px "Caveat", cursive';
      ctx.fillText(`     ${sim.group}   ·   Counter Bay ${sim.index}  →`, rx, rowY + 42);
    });

    // Composite user's live graphite pencil scribbles right on top!
    ctx.drawImage(scribbleCanvas, 0, 0);
    pageTex.needsUpdate = true;
  }

  redrawPages();

  // Paper block
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe6ddc8, roughness: 0.9 });
  const pagesBase = new THREE.Mesh(new THREE.BoxGeometry(pageW, 0.014, pageD), edgeMat);
  pagesBase.position.y = 0.015;
  pagesBase.castShadow = true;
  pagesBase.receiveShadow = true;
  root.add(pagesBase);

  // Dedicated top page surface plane (gives clean 0..1 UVs for exact graphite pencil scribbling!)
  const pageSurfaceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(pageW, pageD),
    new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.84, metalness: 0.0 })
  );
  pageSurfaceMesh.rotation.x = -Math.PI / 2;
  pageSurfaceMesh.position.y = 0.0226;
  pageSurfaceMesh.receiveShadow = true;
  pageSurfaceMesh.userData.isIndexPage = true;
  root.add(pageSurfaceMesh);

  // 4 Individual 3D Raycast Hit Strips for the handwritten project entries
  const indexHitMeshes = [];
  sims.forEach((sim, i) => {
    const rowYCanvas = 222 + i * 144;
    const normZ = (rowYCanvas + 8) / texH - 0.5;
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(pageW * 0.45, 0.022, pageD * 0.155),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    strip.position.set(pageW * 0.25, 0.028, normZ * pageD);
    strip.userData.indexJumpSimId = sim.id;
    root.add(strip);
    indexHitMeshes.push(strip);
  });

  // === INTERACTIVE #2 WOODEN PENCIL RESTING BESIDE THE FILE ===
  const pencil = createPencilMesh();
  const restPos = new THREE.Vector3(folderW * 0.5 + 0.065, 0.005, -0.05);
  const restRot = new THREE.Euler(Math.PI / 2, 0.14, 0.24);
  pencil.position.copy(restPos);
  pencil.rotation.copy(restRot);
  root.add(pencil);

  // Generous invisible hit box on the resting pencil so it's super easy to click
  const pencilHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.06, 0.24),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pencilHitMesh.position.set(folderW * 0.5 + 0.065, 0.024, 0.02);
  pencilHitMesh.userData.isPencilToggle = true;
  root.add(pencilHitMesh);

  let pencilActive = false;
  const targetPencilPos = restPos.clone();
  const targetPencilRot = restRot.clone();
  const localPtTmp = new THREE.Vector3();

  function setPencilActive(active) {
    pencilActive = active;
    if (!active) {
      targetPencilPos.copy(restPos);
      targetPencilRot.copy(restRot);
      lastPt = null;
    } else {
      // Hover slightly above center of right page ready to write
      targetPencilPos.set(0.08, 0.055, 0.04);
      targetPencilRot.set(0.32, 0.2, -0.45);
    }
  }

  function movePencilToWorld(worldPoint, isPressing) {
    if (!pencilActive) return;
    localPtTmp.copy(worldPoint);
    root.worldToLocal(localPtTmp);
    targetPencilPos.set(localPtTmp.x, isPressing ? 0.023 : 0.042, localPtTmp.z);
    targetPencilRot.set(0.36, 0.18, -0.48);
  }

  function drawScribbleUV(u, v, isStart) {
    const x = u * texW;
    const y = (1 - v) * texH;
    if (isStart || !lastPt) {
      lastPt = { x, y };
    }

    // Textured graphite stroke (subtle pencil grain)
    sctx.save();
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    sctx.strokeStyle = 'rgba(38, 42, 50, 0.82)';
    sctx.lineWidth = 3.2;
    sctx.beginPath();
    sctx.moveTo(lastPt.x, lastPt.y);
    sctx.lineTo(x, y);
    sctx.stroke();

    // Fine secondary graphite grain highlight
    sctx.strokeStyle = 'rgba(60, 64, 72, 0.35)';
    sctx.lineWidth = 5.0;
    sctx.beginPath();
    sctx.moveTo(lastPt.x + 0.8, lastPt.y - 0.6);
    sctx.lineTo(x + 0.8, y - 0.6);
    sctx.stroke();
    sctx.restore();

    lastPt = { x, y };
    scribbled = true;
    redrawPages();
  }

  function endScribbleStroke() {
    lastPt = null;
  }

  function clearScribbles() {
    sctx.clearRect(0, 0, texW, texH);
    scribbled = false;
    lastPt = null;
    redrawPages();
  }

  function setHoveredEntry(simId) {
    if (hoveredSimId === simId) return;
    hoveredSimId = simId;
    redrawPages();
  }

  function update(dt) {
    const a = 1 - Math.exp(-16 * Math.min(dt, 0.05));
    pencil.position.lerp(targetPencilPos, a);
    pencil.rotation.x += (targetPencilRot.x - pencil.rotation.x) * a;
    pencil.rotation.y += (targetPencilRot.y - pencil.rotation.y) * a;
    pencil.rotation.z += (targetPencilRot.z - pencil.rotation.z) * a;
  }

  return {
    group: root,
    indexHitMeshes,
    pageSurfaceMesh,
    pencilHitMesh,
    setHoveredEntry,
    setPencilActive,
    movePencilToWorld,
    drawScribbleUV,
    endScribbleStroke,
    clearScribbles,
    hasScribbles: () => scribbled,
    isPencilActive: () => pencilActive,
    update,
  };
}
