import * as THREE from 'three';
import { ROOM, getDeskPosition } from '../config/room.js';
import { SIMS } from '../config/sims.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ==========================================================================
   QR Code Encoder (Byte mode, Levels L–H, Versions 1–40)
   Adapted from Voxel QR by Louis Studios (pure vanilla JS, zero React)
   ========================================================================== */

const QR_ECC_LEN = [
  [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
];

const QR_BLOCKS = [
  [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
];

const QR_LEVELS = ['L', 'M', 'Q', 'H'];
const QR_FORMAT_BITS = [1, 0, 3, 2];

function qrGfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function qrRsDivisor(degree) {
  const out = new Array(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      out[j] = qrGfMul(out[j], root);
      if (j + 1 < degree) out[j] ^= out[j + 1];
    }
    root = qrGfMul(root, 2);
  }
  return out;
}

function qrRsRemainder(data, divisor) {
  const out = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ out.shift();
    out.push(0);
    for (let i = 0; i < divisor.length; i++) out[i] ^= qrGfMul(divisor[i], factor);
  }
  return out;
}

function qrRawModules(ver) {
  let n = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const a = Math.floor(ver / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (ver >= 7) n -= 36;
  }
  return n;
}

function qrDataCodewords(ver, li) {
  return Math.floor(qrRawModules(ver) / 8) - QR_ECC_LEN[li][ver - 1] * QR_BLOCKS[li][ver - 1];
}

function qrAlignPositions(ver, size) {
  if (ver === 1) return [];
  const n = Math.floor(ver / 7) + 2;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

function qrMaskBit(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function qrPenalty(dark, size) {
  let score = 0;
  const at = (x, y) => dark[y * size + x];
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < size; a++) {
      let run = 1;
      let prev = pass ? at(a, 0) : at(0, a);
      for (let b = 1; b < size; b++) {
        const v = pass ? at(a, b) : at(b, a);
        if (v === prev) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score++;
        } else {
          run = 1;
          prev = v;
        }
      }
      for (let b = 0; b + 10 < size; b++) {
        let s1 = true;
        let s2 = true;
        const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
        for (let k = 0; k < 11; k++) {
          const v = pass ? at(a, b + k) : at(b + k, a);
          if (v !== p1[k]) s1 = false;
          if (v !== p1[10 - k]) s2 = false;
        }
        if (s1) score += 40;
        if (s2) score += 40;
      }
    }
  }
  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      const v = at(x, y);
      if (v === at(x + 1, y) && v === at(x, y + 1) && v === at(x + 1, y + 1)) score += 3;
    }
  }
  let total = 0;
  for (let i = 0; i < dark.length; i++) total += dark[i];
  const k = Math.ceil(Math.abs(total * 20 - dark.length * 10) / dark.length) - 1;
  score += Math.max(0, k) * 10;
  return score;
}

function qrCornerAt(size, x, y) {
  if (x < size - 8 || y < size - 8) return -1;
  const d = Math.max(Math.abs(x - (size - 4)), Math.abs(y - (size - 4)));
  return d !== 2 && d !== 4 ? 1 : 0;
}

function qrBuild(bytes, ver, li, corner) {
  const size = ver * 4 + 17;
  const cc = ver < 10 ? 8 : 16;
  const bits = [];
  const put = (v, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, cc);
  for (const b of bytes) put(b, 8);
  const capBits = qrDataCodewords(ver, li) * 8;
  put(0, Math.min(4, capBits - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) put(pad, 8);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
    data.push(v);
  }

  const nBlocks = QR_BLOCKS[li][ver - 1];
  const eccLen = QR_ECC_LEN[li][ver - 1];
  const raw = Math.floor(qrRawModules(ver) / 8);
  const nShort = nBlocks - (raw % nBlocks);
  const shortLen = Math.floor(raw / nBlocks);
  const div = qrRsDivisor(eccLen);
  const blocks = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ecc = qrRsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }

  const words = [];
  const blockOf = [];
  for (let i = 0; i < blocks[0].length; i++) {
    for (let j = 0; j < blocks.length; j++) {
      if (i !== shortLen - eccLen || j >= nShort) {
        words.push(blocks[j][i]);
        blockOf.push(j);
      }
    }
  }

  const dark = new Uint8Array(size * size);
  const func = new Uint8Array(size * size);
  const set = (x, y, v) => {
    dark[y * size + x] = v ? 1 : 0;
    func[y * size + x] = 1;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [fx, fy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = fx + dx;
        const y = fy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const al = qrAlignPositions(ver, size);
  for (let i = 0; i < al.length; i++) {
    for (let j = 0; j < al.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  const drawFormat = (mask) => {
    const d = (QR_FORMAT_BITS[li] << 3) | mask;
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = ((d << 10) | rem) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);

  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const b = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const v = ((b >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const c = Math.floor(i / 3);
      set(a, c, v);
      set(c, a, v);
    }
  }

  const wordAt = new Int32Array(size * size).fill(-1);
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? size - 1 - vert : vert;
        const idx = y * size + x;
        if (!func[idx] && bi < words.length * 8) {
          dark[idx] = (words[bi >>> 3] >>> (7 - (bi & 7))) & 1;
          wordAt[idx] = bi >>> 3;
          bi++;
        }
      }
    }
  }

  const tolerance = Math.floor(eccLen / 2) - Math.max(2, Math.round(eccLen / 8));
  let best = null;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    drawFormat(mask);
    const m = dark.slice();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (!func[i] && qrMaskBit(mask, x, y)) m[i] ^= 1;
      }
    }
    let worst = 0;
    if (corner) {
      const hit = new Set();
      for (let y = size - 8; y < size; y++) {
        for (let x = size - 8; x < size; x++) {
          const i = y * size + x;
          const v = qrCornerAt(size, x, y);
          if (func[i]) continue;
          if (wordAt[i] >= 0 && m[i] !== v) hit.add(wordAt[i]);
          m[i] = v;
        }
      }
      const perBlock = new Array(nBlocks).fill(0);
      hit.forEach((w) => perBlock[blockOf[w]]++);
      worst = Math.max(...perBlock);
      if (worst > tolerance) continue;
    }
    const s = qrPenalty(m, size) + worst * 20;
    if (s < bestScore) {
      bestScore = s;
      best = m;
      bestMask = mask;
    }
  }
  if (!best) return null;
  drawFormat(bestMask);
  const fmt = dark;
  for (let i = 0; i < size * size; i++) if (func[i]) best[i] = fmt[i];
  if (corner) {
    for (let y = size - 8; y < size; y++) {
      for (let x = size - 8; x < size; x++) func[y * size + x] = 1;
    }
  }
  return { size, version: ver, level: QR_LEVELS[li], mask: bestMask, dark: best, func, corner };
}

export function encodeQR(text, minLevel = 'M', corner = false) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const startLi = Math.max(0, QR_LEVELS.indexOf(minLevel));
  const plans = [];
  let firstVer = 0;
  for (let ver = 1; ver <= 40; ver++) {
    const cc = ver < 10 ? 8 : 16;
    if (4 + cc + bytes.length * 8 <= qrDataCodewords(ver, startLi) * 8) {
      firstVer = ver;
      break;
    }
  }
  if (!firstVer) throw new Error('Text too long for QR code');
  if (corner && firstVer <= 4) {
    for (let ver = firstVer; ver <= Math.min(4, firstVer + 2); ver++) {
      for (let li = startLi; li < 4; li++) plans.push([ver, li, true]);
    }
  }
  plans.push([firstVer, startLi, false]);
  for (const [ver, li, withCorner] of plans) {
    const cc = ver < 10 ? 8 : 16;
    const cap = qrDataCodewords(ver, li) * 8;
    if (4 + cc + bytes.length * 8 > cap) continue;
    const code = qrBuild(bytes, ver, li, withCorner);
    if (code) return code;
  }
  return qrBuild(bytes, firstVer, startLi, false);
}

/* ==========================================================================
   Classic Cherry-Blossom & Green Grass Palette + Voxel Tree Scene Builder
   ========================================================================== */

const PALETTE = {
  deep: [196, 84, 155],       // #c4549b
  mid: [212, 127, 182],       // #d47fb6
  light: [225, 162, 202],     // #e1a2ca
  grass: [92, 198, 74],       // #5cc64a
  grassLight: [134, 216, 112],// #86d870
  moss: [194, 195, 137],      // #c2c389
  ground: [237, 237, 235],    // #ededeb
  soil: [217, 209, 181],      // #d9d1b5
  bark: [133, 85, 53],        // #855535
};

const mixRGB = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sideOf = (c) => c.map((v) => v * (0.45 + 0.39 * Math.pow(clamp01((v - 90) / 146), 2)));

function scanDark(c, lightLuma) {
  const limit = lightLuma - 96; // extra margin so phone cameras lock on quickly
  const l = luma(c);
  return l <= limit ? c : mixRGB(c, [0, 0, 0], clamp01((l - limit) / Math.max(1, l)));
}

function hash(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Builds every voxel for a QR code sakura tree:
 * - role 0: tile voxel at y = -1 (top face sits at y = 0.0)
 * - role 1: highest canopy voxel (glides to y = +0.08, cleanly ABOVE tile top face 0.0!)
 * - role 2: interior canopy / trunk voxel (glides down & shrinks away when flattened)
 */
function buildVoxelScene(code) {
  const n = code.size;
  const c = (n - 1) / 2;
  const groundL = luma(PALETTE.ground);
  const R = 0.47 * n;
  const grow = Math.max(1, Math.pow(n / 29, 0.6));
  const midH = 15 * grow;
  const upH = 8.6 * grow;
  const downH = 4.5;

  const positions = [];
  const topColors = [];
  const sideColors = [];
  const metas = []; // [role, radialDelay, isCanopy]
  const flatTopMap = new Array(n * n);

  const toLin = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const push = (x, y, z, top, side, role, delay, isCanopy) => {
    positions.push(x - c, y + 0.5, z - c);
    topColors.push(toLin(top[0]), toLin(top[1]), toLin(top[2]));
    sideColors.push(toLin(side[0]), toLin(side[1]), toLin(side[2]));
    metas.push(role, delay, isCanopy ? 1 : 0);
  };

  const greens = [
    PALETTE.grass,
    mixRGB(PALETTE.grass, PALETTE.grassLight, 0.55),
    PALETTE.grassLight,
    mixRGB(PALETTE.grass, [0, 0, 0], 0.12),
  ];

  const ci = Math.round(c);
  const trunk = new Map();
  for (const [dx, dz, th] of [[-1, -2, 9], [0, -2, 9], [0, -1, 10], [0, 0, 10], [-1, 0, 9], [-1, 1, 9], [0, 1, 9]]) {
    trunk.set((ci + dx) * 1000 + ci + dz, th);
  }

  const colBounds = new Array(n * n).fill(null);
  for (let my = 0; my < n; my++) {
    for (let mx = 0; mx < n; mx++) {
      const dark = code.dark[my * n + mx] === 1;
      const distFromCenter = Math.hypot(mx - c, my - c);
      const r = distFromCenter + (hash(mx, my, 3) - 0.5) * 0.9;
      const under = r <= R;
      const h0 = hash(mx, my, 1);
      const radialDelay = clamp01(distFromCenter / Math.max(1, R)) * 0.35;

      let top;
      if (!dark) {
        const cover = clamp01((R + 1 - r) / 2);
        const shade = mixRGB(PALETTE.ground, PALETTE.soil, 0.14).map((v) => v * 0.985);
        top = mixRGB(PALETTE.ground, shade, clamp01(cover * 0.8 + (h0 - 0.5) * 0.12));
      } else if (under) {
        top = mixRGB(PALETTE.soil, mixRGB(PALETTE.soil, PALETTE.grassLight, 0.45), h0 < 0.18 ? 0.75 : h0 < 0.4 ? 0.25 : 0);
      } else {
        const pick = hash(mx, my, 2);
        top = pick < 0.27
          ? mixRGB(PALETTE.moss, PALETTE.grassLight, h0 * 0.15)
          : pick < 0.4
            ? mixRGB(PALETTE.moss, PALETTE.grass, 0.4)
            : greens[Math.floor(h0 * 4)];
        top = scanDark(top, groundL);
      }
      push(mx, -1, my, top, sideOf(top), 0, 0, false);
      flatTopMap[my * n + mx] = dark ? top : PALETTE.ground;

      const tk = trunk.get(mx * 1000 + my);
      const barkTone = (z) => mixRGB(PALETTE.bark, [0, 0, 0], hash(mx, my, 40 + z) * 0.3 - 0.1);
      if (tk) {
        for (let z = 0; z < tk; z++) {
          const col = barkTone(z);
          const topCol = z === tk - 1 ? (dark ? PALETTE.ground : top) : col;
          push(mx, z, my, topCol, sideOf(col), 2, radialDelay * 0.5, false);
        }
      }

      if (dark && under) {
        const q = clamp01(r / R);
        const eTop = Math.pow(1 - Math.pow(q, 1.25), 1 / 1.25);
        const eBot = Math.cbrt(1 - q * q * q);
        const topH = Math.round(midH + upH * eTop + (hash(mx, my, 5) - 0.5) * 2.4);
        let botH = Math.round(midH - downH * eBot + (hash(mx, my, 6) - 0.5) * 2.4);
        if (hash(mx, my, 7) < 0.12) botH -= 1 + Math.floor(hash(mx, my, 8) * 2);
        botH = Math.max(tk ? tk : 1, botH);
        const hi = Math.max(botH, topH);
        colBounds[my * n + mx] = [botH, hi, radialDelay];
      }
    }
  }

  // Second pass: emit only visible outer-shell canopy voxels (culls hidden interior voxels for 2x+ GPU speed)
  const hasCanopyAt = (x, y, z) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return false;
    const b = colBounds[y * n + x];
    return b !== null && z >= b[0] && z <= b[1];
  };
  for (let my = 0; my < n; my++) {
    for (let mx = 0; mx < n; mx++) {
      const b = colBounds[my * n + mx];
      if (!b) continue;
      const [botH, hi, radialDelay] = b;
      for (let z = botH; z <= hi; z++) {
        const isTop = z === hi;
        const exposed =
          isTop ||
          z === botH ||
          !hasCanopyAt(mx - 1, my, z) ||
          !hasCanopyAt(mx + 1, my, z) ||
          !hasCanopyAt(mx, my - 1, z) ||
          !hasCanopyAt(mx, my + 1, z);
        if (!exposed) continue;
        const u = hash(mx, my, 100 + z);
        const lift = (z - (midH - downH)) / (upH + downH);
        const t = clamp01(0.5 + (u - 0.5) * 1.05 + (lift - 0.5) * 0.3);
        const col = t < 0.5 ? mixRGB(PALETTE.deep, PALETTE.mid, t * 2) : mixRGB(PALETTE.mid, PALETTE.light, (t - 0.5) * 2);
        const topCol = isTop ? scanDark(col, groundL) : col;
        push(mx, z, my, topCol, sideOf(col), isTop ? 1 : 2, radialDelay, true);
        if (isTop) flatTopMap[my * n + mx] = topCol;
      }
    }
  }

  return {
    n,
    count: positions.length / 3,
    positions: new Float32Array(positions),
    topColors: new Float32Array(topColors),
    sideColors: new Float32Array(sideColors),
    metas: new Float32Array(metas),
    flatTopMap,
  };
}

/* ==========================================================================
   Shared Unit Cube Geometry (5 faces, no bottom face) + Natural-to-QR Shader
   ========================================================================== */

function createVoxelCubeGeometry() {
  const verts = [];
  const norms = [];
  const uvs = [];
  const quad = (a, b, c, d, nrm) => {
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const pts = [a, b, c, d];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      verts.push(...pts[k]);
      norms.push(...nrm);
      uvs.push(...uv[k]);
    }
  };
  const h = 0.5;
  quad([-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h], [0, 1, 0]);
  quad([-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h], [0, 0, 1]);
  quad([h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h], [0, 0, -1]);
  quad([h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h], [1, 0, 0]);
  quad([-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h], [-1, 0, 0]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

const VOXEL_VERT = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aTopColor;
  attribute vec3 aSideColor;
  attribute vec3 aMeta;

  uniform float uFlatten;
  uniform float uTime;
  uniform float uHover;
  uniform float uVoxelScale;

  varying vec3 vColor;
  varying vec2 vUv;
  varying float vSide;
  varying float vHeightAO;
  varying float vIsCanopy;
  varying vec3 vWorldNormal;

  float easeInOutCubic(float x) {
    return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
  }

  void main() {
    float role = aMeta.x;
    float delay = aMeta.y;
    float isCanopy = aMeta.z;
    float localF = clamp((uFlatten - delay * 0.28) / max(0.001, 1.0 - delay * 0.28), 0.0, 1.0);
    float f = easeInOutCubic(localF);

    vec3 instPos = aPos;
    vec3 vScale = vec3(1.0);

    // Subtle living breeze on the 3D sakura canopy (damps to zero when flattened to QR)
    if (role > 0.5 && uFlatten < 0.99) {
      float heightFactor = max(0.0, aPos.y) * 0.011;
      float breeze = sin(uTime * 1.4 + aPos.x * 0.28 + aPos.z * 0.22) * heightFactor * (1.0 - f);
      instPos.x += breeze;
      instPos.z += breeze * 0.6;
    }

    if (role > 0.5 && role < 1.5) {
      // Highest canopy voxel: glide cleanly ON TOP of the tile top face (tile top is at y = 0.0!)
      // Target center y = +0.08 with vScale.y = 0.12 => bottom at +0.02, top at +0.14 (zero Z-fighting!)
      instPos.y = mix(aPos.y, 0.08, f);
      vScale.y = mix(1.0, 0.12, f);
      instPos.y += uHover * 0.42 * (1.0 - f);
    } else if (role >= 1.5) {
      // Interior canopy & trunk voxels: compress downward and shrink cleanly away before flat QR lock
      float hideT = clamp(f * 1.45, 0.0, 1.0);
      instPos.y = mix(aPos.y, -0.45, hideT);
      float s = max(0.0, 1.0 - hideT * hideT);
      vScale = vec3(s);
    }

    vec3 worldLocal = instPos + position * vScale;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldLocal, 1.0);

    bool isTop = normal.y > 0.5;
    vColor = isTop ? aTopColor : aSideColor;
    vSide = isTop ? 0.0 : 1.0;
    vUv = uv;
    vIsCanopy = isCanopy;
    // Soft vertical ambient occlusion in resting 3D mode (deeper under canopy, brighter on sunlit crown)
    vHeightAO = clamp(0.66 + 0.34 * clamp((aPos.y + 1.0) / 22.0, 0.0, 1.0), 0.64, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
  }
`;

const VOXEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uFlatten;
  uniform float uHover;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;
  uniform float uQualityTier; // 0 = lite, 1 = standard, 2 = high

  varying vec3 vColor;
  varying vec2 vUv;
  varying float vSide;
  varying float vHeightAO;
  varying float vIsCanopy;
  varying vec3 vWorldNormal;

  void main() {
    vec2 e2 = min(vUv, 1.0 - vUv);
    float e = min(e2.x, e2.y);
    float line = 1.0 - smoothstep(0.02, 0.065, e);

    // 1. Vibrant, exact scan-verified QR color (used at uFlatten = 1)
    vec3 qrCol = vColor;

    // 2. Natural, sunlit classroom bonsai color (used at uFlatten = 0)
    float gray = dot(vColor, vec3(0.2126, 0.7152, 0.0722));
    float desat = vIsCanopy > 0.5 ? 0.44 : 0.24;
    vec3 natBase = mix(vColor, vec3(gray), desat);
    if (vIsCanopy > 0.5) {
      natBase *= vec3(0.92, 0.89, 0.85);
    }

    vec3 nrm = normalize(vWorldNormal);
    vec3 sun = normalize(uSunDir);
    float ndl = max(dot(nrm, sun), 0.0);
    float hemi = 0.5 + 0.5 * nrm.y;

    // Scale ambient occlusion & multi-bounce realism cleanly across Lite / Standard / High
    float aoStrength = uQualityTier > 1.5 ? 1.0 : (uQualityTier > 0.5 ? 0.78 : 0.44);
    float ao = mix(1.0, vHeightAO, aoStrength);

    // Warm wooden desk bounce light on undersides (stronger in Standard & High)
    vec3 woodBounce = vec3(0.46, 0.34, 0.22) * (1.0 - hemi) * (uQualityTier > 1.5 ? 0.28 : (uQualityTier > 0.5 ? 0.16 : 0.06));
    // Subtle sunlit petal translucency/rim scatter on High mode
    float wrapSun = max(0.0, (dot(nrm, sun) + 0.35) / 1.35);
    vec3 petalScatter = vIsCanopy > 0.5 && uQualityTier > 1.5
      ? uSunColor * vec3(0.18, 0.09, 0.12) * wrapSun * vHeightAO
      : vec3(0.0);

    vec3 lightTerm = uAmbientColor * mix(0.64, 1.04, hemi)
                   + uSunColor * (ndl * (uQualityTier > 1.5 ? 0.76 : (uQualityTier > 0.5 ? 0.62 : 0.48)))
                   + woodBounce;

    vec3 natCol = (natBase * lightTerm + petalScatter) * ao * (1.0 - 0.15 * line * vSide);
    natCol *= (1.0 + uHover * 0.12);

    // Smoothly bloom from natural sunlit bonsai into vivid bright cherry-blossom QR when clicked
    float bloom = smoothstep(0.15, 0.92, uFlatten);
    vec3 finalCol = mix(natCol, qrCol, bloom);

    gl_FragColor = vec4(finalCol, 1.0);
    #include <colorspace_fragment>
  }
`;



/* ==========================================================================
   URL Helper & Crisp 1080×1320 SimVerse Share Card Renderer
   ========================================================================== */

export function getTableShareUrl(simId) {
  if (typeof window === 'undefined') return `https://simverse.vercel.app/?sim=${encodeURIComponent(simId)}`;
  try {
    const url = new URL(window.location.href);
    url.search = `?sim=${encodeURIComponent(simId)}`;
    url.hash = '';
    return url.toString();
  } catch {
    return `${window.location.origin}/?sim=${encodeURIComponent(simId)}`;
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Pixel-snapped QR modules, centred in a square of side `span`. */
function paintModules(ctx, code, flatTopMap, x0, y0, span) {
  const n = code.size;
  const cell = Math.max(1, Math.floor(span / n));
  const ox = Math.round(x0 + (span - cell * n) / 2);
  const oy = Math.round(y0 + (span - cell * n) / 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const rgb = flatTopMap[y * n + x] || PALETTE.ground;
      ctx.fillStyle = `rgb(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0})`;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
}

export const APP_QR_ID = 'app';

const APP_CARD = {
  id: APP_QR_ID,
  tableLabel: 'SimVerse',
  unit: 'Engineering Mechanics',
  title: '3D Virtual Engineering Mechanics Lab',
};

function getAppShareUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

export function renderShareCardBlob(sim, url, code, flatTopMap) {
  return new Promise((resolve, reject) => {
    const W = 1080;
    const H = 1320;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return reject(new Error('2D canvas unavailable'));

    ctx.fillStyle = '#f6f5f1';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(20, 18, 15, 0.09)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 44);
    ctx.stroke();

    const tilePad = 76;
    const tileSize = W - tilePad * 2;
    const tileX = tilePad;
    const tileY = 82;

    ctx.save();
    ctx.shadowColor = 'rgba(20, 16, 12, 0.07)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#ededeb';
    drawRoundedRect(ctx, tileX, tileY, tileSize, tileSize, 36);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(20, 18, 15, 0.07)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, tileX, tileY, tileSize, tileSize, 36);
    ctx.stroke();

    paintModules(ctx, code, flatTopMap, tileX + 68, tileY + 68, tileSize - 136);

    const textX = tileX + 8;
    const baseY = tileY + tileSize + 66;

    ctx.fillStyle = '#6c665d';
    ctx.font = '600 24px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.letterSpacing = '3px';
    ctx.fillText(`${sim.tableLabel.toUpperCase()}  ·  ${sim.unit.toUpperCase()}`, textX, baseY);
    ctx.letterSpacing = '0px';

    ctx.fillStyle = '#141210';
    ctx.font = '600 50px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const maxTitleW = tileSize - 16;
    let titleY = baseY + 60;
    const words = sim.title.split(' ');
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxTitleW && line) {
        ctx.fillText(line, textX, titleY);
        line = words[i];
        titleY += 56;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, textX, titleY);

    if (sim.formula) {
      ctx.fillStyle = '#5c564d';
      ctx.font = '400 26px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(sim.formula, textX, titleY + 42);
    }

    const footY = H - 82;
    ctx.strokeStyle = 'rgba(20, 18, 15, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(textX, footY - 40);
    ctx.lineTo(W - tilePad - 8, footY - 40);
    ctx.stroke();

    ctx.fillStyle = '#d47fb6';
    ctx.beginPath();
    ctx.arc(textX + 9, footY - 8, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181614';
    ctx.font = '600 26px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('SimVerse®', textX + 28, footY);

    ctx.fillStyle = '#6c665d';
    ctx.font = '500 22px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(sim.id === APP_QR_ID ? 'Scan to open SimVerse' : 'Scan to open lab table', W - tilePad - 8, footY);
    ctx.textAlign = 'left';

    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to export QR card'))),
      'image/png'
    );
  });
}

/* ==========================================================================
   Desk bonsai manager.

   GPU budget: all nine resting trees are four instanced draw calls sharing one
   coarse tree mesh. The full-resolution voxel tree exists for one table at a
   time, only while its QR view is open. Once the view settles, a flat 2D QR
   takes over and main.js stops rendering the classroom.
   ========================================================================== */

const TILE_WORLD_SIZE = 0.078;
const TRAY_WORLD_SIZE = 0.094;
const TRAY_HEIGHT = 0.0052;
const LOD_STEP = 2; // voxels merged per axis for the resting tree

/* Free corner of each desk top (clear of the apparatus and brass nameplate). */
const TREE_SPOTS = {
  'lami-theorem':          [-0.218,  0.142,  0.10],
  'polygon-forces':        [ 0.218, -0.142, -0.10],
  'bell-crank-lever':      [-0.218, -0.142,  0.11],
  'simply-supported-beam': [-0.214,  0.142, -0.09],
  'friction':              [ 0.216, -0.142,  0.10],
  'projectile-motion':     [-0.218,  0.142, -0.10],
  'restitution':           [-0.216, -0.142, -0.11],
  'truss-reactions':       [-0.218,  0.142,  0.10],
  'icr-slider-crank':      [ 0.216, -0.142, -0.10],
};

/* Teacher's desk tree (shares the whole app). Smaller than the lab trees so it sits
   quietly beside the register: right of the open pages on wide screens, just behind
   them where a narrow viewport would crop the side. */
const TEACHER_TREE = {
  scale: 0.6,
  wide: [0.33, -3.705],
  narrow: [0.1, -3.986],
  yaw: -0.32,
  trayTint: new THREE.Color(0.6, 0.5, 0.4), // warm wood rather than a bright white tile
};

const LIGHTING_PRESETS = {
  golden: {
    sunDir: new THREE.Vector3(-0.62, 0.72, 0.31).normalize(),
    sunColor: new THREE.Color(0xffe1b8),
    ambientColor: new THREE.Color(0xcabca8),
  },
  morning: {
    sunDir: new THREE.Vector3(-0.48, 0.84, 0.25).normalize(),
    sunColor: new THREE.Color(0xfff8ee),
    ambientColor: new THREE.Color(0xd2dce6),
  },
};

function createSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 7, 32, 32, 31);
  g.addColorStop(0, 'rgba(18, 12, 6, 0.44)');
  g.addColorStop(0.55, 'rgba(18, 12, 6, 0.22)');
  g.addColorStop(1, 'rgba(18, 12, 6, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* One merged mesh of the canopy and trunk at half resolution, hidden faces removed. */
function buildRestingTreeGeometry(vScene) {
  const { n, count, positions, topColors, metas } = vScene;
  const c = (n - 1) / 2;
  const cells = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;

  for (let i = 0; i < count; i++) {
    if (metas[i * 3] === 0) continue; // floor tiles: the tray stands in for them
    const x = Math.floor(Math.round(positions[i * 3] + c) / LOD_STEP);
    const y = Math.floor(Math.round(positions[i * 3 + 1] - 0.5) / LOD_STEP);
    const z = Math.floor(Math.round(positions[i * 3 + 2] + c) / LOD_STEP);
    let cell = cells.get(key(x, y, z));
    if (!cell) cells.set(key(x, y, z), (cell = { x, y, z, r: 0, g: 0, b: 0, k: 0 }));
    cell.r += topColors[i * 3];
    cell.g += topColors[i * 3 + 1];
    cell.b += topColors[i * 3 + 2];
    cell.k++;
  }

  const FACES = [
    [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
    [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
    [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
    [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  ];
  const pos = [];
  const nrm = [];
  const col = [];
  const index = [];
  cells.forEach((cell) => {
    FACES.forEach(([dir, quad]) => {
      if (cells.has(key(cell.x + dir[0], cell.y + dir[1], cell.z + dir[2]))) return;
      const base = pos.length / 3;
      quad.forEach(([qx, qy, qz]) => {
        pos.push((cell.x + qx) * LOD_STEP - n / 2, (cell.y + qy) * LOD_STEP, (cell.z + qz) * LOD_STEP - n / 2);
        nrm.push(...dir);
        col.push((cell.r / cell.k) * 0.8, (cell.g / cell.k) * 0.8, (cell.b / cell.k) * 0.8);
      });
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.scale(TILE_WORLD_SIZE / n, TILE_WORLD_SIZE / n, TILE_WORLD_SIZE / n);
  geo.translate(0, TRAY_HEIGHT, 0);
  geo.computeBoundingSphere();
  return geo;
}

export function buildDeskSakuraTrees(scene, initialQualityId = 'standard', initialLightingId = 'golden') {
  const root = new THREE.Group();
  root.name = 'DeskSakuraQRTrees';

  const deskTopY = ROOM.deskHeight + 0.008;
  const sims = SIMS.filter((sim) => TREE_SPOTS[sim.id]);
  const entries = new Map();

  const rimGeo = new THREE.BoxGeometry(TRAY_WORLD_SIZE + 0.007, TRAY_HEIGHT * 0.86, TRAY_WORLD_SIZE + 0.007);
  rimGeo.translate(0, TRAY_HEIGHT * 0.43, 0);
  const trayGeo = new THREE.BoxGeometry(TRAY_WORLD_SIZE, TRAY_HEIGHT, TRAY_WORLD_SIZE);
  trayGeo.translate(0, TRAY_HEIGHT * 0.5 + 0.0005, 0);
  const shadowGeo = new THREE.PlaneGeometry(TRAY_WORLD_SIZE * 1.24, TRAY_WORLD_SIZE * 1.24);
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.translate(0, 0.0004, 0);

  const rimMat = new THREE.MeshLambertMaterial({ color: 0x9b8977 });
  const trayMat = new THREE.MeshLambertMaterial({ color: 0xd6cfc3 });
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const contactMat = new THREE.MeshBasicMaterial({
    map: createSoftShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });

  const sampleScene = buildVoxelScene(encodeQR(getTableShareUrl(sims[0].id)));
  const restingGeos = [shadowGeo, rimGeo, trayGeo, buildRestingTreeGeometry(sampleScene)];
  const resting = [contactMat, rimMat, trayMat, treeMat].map((mat, i) => {
    const mesh = new THREE.InstancedMesh(restingGeos[i], mat, sims.length + 1); // + teacher's desk
    root.add(mesh);
    return mesh;
  });
  const [contacts, rims, trays, trees] = resting;

  const hitGeo = new THREE.BoxGeometry(0.124, 0.124, 0.124);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMeshes = [];
  const dummy = new THREE.Object3D();

  const placeInstance = (entry, scale) => {
    dummy.position.copy(entry.base);
    dummy.rotation.set(0, entry.yaw, 0);
    dummy.scale.setScalar(scale * entry.scale);
    dummy.updateMatrix();
    resting.forEach((mesh) => {
      mesh.setMatrixAt(entry.index, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < sims.length; i++) trays.setColorAt(i, white);
  trays.setColorAt(sims.length, TEACHER_TREE.trayTint);

  sims.forEach((sim, index) => {
    const [dx, dz] = getDeskPosition(sim.deskRow, sim.deskCol);
    const [sx, sz, yaw] = TREE_SPOTS[sim.id];
    const base = new THREE.Vector3(dx + sx, deskTopY, dz + sz);
    const entry = {
      sim,
      index,
      base,
      yaw,
      scale: 1,
      url: getTableShareUrl(sim.id),
      worldCenter: new THREE.Vector3(base.x, deskTopY + TRAY_HEIGHT + 0.001, base.z),
      traySize: TRAY_WORLD_SIZE,
      data: null,
    };
    entries.set(sim.id, entry);
    placeInstance(entry, 1);

    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.set(base.x, deskTopY + 0.058, base.z);
    hit.userData = { interaction: 'qr-tree', simId: sim.id };
    root.add(hit);
    hitMeshes.push(hit);
  });

  // Hidden (zero scale) until main.js reports the height of the teacher's desk.
  const teacher = {
    sim: APP_CARD,
    index: sims.length,
    base: new THREE.Vector3(),
    yaw: TEACHER_TREE.yaw,
    scale: TEACHER_TREE.scale,
    url: getAppShareUrl(),
    worldCenter: new THREE.Vector3(),
    traySize: TRAY_WORLD_SIZE * TEACHER_TREE.scale,
    data: null,
    hit: new THREE.Mesh(hitGeo, hitMat),
  };
  teacher.hit.scale.setScalar(TEACHER_TREE.scale);
  teacher.hit.userData = { interaction: 'qr-tree', simId: APP_QR_ID };
  let teacherDeskY = null;
  placeInstance(teacher, 0);

  const layoutTeacherTree = () => {
    if (teacherDeskY === null) return;
    const wide = window.innerWidth / Math.max(1, window.innerHeight) >= 1.5;
    const [x, z] = wide ? TEACHER_TREE.wide : TEACHER_TREE.narrow;
    teacher.base.set(x, teacherDeskY, z);
    teacher.worldCenter.set(x, teacherDeskY + (TRAY_HEIGHT + 0.001) * teacher.scale, z);
    teacher.hit.position.set(x, teacherDeskY + 0.058 * teacher.scale, z);
    placeInstance(teacher, 1);
    resting.forEach((mesh) => mesh.computeBoundingSphere());
  };
  resting.forEach((mesh) => mesh.computeBoundingSphere());

  /* QR data is only encoded for tables the visitor actually opens. */
  const dataFor = (entry) => {
    if (!entry.data) {
      const code = encodeQR(entry.url);
      const vScene = buildVoxelScene(code);
      entry.data = { code, vScene, flatTopMap: vScene.flatTopMap };
    }
    return entry.data;
  };

  /* ----- The single full-resolution tree, reused for whichever table is open ----- */
  const cube = createVoxelCubeGeometry();
  const lightCfg = LIGHTING_PRESETS[initialLightingId] || LIGHTING_PRESETS.golden;
  const uniforms = {
    uFlatten: { value: 0 },
    uTime: { value: 0 },
    uHover: { value: 0 },
    uSunDir: { value: lightCfg.sunDir.clone() },
    uSunColor: { value: lightCfg.sunColor.clone() },
    uAmbientColor: { value: lightCfg.ambientColor.clone() },
    uQualityTier: { value: 1 },
  };
  const voxelMat = new THREE.ShaderMaterial({
    vertexShader: VOXEL_VERT,
    fragmentShader: VOXEL_FRAG,
    uniforms,
    toneMapped: false,
  });

  const detail = new THREE.Group();
  detail.visible = false;
  const detailRim = new THREE.Mesh(rimGeo, rimMat);
  const detailTrayMat = trayMat.clone();
  detail.add(detailRim, new THREE.Mesh(trayGeo, detailTrayMat));
  root.add(detail);

  const restingTrayColor = trayMat.color.clone();
  const scanTrayColor = new THREE.Color(0xededeb);

  const startTrayColor = new THREE.Color();
  let voxels = null;
  let shown = null; // entry whose detailed tree is on screen
  let hovered = null;
  let flatten = 0;
  let target = 0;

  const clearDetail = () => {
    if (!shown) return;
    placeInstance(shown, 1);
    detail.remove(voxels);
    voxels.geometry.dispose();
    voxels = null;
    shown = null;
    detail.visible = false;
    flatten = 0;
    uniforms.uFlatten.value = 0;
  };

  const showDetail = (entry) => {
    if (shown === entry) return;
    clearDetail();
    const { vScene } = dataFor(entry);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', cube.attributes.position.clone());
    geo.setAttribute('normal', cube.attributes.normal.clone());
    geo.setAttribute('uv', cube.attributes.uv.clone());
    geo.instanceCount = vScene.count;
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(vScene.positions, 3));
    geo.setAttribute('aTopColor', new THREE.InstancedBufferAttribute(vScene.topColors, 3));
    geo.setAttribute('aSideColor', new THREE.InstancedBufferAttribute(vScene.sideColors, 3));
    geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(vScene.metas, 3));

    const scale = TILE_WORLD_SIZE / vScene.n;
    voxels = new THREE.Mesh(geo, voxelMat);
    voxels.scale.setScalar(scale);
    voxels.position.y = TRAY_HEIGHT + scale * 0.52;
    voxels.frustumCulled = false;
    // Post-processing normal passes swap in their own material, which cannot
    // position these voxels: draw nothing for them instead of a stack of cubes.
    voxels.onBeforeRender = (_r, _s, _c, geometry, material) => {
      geometry.instanceCount = material === voxelMat ? vScene.count : 0;
    };
    detail.add(voxels);
    detail.position.copy(entry.base);
    detail.scale.setScalar(entry.scale);
    detail.rotation.y = entry.yaw;
    detail.visible = true;
    startTrayColor.copy(restingTrayColor);
    if (entry === teacher) startTrayColor.multiply(TEACHER_TREE.trayTint);
    detailTrayMat.color.copy(startTrayColor);
    placeInstance(entry, 0);
    shown = entry;
  };

  const applyQuality = (qualityCfgOrId) => {
    const id = typeof qualityCfgOrId === 'string' ? qualityCfgOrId : qualityCfgOrId?.id || 'standard';
    const lit = id !== 'lite';
    uniforms.uQualityTier.value = id === 'high' ? 2 : lit ? 1 : 0;
    contacts.material.opacity = id === 'high' ? 0.58 : lit ? 0.72 : 0.64;
    trees.castShadow = lit;
    rims.castShadow = lit;
    rims.receiveShadow = lit;
    detailRim.receiveShadow = lit;
  };
  applyQuality(initialQualityId);
  scene.add(root);

  /* ----- Flat 2D code that replaces the 3D tile once the camera has landed ----- */
  const overlay = document.createElement('canvas');
  overlay.className = 'qr-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  (document.getElementById('hero-stage') || document.body).appendChild(overlay);
  const corner = new THREE.Vector3();

  const showOverlay = (camera) => {
    if (!shown) return;
    camera.updateMatrixWorld();
    const half = shown.traySize / 2;
    const { x, y, z } = shown.worldCenter;
    const project = (px, pz) => {
      corner.set(px, y, pz).project(camera);
      return [(corner.x + 1) * 0.5 * window.innerWidth, (1 - corner.y) * 0.5 * window.innerHeight];
    };
    const [left, top] = project(x - half, z - half);
    const [right, bottom] = project(x + half, z + half);
    const side = Math.round(Math.max(right - left, bottom - top));
    const px = Math.round(side * Math.min(window.devicePixelRatio || 1, 3));

    overlay.width = overlay.height = px;
    overlay.style.width = overlay.style.height = `${side}px`;
    overlay.style.left = `${Math.round((left + right - side) / 2)}px`;
    overlay.style.top = `${Math.round((top + bottom - side) / 2)}px`;

    const ctx = overlay.getContext('2d');
    const { code, flatTopMap } = dataFor(shown);
    const quiet = px / (code.size + 8); // four modules of quiet zone
    ctx.fillStyle = `rgb(${PALETTE.ground.join(',')})`;
    ctx.fillRect(0, 0, px, px);
    paintModules(ctx, code, flatTopMap, quiet * 4, quiet * 4, px - quiet * 8);
    overlay.classList.add('is-visible');
  };

  return {
    root,
    hitMeshes,
    applyQuality,
    /** Stand the app-share tree on the teacher's desk, whose top is at world height `y`. */
    placeTeacherTree(y) {
      teacherDeskY = y;
      entries.set(APP_QR_ID, teacher);
      hitMeshes.push(teacher.hit);
      root.add(teacher.hit);
      layoutTeacherTree();
    },
    /** Re-pick the teacher tree's spot after the viewport changes shape. */
    relayout() {
      if (shown !== teacher) layoutTeacherTree();
    },
    applyLighting(lightingId) {
      const cfg = LIGHTING_PRESETS[lightingId] || LIGHTING_PRESETS.golden;
      uniforms.uSunDir.value.copy(cfg.sunDir);
      uniforms.uSunColor.value.copy(cfg.sunColor);
      uniforms.uAmbientColor.value.copy(cfg.ambientColor);
    },
    getEntry(simId) {
      return entries.get(simId) || null;
    },
    /** Small lift in size so the tree reads as clickable. */
    setHoveredTree(simId) {
      const next = entries.get(simId) || null;
      if (next === hovered) return;
      if (hovered && hovered !== shown) placeInstance(hovered, 1);
      if (next && next !== shown) placeInstance(next, 1.12);
      hovered = next;
    },
    setActiveTree(simId) {
      const entry = entries.get(simId);
      if (entry) {
        showDetail(entry);
        target = 1;
      } else {
        target = 0;
        overlay.classList.remove('is-visible');
      }
    },
    /** Drop straight back to the resting tree (used when the camera jumps elsewhere). */
    reset() {
      target = 0;
      overlay.classList.remove('is-visible');
      clearDetail();
    },
    showOverlay,
    /** True once the open tree has finished flattening. */
    isFlat() {
      return target === 1 && flatten === 1;
    },
    update(dt, elapsed) {
      if (!shown) return;
      uniforms.uTime.value = elapsed;
      if (flatten === target) return;
      flatten += (target - flatten) * (1 - Math.exp(-7.5 * dt));
      if (Math.abs(target - flatten) < 0.002) flatten = target;
      uniforms.uFlatten.value = flatten;
      detail.rotation.y = shown.yaw * (1 - flatten);
      detailTrayMat.color.lerpColors(startTrayColor, scanTrayColor, flatten);
      if (flatten === 0) clearDetail();
    },
    async renderShareCard(simId) {
      const entry = entries.get(simId);
      if (!entry) throw new Error(`Unknown QR tree: ${simId}`);
      const { code, flatTopMap } = dataFor(entry);
      return renderShareCardBlob(entry.sim, entry.url, code, flatTopMap);
    },
  };
}
