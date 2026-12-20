import * as THREE from 'three';
import { SIMS } from '../config/sims.js';

/**
 * 3D Animated Hardcover Lab Register resting on the Teacher's Podium.
 *
 * - Uses Cinzel (headings) + Patrick Hand (crystal-clear neat handwriting) at 1280x1700 resolution.
 * - Distributes all 9 Engineering Mechanics experiments across TWO clean ruled pages:
 *     - Left Page  (Page 01): Experiments 01 – 05
 *     - Right Page (Page 02): Experiments 06 – 09 + subtle navigation note
 * - Zero Z-fighting / flicker: polygonOffset + clean physical clearance + castShadow=false on page planes.
 * - Directly interactive in 3D via raycast UV lookup (`getSimFromHit(hit)`).
 */

const CANVAS_W = 1280;
const CANVAS_H = 1700;

// Consistent row geometry shared by both pages (for both rendering & exact UV click hit-testing)
const ROW_START_Y = 300;
const ROW_HEIGHT = 242;

function createCoverTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 680);
  grad.addColorStop(0, '#1f332c');
  grad.addColorStop(1, '#14231e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 680);

  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < 680; y += 4) {
    ctx.fillRect(0, y, 512, 1);
  }

  ctx.fillStyle = '#0f1b17';
  ctx.fillRect(0, 0, 38, 680);

  ctx.strokeStyle = 'rgba(214, 182, 114, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 36, 418, 608);
  ctx.lineWidth = 1;
  ctx.strokeRect(66, 44, 402, 592);

  ctx.fillStyle = '#f3ebd8';
  ctx.fillRect(108, 170, 318, 152);
  ctx.strokeStyle = '#9c8353';
  ctx.lineWidth = 2;
  ctx.strokeRect(114, 176, 306, 140);

  ctx.fillStyle = '#1d2420';
  ctx.textAlign = 'center';
  ctx.font = '600 25px "Cinzel", Georgia, serif';
  ctx.fillText('LAB REGISTER', 267, 226);

  ctx.fillStyle = '#4e463a';
  ctx.font = '500 15px "Cinzel", Georgia, serif';
  ctx.fillText('ENGINEERING MECHANICS', 267, 258);

  ctx.fillStyle = '#8b6f3e';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('SIMVERSE · 09 PRACTICALS', 267, 290);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function paintRuledPage(ctx, w, h, side = 'right') {
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  if (side === 'left') {
    bg.addColorStop(0, '#ece1ca');
    bg.addColorStop(0.91, '#e4d6ba');
    bg.addColorStop(1, '#c6b594');
  } else {
    bg.addColorStop(0, '#c6b594');
    bg.addColorStop(0.09, '#e4d6ba');
    bg.addColorStop(1, '#ece1ca');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Double red top header rule
  ctx.strokeStyle = 'rgba(176, 56, 56, 0.56)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, 186);
  ctx.lineTo(w, 186);
  ctx.moveTo(0, 196);
  ctx.lineTo(w, 196);
  ctx.stroke();

  // Column header divider
  ctx.strokeStyle = 'rgba(68, 112, 168, 0.46)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, ROW_START_Y);
  ctx.lineTo(w, ROW_START_Y);
  ctx.stroke();

  // Horizontal faint blue ledger rules
  for (let i = 0; i <= 5; i++) {
    const rowBottom = ROW_START_Y + i * ROW_HEIGHT;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(68, 112, 168, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, rowBottom);
      ctx.lineTo(w, rowBottom);
      ctx.stroke();
    }
    if (i < 5) {
      ctx.strokeStyle = 'rgba(68, 112, 168, 0.13)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, rowBottom + ROW_HEIGHT * 0.5);
      ctx.lineTo(w, rowBottom + ROW_HEIGHT * 0.5);
      ctx.stroke();
    }
  }

  // Red vertical margin rule & column dividers
  ctx.strokeStyle = 'rgba(176, 56, 56, 0.48)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(132, 0);
  ctx.lineTo(132, h);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(68, 112, 168, 0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(995, 196);
  ctx.lineTo(995, h - 92);
  ctx.moveTo(1148, 196);
  ctx.lineTo(1148, h - 92);
  ctx.stroke();
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    const consumedCount = lines.join(' ').split(' ').filter(Boolean).length + current.split(' ').filter(Boolean).length;
    if (consumedCount < words.length) {
      current = `${current} ${words.slice(consumedCount).join(' ')}`;
    }
    lines.push(current);
  }
  return lines;
}

function paintExperimentListPage(ctx, sims, { title, subtitle, pageLabel, side, showFooter }) {
  const fontHeading = '"Cinzel", Georgia, serif';
  const fontHand = '"Patrick Hand", "Segoe Print", cursive';
  const fontMono = '"JetBrains Mono", monospace';

  paintRuledPage(ctx, CANVAS_W, CANVAS_H, side);

  const drawBoldHand = (text, x, y, strokeW = 1.05) => {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  // Page Title (Cinzel Bold) & Subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#080e1c';
  ctx.font = `700 50px ${fontHeading}`;
  ctx.fillText(title, 160, 108);

  ctx.fillStyle = '#382f24';
  ctx.font = `600 25px ${fontMono}`;
  ctx.fillText(subtitle, 162, 158);

  // Column headers
  ctx.fillStyle = '#731b1b';
  ctx.font = `400 42px ${fontHand}`;
  ctx.textAlign = 'center';
  drawBoldHand('Sr.', 66, 262, 1.0);
  ctx.textAlign = 'left';
  drawBoldHand('List of Practicals', 162, 262, 1.0);
  ctx.textAlign = 'center';
  drawBoldHand('Table', 1072, 262, 1.0);
  drawBoldHand('CO', 1214, 262, 1.0);

  // Experiment rows — larger, bolder, high-contrast India ink for crisp Morning & Afternoon legibility
  sims.forEach((sim, i) => {
    const rowTop = ROW_START_Y + i * ROW_HEIGHT;
    const midY = rowTop + ROW_HEIGHT * 0.5;

    // Sr. No.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#091020';
    ctx.font = `400 50px ${fontHand}`;
    drawBoldHand(sim.index, 66, midY + 15, 1.25);

    // Practical name wrapped cleanly
    ctx.textAlign = 'left';
    ctx.fillStyle = '#070c18';
    ctx.font = `400 48px ${fontHand}`;
    const lines = wrapLines(ctx, sim.fullName, 792, 3);
    const lineStep = 56;
    const textBlockH = (lines.length - 1) * lineStep;
    const firstLineY = midY - textBlockH * 0.5 + (sim.status === 'live' ? -8 : 13);

    lines.forEach((line, li) => {
      drawBoldHand(line, 162, firstLineY + li * lineStep, 1.15);
    });

    // Crisp green ink stamp for LIVE simulations
    if (sim.status === 'live') {
      const badgeY = firstLineY + (lines.length - 1) * lineStep + 42;
      ctx.save();
      ctx.strokeStyle = 'rgba(14, 78, 46, 0.92)';
      ctx.fillStyle = 'rgba(14, 78, 46, 0.12)';
      ctx.lineWidth = 2.6;
      ctx.fillRect(162, badgeY - 28, 212, 36);
      ctx.strokeRect(162, badgeY - 28, 212, 36);
      ctx.fillStyle = '#0d4a2b';
      ctx.font = `700 22px ${fontMono}`;
      ctx.fillText('● LIVE LAB', 178, badgeY - 2);
      ctx.restore();
    }

    // Assigned Table
    ctx.textAlign = 'center';
    ctx.fillStyle = sim.status === 'live' ? '#0d4a2b' : '#101d36';
    ctx.font = `400 46px ${fontHand}`;
    drawBoldHand(`T-${sim.index}`, 1072, midY + 14, 1.2);

    // CO number
    ctx.fillStyle = '#242d3c';
    ctx.font = `400 46px ${fontHand}`;
    drawBoldHand(sim.co.replace('CO ', ''), 1214, midY + 14, 1.1);
  });

  // Footer guide on Right Page below experiment 09
  if (showFooter) {
    const footY = ROW_START_Y + 4 * ROW_HEIGHT + 56;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0d4a2b';
    ctx.font = `400 42px ${fontHand}`;
    drawBoldHand('→ Click or use ↑↓←→ + Enter to open any table', 162, footY + 18, 1.0);

    ctx.fillStyle = '#382f24';
    ctx.font = `400 38px ${fontHand}`;
    drawBoldHand('or scroll further to tour all 09 classroom stations.', 162, footY + 74, 0.85);
  }

  // Page label
  ctx.fillStyle = '#382f24';
  ctx.font = `600 24px ${fontMono}`;
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(pageLabel, side === 'left' ? 48 : CANVAS_W - 48, CANVAS_H - 36);
}

export class TeacherRegister {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'TeacherLabRegister';

    this.pageW = 0.245;
    this.pageH = 0.325;
    const pageW = this.pageW;
    const pageH = this.pageH;
    const pageThickness = 0.022;
    const coverThickness = 0.004;

    this.leftSims = SIMS.slice(0, 5);
    this.rightSims = SIMS.slice(5, 9);

    this.leftPageCanvas = document.createElement('canvas');
    this.leftPageCanvas.width = CANVAS_W;
    this.leftPageCanvas.height = CANVAS_H;
    this.leftPageTex = new THREE.CanvasTexture(this.leftPageCanvas);
    this.leftPageTex.colorSpace = THREE.SRGBColorSpace;
    this.leftPageTex.anisotropy = 16;

    this.rightPageCanvas = document.createElement('canvas');
    this.rightPageCanvas.width = CANVAS_W;
    this.rightPageCanvas.height = CANVAS_H;
    this.rightPageTex = new THREE.CanvasTexture(this.rightPageCanvas);
    this.rightPageTex.colorSpace = THREE.SRGBColorSpace;
    this.rightPageTex.anisotropy = 16;

    const coverTex = createCoverTexture();
    const coverBackMat = new THREE.MeshStandardMaterial({ color: 0x192a24, roughness: 0.72, metalness: 0.04 });
    const coverFrontMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.62, metalness: 0.06 });
    const paperEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.85 });

    // polygonOffset eliminates all Z-fighting / TAA flicker when viewing the open spread close-up
    const leftPageMat = new THREE.MeshStandardMaterial({
      map: this.leftPageTex,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rightPageMat = new THREE.MeshStandardMaterial({
      map: this.rightPageTex,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // 1. Back hardcover base resting on podium
    const backCover = new THREE.Mesh(
      new THREE.BoxGeometry(pageW + 0.014, coverThickness, pageH + 0.014),
      coverBackMat
    );
    backCover.position.set(pageW / 2, coverThickness / 2, 0);
    backCover.castShadow = true;
    backCover.receiveShadow = true;
    this.group.add(backCover);

    // 2. Right page block (stationary stack)
    const rightBlock = new THREE.Mesh(
      new THREE.BoxGeometry(pageW, pageThickness, pageH),
      paperEdgeMat
    );
    rightBlock.position.set(pageW / 2, coverThickness + pageThickness / 2, 0);
    rightBlock.castShadow = true;
    rightBlock.receiveShadow = true;
    this.group.add(rightBlock);

    // Dedicated interactive Right Page surface (hidden while cover is closed so it never bleeds through)
    const rightPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(pageW, pageH), rightPageMat);
    rightPageMesh.rotation.x = -Math.PI / 2;
    rightPageMesh.position.set(pageW / 2, coverThickness + pageThickness + 0.0014, 0);
    rightPageMesh.castShadow = false;
    rightPageMesh.receiveShadow = true;
    rightPageMesh.visible = false;
    rightPageMesh.userData = { interaction: 'register-page', side: 'right' };
    this.group.add(rightPageMesh);
    this.rightPageMesh = rightPageMesh;

    // 3. Spine
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, pageThickness + coverThickness * 2, pageH + 0.014),
      coverBackMat
    );
    spine.position.set(-0.004, (pageThickness + coverThickness * 2) / 2, 0);
    spine.castShadow = true;
    this.group.add(spine);

    // 4. Hinged front cover + inner left page
    this.coverPivot = new THREE.Group();
    this.coverPivot.position.set(0, coverThickness + pageThickness + coverThickness / 2 + 0.0036, 0);
    this.group.add(this.coverPivot);

    const frontCover = new THREE.Mesh(
      new THREE.BoxGeometry(pageW + 0.012, coverThickness, pageH + 0.012),
      [coverBackMat, coverBackMat, coverFrontMat, coverBackMat, coverBackMat, coverBackMat]
    );
    frontCover.position.set(pageW / 2, 0, 0);
    frontCover.castShadow = true;
    frontCover.receiveShadow = true;
    this.coverPivot.add(frontCover);

    // Dedicated interactive Left Page surface (right-side-up basis when coverPivot.rotation.z ≈ π)
    const leftPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(pageW, pageH), leftPageMat);
    const leftBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, -1, 0)
    );
    leftPageMesh.quaternion.setFromRotationMatrix(leftBasis);
    leftPageMesh.position.set(pageW / 2, -coverThickness / 2 - 0.0024, 0);
    leftPageMesh.castShadow = false;
    leftPageMesh.receiveShadow = true;
    leftPageMesh.visible = false;
    leftPageMesh.userData = { interaction: 'register-page', side: 'left' };
    this.coverPivot.add(leftPageMesh);
    this.leftPageMesh = leftPageMesh;

    // 5. Zero-allocation 3D row hover highlights (clean separation + polygonOffset)
    const rowWorldH = (ROW_HEIGHT / CANVAS_H) * pageH;
    const highlightMat = new THREE.MeshBasicMaterial({
      color: 0x216342,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    this.leftHighlight = new THREE.Mesh(new THREE.PlaneGeometry(pageW * 0.96, rowWorldH * 0.94), highlightMat);
    this.leftHighlight.quaternion.copy(leftPageMesh.quaternion);
    this.leftHighlight.position.set(pageW / 2, -coverThickness / 2 - 0.0042, 0);
    this.leftHighlight.visible = false;
    this.coverPivot.add(this.leftHighlight);

    this.rightHighlight = new THREE.Mesh(new THREE.PlaneGeometry(pageW * 0.96, rowWorldH * 0.94), highlightMat);
    this.rightHighlight.rotation.x = -Math.PI / 2;
    this.rightHighlight.position.set(pageW / 2, coverThickness + pageThickness + 0.0042, 0);
    this.rightHighlight.visible = false;
    this.group.add(this.rightHighlight);

    this.openProgress = 0;
    this.hoveredSimId = null;
    this._paintPages();

    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('400 44px "Patrick Hand"'),
        document.fonts.load('600 46px "Cinzel"'),
      ])
        .then(() => this._paintPages())
        .catch(() => {});
    }
  }

  _paintPages() {
    paintExperimentListPage(this.leftPageCanvas.getContext('2d'), this.leftSims, {
      title: 'SimVerse Lab Register',
      subtitle: 'ENGINEERING MECHANICS · PRACTICALS 01 – 05',
      pageLabel: 'PAGE 01',
      side: 'left',
      showFooter: false,
    });
    this.leftPageTex.needsUpdate = true;

    paintExperimentListPage(this.rightPageCanvas.getContext('2d'), this.rightSims, {
      title: 'List of Experiments',
      subtitle: 'ENGINEERING MECHANICS · PRACTICALS 06 – 09',
      pageLabel: 'PAGE 02',
      side: 'right',
      showFooter: true,
    });
    this.rightPageTex.needsUpdate = true;
  }

  getInteractiveMeshes() {
    return [this.leftPageMesh, this.rightPageMesh];
  }

  getSimFromHit(hit) {
    if (!hit || !hit.uv || this.openProgress < 0.72) return null;
    const side = hit.object?.userData?.side;
    if (side !== 'left' && side !== 'right') return null;

    const canvasY = (1 - hit.uv.y) * CANVAS_H;
    const rowIndex = Math.floor((canvasY - ROW_START_Y) / ROW_HEIGHT);
    const list = side === 'left' ? this.leftSims : this.rightSims;
    if (rowIndex < 0 || rowIndex >= list.length) return null;
    return list[rowIndex];
  }

  setHoveredSim(simId) {
    if (this.hoveredSimId === simId) return;
    this.hoveredSimId = simId;
    this.leftHighlight.visible = false;
    this.rightHighlight.visible = false;
    if (!simId || this.openProgress < 0.72) return;

    const leftIdx = this.leftSims.findIndex((s) => s.id === simId);
    if (leftIdx !== -1) {
      const centerCanvasY = ROW_START_Y + (leftIdx + 0.5) * ROW_HEIGHT;
      const localZ = ((centerCanvasY / CANVAS_H) - 0.5) * this.pageH;
      this.leftHighlight.position.z = localZ;
      this.leftHighlight.visible = true;
      return;
    }

    const rightIdx = this.rightSims.findIndex((s) => s.id === simId);
    if (rightIdx !== -1) {
      const centerCanvasY = ROW_START_Y + (rightIdx + 0.5) * ROW_HEIGHT;
      const localZ = ((centerCanvasY / CANVAS_H) - 0.5) * this.pageH;
      this.rightHighlight.position.z = localZ;
      this.rightHighlight.visible = true;
    }
  }

  setOpenProgress(t) {
    const clamped = Math.max(0, Math.min(1, t));
    const eased = clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    this.openProgress = eased;
    this.coverPivot.rotation.z = eased * Math.PI * 0.992;
    const pagesVisible = eased > 0.04;
    this.rightPageMesh.visible = pagesVisible;
    this.leftPageMesh.visible = pagesVisible;
    if (eased < 0.72) {
      this.leftHighlight.visible = false;
      this.rightHighlight.visible = false;
      this.hoveredSimId = null;
    }
  }

  dispose() {
    this.leftPageTex.dispose();
    this.rightPageTex.dispose();
  }
}
