import * as THREE from 'three';

/**
 * SIMVERSE — Progressive Green Chalkboard Engine (Director's Cut)
 * - Progress 0.00 -> 0.36 (auto-plays on entrance!): writes "SimVerse" in natural
 *   human chalk handwriting across the center of the bigger greenboard + underline.
 * - Progress 0.36 -> 1.00 (scroll-driven): draws Friction FBD (left), Restitution
 *   Bounce Trajectory (right), and Polygon of Forces closed vector loop (upper center).
 * - 12-checkpoint snapshot cache guarantees stutter-free backward scrolling.
 */

export const TUNING = {
  width: 2048,
  height: 680,
  anisotropy: 8,
  stepPx: 3.4,
  checkpointCount: 12,
};

function chalkMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleSmoothCurve(pts, stepPx) {
  if (pts.length < 2) return pts;
  const dense = [];
  const segsPerSpan = 12;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < segsPerSpan; s++) {
      const t = s / segsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      dense.push([x, y]);
    }
  }
  dense.push(pts[pts.length - 1]);

  const out = [dense[0]];
  let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    acc += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    if (acc >= stepPx) {
      out.push(dense[i]);
      acc = 0;
    }
  }
  return out;
}

function sampleLine(pts, stepPx) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(len / stepPx));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function sampleArc(cx, cy, r, a0, a1, stepPx) {
  const len = Math.abs(a1 - a0) * r;
  const steps = Math.max(8, Math.ceil(len / stepPx));
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

function buildHandwrittenSimVerse(ox, oy) {
  const strokes = [];
  const pushSmooth = (pts, rad = 8.4, col = '#f6f4ec') =>
    strokes.push({
      points: sampleSmoothCurve(
        pts.map(([x, y]) => [ox + x, oy + y]),
        TUNING.stepPx
      ),
      radius: rad,
      color: col,
    });

  // 'S'
  pushSmooth([
    [88, 22], [68, 8], [38, 12], [18, 30], [16, 56], [36, 78],
    [76, 98], [94, 126], [84, 158], [52, 174], [18, 168], [6, 150],
  ], 9.4);
  // 'i'
  pushSmooth([[128, 72], [122, 118], [118, 164], [128, 170]], 8.0);
  pushSmooth([[133, 42], [136, 47]], 8.8);
  // 'm'
  pushSmooth([
    [154, 168], [160, 112], [164, 76], [178, 74], [192, 92], [194, 166],
    [198, 108], [214, 76], [232, 78], [240, 106], [242, 166],
    [248, 108], [266, 76], [284, 82], [290, 118], [292, 164], [304, 166],
  ], 8.0);
  // 'V'
  pushSmooth([
    [330, 18], [346, 86], [366, 168], [372, 172], [404, 96], [440, 14],
  ], 9.2);
  // 'e'
  pushSmooth([
    [438, 124], [472, 118], [496, 102], [494, 80], [472, 72],
    [446, 86], [434, 124], [444, 158], [472, 170], [502, 158],
  ], 8.0);
  // 'r'
  pushSmooth([
    [526, 168], [532, 116], [536, 78], [546, 98], [562, 76], [582, 78],
  ], 8.0);
  // 's'
  pushSmooth([
    [644, 86], [628, 74], [604, 78], [596, 94], [612, 112],
    [642, 126], [648, 148], [632, 168], [602, 170], [588, 156],
  ], 8.0);
  // 'e'
  pushSmooth([
    [668, 124], [702, 118], [724, 102], [722, 80], [700, 72],
    [674, 86], [664, 124], [674, 158], [702, 170], [738, 154],
  ], 8.0);

  // Double flourish chalk underline
  pushSmooth([
    [22, 204], [210, 198], [440, 194], [640, 198], [748, 206],
  ], 5.6, '#ffe59c');
  pushSmooth([
    [130, 224], [360, 219], [590, 222], [670, 226],
  ], 4.0, '#ffe59c');

  return strokes;
}

function buildPhysicsStrokes() {
  const strokes = [];
  const addLine = (pts, rad = 4.2, col = '#f1efe6') =>
    strokes.push({ points: sampleLine(pts, TUNING.stepPx), radius: rad, color: col });
  const addSmooth = (pts, rad = 4.2, col = '#f1efe6') =>
    strokes.push({ points: sampleSmoothCurve(pts, TUNING.stepPx), radius: rad, color: col });
  const addArc = (cx, cy, r, a0, a1, rad = 4.2, col = '#f1efe6') =>
    strokes.push({ points: sampleArc(cx, cy, r, a0, a1, TUNING.stepPx), radius: rad, color: col });

  // 1. LEFT: Inclined Plane + Pulley FBD
  addLine([[95, 520], [520, 520], [520, 275], [95, 520]], 4.6, '#f2f0e6');
  addArc(95, 520, 72, -0.51, 0, 3.6, '#ffe59c');
  addLine([
    [242, 437], [330, 387], [298, 330], [210, 380], [242, 437],
  ], 4.8, '#f5f3ea');
  addLine([[270, 384], [228, 275]], 4.0, '#ffe59c');
  addLine([[270, 384], [270, 496]], 4.0, '#a8dcff');
  addLine([[314, 358], [402, 308]], 4.0, '#ffb49a');
  addArc(536, 260, 24, 0, Math.PI * 2, 4.0, '#f1efe6');
  addLine([[314, 358], [524, 240]], 3.2, '#e6e4dc');
  addLine([[560, 260], [560, 405]], 3.2, '#e6e4dc');
  addLine([[540, 405], [580, 405], [580, 456], [540, 456], [540, 405]], 4.0, '#f2f0e6');

  // 2. RIGHT: Restitution Bounce Trajectory
  addLine([[1430, 530], [1960, 530]], 4.6, '#f2f0e6');
  addLine([[1475, 530], [1475, 235]], 3.6, '#e2e0d6');
  addArc(1525, 258, 18, 0, Math.PI * 2, 4.2, '#ffb49a');
  addLine([[1525, 282], [1525, 518]], 3.4, '#ffe59c');
  addSmooth([[1525, 526], [1570, 360], [1620, 326], [1670, 360], [1715, 526]], 4.4, '#9cf5be');
  addSmooth([[1715, 526], [1750, 424], [1787, 404], [1823, 424], [1857, 526]], 4.2, '#9cf5be');
  addSmooth([[1857, 526], [1881, 466], [1905, 456], [1929, 466], [1951, 526]], 3.8, '#9cf5be');

  // 3. UPPER CENTER: Law of Polygon of Forces Closed Vector Loop (F1 + F2 + F3 + F4 = 0)
  addLine([[910, 152], [1040, 146], [1110, 86], [985, 68], [910, 152]], 3.8, '#ffe59c');

  return strokes;
}

export function createChalkboardEngine({ tagline = 'Walk in. Pick an experiment. Run it.' } = {}) {
  const W = TUNING.width;
  const H = TUNING.height;

  // Deep rich forest-green slate (not washed out!)
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const bctx = baseCanvas.getContext('2d');
  const rand = chalkMulberry32(9021);

  const grad = bctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#193b29');
  grad.addColorStop(0.5, '#143322');
  grad.addColorStop(1, '#0f281b');
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 55; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 60 + rand() * 150;
    const g = bctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(218, 232, 222, ${0.012 + rand() * 0.018})`);
    g.addColorStop(1, 'rgba(218, 232, 222, 0)');
    bctx.fillStyle = g;
    bctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 3200; i++) {
    bctx.fillStyle = `rgba(255, 255, 255, ${0.014 + rand() * 0.025})`;
    bctx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  // Subtle top class header
  bctx.save();
  bctx.fillStyle = 'rgba(235, 240, 232, 0.36)';
  bctx.font = '600 32px "Caveat", cursive';
  bctx.fillText('Engineering Mechanics  ·  Lab 204', 72, 50);
  bctx.textAlign = 'right';
  bctx.fillText('Morning Practical  ·  01 – 04', W - 72, 50);
  bctx.restore();

  const strokeCanvas = document.createElement('canvas');
  strokeCanvas.width = W;
  strokeCanvas.height = H;
  const sctx = strokeCanvas.getContext('2d');
  sctx.drawImage(baseCanvas, 0, 0);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(baseCanvas, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = TUNING.anisotropy;
  texture.needsUpdate = true;

  // ORDER: Handwritten "SimVerse" FIRST (plays automatically on entrance!), then physics diagrams
  const titleStrokes = buildHandwrittenSimVerse(655, 220);
  const physicsStrokes = buildPhysicsStrokes();
  const allStrokes = [...titleStrokes, ...physicsStrokes];

  const flatSamples = [];
  const dabRand = chalkMulberry32(4141);
  for (const st of allStrokes) {
    const rad = st.radius;
    for (let i = 0; i < st.points.length; i++) {
      const [x, y] = st.points[i];
      const bristles = [];
      const count = rad > 6 ? 12 : 7;
      for (let b = 0; b < count; b++) {
        const ang = dabRand() * Math.PI * 2;
        const dist = dabRand() * rad * 0.62;
        bristles.push([
          Math.cos(ang) * dist,
          Math.sin(ang) * dist,
          Math.max(1.0, rad * (0.2 + dabRand() * 0.34)),
          0.18 + dabRand() * 0.28,
        ]);
      }
      flatSamples.push({ x, y, color: st.color, bristles });
    }
  }

  function drawChalkDab(targetCtx, sample) {
    targetCtx.fillStyle = sample.color;
    for (let i = 0; i < sample.bristles.length; i++) {
      const [ox, oy, rad, alpha] = sample.bristles[i];
      targetCtx.globalAlpha = alpha;
      targetCtx.beginPath();
      targetCtx.arc(sample.x + ox, sample.y + oy, rad, 0, Math.PI * 2);
      targetCtx.fill();
    }
    targetCtx.globalAlpha = 1;
  }

  const checkpointStep = Math.max(1, Math.floor(flatSamples.length / TUNING.checkpointCount));
  const checkpoints = new Map();
  checkpoints.set(0, baseCanvas);

  function saveCheckpoint(count) {
    if (checkpoints.has(count)) return;
    const snap = document.createElement('canvas');
    snap.width = W;
    snap.height = H;
    snap.getContext('2d').drawImage(strokeCanvas, 0, 0);
    checkpoints.set(count, snap);
  }

  function drawHandwrittenLabels(p) {
    // Tagline appears right as "SimVerse" finishes writing at entrance (~0.34)
    const tagAlpha = Math.max(0, Math.min(1, (p - 0.30) / 0.08));
    if (tagAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = tagAlpha * 0.9;
      ctx.font = '600 42px "Caveat", cursive';
      ctx.fillStyle = '#f4f2ea';
      ctx.textAlign = 'center';
      ctx.fillText(tagline, W * 0.5, 505);
      ctx.restore();
    }

    // Left Friction labels (scroll >= 0.48)
    const leftAlpha = Math.max(0, Math.min(1, (p - 0.48) / 0.14));
    if (leftAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = leftAlpha * 0.92;
      ctx.font = '600 34px "Caveat", cursive';
      ctx.fillStyle = '#ffe59c';
      ctx.fillText('N', 212, 266);
      ctx.fillText('θ', 166, 508);
      ctx.fillStyle = '#ffb49a';
      ctx.fillText('f = μN', 382, 326);
      ctx.fillStyle = '#a8dcff';
      ctx.fillText('mg', 302, 486);
      ctx.fillStyle = '#f3f1e8';
      ctx.font = '600 36px "Caveat", cursive';
      ctx.fillText('μs = tan θ', 110, 592);
      ctx.fillText('a = g(sin θ − μk cos θ)', 110, 636);
      ctx.restore();
    }

    // Right Restitution labels (scroll >= 0.68)
    const rightAlpha = Math.max(0, Math.min(1, (p - 0.68) / 0.14));
    if (rightAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = rightAlpha * 0.92;
      ctx.font = '600 34px "Caveat", cursive';
      ctx.fillStyle = '#ffe59c';
      ctx.fillText('H₀', 1448, 370);
      ctx.fillText('h₁', 1642, 420);
      ctx.fillStyle = '#f3f1e8';
      ctx.font = '600 36px "Caveat", cursive';
      ctx.fillText('e = v₂ / v₁ = √(h / H)', 1525, 596);
      ctx.fillText('hₙ = H₀ · e²ⁿ', 1595, 638);
      ctx.restore();
    }

    // Polygon of Forces equation (scroll >= 0.82)
    const polyAlpha = Math.max(0, Math.min(1, (p - 0.82) / 0.12));
    if (polyAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = polyAlpha * 0.9;
      ctx.font = '600 34px "Caveat", cursive';
      ctx.fillStyle = '#ffe59c';
      ctx.fillText('ΣF = F₁ + F₂ + F₃ + F₄ = 0', 1140, 122);
      ctx.restore();
    }
  }

  let lastCount = 0;
  let lastLabelBucket = -1;

  function setProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    const targetCount = Math.floor(clamped * flatSamples.length);
    const labelBucket = Math.floor(clamped * 60);
    let dirty = false;

    if (targetCount > lastCount) {
      for (let i = lastCount; i < targetCount; i++) {
        drawChalkDab(sctx, flatSamples[i]);
        if ((i + 1) % checkpointStep === 0) saveCheckpoint(i + 1);
      }
      lastCount = targetCount;
      dirty = true;
    } else if (targetCount < lastCount) {
      let bestKey = 0;
      for (const k of checkpoints.keys()) {
        if (k <= targetCount && k > bestKey) bestKey = k;
      }
      sctx.drawImage(checkpoints.get(bestKey), 0, 0);
      for (let i = bestKey; i < targetCount; i++) {
        drawChalkDab(sctx, flatSamples[i]);
      }
      lastCount = targetCount;
      dirty = true;
    }

    if (dirty || labelBucket !== lastLabelBucket) {
      ctx.drawImage(strokeCanvas, 0, 0);
      drawHandwrittenLabels(clamped);
      texture.needsUpdate = true;
      lastLabelBucket = labelBucket;
    }

    if (targetCount > 0 && clamped < 0.996) {
      const tip = flatSamples[targetCount - 1];
      return { u: tip.x / W, v: 1 - tip.y / H, active: true };
    }
    return { u: 0.5, v: 0.5, active: false };
  }

  return { texture, setProgress };
}
