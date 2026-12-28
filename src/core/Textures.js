import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Photorealistic dark-walnut Japanese classroom parquet / narrow plank floorboards
 * (matching the deep rich wood grain & high-contrast specular reflections of real classrooms).
 * Returns paired diffuse, roughness, and high-frequency bump maps.
 */
export function createWoodFloorTextures() {
  const w = 1024;
  const h = 1024;
  const diffC = makeCanvas(w, h);
  const roughC = makeCanvas(w, h);
  const bumpC = makeCanvas(w, h);

  const dCtx = diffC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const bCtx = bumpC.getContext('2d');

  dCtx.fillStyle = '#785034';
  dCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Classic Japanese school parquet-strip grid (deep warm walnut & oak tones, never cartoon orange)
  const plankCols = 14;
  const pw = w / plankCols;
  const palette = ['#7e5538', '#724b30', '#885d3e', '#694329', '#785034', '#6e472d'];

  let seed = 77;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let col = 0; col < plankCols; col++) {
    const x = col * pw;
    const joints = 3 + Math.floor(rand() * 2);
    const offset = rand() * (h / joints);

    for (let j = -1; j <= joints; j++) {
      const y0 = j * (h / joints) + offset;
      const ph = h / joints;

      dCtx.fillStyle = palette[Math.floor(rand() * palette.length)];
      dCtx.fillRect(x + 1.5, y0 + 1.5, pw - 3, ph - 3);

      // Realistic per-plank varnish wear: satin-matte in shaded areas, catches crisp sunlight glare
      const rVal = Math.floor(54 + rand() * 52); // ~0.21 - 0.42
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(x + 1.5, y0 + 1.5, pw - 3, ph - 3);

      // High-frequency wood grain fibers + micro-pores
      for (let g = 0; g < 26; g++) {
        const gx = x + 2 + rand() * (pw - 4);
        const dark = rand() > 0.45;
        dCtx.fillStyle = dark ? 'rgba(28,15,7,0.20)' : 'rgba(175,130,90,0.10)';
        dCtx.fillRect(gx, y0 + 2, 1 + rand() * 1.5, ph - 4);
        bCtx.fillStyle = dark ? 'rgba(72,72,72,0.45)' : 'rgba(175,175,175,0.35)';
        bCtx.fillRect(gx, y0 + 2, 1, ph - 4);
        rCtx.fillStyle = dark ? 'rgba(130,130,130,0.25)' : 'rgba(45,45,45,0.20)';
        rCtx.fillRect(gx, y0 + 2, 1.5, ph - 4);
      }

      // Subtle wear scuff patches
      if (rand() > 0.55) {
        const sx = x + rand() * pw;
        const sy = y0 + rand() * ph;
        const sg = rCtx.createRadialGradient(sx, sy, 4, sx, sy, 36);
        sg.addColorStop(0, 'rgba(175,175,175,0.32)');
        sg.addColorStop(1, 'rgba(175,175,175,0)');
        rCtx.fillStyle = sg;
        rCtx.fillRect(sx - 36, sy - 36, 72, 72);
      }

      // Deep beveled plank joints
      dCtx.fillStyle = 'rgba(42,24,12,0.55)';
      dCtx.fillRect(x, y0, pw, 2.5);
      rCtx.fillStyle = '#e0e0e0';
      rCtx.fillRect(x, y0, pw, 2.5);
      bCtx.fillStyle = '#141414';
      bCtx.fillRect(x, y0, pw, 2.5);
    }

    dCtx.fillStyle = 'rgba(40,22,10,0.58)';
    dCtx.fillRect(x, 0, 2.5, h);
    rCtx.fillStyle = '#e4e4e4';
    rCtx.fillRect(x, 0, 2.5, h);
    bCtx.fillStyle = '#121212';
    bCtx.fillRect(x, 0, 2.5, h);
  }

  const configure = (canvas, isSRGB) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.4, 4.0);
    tex.anisotropy = 8;
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(diffC, true),
    roughnessMap: configure(roughC, false),
    bumpMap: configure(bumpC, false),
  };
}

/**
 * Rich realistic wood dado / wainscoting panels with grain & recessed groove bump.
 */
export function createWoodPanelTexture(baseHex = '#6c482e', accentHex = '#5b3b24') {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const strips = 6;
  const sw = 512 / strips;
  for (let i = 0; i < strips; i++) {
    ctx.fillStyle = i % 2 === 0 ? baseHex : accentHex;
    ctx.globalAlpha = 0.42;
    ctx.fillRect(i * sw, 0, sw, 512);
    ctx.globalAlpha = 1;

    for (let g = 0; g < 22; g++) {
      ctx.fillStyle = g % 2 === 0 ? 'rgba(22,10,4,0.13)' : 'rgba(215,175,135,0.06)';
      ctx.fillRect(i * sw + ((g * 7.3) % sw), 0, 1.5, 512);
    }

    ctx.fillStyle = 'rgba(20,10,4,0.58)';
    ctx.fillRect(i * sw, 0, 2.5, 512);
  }

  // Deep top/bottom contact AO along trim & floor
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(0,0,0,0.32)');
  grad.addColorStop(0.14, 'rgba(0,0,0,0)');
  grad.addColorStop(0.82, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.44)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Photorealistic raw Japanese classroom plaster wall with micro-pores, subtle stucco grain,
 * mottled tonal variation, and paired bump + roughness maps (eliminates smooth plastic look!).
 */
export function createWallPlasterTextures() {
  const w = 512;
  const h = 512;
  const diffC = makeCanvas(w, h);
  const bumpC = makeCanvas(w, h);
  const roughC = makeCanvas(w, h);

  const dCtx = diffC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rCtx = roughC.getContext('2d');

  // Neutral matte concrete-plaster ivory-grey (matches photorealistic references!)
  dCtx.fillStyle = '#dad7cf';
  dCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#d8d8d8'; // ~0.85 matte plaster roughness
  rCtx.fillRect(0, 0, w, h);

  // Broad subtle tonal mottling (real aged painted plaster is never one flat hex value)
  let seed = 313;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let m = 0; m < 28; m++) {
    const mx = rand() * w;
    const my = rand() * h;
    const mr = 45 + rand() * 85;
    const mg = dCtx.createRadialGradient(mx, my, 4, mx, my, mr);
    const shade = rand() > 0.5 ? 'rgba(92,88,80,0.06)' : 'rgba(248,246,240,0.06)';
    mg.addColorStop(0, shade);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    dCtx.fillStyle = mg;
    dCtx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Soft, restrained painted-plaster micro-grain (avoids noisy high-frequency speckle)
  for (let i = 0; i < 5500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const sz = rand() > 0.72 ? 2 : 1;
    const dark = rand() > 0.48;
    dCtx.fillStyle = dark ? 'rgba(72,68,62,0.045)' : 'rgba(252,250,245,0.04)';
    dCtx.fillRect(x, y, sz, sz);
    bCtx.fillStyle = dark ? 'rgba(42,42,42,0.55)' : 'rgba(205,205,205,0.45)';
    bCtx.fillRect(x, y, sz, sz);
    rCtx.fillStyle = dark ? 'rgba(245,245,245,0.35)' : 'rgba(180,180,180,0.25)';
    rCtx.fillRect(x, y, sz, sz);
  }

  // Deep realistic ceiling-cove and baseboard contact shading
  const grad = dCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(35,36,40,0.12)');
  grad.addColorStop(0.16, 'rgba(24,26,32,0.05)');
  grad.addColorStop(0.84, 'rgba(24,26,32,0.02)');
  grad.addColorStop(1, 'rgba(48,38,28,0.10)');
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, w, h);

  const wrap = (canvas, isSRGB) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: wrap(diffC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

/**
 * Keep backwards-compatible single-texture wrapper if anything imports it.
 */
export function createWallPlasterTexture() {
  return createWallPlasterTextures().map;
}

/**
 * Photorealistic Japanese acoustic mineral-fiber ceiling tiles with deep pinhole pores & bevel bump.
 */
export function createCeilingTileTextures() {
  const w = 512;
  const h = 512;
  const diffC = makeCanvas(w, h);
  const bumpC = makeCanvas(w, h);

  const dCtx = diffC.getContext('2d');
  const bCtx = bumpC.getContext('2d');

  dCtx.fillStyle = '#b6b1a8';
  dCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, w, h);

  const cells = 4;
  const step = w / cells;
  let seed = 909;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      // Slight per-tile tonal variation
      const v = Math.floor(172 + rand() * 14);
      dCtx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      dCtx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);

      // Dense acoustic mineral-fiber pinholes & worm-fissure pores
      for (let d = 0; d < 140; d++) {
        const dx = x * step + 6 + rand() * (step - 12);
        const dy = y * step + 6 + rand() * (step - 12);
        const pr = rand() > 0.72 ? 2.2 : 1.2;
        dCtx.fillStyle = 'rgba(42,40,38,0.28)';
        dCtx.fillRect(dx, dy, pr, pr);
        bCtx.fillStyle = '#242424';
        bCtx.fillRect(dx, dy, pr, pr);
      }

      // Recessed tile grid bevel
      dCtx.strokeStyle = 'rgba(46,45,42,0.55)';
      dCtx.lineWidth = 2.5;
      dCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);
      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);
    }
  }

  const wrap = (canvas, isSRGB) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4.8, 5.6);
    t.anisotropy = 8;
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: wrap(diffC, true),
    bumpMap: wrap(bumpC, false),
  };
}

export function createCeilingTileTexture() {
  return createCeilingTileTextures().map;
}

/**
 * Dense, authentic hand-drawn Engineering Mechanics green chalkboard (2048x1024).
 */
export function createChalkboardTexture() {
  const c = makeCanvas(2048, 1024);
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 2048, 1024);
  bg.addColorStop(0, '#224637');
  bg.addColorStop(0.5, '#1d3e31');
  bg.addColorStop(1, '#183428');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 1024);

  // Chalk dust & eraser smears
  for (let i = 0; i < 65; i++) {
    const x = (i * 173) % 2048;
    const y = 90 + ((i * 119) % 820);
    const rx = 110 + (i % 6) * 48;
    const ry = 36 + (i % 5) * 22;
    const rad = ctx.createRadialGradient(x, y, 8, x, y, rx);
    rad.addColorStop(0, 'rgba(232,240,234,0.065)');
    rad.addColorStop(1, 'rgba(232,240,234,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  }

  ctx.strokeStyle = 'rgba(10,24,18,0.48)';
  ctx.lineWidth = 3;
  [680, 1365].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 1024);
    ctx.stroke();
  });

  ctx.fillStyle = 'rgba(246,248,242,0.88)';
  ctx.font = '600 44px "Georgia", serif';
  ctx.fillText('SIMVERSE  ·  ENGINEERING MECHANICS LAB', 82, 104);

  ctx.strokeStyle = 'rgba(246,248,242,0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(80, 126);
  ctx.lineTo(1540, 126);
  ctx.stroke();

  // Section 01: Friction
  ctx.fillStyle = 'rgba(255,224,158,0.88)';
  ctx.font = '600 32px "Courier New", monospace';
  ctx.fillText('01. FRICTION (μ = tan θ)', 90, 200);

  ctx.strokeStyle = 'rgba(244,248,242,0.84)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(115, 535);
  ctx.lineTo(545, 535);
  ctx.lineTo(545, 305);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(115, 535, 76, -0.49, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,224,158,0.88)';
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('θ', 202, 518);

  ctx.save();
  ctx.translate(335, 418);
  ctx.rotate(-0.49);
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 4;
  ctx.strokeRect(-48, -68, 96, 68);
  ctx.strokeStyle = '#9bd4ff';
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(0, -150);
  ctx.lineTo(-10, -134);
  ctx.moveTo(0, -150);
  ctx.lineTo(10, -134);
  ctx.stroke();
  ctx.fillStyle = '#9bd4ff';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('N', 12, -132);
  ctx.strokeStyle = '#ffb38a';
  ctx.beginPath();
  ctx.moveTo(48, -32);
  ctx.lineTo(140, -32);
  ctx.lineTo(124, -42);
  ctx.moveTo(140, -32);
  ctx.lineTo(124, -22);
  ctx.stroke();
  ctx.fillStyle = '#ffb38a';
  ctx.fillText('f = μN', 66, -48);
  ctx.restore();

  ctx.fillStyle = 'rgba(240,245,238,0.82)';
  ctx.font = '28px "Courier New", monospace';
  ctx.fillText('ΣFx = mg sinθ - μN = 0', 105, 620);
  ctx.fillText('ΣFy = N - mg cosθ = 0', 105, 666);
  ctx.fillStyle = 'rgba(255,224,158,0.92)';
  ctx.fillText('⇒  μ_s = tan(θ_crit)', 105, 720);

  // Section 02: Restitution
  ctx.fillStyle = 'rgba(154,230,192,0.88)';
  ctx.font = '600 32px "Courier New", monospace';
  ctx.fillText('02. RESTITUTION (e)', 735, 200);

  ctx.strokeStyle = 'rgba(244,248,242,0.78)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(740, 480);
  ctx.lineTo(1275, 480);
  ctx.stroke();

  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = '#9ae6c0';
  ctx.beginPath();
  ctx.moveTo(810, 260);
  ctx.lineTo(810, 480);
  ctx.quadraticCurveTo(915, 270, 1020, 480);
  ctx.quadraticCurveTo(1095, 360, 1170, 480);
  ctx.stroke();
  ctx.setLineDash([]);

  [[810, 260], [915, 375], [1095, 420]].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx, by, 17, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  ctx.fillStyle = 'rgba(240,245,238,0.84)';
  ctx.font = '28px "Courier New", monospace';
  ctx.fillText('h₀', 762, 365);
  ctx.fillText('h₁', 902, 338);
  ctx.fillText('e = (v₂ - v₁) / (u₁ - u₂) = √(h₁/h₀)', 735, 545);

  // Section 03: Polygon of Forces
  ctx.fillStyle = 'rgba(255,212,130,0.88)';
  ctx.font = '600 32px "Courier New", monospace';
  ctx.fillText('03. POLYGON OF FORCES (ΣF = 0)', 735, 640);

  const pts = [
    [820, 875],
    [1015, 895],
    [1145, 790],
    [1065, 695],
    [860, 725],
  ];
  ctx.strokeStyle = '#ffd482';
  ctx.lineWidth = 4;
  ctx.beginPath();
  pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = 'rgba(246,248,242,0.84)';
  ctx.font = '26px Georgia, serif';
  ctx.fillText('F₁', 915, 922);
  ctx.fillText('F₂', 1105, 862);
  ctx.fillText('F₃', 1125, 738);
  ctx.fillText('F₄', 955, 698);
  ctx.fillText('F₅', 795, 805);
  ctx.fillStyle = '#9ae6c0';
  ctx.font = '28px "Courier New", monospace';
  ctx.fillText('R = 0 (Closed)', 1178, 822);

  // Right Roster
  ctx.strokeStyle = 'rgba(246,248,242,0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1570, 95);
  ctx.lineTo(1570, 920);
  ctx.stroke();

  ctx.fillStyle = 'rgba(246,248,242,0.84)';
  ctx.font = '600 34px "Georgia", serif';
  ctx.fillText('日直 · LAB SCHEDULE', 1615, 130);

  ctx.font = '26px "Courier New", monospace';
  const rows = [
    ['01', 'Friction Ramp', 'LIVE'],
    ['02', 'Restitution', 'LIVE'],
    ['03', 'Force Polygon', 'LIVE'],
    ['04', 'Projectile', 'SOON'],
    ['05', 'Truss Joints', 'SOON'],
    ['06', 'Inertia Ixx', 'SOON'],
    ['07', 'Belt Friction', 'SOON'],
    ['08', 'Beam SFD/BMD', 'SOON'],
    ['09', 'Work–Energy', 'SOON'],
  ];
  rows.forEach(([num, name, status], idx) => {
    const y = 210 + idx * 72;
    ctx.fillStyle = status === 'LIVE' ? '#ffe09c' : 'rgba(220,232,224,0.48)';
    ctx.fillText(`${num}  ${name}`, 1615, y);
    ctx.fillStyle = status === 'LIVE' ? '#8ce0b2' : 'rgba(220,232,224,0.35)';
    ctx.fillText(status, 1900, y);
  });

  ctx.fillStyle = 'rgba(240,245,238,0.48)';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Click any hero desk apparatus to inspect & launch the lab.', 92, 952);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Authentic classroom cork notice board with micro-grain cork texture, timetables & memos.
 */
export function createNoticeBoardTexture(variant = 'right') {
  const c = makeCanvas(512, 640);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8e6844';
  ctx.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 8000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(55,34,16,0.16)' : 'rgba(215,180,138,0.12)';
    ctx.fillRect((i * 59) % 512, (i * 113) % 640, 2, 2);
  }

  const drawSheet = (x, y, w, h, bg, tilt, pin, headerBg, isGrid = false) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(20,12,6,0.34)';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    if (headerBg) {
      ctx.fillStyle = headerBg;
      ctx.fillRect(-w / 2 + 8, -h / 2 + 10, w - 16, 18);
    }
    if (isGrid) {
      ctx.strokeStyle = 'rgba(60,70,85,0.32)';
      ctx.lineWidth = 1.5;
      for (let gx = 10; gx < w - 10; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + gx, -h / 2 + 36);
        ctx.lineTo(-w / 2 + gx, h / 2 - 12);
        ctx.stroke();
      }
      for (let gy = 36; gy < h - 12; gy += 22) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 10, -h / 2 + gy);
        ctx.lineTo(w / 2 - 10, -h / 2 + gy);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(50,55,65,0.42)';
      for (let ly = 38; ly < h - 14; ly += 13) {
        const lw = (w - 22) * (0.58 + ((ly * 17) % 38) / 100);
        ctx.fillRect(-w / 2 + 10, -h / 2 + ly, lw, 4);
      }
    }
    ctx.fillStyle = pin;
    ctx.beginPath();
    ctx.arc(0, -h / 2 + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (variant === 'right') {
    drawSheet(28, 34, 240, 210, '#ebe7de', -0.015, '#b84236', '#355473', true);
    drawSheet(292, 42, 185, 230, '#e3e8ec', 0.02, '#3b6d9c', '#2e634e', false);
    drawSheet(40, 286, 175, 240, '#dfd0ba', 0.025, '#c47d28', '#9e4234', false);
    drawSheet(245, 295, 92, 92, '#ead888', -0.04, '#b84236', null, false);
    drawSheet(355, 310, 118, 155, '#ece8e0', 0.01, '#3b6d9c', '#4e5a6b', false);
    drawSheet(248, 425, 102, 112, '#e3c8c2', 0.03, '#2e634e', null, false);
  } else {
    drawSheet(34, 38, 215, 245, '#ece8e0', 0.015, '#3b6d9c', '#7d462f', true);
    drawSheet(274, 48, 198, 185, '#ece1cc', -0.02, '#b84236', '#38634d', false);
    drawSheet(48, 318, 165, 215, '#dfe5e8', -0.015, '#c48d28', '#334a63', false);
    drawSheet(238, 268, 105, 100, '#ead888', 0.035, '#b84236', null, false);
    drawSheet(356, 292, 122, 195, '#ebe7dc', -0.025, '#3b6d9c', '#6e4560', false);
    drawSheet(244, 405, 98, 110, '#ceddd2', -0.02, '#c47d28', null, false);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Right-wall cork notice board displaying the SimVerse contributors as
 * messy, overlapping, authentically lived-in classroom posters mixed with
 * real everyday notices, sticky notes, tape scraps, pinholes, and doodles.
 *
 * Returns `{ map, bumpMap, pins }` so ChalkboardStage can mount real 3D
 * pushpins at the exact matching normalized (u, v) board coordinates.
 */
export function createContributorsBoardTexture() {
  const W = 2048;
  const H = 2048;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');

  const bc = makeCanvas(1024, 1024);
  const bctx = bc.getContext('2d');

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = typeof window !== 'undefined' && window.innerWidth <= 768 ? 4 : 16;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = 8;

  const pins = [];
  const HAND_FONT = '"Patrick Hand", "Segoe Print", "Comic Sans MS", cursive';

  function paintBoard(collectPins = false) {
    if (collectPins) pins.length = 0;

    // Deterministic PRNG so layout & grime look identical on initial paint and font repaint
    let seed = 42071;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const drawMarkerText = (text, x, y, strokeW = 1.6) => {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    // Reset bump
    bctx.fillStyle = '#404040';
    bctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 16000; i++) {
      const bx = Math.floor(rand() * 1024);
      const by = Math.floor(rand() * 1024);
      const v = 45 + Math.floor(rand() * 48);
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(bx, by, 2 + (i % 2), 2 + (i % 2));
    }

    // 1. Aged natural corkboard with multi-scale speckles
    ctx.fillStyle = '#8b623d';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 48000; i++) {
      const x = Math.floor(rand() * W);
      const y = Math.floor(rand() * H);
      const s = 2 + Math.floor(rand() * 4);
      const r = rand();
      ctx.fillStyle =
        r < 0.36
          ? 'rgba(48,28,12,0.18)'
          : r < 0.68
            ? 'rgba(218,182,138,0.14)'
            : 'rgba(116,78,42,0.16)';
      ctx.fillRect(x, y, s, s);
    }

    // Sun-faded ghost rectangles & scattered pinholes
    for (let i = 0; i < 140; i++) {
      const px = 40 + rand() * (W - 80);
      const py = 40 + rand() * (H - 80);
      ctx.fillStyle = 'rgba(24,13,5,0.46)';
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + rand() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const drawTape = (x, y, w, h, rot, alpha = 0.54) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(24,14,6,0.14)';
      ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
      ctx.fillStyle = `rgba(232,218,182,${alpha})`;
      ctx.beginPath();
      const jag = 6;
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w / 2, -h / 2);
      for (let k = 0; k <= jag; k++) {
        ctx.lineTo(w / 2 + (k % 2 === 0 ? 5 : -3), -h / 2 + (h * k) / jag);
      }
      ctx.lineTo(-w / 2, h / 2);
      for (let k = jag; k >= 0; k--) {
        ctx.lineTo(-w / 2 + (k % 2 === 0 ? -5 : 3), -h / 2 + (h * k) / jag);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const registerPin = (x, y, colorHex, drawFlatShadow = true) => {
      if (collectPins) pins.push({ u: x / W, v: 1 - y / H, color: colorHex });
      if (drawFlatShadow) {
        ctx.save();
        ctx.fillStyle = 'rgba(18,10,4,0.34)';
        ctx.beginPath();
        ctx.arc(x + 7, y + 9, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const addPaperGrain = (x, y, w, h, count = 240, crease = false) => {
      for (let i = 0; i < count; i++) {
        const px = x + rand() * w;
        const py = y + rand() * h;
        ctx.fillStyle = rand() < 0.5 ? 'rgba(92,76,56,0.045)' : 'rgba(255,255,255,0.16)';
        ctx.fillRect(px, py, 2 + (i % 2), 2);
      }
      if (crease) {
        ctx.save();
        ctx.strokeStyle = 'rgba(40,30,18,0.11)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.52);
        ctx.lineTo(x + w, y + h * 0.48);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.52 + 3);
        ctx.lineTo(x + w, y + h * 0.48 + 3);
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawPaperBase = (x, y, w, h, rot, bg, { dogEar = false, crease = false, ruled = false, grid = false } = {}) => {
      bctx.save();
      bctx.translate((x / W) * 1024, (y / H) * 1024);
      bctx.rotate(rot);
      bctx.fillStyle = '#a8a8a8';
      bctx.fillRect((-w / 2 / W) * 1024, (-h / 2 / H) * 1024, (w / W) * 1024, (h / H) * 1024);
      bctx.restore();

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      ctx.fillStyle = 'rgba(18,10,4,0.19)';
      ctx.fillRect(-w / 2 + 12, -h / 2 + 18, w + 4, h + 4);
      ctx.fillStyle = 'rgba(18,10,4,0.29)';
      ctx.fillRect(-w / 2 + 7, -h / 2 + 10, w, h);

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w / 2, -h / 2);
      if (dogEar) {
        const f = 46;
        ctx.lineTo(w / 2, h / 2 - f);
        ctx.lineTo(w / 2 - f, h / 2);
      } else {
        ctx.lineTo(w / 2, h / 2);
      }
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      ctx.fill();

      const edgeG = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      edgeG.addColorStop(0, 'rgba(255,255,255,0.12)');
      edgeG.addColorStop(0.65, 'rgba(0,0,0,0)');
      edgeG.addColorStop(1, 'rgba(55,40,22,0.13)');
      ctx.fillStyle = edgeG;
      ctx.fill();

      if (ruled) {
        ctx.strokeStyle = 'rgba(72,110,162,0.25)';
        ctx.lineWidth = 2;
        for (let ry = -h / 2 + 54; ry < h / 2 - 20; ry += 38) {
          ctx.beginPath();
          ctx.moveTo(-w / 2 + 18, ry);
          ctx.lineTo(w / 2 - 18, ry);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(182,70,66,0.26)';
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 56, -h / 2 + 10);
        ctx.lineTo(-w / 2 + 56, h / 2 - 10);
        ctx.stroke();
      }

      if (grid) {
        ctx.strokeStyle = 'rgba(70,115,130,0.18)';
        ctx.lineWidth = 1.6;
        for (let gx = -w / 2 + 24; gx < w / 2 - 12; gx += 32) {
          ctx.beginPath();
          ctx.moveTo(gx, -h / 2 + 12);
          ctx.lineTo(gx, h / 2 - 12);
          ctx.stroke();
        }
        for (let gy = -h / 2 + 24; gy < h / 2 - 12; gy += 32) {
          ctx.beginPath();
          ctx.moveTo(-w / 2 + 12, gy);
          ctx.lineTo(w / 2 - 12, gy);
          ctx.stroke();
        }
      }

      addPaperGrain(-w / 2, -h / 2, w, h, 220, crease);
      ctx.strokeStyle = 'rgba(42,32,20,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -h / 2, w, h);

      if (dogEar) {
        const f = 46;
        ctx.fillStyle = '#ddd3be';
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2 - f);
        ctx.lineTo(w / 2 - f, h / 2 - f);
        ctx.lineTo(w / 2 - f, h / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,30,18,0.22)';
        ctx.stroke();
      }

      ctx.restore();
    };

    // =========================================================================
    // 2. DENSE BACKGROUND "REAL CLASSROOM STUFF" (fills almost every inch of cork!)
    // =========================================================================

    // Big faded poster backing sheet (left)
    drawPaperBase(410, 1020, 660, 920, -0.04, '#e5dcc8', { ruled: true, crease: true });

    // Big faded poster backing sheet (right)
    drawPaperBase(1610, 1060, 680, 980, 0.035, '#e2e6e8', { grid: true, crease: true });

    // Center kraft folder sheet
    drawPaperBase(1020, 1020, 740, 1280, -0.015, '#dec8a6', { crease: true });

    // Graph-paper FBD doodle sheet (top-left)
    drawPaperBase(275, 290, 480, 460, -0.09, '#eef1ea', { grid: true, crease: true });
    ctx.save();
    ctx.translate(275, 290);
    ctx.rotate(-0.09);
    ctx.strokeStyle = 'rgba(38,52,72,0.58)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-140, 75);
    ctx.lineTo(130, 75);
    ctx.lineTo(130, -55);
    ctx.closePath();
    ctx.stroke();
    ctx.save();
    ctx.translate(4, 14);
    ctx.rotate(-0.46);
    ctx.strokeRect(-26, -34, 52, 34);
    ctx.restore();
    ctx.fillStyle = 'rgba(40,52,72,0.62)';
    ctx.font = `400 32px ${HAND_FONT}`;
    ctx.fillText('μ = tan θ', -155, -135);
    ctx.fillText('FBD sketch', -150, 145);
    ctx.restore();
    registerPin(120, 105, 0xb83c32);

    // Top-right corner reserved cleanly for the Project Mentor card (drawn below).

    // Left edge yellow sticky
    drawPaperBase(165, 650, 270, 250, -0.14, '#f0df8a', {});
    ctx.save();
    ctx.translate(165, 650);
    ctx.rotate(-0.14);
    ctx.fillStyle = 'rgba(58,46,20,0.72)';
    ctx.textAlign = 'center';
    ctx.font = `400 34px ${HAND_FONT}`;
    ctx.fillText('EXAM:', 0, -24);
    ctx.fillText('28th!', 0, 20);
    ctx.restore();

    // Right edge pink sticky
    drawPaperBase(1865, 765, 280, 260, 0.13, '#efd0cc', {});
    ctx.save();
    ctx.translate(1865, 765);
    ctx.rotate(0.13);
    ctx.fillStyle = 'rgba(98,32,30,0.72)';
    ctx.textAlign = 'center';
    ctx.font = `400 32px ${HAND_FONT}`;
    ctx.fillText('bring', 0, -22);
    ctx.fillText('calc!!', 0, 20);
    ctx.restore();
    registerPin(1860, 660, 0xb83c32);

    // Left edge ruled note
    drawPaperBase(170, 1280, 310, 350, 0.08, '#f5efe0', { ruled: true });
    ctx.save();
    ctx.translate(170, 1280);
    ctx.rotate(0.08);
    ctx.fillStyle = 'rgba(42,58,88,0.68)';
    ctx.font = `400 30px ${HAND_FONT}`;
    ctx.fillText('Room 204', -100, -78);
    ctx.fillText('key @ desk', -102, -32);
    ctx.fillText('return by 5', -104, 16);
    ctx.fillText('pls!', -96, 62);
    ctx.restore();

    // Bottom-left faded pink DO NOT REMOVE slip
    drawPaperBase(245, 1815, 360, 260, -0.08, '#ebd0cc', {});
    ctx.save();
    ctx.translate(245, 1815);
    ctx.rotate(-0.08);
    ctx.fillStyle = 'rgba(130,38,34,0.72)';
    ctx.textAlign = 'center';
    ctx.font = `400 40px ${HAND_FONT}`;
    drawMarkerText('DO NOT', 0, -22, 1.0);
    drawMarkerText('REMOVE', 0, 26, 1.0);
    ctx.restore();
    registerPin(178, 1712, 0xc48d28);

    // Bottom-right green sticky
    drawPaperBase(1835, 1785, 300, 260, 0.11, '#d1e4c3', {});
    ctx.save();
    ctx.translate(1835, 1785);
    ctx.rotate(0.11);
    ctx.fillStyle = 'rgba(38,62,40,0.72)';
    ctx.textAlign = 'center';
    ctx.font = `400 34px ${HAND_FONT}`;
    ctx.fillText('reset ramp', 0, -18);
    ctx.fillText('weights!', 0, 26);
    ctx.restore();
    registerPin(1830, 1680, 0x3b7857);

    // Right edge blue memo slip
    drawPaperBase(1860, 1280, 300, 320, -0.10, '#d5e4ee', { ruled: true });
    ctx.save();
    ctx.translate(1860, 1280);
    ctx.rotate(-0.10);
    ctx.fillStyle = 'rgba(34,58,84,0.70)';
    ctx.font = `400 30px ${HAND_FONT}`;
    ctx.fillText('borrow', -88, -50);
    ctx.fillText('Vernier?', -92, -6);
    ctx.fillText('— Lab A', -88, 42);
    ctx.restore();

    // Bottom-center truss doodle card
    drawPaperBase(1025, 1870, 560, 220, -0.025, '#f2ecda', { grid: true });
    ctx.save();
    ctx.translate(1025, 1870);
    ctx.rotate(-0.025);
    ctx.strokeStyle = 'rgba(46,52,60,0.58)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-190, 48);
    ctx.lineTo(-40, -52);
    ctx.lineTo(110, 48);
    ctx.closePath();
    ctx.moveTo(-40, -52);
    ctx.lineTo(-40, 48);
    ctx.stroke();
    ctx.fillStyle = 'rgba(55,50,42,0.58)';
    ctx.font = `400 28px ${HAND_FONT}`;
    ctx.fillText('EM LAB · TERM 2026', -40, 82);
    ctx.restore();

    // Extra masking tape scraps on background
    drawTape(315, 1560, 120, 32, 0.34, 0.44);
    drawTape(1715, 1545, 118, 30, -0.46, 0.44);
    drawTape(1020, 1980, 140, 32, 0.06, 0.42);

    // =========================================================================
    // 3. TOP HEADER STRIP: "CONTRIBUTORS" (off-center, tilted, ripped tape)
    // =========================================================================
    drawPaperBase(735, 195, 840, 180, -0.048, '#f3e8ce', { crease: true });
    ctx.save();
    ctx.translate(735, 195);
    ctx.rotate(-0.048);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1b1f26';
    ctx.font = `400 92px ${HAND_FONT}`;
    drawMarkerText('CONTRIBUTORS', 0, 12, 2.2);
    ctx.fillStyle = 'rgba(44, 38, 30, 0.76)';
    ctx.font = `400 34px ${HAND_FONT}`;
    ctx.fillText('simverse · engineering mechanics lab', 0, 66);
    ctx.restore();
    drawTape(330, 138, 124, 34, -0.62, 0.64);
    drawTape(1140, 102, 124, 34, 0.36, 0.62);
    registerPin(732, 122, 0xb83c32);

    // =========================================================================
    // 4. TRULY SCATTERED, MESSY HANDWRITTEN CONTRIBUTOR NOTES (ZERO GRID!)
    //    (Names BIG & bold handwritten, topics tiny & dimmed caption)
    // =========================================================================
    const drawContributorNote = ({
      x,
      y,
      w,
      h,
      rot,
      bg,
      name,
      caption,
      pinColor,
      accentStrip = null,
      ruled = false,
      grid = false,
      crease = false,
      dogEar = false,
      tapeCorner = null,
      coffeeRing = false,
      nameSize = 78,
      inkColor = '#171b22',
      extraPin = null,
      doodleUnderline = false,
      twoLine = false,
      badge = null,
      captionSize = 38,
    }) => {
      drawPaperBase(x, y, w, h, rot, bg, { ruled, grid, crease, dogEar });

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      if (badge) {
        ctx.fillStyle = accentStrip || '#2c4159';
        ctx.fillRect(-w / 2, -h / 2, w, 52);
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.font = `400 32px ${HAND_FONT}`;
        drawMarkerText(badge, 0, -h / 2 + 37, 0.9);
      } else if (accentStrip) {
        ctx.fillStyle = accentStrip;
        ctx.fillRect(-w / 2, -h / 2, w, 18);
      }

      if (coffeeRing) {
        ctx.save();
        ctx.strokeStyle = 'rgba(130,86,44,0.16)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(w * 0.28, h * 0.22, 68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(130,86,44,0.10)';
        ctx.beginPath();
        ctx.arc(w * 0.28 + 3, h * 0.22 - 2, 64, 0.2, 4.1);
        ctx.stroke();
        ctx.restore();
      }

      // Handwritten bold name
      ctx.textAlign = 'center';
      ctx.fillStyle = inkColor;
      ctx.font = `400 ${nameSize}px ${HAND_FONT}`;
      const badgeOffset = badge ? 20 : 0;
      if (twoLine) {
        const parts = name.split(' ');
        drawMarkerText(parts[0], 0, -34 + badgeOffset, 2.0);
        drawMarkerText(parts.slice(1).join(' '), 0, 36 + badgeOffset, 2.0);
      } else {
        drawMarkerText(name, 0, -4 + badgeOffset, 2.0);
      }

      // Optional hand-drawn pen underline
      if (doodleUnderline) {
        ctx.save();
        ctx.strokeStyle = accentStrip || 'rgba(40,46,56,0.48)';
        ctx.lineWidth = 4;
        const uy = (twoLine ? 54 : 18) + badgeOffset;
        ctx.beginPath();
        ctx.moveTo(-w * 0.30, uy);
        ctx.quadraticCurveTo(0, uy + 9, w * 0.30, uy - 4);
        ctx.stroke();
        ctx.restore();
      }

      // Clearly legible handwritten role/experiment caption (auto-fitted to card width)
      let cSize = captionSize;
      ctx.font = `400 ${cSize}px ${HAND_FONT}`;
      const maxCapW = w - 52;
      while (cSize > 26 && ctx.measureText(caption).width > maxCapW) {
        cSize -= 2;
        ctx.font = `400 ${cSize}px ${HAND_FONT}`;
      }
      ctx.fillStyle = 'rgba(26, 32, 42, 0.80)';
      ctx.fillText(caption, 0, h * 0.35 + (badge ? 4 : 0));

      ctx.restore();

      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const localPx = badge ? -w * 0.41 : 0;
      const localPy = -h / 2 + 26;
      registerPin(
        x + localPx * cosR - localPy * sinR,
        y + localPx * sinR + localPy * cosR,
        pinColor
      );

      if (extraPin) {
        registerPin(x + extraPin.x * cosR - extraPin.y * sinR, y + extraPin.x * sinR + extraPin.y * cosR, extraPin.color);
      }

      if (tapeCorner) {
        const tx = tapeCorner === 'left' ? -w / 2 + 20 : w / 2 - 20;
        const ty = -h / 2 + 10;
        const tRot = rot + (tapeCorner === 'left' ? -0.62 : 0.62);
        drawTape(x + tx * cosR - ty * sinR, y + tx * sinR + ty * cosR, 102, 28, tRot, 0.6);
      }
    };

    // Completely asymmetric, scattered positions (no rows, no columns!)
    // 0. Project Mentor — prominently pinned in the top-right corner
    drawContributorNote({
      x: 1625,
      y: 220,
      w: 635,
      h: 258,
      rot: 0.048,
      bg: '#f7efd8',
      badge: 'PROJECT MENTOR',
      name: 'AVINASH CHAVAN',
      caption: 'Dept. of Engineering Mechanics',
      pinColor: 0xc4922c,
      accentStrip: '#2c4159',
      crease: true,
      doodleUnderline: true,
      tapeCorner: 'right',
      nameSize: 72,
      captionSize: 38,
      inkColor: '#172230',
    });

    // 1. Wide upper-right slanted sheet (tucked cleanly below Project Mentor card)
    drawContributorNote({
      x: 1465,
      y: 555,
      w: 695,
      h: 275,
      rot: 0.095,
      bg: '#ecf2f6',
      name: 'HARSHIT SANKHE',
      caption: 'beam reaction · restitution · impulse momentum',
      pinColor: 0x3b6d9c,
      ruled: true,
      tapeCorner: 'left',
      nameSize: 78,
      inkColor: '#1a2738',
    });

    // 2. Hero off-center upper-left poster
    drawContributorNote({
      x: 565,
      y: 590,
      w: 710,
      h: 300,
      rot: -0.095,
      bg: '#f7f0e0',
      name: 'OMKAR SINGH',
      caption: 'coefficient of friction · classroom 3d model',
      pinColor: 0xb83c32,
      accentStrip: '#963f32',
      crease: true,
      coffeeRing: true,
      tapeCorner: 'right',
      doodleUnderline: true,
      nameSize: 88,
      inkColor: '#1b1d24',
    });

    // 3. Tall narrow sticky-style card tucked mid-right
    drawContributorNote({
      x: 1620,
      y: 975,
      w: 495,
      h: 375,
      rot: -0.145,
      bg: '#f7f0c8',
      name: 'SHRAVANI SHINDE',
      caption: "lami's theorem",
      pinColor: 0x3b7857,
      crease: true,
      twoLine: true,
      doodleUnderline: true,
      nameSize: 78,
      inkColor: '#282218',
    });

    // 4. Angled square-ish note near dead-center!
    drawContributorNote({
      x: 1030,
      y: 970,
      w: 525,
      h: 330,
      rot: 0.088,
      bg: '#edf4ea',
      name: 'PRANAV KOTKAR',
      caption: 'bell crank lever',
      pinColor: 0xc4922c,
      accentStrip: '#39694f',
      dogEar: true,
      twoLine: true,
      nameSize: 78,
      inkColor: '#1c2b22',
    });

    // 5. Lower-left leaning sharply inward
    drawContributorNote({
      x: 420,
      y: 1125,
      w: 520,
      h: 340,
      rot: -0.132,
      bg: '#e9f2f0',
      name: 'JEET MACCHI',
      caption: 'support reactions for trusses',
      pinColor: 0x2f757a,
      grid: true,
      tapeCorner: 'right',
      twoLine: true,
      nameSize: 82,
      inkColor: '#16282a',
    });

    // 6. Wide horizontal banner slapped across lower-right
    drawContributorNote({
      x: 1385,
      y: 1410,
      w: 715,
      h: 255,
      rot: 0.072,
      bg: '#f7ece2',
      name: 'DIVYANGANA PATIL',
      caption: 'projectile motion',
      pinColor: 0xc46233,
      accentStrip: '#a3522d',
      crease: true,
      nameSize: 74,
      inkColor: '#2b1c17',
    });

    // 7. Big angled sheet bottom-left-center
    drawContributorNote({
      x: 615,
      y: 1595,
      w: 735,
      h: 265,
      rot: 0.064,
      bg: '#f2ecf4',
      name: 'PUSHKAR BHANGALE',
      caption: 'polygon law of forces',
      pinColor: 0x745487,
      tapeCorner: 'left',
      extraPin: { x: 300, y: 82, color: 0xb83c32 },
      nameSize: 72,
      inkColor: '#261e2e',
    });

    // 8. Small crisp card pinned crookedly near bottom-right corner
    drawContributorNote({
      x: 1515,
      y: 1710,
      w: 560,
      h: 255,
      rot: -0.088,
      bg: '#f5efe4',
      name: 'KARTIK GUPTA',
      caption: 'icr slider crank mechanism',
      pinColor: 0x415063,
      ruled: true,
      dogEar: true,
      doodleUnderline: true,
      nameSize: 74,
      inkColor: '#1d242d',
    });



    // Soft wooden-frame ambient occlusion vignette along all 4 inner edges
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.30, W * 0.5, H * 0.5, W * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(20,10,3,0.40)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(20,10,3,0.44)';
    ctx.lineWidth = 36;
    ctx.strokeRect(0, 0, W, H);

    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
  }

  paintBoard(true);

  // Re-render automatically once handwritten Patrick Hand webfont finishes loading (never mid-scroll)
  if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
    document.fonts
      .load('400 72px "Patrick Hand"')
      .then(() => {
        const run = () => paintBoard(false);
        if (typeof window !== 'undefined' && typeof window.__simverseWhenScrollIdle === 'function') {
          window.__simverseWhenScrollIdle(run);
        } else {
          run();
        }
      })
      .catch(() => {});
  }

  return { map, bumpMap, pins };
}

/**
 * Framed English motto/subject plaque above the chalkboard.
 */
export function createCalligraphyTexture(title = 'MECHANICS', subtitle = 'STATICS · KINEMATICS · KINETICS') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ede5d2';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle parchment grain
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,74,52,0.035)' : 'rgba(255,255,255,0.12)';
    ctx.fillRect((i * 73) % 512, (i * 131) % 256, 2, 2);
  }

  // Classic double inner frame
  ctx.strokeStyle = '#9c8d71';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.strokeStyle = 'rgba(125, 52, 38, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, 464, 208);

  ctx.fillStyle = '#1d1a16';
  ctx.font = '700 62px "Georgia", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 108);

  // Thin horizontal accent rule
  ctx.strokeStyle = 'rgba(125, 52, 38, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(118, 152);
  ctx.lineTo(394, 152);
  ctx.stroke();

  ctx.fillStyle = '#6f2e22';
  ctx.font = '600 17px "Courier New", monospace';
  ctx.fillText(subtitle, 256, 186);

  // Small crisp English lab seal ("EM")
  ctx.fillStyle = '#8f3227';
  ctx.fillRect(428, 168, 36, 36);
  ctx.fillStyle = '#ede5d2';
  ctx.font = '700 16px "Georgia", serif';
  ctx.fillText('EM', 446, 187);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Woven linen curtain fabric texture with realistic cloth weave & vertical fold shadows.
 */
export function createCurtainTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');

  // Subtle vertical backlit gradient (slightly brighter middle, softly weighted top header & bottom hem)
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  vGrad.addColorStop(0.0, '#e3ddd2');
  vGrad.addColorStop(0.07, '#f4efe6');
  vGrad.addColorStop(0.55, '#f7f3eb');
  vGrad.addColorStop(0.92, '#ece6da');
  vGrad.addColorStop(1.0, '#ded7c9');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Deeper asymmetric vertical pleat troughs + warm sunlit ridge crests
  for (let x = 0; x < 256; x++) {
    const u = x / 256;
    const primary = Math.sin(u * Math.PI * 10);
    const secondary = 0.28 * Math.sin(u * Math.PI * 20 + 0.65);
    const fold = primary + secondary;
    if (fold < 0) {
      const trough = Math.min(1, -fold / 1.25);
      const alpha = Math.pow(trough, 1.15) * 0.36;
      ctx.fillStyle = `rgba(56,50,44,${alpha.toFixed(3)})`;
      ctx.fillRect(x, 0, 1, 512);
    } else {
      const crest = Math.min(1, fold / 1.25);
      const hiAlpha = Math.pow(crest, 1.4) * 0.22;
      ctx.fillStyle = `rgba(255,252,244,${hiAlpha.toFixed(3)})`;
      ctx.fillRect(x, 0, 1, 512);
    }
  }

  // Top header pinch-pleat tape & weighted bottom hem seam
  ctx.fillStyle = 'rgba(72,66,58,0.16)';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = 'rgba(65,60,52,0.22)';
  ctx.fillRect(0, 22, 256, 2);
  ctx.fillStyle = 'rgba(65,60,52,0.18)';
  ctx.fillRect(0, 488, 256, 2);
  ctx.fillStyle = 'rgba(72,66,58,0.10)';
  ctx.fillRect(0, 490, 256, 22);

  // Fine sheer linen cross-weave
  ctx.fillStyle = 'rgba(145,138,128,0.12)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.fillStyle = 'rgba(135,128,118,0.06)';
  for (let x = 0; x < 256; x += 4) {
    ctx.fillRect(x, 0, 1, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Photorealistic overexposed sunlit atmospheric sky (soft luminous window blowout
 * matching real indoor photography where sunlit windows glow brightly against moody interiors).
 */
export function createSkyTexture(preset) {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, preset.skyTop);
  grad.addColorStop(0.32, preset.skyTop);
  grad.addColorStop(0.50, preset.skyMid);
  grad.addColorStop(0.66, preset.skyHorizon);
  grad.addColorStop(1.0, preset.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const sunX = 285;
  const sunY = preset.id === 'golden' ? 290 : 235;
  const sunRad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 360);
  sunRad.addColorStop(0.0, preset.id === 'golden' ? 'rgba(255,248,230,0.88)' : 'rgba(255,255,252,0.82)');
  sunRad.addColorStop(0.38, preset.id === 'golden' ? 'rgba(255,228,185,0.48)' : 'rgba(242,250,255,0.42)');
  sunRad.addColorStop(0.75, preset.id === 'golden' ? 'rgba(255,195,145,0.12)' : 'rgba(215,238,255,0.10)');
  sunRad.addColorStop(1.0, 'rgba(255,220,180,0)');
  ctx.fillStyle = sunRad;
  ctx.fillRect(0, 0, 1024, 512);

  const drawSoftCloudBank = (cx, cy, spreadX, spreadY) => {
    const puffs = [
      [-0.85, 0.22, 0.55],
      [-0.35, -0.10, 0.68],
      [0.20, -0.04, 0.62],
      [0.75, 0.18, 0.52],
      [0.0, 0.28, 0.65],
    ];
    puffs.forEach(([ox, oy, r]) => {
      const px = cx + ox * spreadX;
      const py = cy + oy * spreadY;
      const rad = r * spreadX * 0.72;
      const g = ctx.createRadialGradient(px, py - rad * 0.15, rad * 0.08, px, py, rad);
      g.addColorStop(0.0, preset.id === 'golden' ? 'rgba(255,245,226,0.68)' : 'rgba(255,255,255,0.74)');
      g.addColorStop(0.55, preset.id === 'golden' ? 'rgba(255,224,190,0.28)' : 'rgba(235,246,255,0.30)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  };

  drawSoftCloudBank(165, 252, 145, 58);
  drawSoftCloudBank(420, 240, 165, 62);
  drawSoftCloudBank(685, 258, 150, 56);
  drawSoftCloudBank(910, 242, 135, 54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft circular bokeh dot for sunlit floating dust motes.
 */
export function createDustMoteTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,248,225,1.0)');
  g.addColorStop(0.35, 'rgba(255,232,190,0.58)');
  g.addColorStop(1.0, 'rgba(255,220,165,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Ultra-soft radial contact shadow texture placed beneath every desk, chair, and podium.
 */
export function createContactShadowTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(10,8,12,0.68)');
  g.addColorStop(0.55, 'rgba(10,8,12,0.28)');
  g.addColorStop(1.0, 'rgba(10,8,12,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * Pure luminance (black-to-white) feathered alpha map for volumetric sunlight shafts.
 */
export function createSunbeamAlphaTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const vFade = Math.sin((y / 255) * Math.PI);
    const vWeight = Math.pow(vFade, 1.5);
    for (let x = 0; x < 256; x++) {
      const t = x / 255;
      const hWeight = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2)) * Math.pow(1 - t, 1.65);
      const lum = Math.floor(Math.max(0, Math.min(1, vWeight * hWeight * 1.25)) * 255);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  return new THREE.CanvasTexture(c);
}

/**
 * Long back-wall classroom bulletin board featuring Japanese student calligraphy strips,
 * hand-sketched mechanics diagrams, and class artwork.
 */
export function createBackBoardTexture() {
  const c = makeCanvas(1024, 384);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#364d44';
  ctx.fillRect(0, 0, 1024, 384);
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(18,28,22,0.14)' : 'rgba(220,235,225,0.06)';
    ctx.fillRect((i * 83) % 1024, (i * 131) % 384, 2, 2);
  }

  const kanjis = ['静力学', '動力学', '摩 擦', '平 衡'];
  kanjis.forEach((txt, idx) => {
    const x = 38 + idx * 105;
    const y = 44 + (idx % 2) * 8;
    ctx.fillStyle = 'rgba(15,24,20,0.35)';
    ctx.fillRect(x + 4, y + 5, 76, 286);
    ctx.fillStyle = '#ece4d0';
    ctx.fillRect(x, y, 76, 286);
    ctx.fillStyle = '#1d1b18';
    ctx.font = 'bold 34px "Georgia", serif';
    ctx.textAlign = 'center';
    [...txt.replace(/\s/g, '')].forEach((ch, ci) => {
      ctx.fillText(ch, x + 38, y + 66 + ci * 74);
    });
    ctx.fillStyle = '#a83428';
    ctx.fillRect(x + 14, y + 252, 14, 14);
    ctx.fillStyle = '#b84236';
    ctx.beginPath();
    ctx.arc(x + 38, y + 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  const cards = [
    { x: 488, y: 42, w: 225, h: 145, bg: '#ebe7de', hdr: '#355473' },
    { x: 742, y: 38, w: 238, h: 162, bg: '#e3e8ec', hdr: '#2e634e' },
    { x: 498, y: 206, w: 195, h: 138, bg: '#ece1cc', hdr: '#9e4234' },
    { x: 722, y: 218, w: 250, h: 128, bg: '#ebe7de', hdr: '#504564' },
  ];
  cards.forEach((cd, idx) => {
    ctx.fillStyle = 'rgba(15,24,20,0.34)';
    ctx.fillRect(cd.x + 4, cd.y + 5, cd.w, cd.h);
    ctx.fillStyle = cd.bg;
    ctx.fillRect(cd.x, cd.y, cd.w, cd.h);
    ctx.fillStyle = cd.hdr;
    ctx.fillRect(cd.x + 10, cd.y + 12, cd.w - 20, 14);
    ctx.strokeStyle = 'rgba(45,55,65,0.45)';
    ctx.lineWidth = 2;
    if (idx % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(cd.x + 26, cd.y + cd.h - 24);
      ctx.lineTo(cd.x + cd.w - 28, cd.y + cd.h - 24);
      ctx.lineTo(cd.x + cd.w / 2, cd.y + 42);
      ctx.closePath();
      ctx.stroke();
    } else {
      for (let ly = 40; ly < cd.h - 16; ly += 14) {
        ctx.fillStyle = 'rgba(55,62,72,0.38)';
        ctx.fillRect(cd.x + 14, cd.y + ly, cd.w - 34, 4);
      }
    }
    ctx.fillStyle = idx % 2 === 0 ? '#3b6d9c' : '#c47d28';
    ctx.beginPath();
    ctx.arc(cd.x + cd.w / 2, cd.y + 8, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
