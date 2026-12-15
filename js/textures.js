import * as THREE from 'three';

/**
 * Procedural Classroom Textures (Morning Daylight + Optional Sunset Vista)
 * Zero external image assets; deterministic seeded generation.
 */

export const TUNING = {
  anisotropy: 8,
  seed: 7319,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTex(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = TUNING.anisotropy;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. Crisp Honey-Oak Parquet Classroom Floor (Albedo + Satin Roughness Map)
 */
export function createParquetFloorTextures(repeatX = 4, repeatY = 5) {
  const size = 1024;
  const rand = mulberry32(TUNING.seed + 11);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  ctx.fillStyle = '#b98958';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#757575';
  rctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 4;
  const plankH = size / rows;
  const plankW = size / cols;

  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (plankW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * plankW + offset;
      const y = row * plankH;

      const shift = Math.floor((rand() - 0.5) * 24);
      const r = Math.max(0, Math.min(255, 186 + shift));
      const g = Math.max(0, Math.min(255, 138 + Math.floor(shift * 0.78)));
      const b = Math.max(0, Math.min(255, 88 + Math.floor(shift * 0.52)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, plankW, plankH);

      const rv = Math.floor(96 + rand() * 36);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, plankW, plankH);

      for (let s = 0; s < 26; s++) {
        const gy = y + rand() * plankH;
        ctx.strokeStyle = rand() > 0.45
          ? `rgba(92, 56, 26, ${0.07 + rand() * 0.12})`
          : `rgba(246, 214, 174, ${0.05 + rand() * 0.08})`;
        ctx.lineWidth = 1 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + plankW * 0.33, gy + (rand() - 0.5) * 5,
          x + plankW * 0.66, gy + (rand() - 0.5) * 5,
          x + plankW, gy + (rand() - 0.5) * 4
        );
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(66, 40, 18, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 0.8, y + 0.8, plankW - 1.6, plankH - 1.6);
    }
  }

  return {
    map: makeTex(cCanvas, { repeatX, repeatY, srgb: true }),
    roughnessMap: makeTex(rCanvas, { repeatX, repeatY, srgb: false }),
  };
}

/**
 * 2. Natural Classroom Wood Grain (Desks, Chairs, Lockers, Cupboards, Doors)
 */
export function createWoodTexture(baseHex = '#c58b52', seedOffset = 27) {
  const size = 512;
  const rand = mulberry32(TUNING.seed + seedOffset);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 380; i++) {
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.45
      ? `rgba(74, 42, 18, ${0.05 + rand() * 0.12})`
      : `rgba(255, 232, 198, ${0.04 + rand() * 0.08})`;
    ctx.lineWidth = 0.8 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.33, y + (rand() - 0.5) * 12,
      size * 0.66, y + (rand() - 0.5) * 12,
      size, y + (rand() - 0.5) * 8
    );
    ctx.stroke();
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 3. Clean Off-White Matte Plaster Wall
 */
export function createPlasterWallTexture(repeatX = 4, repeatY = 1) {
  const size = 512;
  const rand = mulberry32(TUNING.seed + 41);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#dde0e2');
  g.addColorStop(0.55, '#e7e8e6');
  g.addColorStop(1, '#d8dad8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 7;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  return makeTex(canvas, { repeatX, repeatY, srgb: true });
}

/**
 * 4. Acoustic Classroom Ceiling Tile Grid
 */
export function createCeilingTileTexture(repeatX = 6, repeatY = 8) {
  const size = 512;
  const rand = mulberry32(TUNING.seed + 59);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e4e6e8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = 'rgba(110, 118, 128, 0.14)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  ctx.strokeStyle = 'rgba(130, 138, 148, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return makeTex(canvas, { repeatX, repeatY, srgb: true });
}

/**
 * 5. Round Wooden Classroom Wall Clock Face
 */
export function createClockFaceTexture() {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8f6f0';
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    ctx.strokeStyle = isHour ? '#222428' : '#7b8088';
    ctx.lineWidth = isHour ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (isHour ? 196 : 212), cy + Math.sin(a) * (isHour ? 196 : 212));
    ctx.lineTo(cx + Math.cos(a) * 228, cy + Math.sin(a) * 228);
    ctx.stroke();
  }

  ctx.font = '600 36px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#222428';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(String(h), cx + Math.cos(a) * 162, cy + Math.sin(a) * 162);
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 6. Cork Bulletin Board with Pinned Notices, Timetable & Lab Formulas
 */
export function createBulletinBoardTexture() {
  const size = 512;
  const rand = mulberry32(TUNING.seed + 77);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#b1875b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(72, 46, 22, 0.14)' : 'rgba(235, 205, 165, 0.14)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  const notes = [
    { x: 38, y: 42, w: 126, h: 158, col: '#f7f5ee', rot: -0.03, pin: '#d94c3d' },
    { x: 188, y: 52, w: 150, h: 175, col: '#ffffff', rot: 0.025, pin: '#2f78c4' },
    { x: 362, y: 46, w: 112, h: 126, col: '#fae7a8', rot: -0.05, pin: '#d94c3d' },
    { x: 56, y: 240, w: 136, h: 122, col: '#d4e8f8', rot: 0.04, pin: '#e08b36' },
    { x: 218, y: 266, w: 210, h: 174, col: '#f8f6f0', rot: -0.02, pin: '#2e8b57' },
  ];

  notes.forEach((n) => {
    ctx.save();
    ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
    ctx.rotate(n.rot);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(-n.w / 2 + 4, -n.h / 2 + 5, n.w, n.h);
    ctx.fillStyle = n.col;
    ctx.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);

    ctx.fillStyle = 'rgba(40, 48, 60, 0.34)';
    for (let l = 0; l < 6; l++) {
      ctx.fillRect(-n.w / 2 + 12, -n.h / 2 + 24 + l * 16, n.w * (0.45 + rand() * 0.35), 4);
    }

    ctx.fillStyle = n.pin;
    ctx.beginPath();
    ctx.arc(0, -n.h / 2 + 10, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  return makeTex(canvas, { srgb: true });
}

/**
 * 7. Framed Classroom Plaque above the Green Chalkboard
 */
export function createMottoPlaqueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f3eee2';
  ctx.fillRect(0, 0, 512, 220);
  ctx.strokeStyle = 'rgba(76, 56, 36, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, 480, 188);

  ctx.fillStyle = '#25211e';
  ctx.font = '600 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ENGINEERING MECHANICS · ROOM 204', 256, 94);

  ctx.fillStyle = '#685b4e';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('OBSERVE · MEASURE · VERIFY', 256, 142);

  return makeTex(canvas, { srgb: true });
}

/**
 * 8. Open Ruled Notebook Page Texture (for student desks)
 */
export function createNotebookPageTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8f6ef';
  ctx.fillRect(0, 0, 256, 256);

  // Center fold shadow
  const fold = ctx.createLinearGradient(118, 0, 138, 0);
  fold.addColorStop(0, 'rgba(0,0,0,0)');
  fold.addColorStop(0.5, 'rgba(0,0,0,0.18)');
  fold.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(118, 0, 20, 256);

  // Ruled lines
  ctx.strokeStyle = 'rgba(110, 155, 210, 0.38)';
  ctx.lineWidth = 1;
  for (let y = 26; y < 240; y += 16) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(118, y);
    ctx.moveTo(138, y);
    ctx.lineTo(244, y);
    ctx.stroke();
  }

  // Faux handwritten notes
  ctx.fillStyle = 'rgba(42, 48, 60, 0.55)';
  for (let y = 22; y < 200; y += 16) {
    ctx.fillRect(18, y, 52 + ((y * 17) % 44), 2.5);
    ctx.fillRect(144, y, 42 + ((y * 13) % 52), 2.5);
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 9. BRIGHT MORNING SKY VISTA (Primary default — crisp cerulean sky, cumulus clouds, trees & campus roof)
 */
export function createMorningSkyTexture() {
  const w = 1024;
  const h = 512;
  const rand = mulberry32(TUNING.seed + 101);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Crisp bright morning sky gradient (matching reference image 3)
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#2c7ad6');
  sky.addColorStop(0.38, '#66b2f2');
  sky.addColorStop(0.72, '#b6dffb');
  sky.addColorStop(1.0, '#eaf6ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Bright morning sun glow upper-center
  const sun = ctx.createRadialGradient(w * 0.44, h * 0.24, 8, w * 0.44, h * 0.24, 240);
  sun.addColorStop(0, 'rgba(255, 255, 245, 0.96)');
  sun.addColorStop(0.28, 'rgba(255, 248, 224, 0.45)');
  sun.addColorStop(1, 'rgba(255, 248, 224, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Fluffy bright white cumulus clouds
  const drawCloud = (cx, cy, scale) => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    const puffs = [[-36, 8, 28], [-12, -4, 36], [18, -8, 40], [46, 6, 30], [8, 12, 32]];
    puffs.forEach(([px, py, pr]) => {
      ctx.beginPath();
      ctx.arc(cx + px * scale, cy + py * scale, pr * scale, 0, Math.PI * 2);
      ctx.fill();
    });
  };
  drawCloud(180, 145, 1.3);
  drawCloud(560, 120, 1.6);
  drawCloud(840, 165, 1.25);
  drawCloud(360, 210, 0.95);

  // Distant blue-green hills
  ctx.fillStyle = '#6f96b8';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.quadraticCurveTo(w * 0.22, h * 0.58, w * 0.45, h * 0.74);
  ctx.quadraticCurveTo(w * 0.72, h * 0.56, w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  // Neighboring teal-tiled school roof & white facade (echoing reference image 3)
  ctx.fillStyle = '#2d7d7e';
  ctx.fillRect(0, h * 0.75, w, h * 0.08);
  ctx.fillStyle = '#eceef0';
  ctx.fillRect(0, h * 0.83, w, h * 0.17);
  ctx.fillStyle = '#9bb6cc';
  for (let x = 24; x < w; x += 72) {
    ctx.fillRect(x, h * 0.86, 48, 34);
  }

  // Sunlit green campus tree canopy along the left/right edges
  for (let i = 0; i < 42; i++) {
    const tx = i < 22 ? rand() * 240 : 760 + rand() * 260;
    const ty = h * 0.48 + rand() * 160;
    const tr = 18 + rand() * 34;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 178, 102, 0.9)' : 'rgba(72, 138, 76, 0.88)';
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 10. OPTIONAL GOLDEN-HOUR SUNSET SKY VISTA (activated by Morning/Sunset toggle)
 */
export function createSunsetSkyTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // GTA-6 Leonida / Vice golden-hour multi-stop sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#180d38');   // Deep twilight indigo zenith
  sky.addColorStop(0.22, '#4c1d63');  // Rich royal violet
  sky.addColorStop(0.44, '#b8326a');  // Vibrant Vice magenta-rose
  sky.addColorStop(0.64, '#f26241');  // Molten coral-tangerine
  sky.addColorStop(0.80, '#ffa93a');  // Blazing golden amber
  sky.addColorStop(0.92, '#ffe082');  // Sun-drenched gold horizon
  sky.addColorStop(1.0, '#fff3c4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Layered glowing sun disc & atmospheric bloom halo
  const sunX = w * 0.48;
  const sunY = h * 0.76;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 360);
  halo.addColorStop(0.0, 'rgba(255, 254, 240, 1.0)');
  halo.addColorStop(0.10, 'rgba(255, 238, 168, 0.96)');
  halo.addColorStop(0.26, 'rgba(255, 164, 72, 0.72)');
  halo.addColorStop(0.52, 'rgba(240, 82, 108, 0.32)');
  halo.addColorStop(0.82, 'rgba(130, 46, 128, 0.10)');
  halo.addColorStop(1.0, 'rgba(40, 18, 68, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Stylized backlit Vice cumulus cloud streaks (dark violet top, glowing coral-gold underside)
  const clouds = [
    [140, 180, 190, 26], [420, 145, 240, 30], [760, 195, 210, 28],
    [260, 255, 230, 22], [650, 265, 250, 24], [880, 240, 160, 20],
  ];
  for (const [cx, cy, rx, ry] of clouds) {
    // Glowing gold underside
    const cg = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    cg.addColorStop(0, 'rgba(54, 20, 74, 0.62)');
    cg.addColorStop(0.55, 'rgba(176, 48, 92, 0.50)');
    cg.addColorStop(1, 'rgba(255, 168, 82, 0.78)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant twilight campus skyline silhouette with warm sunlit edge
  ctx.fillStyle = '#241434';
  ctx.fillRect(0, h * 0.80, w, h * 0.20);
  ctx.fillStyle = '#311a44';
  ctx.fillRect(w * 0.08, h * 0.64, 150, h * 0.18);
  ctx.fillRect(w * 0.28, h * 0.69, 120, h * 0.13);
  ctx.fillRect(w * 0.62, h * 0.62, 190, h * 0.20);
  ctx.fillRect(w * 0.85, h * 0.68, 110, h * 0.14);

  // Tiny warm lit windows in distant campus buildings
  ctx.fillStyle = 'rgba(255, 214, 132, 0.72)';
  for (let bx of [0.10, 0.13, 0.16, 0.65, 0.69, 0.73, 0.77]) {
    for (let by of [0.68, 0.73]) {
      ctx.fillRect(w * bx, h * by, 10, 7);
    }
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 11. Subtle Film Grain Tile
 */
export function createGrainTexture() {
  const size = 256;
  const rand = mulberry32(TUNING.seed + 99);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(rand() * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 12. Ultra-fine Dust Mote Sprite (barely visible, never big floating pores)
 */
export function createDustTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return makeTex(canvas, { srgb: true });
}

/**
 * 13. Soft Radial Contact-Shadow AO Decal (grounds furniture & lab benches on the parquet floor)
 */
export function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(20, 14, 8, 0.62)');
  g.addColorStop(0.55, 'rgba(22, 15, 9, 0.34)');
  g.addColorStop(0.84, 'rgba(24, 16, 10, 0.09)');
  g.addColorStop(1, 'rgba(24, 16, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return makeTex(canvas, { srgb: true });
}

/**
 * 14. Brass Protractor Arc Texture (0° to 60° ticks every 2°, labels every 10°)
 */
export function createProtractorTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = 44;
  const cy = size - 44;
  const rOuter = 432;
  const rInner = 342;

  // Quarter-arc brass band (0° to 65°)
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, -Math.PI * 0.36, 0.02);
  ctx.arc(cx, cy, rInner, 0.02, -Math.PI * 0.36, true);
  ctx.closePath();

  const grad = ctx.createLinearGradient(cx, cy - rOuter, cx + rOuter, cy);
  grad.addColorStop(0, '#d8b468');
  grad.addColorStop(0.5, '#c49b4e');
  grad.addColorStop(1, '#e0c078');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#6f511c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Degree ticks every 2°
  for (let deg = 0; deg <= 60; deg += 2) {
    const rad = (-deg * Math.PI) / 180;
    const isMajor = deg % 10 === 0;
    const isMid = deg % 5 === 0;
    const len = isMajor ? 34 : isMid ? 22 : 13;
    const x0 = cx + Math.cos(rad) * (rOuter - 4);
    const y0 = cy + Math.sin(rad) * (rOuter - 4);
    const x1 = cx + Math.cos(rad) * (rOuter - 4 - len);
    const y1 = cy + Math.sin(rad) * (rOuter - 4 - len);

    ctx.strokeStyle = '#2a1d0a';
    ctx.lineWidth = isMajor ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    if (isMajor) {
      const lx = cx + Math.cos(rad) * (rInner + 28);
      const ly = cy + Math.sin(rad) * (rInner + 28);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rad);
      ctx.fillStyle = '#221706';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  return makeTex(canvas, { srgb: true });
}

/**
 * 15. Vertical 1.0m Steel Lab Ruler Texture (cm ticks every 1/5/10 cm)
 */
export function createRulerTexture() {
  const w = 160;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Brushed stainless steel strip
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#cfd6de');
  grad.addColorStop(0.45, '#e8edf2');
  grad.addColorStop(1, '#bcc5cf');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#5e6a77';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const pad = 28;
  const usable = h - pad * 2;
  for (let cm = 0; cm <= 100; cm++) {
    const y = h - pad - (cm / 100) * usable;
    const isMajor = cm % 10 === 0;
    const isMid = cm % 5 === 0;
    const len = isMajor ? 56 : isMid ? 38 : 22;

    ctx.strokeStyle = '#1c2430';
    ctx.lineWidth = isMajor ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.lineTo(6 + len, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#18202c';
      ctx.font = '700 24px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${cm}`, 70, y);
    }
  }

  ctx.fillStyle = '#334155';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('cm', 118, 22);

  return makeTex(canvas, { srgb: true });
}

/**
 * 16. Crisp Floating Station Label Plate Texture
 */
export function createStationLabelTexture(index, title, accentHex = '#ff8a4c') {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rounded dark glass pill
  const r = 22;
  ctx.fillStyle = 'rgba(14, 18, 26, 0.86)';
  ctx.beginPath();
  ctx.moveTo(r, 8);
  ctx.lineTo(w - r, 8);
  ctx.quadraticCurveTo(w - 8, 8, w - 8, r);
  ctx.lineTo(w - 8, h - r);
  ctx.quadraticCurveTo(w - 8, h - 8, w - r, h - 8);
  ctx.lineTo(r, h - 8);
  ctx.quadraticCurveTo(8, h - 8, 8, h - r);
  ctx.lineTo(8, r);
  ctx.quadraticCurveTo(8, 8, r, 8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Accent dot + station index
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(42, 46, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = accentHex;
  ctx.fillText(`STATION ${index} · CLICK TO OPEN`, 64, 53);

  ctx.font = '600 34px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#f5f7fb';
  ctx.fillText(title, 34, 98);

  return makeTex(canvas, { srgb: true });
}
