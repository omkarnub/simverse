import * as THREE from 'three';
import { SIMS } from '../config/sims.js';

/**
 * Photorealistic 3D Animated Hardcover Lab Register resting on the Teacher's Podium.
 *
 * - Curved open-book pages arched gently from the spine gutter (catches real window light!)
 * - Woven emerald-leather hardcover with subtle gold-foil border, rounded spine & brass corners
 * - Layered horizontal paper-stack edge texture (hundreds of realistic page striations)
 * - Silk crimson bookmark ribbon draping out of the bottom spine onto the podium
 * - Aged cotton-grain ledger pages with deep gutter shadow, foxing specks, and distressed LIVE LAB rubber stamp
 * - Scales cleanly across Lite / Standard / High via `applyQuality(qualityConfig)`:
 *     - Lite:     896x1190, anisotropy 2, no bump maps, minimal draw calls
 *     - Standard: 1280x1700, anisotropy 8, cloth + paper bump maps, bookmark ribbon
 *     - High:     1536x2040, anisotropy 16, crisp bump maps, ribbon + brass corner protectors
 * - 100% exact UV raycast hit-testing (`getSimFromHit(hit)`).
 */

const BASE_W = 1280;
const BASE_H = 1700;
const ROW_START_Y = 300;
const ROW_HEIGHT = 242;

function getQualitySpecs(qualityId) {
  if (qualityId === 'lite') {
    return { w: 896, h: 1190, aniso: 4, bump: false, brass: false, grainCount: 450, ribbon: false };
  }
  if (qualityId === 'high') {
    return { w: 1536, h: 2040, aniso: 16, bump: true, brass: true, grainCount: 1600, ribbon: true };
  }
  return { w: 1280, h: 1700, aniso: 8, bump: true, brass: false, grainCount: 950, ribbon: true };
}

function createCurvedPageGeometry(pageW, pageH, archHeight = 0.0062, isLeft = false) {
  const geo = new THREE.PlaneGeometry(pageW, pageH, 18, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Clamp strictly to [0, 1] so Math.pow never produces NaN at floating-point boundaries
    const rawT = Math.max(0, Math.min(1, (x + pageW * 0.5) / pageW));
    const t = Math.max(0, Math.min(1, isLeft ? 1 - rawT : rawT));
    const arch = Math.sin(Math.pow(t, 0.72) * Math.PI) * archHeight;
    pos.setZ(i, Number.isFinite(arch) ? arch : 0);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createCoverTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 340;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 340);

  // Deep worn emerald cloth-leather base
  const grad = ctx.createLinearGradient(0, 0, 512, 680);
  grad.addColorStop(0, '#223830');
  grad.addColorStop(0.55, '#192b24');
  grad.addColorStop(1, '#12201b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 680);

  // Fine woven book-cloth grain + bump
  for (let y = 0; y < 680; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, 0, 1, 680);
  }
  for (let i = 0; i < 4200; i++) {
    const px = (i * 73) % 512;
    const py = (i * 131) % 680;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(px, py, 2, 2);
    if (i < 2400) {
      const bv = i % 2 === 0 ? 152 : 104;
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect((i * 53) % 256, (i * 97) % 340, 2, 2);
    }
  }

  // Spine crease + subtle edge wear darkening
  const spineGrad = ctx.createLinearGradient(0, 0, 54, 0);
  spineGrad.addColorStop(0, '#0d1713');
  spineGrad.addColorStop(0.7, 'rgba(13,23,19,0.72)');
  spineGrad.addColorStop(1, 'rgba(13,23,19,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 54, 680);

  // Subtle gold-foil hinge groove line
  ctx.strokeStyle = 'rgba(218, 184, 110, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(46, 680);
  ctx.stroke();

  // Embossed gold-foil double frame
  ctx.strokeStyle = 'rgba(216, 182, 110, 0.68)';
  ctx.lineWidth = 3;
  ctx.strokeRect(64, 38, 410, 604);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(216, 182, 110, 0.45)';
  ctx.strokeRect(72, 46, 394, 588);

  // Aged ivory pastedown label plate
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(114, 178, 314, 152);
  ctx.fillStyle = '#efe5cf';
  ctx.fillRect(110, 172, 314, 152);
  ctx.strokeStyle = '#9c8353';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(116, 178, 302, 140);

  ctx.fillStyle = '#1d2420';
  ctx.textAlign = 'center';
  ctx.font = '700 26px "Cinzel", Georgia, serif';
  ctx.fillText('LAB REGISTER', 267, 228);

  ctx.fillStyle = '#4e463a';
  ctx.font = '600 14px "Cinzel", Georgia, serif';
  ctx.fillText('ENGINEERING MECHANICS', 267, 260);

  ctx.fillStyle = '#7f6233';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('SIMVERSE · 09 PRACTICALS', 267, 292);

  // Subtle corner scuff vignette
  const vig = ctx.createRadialGradient(270, 340, 180, 270, 340, 420);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,14,11,0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 680);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

function createPageEdgeTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ddd0b3';
  ctx.fillRect(0, 0, 256, 128);
  // Hundreds of fine horizontal paper-sheet striations
  for (let y = 0; y < 128; y += 2) {
    const shade = Math.sin(y * 0.7) * 14 + Math.cos(y * 2.1) * 9;
    ctx.fillStyle = shade > 0 ? 'rgba(255,250,236,0.45)' : 'rgba(128,104,72,0.32)';
    ctx.fillRect(0, y, 256, 1);
  }
  // Subtle thumb-handled warm center darkening
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(110,88,58,0.18)');
  g.addColorStop(0.5, 'rgba(110,88,58,0.03)');
  g.addColorStop(1, 'rgba(110,88,58,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPaperBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = i % 2 === 0 ? 142 : 114;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect((i * 47) % 256, (i * 89) % 256, 2, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  return tex;
}

function paintRuledPage(ctx, side, grainCount) {
  // Base warm cotton paper gradient with deep realistic spine gutter shadow
  const bg = ctx.createLinearGradient(0, 0, BASE_W, 0);
  if (side === 'left') {
    bg.addColorStop(0.0, '#dfd1b3');
    bg.addColorStop(0.04, '#ede2cb');
    bg.addColorStop(0.76, '#ece0c7');
    bg.addColorStop(0.89, '#dacaa9');
    bg.addColorStop(0.96, '#baa57e');
    bg.addColorStop(1.0, '#8d7955');
  } else {
    bg.addColorStop(0.0, '#8d7955');
    bg.addColorStop(0.04, '#baa57e');
    bg.addColorStop(0.11, '#dacaa9');
    bg.addColorStop(0.24, '#ece0c7');
    bg.addColorStop(0.96, '#ede2cb');
    bg.addColorStop(1.0, '#dfd1b3');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BASE_W, BASE_H);

  // Subtle cotton fiber speckles & faint age foxing
  for (let i = 0; i < grainCount; i++) {
    const px = (i * 197 + (i % 7) * 23) % BASE_W;
    const py = (i * 389 + (i % 11) * 19) % BASE_H;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116,90,56,0.05)' : 'rgba(255,255,255,0.16)';
    ctx.fillRect(px, py, 2 + (i % 2), 2);
  }

  // Faint warm vertical top/bottom edge aging
  const vVig = ctx.createLinearGradient(0, 0, 0, BASE_H);
  vVig.addColorStop(0.0, 'rgba(124,96,60,0.14)');
  vVig.addColorStop(0.05, 'rgba(124,96,60,0)');
  vVig.addColorStop(0.95, 'rgba(124,96,60,0)');
  vVig.addColorStop(1.0, 'rgba(124,96,60,0.16)');
  ctx.fillStyle = vVig;
  ctx.fillRect(0, 0, BASE_W, BASE_H);

  // Double red top header rule
  ctx.strokeStyle = 'rgba(168, 52, 52, 0.56)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, 186);
  ctx.lineTo(BASE_W, 186);
  ctx.moveTo(0, 196);
  ctx.lineTo(BASE_W, 196);
  ctx.stroke();

  // Column header divider
  ctx.strokeStyle = 'rgba(62, 104, 158, 0.46)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, ROW_START_Y);
  ctx.lineTo(BASE_W, ROW_START_Y);
  ctx.stroke();

  // Horizontal faint blue ledger rules
  for (let i = 0; i <= 5; i++) {
    const rowBottom = ROW_START_Y + i * ROW_HEIGHT;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(62, 104, 158, 0.34)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, rowBottom);
      ctx.lineTo(BASE_W, rowBottom);
      ctx.stroke();
    }
    if (i < 5) {
      ctx.strokeStyle = 'rgba(62, 104, 158, 0.13)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, rowBottom + ROW_HEIGHT * 0.5);
      ctx.lineTo(BASE_W, rowBottom + ROW_HEIGHT * 0.5);
      ctx.stroke();
    }
  }

  // Red vertical margin rule & column dividers
  ctx.strokeStyle = 'rgba(168, 52, 52, 0.48)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(132, 0);
  ctx.lineTo(132, BASE_H);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(62, 104, 158, 0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(995, 196);
  ctx.lineTo(995, BASE_H - 92);
  ctx.moveTo(1148, 196);
  ctx.lineTo(1148, BASE_H - 92);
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

function paintExperimentListPage(ctx, canvasW, canvasH, sims, { title, subtitle, pageLabel, side, showFooter, grainCount }) {
  const sx = canvasW / BASE_W;
  const sy = canvasH / BASE_H;
  ctx.save();
  ctx.scale(sx, sy);

  const fontHeading = '"Cinzel", Georgia, serif';
  const fontHand = '"Patrick Hand", "Segoe Print", cursive';
  const fontMono = '"JetBrains Mono", monospace';

  paintRuledPage(ctx, side, grainCount);

  const drawBoldHand = (text, x, y, strokeW = 1.0) => {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  // Page Title & Subtitle
  ctx.textAlign = 'left';
  ctx.fillStyle = '#121822';
  ctx.font = `700 50px ${fontHeading}`;
  ctx.fillText(title, 160, 108);

  ctx.fillStyle = '#403428';
  ctx.font = `600 24px ${fontMono}`;
  ctx.fillText(subtitle, 162, 158);

  // Column headers
  ctx.fillStyle = '#751c1c';
  ctx.font = `400 42px ${fontHand}`;
  ctx.textAlign = 'center';
  drawBoldHand('Sr.', 66, 262, 0.9);
  ctx.textAlign = 'left';
  drawBoldHand('List of Practicals', 162, 262, 0.9);
  ctx.textAlign = 'center';
  drawBoldHand('Table', 1072, 262, 0.9);
  drawBoldHand('CO', 1214, 262, 0.9);

  // Fountain-pen / blue-black India ink experiment rows
  sims.forEach((sim, i) => {
    const rowTop = ROW_START_Y + i * ROW_HEIGHT;
    const midY = rowTop + ROW_HEIGHT * 0.5;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#101b30';
    ctx.font = `400 50px ${fontHand}`;
    drawBoldHand(sim.index, 66, midY + 15, 1.15);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0e1729';
    ctx.font = `400 48px ${fontHand}`;
    const lines = wrapLines(ctx, sim.fullName, 792, 3);
    const lineStep = 56;
    const textBlockH = (lines.length - 1) * lineStep;
    const firstLineY = midY - textBlockH * 0.5 + (sim.status === 'live' ? -8 : 13);

    lines.forEach((line, li) => {
      drawBoldHand(line, 162, firstLineY + li * lineStep, 1.05);
    });

    // Authentic slightly tilted green rubber-stamp impression for LIVE labs
    if (sim.status === 'live') {
      const badgeY = firstLineY + (lines.length - 1) * lineStep + 42;
      ctx.save();
      ctx.translate(268, badgeY - 10);
      ctx.rotate(-0.028 + (i % 2 === 0 ? 0.014 : -0.012));
      ctx.strokeStyle = 'rgba(18, 86, 52, 0.78)';
      ctx.fillStyle = 'rgba(18, 86, 52, 0.08)';
      ctx.lineWidth = 3.0;
      ctx.strokeRect(-106, -18, 212, 36);
      ctx.fillRect(-106, -18, 212, 36);
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-101, -13, 202, 26);
      ctx.fillStyle = 'rgba(15, 74, 44, 0.84)';
      ctx.textAlign = 'center';
      ctx.font = `700 20px ${fontMono}`;
      ctx.fillText('● LIVE LAB', 0, 7);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = sim.status === 'live' ? '#125031' : '#14223a';
    ctx.font = `400 46px ${fontHand}`;
    drawBoldHand(`T-${sim.index}`, 1072, midY + 14, 1.1);

    ctx.fillStyle = '#2c3442';
    ctx.font = `400 46px ${fontHand}`;
    drawBoldHand(sim.co.replace('CO ', ''), 1214, midY + 14, 1.0);
  });

  if (showFooter) {
    const footY = ROW_START_Y + 4 * ROW_HEIGHT + 56;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#145232';
    ctx.font = `400 42px ${fontHand}`;
    drawBoldHand('→ Click or use ↑↓←→ + Enter to open any table', 162, footY + 18, 0.9);

    ctx.fillStyle = '#403428';
    ctx.font = `400 38px ${fontHand}`;
    drawBoldHand('or scroll further to tour all 09 classroom stations.', 162, footY + 74, 0.8);
  }

  ctx.fillStyle = '#403428';
  ctx.font = `600 23px ${fontMono}`;
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(pageLabel, side === 'left' ? 48 : BASE_W - 48, BASE_H - 36);

  ctx.restore();
}

export class TeacherRegister {
  constructor(qualityConfig = { id: 'standard' }) {
    this.group = new THREE.Group();
    this.group.name = 'TeacherLabRegister';

    this.pageW = 0.245;
    this.pageH = 0.325;
    const pageW = this.pageW;
    const pageH = this.pageH;
    const pageThickness = 0.022;
    const coverThickness = 0.0045;
    this._archHeight = 0.0082;

    this.leftSims = SIMS.slice(0, 5);
    this.rightSims = SIMS.slice(5, 9);
    this._specs = getQualitySpecs(qualityConfig?.id || 'standard');

    this.leftPageCanvas = document.createElement('canvas');
    this.leftPageCanvas.width = this._specs.w;
    this.leftPageCanvas.height = this._specs.h;
    this.leftPageTex = new THREE.CanvasTexture(this.leftPageCanvas);
    this.leftPageTex.colorSpace = THREE.SRGBColorSpace;
    this.leftPageTex.anisotropy = this._specs.aniso;

    this.rightPageCanvas = document.createElement('canvas');
    this.rightPageCanvas.width = this._specs.w;
    this.rightPageCanvas.height = this._specs.h;
    this.rightPageTex = new THREE.CanvasTexture(this.rightPageCanvas);
    this.rightPageTex.colorSpace = THREE.SRGBColorSpace;
    this.rightPageTex.anisotropy = this._specs.aniso;

    this.coverTextures = createCoverTextures();
    this.pageEdgeTex = createPageEdgeTexture();
    this.paperBumpTex = createPaperBumpTexture();

    this.coverBackMat = new THREE.MeshStandardMaterial({
      color: 0x172821,
      roughness: 0.72,
      metalness: 0.05,
      bumpMap: this._specs.bump ? this.coverTextures.bumpMap : null,
      bumpScale: 0.0025,
    });
    this.coverFrontMat = new THREE.MeshStandardMaterial({
      map: this.coverTextures.map,
      bumpMap: this._specs.bump ? this.coverTextures.bumpMap : null,
      bumpScale: 0.003,
      roughness: 0.58,
      metalness: 0.08,
    });
    this.paperEdgeMat = new THREE.MeshStandardMaterial({
      map: this.pageEdgeTex,
      roughness: 0.9,
      metalness: 0.0,
    });

    this.leftPageMat = new THREE.MeshStandardMaterial({
      map: this.leftPageTex,
      bumpMap: this._specs.bump ? this.paperBumpTex : null,
      bumpScale: 0.0014,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.rightPageMat = new THREE.MeshStandardMaterial({
      map: this.rightPageTex,
      bumpMap: this._specs.bump ? this.paperBumpTex : null,
      bumpScale: 0.0014,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // 1. Back hardcover board
    const backCover = new THREE.Mesh(
      new THREE.BoxGeometry(pageW + 0.015, coverThickness, pageH + 0.015),
      this.coverBackMat
    );
    backCover.position.set(pageW / 2, coverThickness / 2, 0);
    backCover.castShadow = true;
    backCover.receiveShadow = true;
    this.group.add(backCover);

    // 2. Right paper block with striated page-edge texture
    const rightBlock = new THREE.Mesh(
      new THREE.BoxGeometry(pageW, pageThickness, pageH),
      this.paperEdgeMat
    );
    rightBlock.position.set(pageW / 2, coverThickness + pageThickness / 2, 0);
    rightBlock.castShadow = true;
    rightBlock.receiveShadow = true;
    this.group.add(rightBlock);

    // Curved interactive Right Page surface (arches naturally out of the center spine!)
    const rightPageGeo = createCurvedPageGeometry(pageW, pageH, this._archHeight, false);
    const rightPageMesh = new THREE.Mesh(rightPageGeo, this.rightPageMat);
    rightPageMesh.rotation.x = -Math.PI / 2;
    rightPageMesh.position.set(pageW / 2, coverThickness + pageThickness + 0.0012, 0);
    rightPageMesh.castShadow = false;
    rightPageMesh.receiveShadow = true;
    rightPageMesh.visible = false;
    rightPageMesh.userData = { interaction: 'register-page', side: 'right' };
    this.group.add(rightPageMesh);
    this.rightPageMesh = rightPageMesh;

    // 3. Rounded spine cylinder
    const spineGeo = new THREE.CylinderGeometry(
      (pageThickness + coverThickness * 2) * 0.56,
      (pageThickness + coverThickness * 2) * 0.56,
      pageH + 0.015,
      12
    );
    spineGeo.rotateX(Math.PI / 2);
    const spine = new THREE.Mesh(spineGeo, this.coverBackMat);
    spine.position.set(-0.002, (pageThickness + coverThickness * 2) / 2, 0);
    spine.castShadow = true;
    this.group.add(spine);

    // 4. Silk crimson bookmark ribbon draping out of the bottom spine onto the podium
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x8b1e24,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.004, coverThickness + pageThickness + 0.002, pageH * 0.25),
      new THREE.Vector3(0.012, coverThickness + pageThickness * 0.85, pageH * 0.52),
      new THREE.Vector3(0.018, 0.002, pageH * 0.58),
      new THREE.Vector3(0.022, 0.0015, pageH * 0.68),
    ]);
    const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 14, 0.0042, 4, false);
    ribbonGeo.scale(1.6, 0.22, 1.0);
    this.ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.ribbonMesh.castShadow = true;
    this.ribbonMesh.visible = this._specs.ribbon;
    this.group.add(this.ribbonMesh);

    // 5. Hinged front cover + curved inner Left Page
    this.coverPivot = new THREE.Group();
    this.coverPivot.position.set(0, coverThickness + pageThickness + coverThickness / 2 + 0.0036, 0);
    this.group.add(this.coverPivot);

    const frontCover = new THREE.Mesh(
      new THREE.BoxGeometry(pageW + 0.014, coverThickness, pageH + 0.014),
      [this.coverBackMat, this.coverBackMat, this.coverFrontMat, this.coverBackMat, this.coverBackMat, this.coverBackMat]
    );
    frontCover.position.set(pageW / 2, 0, 0);
    frontCover.castShadow = true;
    frontCover.receiveShadow = true;
    this.coverPivot.add(frontCover);

    // Delicate brass corner protectors on outer corners (visible in High mode)
    this.brassGroup = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a65b, metalness: 0.86, roughness: 0.26 });
    const cornerGeo = new THREE.BoxGeometry(0.022, coverThickness + 0.002, 0.022);
    [
      [pageW + 0.002, 0, -pageH / 2 + 0.002],
      [pageW + 0.002, 0, pageH / 2 - 0.002],
    ].forEach(([cx, cy, cz]) => {
      const cap = new THREE.Mesh(cornerGeo, brassMat);
      cap.position.set(cx, cy, cz);
      this.brassGroup.add(cap);
    });
    this.brassGroup.visible = this._specs.brass;
    this.coverPivot.add(this.brassGroup);

    // Curved Left Page surface (right-side-up basis when coverPivot.rotation.z ≈ π)
    const leftPageGeo = createCurvedPageGeometry(pageW, pageH, this._archHeight, true);
    const leftPageMesh = new THREE.Mesh(leftPageGeo, this.leftPageMat);
    const leftBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, -1, 0)
    );
    leftPageMesh.quaternion.setFromRotationMatrix(leftBasis);
    leftPageMesh.position.set(pageW / 2, -coverThickness / 2 - 0.0022, 0);
    leftPageMesh.castShadow = false;
    leftPageMesh.receiveShadow = true;
    leftPageMesh.visible = false;
    leftPageMesh.userData = { interaction: 'register-page', side: 'left' };
    this.coverPivot.add(leftPageMesh);
    this.leftPageMesh = leftPageMesh;

    // 6. Zero-allocation curved 3D row hover highlights (follow the exact page arch!)
    const rowWorldH = (ROW_HEIGHT / BASE_H) * pageH;
    const highlightMat = new THREE.MeshBasicMaterial({
      color: 0x216342,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    const leftHlGeo = createCurvedPageGeometry(pageW * 0.96, rowWorldH * 0.94, this._archHeight, true);
    this.leftHighlight = new THREE.Mesh(leftHlGeo, highlightMat);
    this.leftHighlight.quaternion.copy(leftPageMesh.quaternion);
    this.leftHighlight.position.set(pageW / 2, -coverThickness / 2 - 0.0038, 0);
    this.leftHighlight.visible = false;
    this.coverPivot.add(this.leftHighlight);

    const rightHlGeo = createCurvedPageGeometry(pageW * 0.96, rowWorldH * 0.94, this._archHeight, false);
    this.rightHighlight = new THREE.Mesh(rightHlGeo, highlightMat);
    this.rightHighlight.rotation.x = -Math.PI / 2;
    this.rightHighlight.position.set(pageW / 2, coverThickness + pageThickness + 0.0036, 0);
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
        .then(() => {
          const run = () => this._paintPages();
          if (typeof window.__simverseWhenScrollIdle === 'function') {
            window.__simverseWhenScrollIdle(run);
          } else {
            run();
          }
        })
        .catch(() => {});
    }
  }

  applyQuality(qualityConfig) {
    const nextSpecs = getQualitySpecs(qualityConfig?.id || 'standard');
    const resChanged = nextSpecs.w !== this._specs.w || nextSpecs.h !== this._specs.h;
    this._specs = nextSpecs;

    this.leftPageTex.anisotropy = nextSpecs.aniso;
    this.rightPageTex.anisotropy = nextSpecs.aniso;
    this.leftPageMat.bumpMap = nextSpecs.bump ? this.paperBumpTex : null;
    this.rightPageMat.bumpMap = nextSpecs.bump ? this.paperBumpTex : null;
    this.coverBackMat.bumpMap = nextSpecs.bump ? this.coverTextures.bumpMap : null;
    this.coverFrontMat.bumpMap = nextSpecs.bump ? this.coverTextures.bumpMap : null;
    this.leftPageMat.needsUpdate = true;
    this.rightPageMat.needsUpdate = true;
    this.coverBackMat.needsUpdate = true;
    this.coverFrontMat.needsUpdate = true;

    this.ribbonMesh.visible = nextSpecs.ribbon;
    this.brassGroup.visible = nextSpecs.brass;

    if (resChanged) {
      this.leftPageCanvas.width = nextSpecs.w;
      this.leftPageCanvas.height = nextSpecs.h;
      this.rightPageCanvas.width = nextSpecs.w;
      this.rightPageCanvas.height = nextSpecs.h;
      this._paintPages();
    }
  }

  _paintPages() {
    const { w, h, grainCount } = this._specs;
    paintExperimentListPage(this.leftPageCanvas.getContext('2d'), w, h, this.leftSims, {
      title: 'SimVerse Lab Register',
      subtitle: 'ENGINEERING MECHANICS · PRACTICALS 01 – 05',
      pageLabel: 'PAGE 01',
      side: 'left',
      showFooter: false,
      grainCount,
    });
    this.leftPageTex.needsUpdate = true;

    paintExperimentListPage(this.rightPageCanvas.getContext('2d'), w, h, this.rightSims, {
      title: 'List of Experiments',
      subtitle: 'ENGINEERING MECHANICS · PRACTICALS 06 – 09',
      pageLabel: 'PAGE 02',
      side: 'right',
      showFooter: true,
      grainCount,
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

    const canvasY = (1 - hit.uv.y) * BASE_H;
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
      const centerY = ROW_START_Y + (leftIdx + 0.5) * ROW_HEIGHT;
      this.leftHighlight.position.z = ((centerY / BASE_H) - 0.5) * this.pageH;
      this.leftHighlight.visible = true;
      return;
    }

    const rightIdx = this.rightSims.findIndex((s) => s.id === simId);
    if (rightIdx !== -1) {
      const centerY = ROW_START_Y + (rightIdx + 0.5) * ROW_HEIGHT;
      this.rightHighlight.position.z = ((centerY / BASE_H) - 0.5) * this.pageH;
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
    this.coverTextures.map.dispose();
    this.coverTextures.bumpMap.dispose();
    this.pageEdgeTex.dispose();
    this.paperBumpTex.dispose();
  }
}
