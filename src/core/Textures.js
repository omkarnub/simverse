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
  tex.anisotropy = 4;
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

  // Fine plaster pores & mineral grain (both diffuse & bump)
  for (let i = 0; i < 16000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const sz = rand() > 0.8 ? 2 : 1;
    const dark = rand() > 0.45;
    dCtx.fillStyle = dark ? 'rgba(65,62,56,0.11)' : 'rgba(252,250,245,0.09)';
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
    t.anisotropy = 4;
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
    t.anisotropy = 6;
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
  tex.anisotropy = 4;
  return tex;
}

/**
 * Framed Japanese brush calligraphy plaque above the chalkboard.
 */
export function createCalligraphyTexture(kanji = '力 学', subtitle = 'MECHANICS · SIMVERSE') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e8dec9';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#bdb093';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.fillStyle = '#1d1a16';
  ctx.font = 'bold 116px "Georgia", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kanji, 256, 118);

  ctx.fillStyle = '#7d3426';
  ctx.font = '600 20px "Courier New", monospace';
  ctx.fillText(subtitle, 256, 204);

  ctx.fillStyle = '#a83428';
  ctx.fillRect(422, 166, 34, 34);
  ctx.fillStyle = '#e8dec9';
  ctx.font = 'bold 18px serif';
  ctx.fillText('力', 439, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Woven linen curtain fabric texture with realistic cloth weave & vertical fold shadows.
 */
export function createCurtainTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ede4';
  ctx.fillRect(0, 0, 256, 512);

  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 14);
    const alpha = Math.max(0, -wave) * 0.22;
    ctx.fillStyle = `rgba(70,68,64,${alpha})`;
    ctx.fillRect(x, 0, 1, 512);
  }

  ctx.fillStyle = 'rgba(155,148,138,0.16)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  tex.anisotropy = 4;
  return tex;
}
