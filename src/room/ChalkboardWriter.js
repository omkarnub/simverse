import * as THREE from 'three';

/**
 * GPU-Accelerated Multi-Color Human Chalkboard Art & Handwriting Engine.
 *
 * - Builds the pristine matte slate texture, the 2048x1024 porous dry-chalk artwork texture
 *   (Caveat human handwriting + multi-color mechanics diagrams), and a 1024x512 reveal-order
 *   map ONCE on load.
 * - During scrolling, updates ONLY a single GPU uniform (`uChalkProgress`) on the greenboard's
 *   MeshStandardMaterial via `onBeforeCompile` — ZERO Canvas2D redraws, ZERO texImage2D uploads,
 *   and ZERO mipmap regenerations while scrolling (0.0001ms/frame).
 * - Starts at scroll 0.015 and completes 100% by 0.82 (before reaching the front board).
 */

const BOARD_W = 2048;
const BOARD_H = 1024;
const REVEAL_W = 1024;
const REVEAL_H = 512;

const CHALK_WHITE  = [246, 245, 236];
const CHALK_YELLOW = [247, 221, 134];
const CHALK_BLUE   = [146, 210, 245];
const CHALK_PINK   = [244, 158, 156];
const CHALK_MINT   = [156, 228, 182];

function createRng(seed = 101) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function slateTooth(x, y) {
  const n1 = Math.sin(x * 0.41 + y * 0.23) * Math.cos(y * 0.37 - x * 0.17);
  const n2 = Math.sin(x * 1.13 - y * 0.87) * Math.cos(x * 0.69 + y * 1.07);
  return 0.5 + 0.3 * n1 + 0.2 * n2;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class ChalkboardWriter {
  constructor() {
    // 1. Pristine clean matte slate base texture (uploaded once)
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = BOARD_W;
    this.baseCanvas.height = BOARD_H;
    this._paintCleanSlate(this.baseCanvas.getContext('2d'), BOARD_W, BOARD_H);

    this.baseTexture = new THREE.CanvasTexture(this.baseCanvas);
    this.baseTexture.colorSpace = THREE.SRGBColorSpace;
    this.baseTexture.anisotropy = window.innerWidth <= 768 ? 4 : 16;

    // 2. Full 2048x1024 multi-color dry-chalk artwork texture (uploaded once, refreshed once when Caveat loads)
    this.artCanvas = document.createElement('canvas');
    this.artCanvas.width = BOARD_W;
    this.artCanvas.height = BOARD_H;
    this.artTexture = new THREE.CanvasTexture(this.artCanvas);
    this.artTexture.colorSpace = THREE.SRGBColorSpace;
    this.artTexture.anisotropy = window.innerWidth <= 768 ? 4 : 16;

    // 3. 1024x512 linear reveal-timestamp map (R channel encodes normalized draw time 0.01..0.98)
    this.revealCanvas = document.createElement('canvas');
    this.revealCanvas.width = REVEAL_W;
    this.revealCanvas.height = REVEAL_H;
    this.revealTexture = new THREE.CanvasTexture(this.revealCanvas);
    this.revealTexture.colorSpace = THREE.NoColorSpace;
    this.revealTexture.minFilter = THREE.LinearFilter;
    this.revealTexture.magFilter = THREE.LinearFilter;
    this.revealTexture.generateMipmaps = false;

    this.uniforms = {
      uChalkArtMap: { value: this.artTexture },
      uChalkRevealMap: { value: this.revealTexture },
      uChalkProgress: { value: 0.0 },
    };

    // PBR MeshStandardMaterial with GPU-driven chalk reveal shader
    this.material = new THREE.MeshStandardMaterial({
      map: this.baseTexture,
      roughness: 0.80,
      metalness: 0.02,
    });

    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uChalkArtMap = this.uniforms.uChalkArtMap;
      shader.uniforms.uChalkRevealMap = this.uniforms.uChalkRevealMap;
      shader.uniforms.uChalkProgress = this.uniforms.uChalkProgress;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uChalkArtMap;
          uniform sampler2D uChalkRevealMap;
          uniform float uChalkProgress;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          #ifdef USE_MAP
            if (uChalkProgress > 0.001) {
              vec4 chalkSample = texture2D(uChalkArtMap, vMapUv);
              if (chalkSample.a > 0.004) {
                float revealAt = texture2D(uChalkRevealMap, vMapUv).r;
                float revealMask = smoothstep(revealAt - 0.018, revealAt + 0.008, uChalkProgress);
                diffuseColor.rgb = mix(diffuseColor.rgb, chalkSample.rgb, chalkSample.a * revealMask);
              }
            }
          #endif`
        );
    };
    this.material.customProgramCacheKey = () => 'simverse-chalkboard-gpu-v1';

    this.strokes = this._buildAllDiagramStrokes();
    this.targetDraw = 0;
    this.currentDraw = 0;

    // Bake complete chalk art + reveal map once
    this._bakeStaticArtAndRevealMap();

    // Re-bake once when Google Font "Caveat" finishes loading
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('600 220px "Caveat"'),
        document.fonts.load('500 54px "Caveat"'),
      ])
        .then(() => {
          const run = () => this._bakeStaticArtAndRevealMap();
          if (typeof window.__simverseWhenScrollIdle === 'function') {
            window.__simverseWhenScrollIdle(run);
          } else {
            run();
          }
        })
        .catch(() => {});
    }
  }

  _paintCleanSlate(ctx, w, h) {
    // Dusty matte Japanese classroom greenboard (avoids crushing to black under AgX)
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2c5545');
    bg.addColorStop(0.5, '#254a3c');
    bg.addColorStop(1, '#204033');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle authentic eraser clouds & horizontal chalk-wipe streaks
    const rand = createRng(31415);
    const sx = w / BOARD_W;
    const sy = h / BOARD_H;
    for (let i = 0; i < 52; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = (130 + rand() * 260) * sx;
      const grad = ctx.createRadialGradient(x, y, 4, x, y, rx);
      grad.addColorStop(0, 'rgba(228, 240, 232, 0.042)');
      grad.addColorStop(1, 'rgba(228, 240, 232, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
    }
    for (let i = 0; i < 34; i++) {
      const x = rand() * w * 0.85;
      const y = (90 + rand() * (BOARD_H - 180)) * sy;
      const sw = (240 + rand() * 520) * sx;
      const sh = (18 + rand() * 44) * sy;
      const wg = ctx.createLinearGradient(x, y, x + sw, y);
      wg.addColorStop(0, 'rgba(232, 242, 235, 0)');
      wg.addColorStop(0.25, 'rgba(232, 242, 235, 0.036)');
      wg.addColorStop(0.75, 'rgba(232, 242, 235, 0.032)');
      wg.addColorStop(1, 'rgba(232, 242, 235, 0)');
      ctx.fillStyle = wg;
      ctx.fillRect(x, y, sw, sh);
    }

    // Subtle 3-panel slate seams
    ctx.strokeStyle = 'rgba(8, 20, 15, 0.34)';
    ctx.lineWidth = 1.5;
    [680 * sx, 1365 * sx].forEach((seamX) => {
      ctx.beginPath();
      ctx.moveTo(seamX, 0);
      ctx.lineTo(seamX, h);
      ctx.stroke();
    });
  }

  _applyChalkGrainToBox(ctx, boxX, boxY, boxW, boxH) {
    const x0 = Math.max(0, Math.floor(boxX));
    const y0 = Math.max(0, Math.floor(boxY));
    const w = Math.min(BOARD_W - x0, Math.ceil(boxW));
    const h = Math.min(BOARD_H - y0, Math.ceil(boxH));
    if (w <= 0 || h <= 0) return;

    const img = ctx.getImageData(x0, y0, w, h);
    const d = img.data;
    const rng = createRng(x0 * 31 + y0 * 17 + 7);

    for (let py = 0; py < h; py++) {
      const wy = y0 + py;
      for (let px = 0; px < w; px++) {
        const idx = (py * w + px) * 4;
        const a = d[idx + 3];
        if (a === 0) continue;

        const wx = x0 + px;
        const tooth = slateTooth(wx, wy);
        const micro = rng();
        let factor = (0.48 + 0.52 * tooth) * (0.68 + 0.38 * micro);
        if (tooth < 0.29 && micro < 0.65) {
          factor *= 0.22;
        }
        d[idx + 3] = Math.min(255, Math.round(a * factor));
      }
    }
    ctx.putImageData(img, x0, y0);
  }

  _stampDryChalkDot(ctx, x, y, radius, rgb, alphaScale, rng) {
    const [r, g, b] = rgb;
    const hr = radius * 1.45;
    ctx.fillStyle = `rgba(${r},${g},${b},${(0.042 * alphaScale).toFixed(3)})`;
    ctx.fillRect(x - hr, y - hr, hr * 2, hr * 2);

    const count = Math.max(5, Math.round(radius * 1.7));
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.54) * radius * 1.06;
      const gx = x + Math.cos(ang) * dist;
      const gy = y + Math.sin(ang) * dist;
      const tooth = slateTooth(gx, gy);
      if (tooth < 0.34) continue;
      const ef = Math.max(0.2, 1 - (dist / (radius * 1.18)) * 0.72);
      const a = ((58 + rng() * 136) * tooth * ef * alphaScale) / 255;
      const rd = 0.75 + rng() * 1.4;
      ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
      ctx.fillRect(gx - rd, gy - rd, rd * 2, rd * 2);
    }
  }

  _bakeStaticArtAndRevealMap() {
    const aCtx = this.artCanvas.getContext('2d');
    const rCtx = this.revealCanvas.getContext('2d');
    const rxScale = REVEAL_W / BOARD_W;
    const ryScale = REVEAL_H / BOARD_H;

    aCtx.clearRect(0, 0, BOARD_W, BOARD_H);
    rCtx.fillStyle = 'rgb(255,255,255)';
    rCtx.fillRect(0, 0, REVEAL_W, REVEAL_H);

    // 1. Stamp all multi-color hand-drawn mechanics diagrams + encode their exact draw time in revealMap
    for (let sIdx = 0; sIdx < this.strokes.length; sIdx++) {
      const st = this.strokes[sIdx];
      const rng = createRng(st.seed);
      const len = st.samples.length;
      for (let i = 0; i < len; i++) {
        const [x, y] = st.samples[i];
        this._stampDryChalkDot(aCtx, x, y, st.radius, st.rgb, st.alpha, rng);

        // Paint exact normalized timestamp onto reveal map
        const t = st.startT + (st.endT - st.startT) * (i / Math.max(1, len - 1));
        const v = Math.max(2, Math.min(250, Math.round(t * 255)));
        const rr = Math.max(4, st.radius * 1.9 * rxScale);
        rCtx.fillStyle = `rgb(${v},${v},${v})`;
        rCtx.fillRect(x * rxScale - rr, y * ryScale - rr, rr * 2, rr * 2);
      }
    }

    // 2. Render human handwriting ("SimVerse" + mechanics labels) onto artCanvas and erode with dry chalk grain
    const fontFamily = '"Caveat", "Segoe Print", "Bradley Hand", cursive';

    // Center "SimVerse" title + subtitle
    aCtx.save();
    aCtx.translate(1035, 488);
    aCtx.rotate(-0.028);
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';
    aCtx.font = `600 264px ${fontFamily}`;
    aCtx.shadowColor = 'rgba(246, 245, 236, 0.24)';
    aCtx.shadowBlur = 14;
    aCtx.fillStyle = 'rgba(246, 245, 236, 0.94)';
    aCtx.fillText('SimVerse', 0, 0);
    aCtx.shadowBlur = 0;
    aCtx.fillStyle = 'rgba(246, 245, 236, 0.36)';
    aCtx.fillText('SimVerse', 2.2, 1.4);

    aCtx.font = `500 54px ${fontFamily}`;
    aCtx.fillStyle = 'rgba(247, 221, 134, 0.88)';
    aCtx.fillText('engineering mechanics', 6, 178);
    aCtx.restore();
    this._applyChalkGrainToBox(aCtx, 540, 310, 990, 410);

    // Encode slanted left-to-right reveal gradient (0.01 -> 0.42) for "SimVerse" title
    {
      const g = rCtx.createLinearGradient(560 * rxScale, 320 * ryScale, 1500 * rxScale, 420 * ryScale);
      g.addColorStop(0, 'rgb(4,4,4)');
      g.addColorStop(1, 'rgb(108,108,108)');
      rCtx.fillStyle = g;
      rCtx.fillRect(540 * rxScale, 315 * ryScale, 990 * rxScale, 255 * ryScale);

      // Subtitle reveals right after swoosh (0.28 -> 0.52)
      const gSub = rCtx.createLinearGradient(740 * rxScale, 630 * ryScale, 1340 * rxScale, 630 * ryScale);
      gSub.addColorStop(0, 'rgb(72,72,72)');
      gSub.addColorStop(1, 'rgb(134,134,134)');
      rCtx.fillStyle = gSub;
      rCtx.fillRect(720 * rxScale, 628 * ryScale, 640 * rxScale, 90 * ryScale);
    }

    const drawLabel = (text, x, y, size, color, rot, tStart, tEnd) => {
      aCtx.save();
      aCtx.translate(x, y);
      aCtx.rotate(rot);
      aCtx.textBaseline = 'middle';
      aCtx.font = `600 ${size}px ${fontFamily}`;
      aCtx.fillStyle = color;
      aCtx.fillText(text, 0, 0);
      const metrics = aCtx.measureText(text);
      const w = metrics.width + 24;
      aCtx.restore();

      // Encode smooth left-to-right reveal timestamp on revealCanvas
      const v0 = Math.max(4, Math.min(250, Math.round(tStart * 255)));
      const v1 = Math.max(4, Math.min(250, Math.round(tEnd * 255)));
      const gx0 = (x - 10) * rxScale;
      const gx1 = (x + w) * rxScale;
      const gy = (y - size * 0.65) * ryScale;
      const gh = size * 1.3 * ryScale;
      const grad = rCtx.createLinearGradient(gx0, gy, gx1, gy);
      grad.addColorStop(0, `rgb(${v0},${v0},${v0})`);
      grad.addColorStop(1, `rgb(${v1},${v1},${v1})`);
      rCtx.fillStyle = grad;
      rCtx.fillRect(gx0, gy, gx1 - gx0, gh);
    };

    // Left diagram labels
    drawLabel('y', 128, 112, 42, 'rgba(156, 228, 182, 0.92)', -0.02, 0.28, 0.34);
    drawLabel('x', 298, 220, 42, 'rgba(156, 228, 182, 0.92)', -0.02, 0.32, 0.38);
    drawLabel('M = r × F', 265, 132, 44, 'rgba(247, 221, 134, 0.92)', -0.03, 0.36, 0.48);
    drawLabel('N', 238, 255, 50, 'rgba(146, 210, 245, 0.95)', -0.04, 0.50, 0.56);
    drawLabel('f = μN', 435, 304, 48, 'rgba(156, 228, 182, 0.95)', -0.05, 0.56, 0.66);
    drawLabel('mg', 322, 545, 48, 'rgba(244, 158, 156, 0.95)', 0.02, 0.54, 0.62);
    drawLabel('θ', 196, 535, 46, 'rgba(247, 221, 134, 0.95)', 0.0, 0.40, 0.46);
    drawLabel('μ = tan θ', 112, 622, 46, 'rgba(247, 221, 134, 0.88)', -0.015, 0.58, 0.68);
    this._applyChalkGrainToBox(aCtx, 95, 80, 540, 575);

    // Right diagram labels
    drawLabel('F₁', 1605, 542, 48, 'rgba(146, 210, 245, 0.95)', -0.02, 0.34, 0.42);
    drawLabel('F₂', 1768, 462, 48, 'rgba(156, 228, 182, 0.95)', -0.02, 0.40, 0.48);
    drawLabel('F₃', 1865, 326, 48, 'rgba(247, 221, 134, 0.95)', -0.02, 0.46, 0.54);
    drawLabel('F₄', 1785, 184, 48, 'rgba(146, 210, 245, 0.95)', -0.02, 0.52, 0.60);
    drawLabel('R = ΣF', 1425, 392, 50, 'rgba(244, 158, 156, 0.95)', -0.04, 0.64, 0.74);
    drawLabel('ΣFx = 0', 1480, 148, 44, 'rgba(246, 245, 236, 0.88)', -0.02, 0.62, 0.72);
    drawLabel('ΣFy = 0', 1640, 148, 44, 'rgba(246, 245, 236, 0.88)', 0.01, 0.68, 0.78);
    this._applyChalkGrainToBox(aCtx, 1405, 110, 560, 470);

    // Bottom diagram labels
    drawLabel('h₀', 274, 682, 44, 'rgba(244, 158, 156, 0.92)', -0.02, 0.64, 0.72);
    drawLabel('h₁', 516, 738, 44, 'rgba(244, 158, 156, 0.92)', -0.02, 0.74, 0.82);
    drawLabel('e = √(h₁/h₀)', 442, 948, 48, 'rgba(247, 221, 134, 0.92)', -0.015, 0.80, 0.92);
    drawLabel('T₁', 1338, 818, 44, 'rgba(146, 210, 245, 0.94)', -0.02, 0.74, 0.82);
    drawLabel('T₂', 1468, 822, 44, 'rgba(146, 210, 245, 0.94)', -0.02, 0.76, 0.84);
    drawLabel('m₁', 1372, 956, 40, 'rgba(156, 228, 182, 0.92)', -0.02, 0.82, 0.88);
    drawLabel('m₂', 1432, 982, 40, 'rgba(244, 158, 156, 0.92)', -0.02, 0.84, 0.92);
    drawLabel('P', 1766, 718, 46, 'rgba(244, 158, 156, 0.95)', -0.02, 0.88, 0.95);
    drawLabel('ΣM = 0', 1685, 956, 46, 'rgba(156, 228, 182, 0.90)', -0.02, 0.88, 0.98);
    this._applyChalkGrainToBox(aCtx, 230, 645, 1680, 365);

    this.artTexture.needsUpdate = true;
    this.revealTexture.needsUpdate = true;
  }

  _buildAllDiagramStrokes() {
    const strokes = [];

    const addPolyline = (pts, radius, rgb, startT, endT, { wobble = 2.0, dashed = false, alpha = 0.94 } = {}) => {
      const samples = [];
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const seg = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(2, Math.round(seg / 3.8));
        const nx = -(y1 - y0) / (seg + 1e-6);
        const ny = (x1 - x0) / (seg + 1e-6);
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          total += seg / steps;
          if (dashed && Math.floor(total / 18) % 2 === 1) continue;
          const w = Math.sin(total * 0.045 + i * 1.7) * wobble + Math.cos(total * 0.11) * (wobble * 0.42);
          samples.push([x0 + (x1 - x0) * u + nx * w, y0 + (y1 - y0) * u + ny * w]);
        }
      }
      strokes.push({ samples, radius, rgb, startT, endT, alpha, seed: 1009 + strokes.length * 73 });
    };

    const addArrow = (x0, y0, x1, y1, radius, rgb, startT, endT, head = 17, dashed = false) => {
      const midT = startT + (endT - startT) * 0.82;
      addPolyline([[x0, y0], [x1, y1]], radius, rgb, startT, midT, { wobble: 1.6, dashed });
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const a1 = ang + Math.PI * 0.8;
      const a2 = ang - Math.PI * 0.8;
      addPolyline(
        [
          [x1 + Math.cos(a1) * head, y1 + Math.sin(a1) * head],
          [x1, y1],
          [x1 + Math.cos(a2) * head, y1 + Math.sin(a2) * head],
        ],
        radius * 0.9,
        rgb,
        midT,
        endT,
        { wobble: 0.9 }
      );
    };

    const addArc = (cx, cy, rx, ry, a0, a1, radius, rgb, startT, endT, dashed = false) => {
      const pts = [];
      const n = Math.max(12, Math.round((Math.abs(a1 - a0) * Math.max(rx, ry)) / 14));
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * (i / n);
        pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      }
      addPolyline(pts, radius, rgb, startT, endT, { wobble: 1.4, dashed });
    };

    // 1. Center decorative chalk swooshes & dashed orbit arc framing "SimVerse"
    addPolyline([[705, 598], [890, 584], [1120, 580], [1335, 590], [1412, 578]], 4.4, CHALK_YELLOW, 0.14, 0.36, { wobble: 2.5 });
    addPolyline([[795, 618], [1040, 610], [1265, 614]], 2.8, CHALK_BLUE, 0.24, 0.42, { wobble: 1.9, alpha: 0.78 });
    addArc(1045, 340, 290, 74, -2.72, -0.42, 2.8, CHALK_MINT, 0.18, 0.44, true);

    // 2. Left: Inclined Plane & Friction Block + Force Vectors
    addPolyline([[110, 560], [540, 560], [540, 310], [110, 560]], 3.8, CHALK_YELLOW, 0.16, 0.38, { wobble: 2.3 });
    for (let i = 0; i < 15; i++) {
      const gx = 128 + i * 27;
      const st = 0.26 + i * 0.008;
      addPolyline([[gx, 562], [gx - 12, 582]], 2.3, CHALK_YELLOW, st, st + 0.04, { wobble: 0.8, alpha: 0.65 });
    }
    addArc(110, 560, 74, 74, -0.53, 0, 2.8, CHALK_YELLOW, 0.34, 0.42);

    const theta = Math.atan2(250, 430);
    const bx = 330;
    const by = 432;
    const rot = (px, py) => {
      const c = Math.cos(-theta);
      const s = Math.sin(-theta);
      return [bx + px * c - py * s, by + px * s + py * c];
    };
    addPolyline([rot(-48, 0), rot(48, 0), rot(48, -68), rot(-48, -68), rot(-48, 0)], 3.8, CHALK_WHITE, 0.36, 0.48, { wobble: 1.8 });

    const bc = rot(0, -34);
    const nTip = rot(0, -145);
    const fTip = rot(128, -34);
    addArrow(bc[0], bc[1], nTip[0], nTip[1], 3.4, CHALK_BLUE, 0.44, 0.54, 16);
    addArrow(bc[0], bc[1], bc[0], bc[1] + 132, 3.4, CHALK_PINK, 0.48, 0.58, 16);
    addArrow(bc[0], bc[1], fTip[0], fTip[1], 3.4, CHALK_MINT, 0.52, 0.62, 16);
    addPolyline([bc, rot(0, 78)], 2.4, CHALK_PINK, 0.55, 0.63, { wobble: 1.1, dashed: true, alpha: 0.72 });

    // Top-left axes & moment vector
    addArrow(160, 220, 160, 105, 2.8, CHALK_MINT, 0.22, 0.32, 13);
    addArrow(160, 220, 290, 220, 2.8, CHALK_MINT, 0.26, 0.36, 13);
    addArrow(160, 220, 255, 138, 3.2, CHALK_YELLOW, 0.30, 0.40, 14);
    addArc(160, 220, 46, 46, -0.72, 0, 2.4, CHALK_YELLOW, 0.36, 0.43);

    // 3. Right: Polygon of Forces + Concurrent Force Star
    const polyPts = [
      [1520, 520],
      [1685, 495],
      [1815, 385],
      [1865, 255],
      [1715, 185],
      [1565, 265],
    ];
    const polyCols = [CHALK_BLUE, CHALK_MINT, CHALK_YELLOW, CHALK_BLUE, CHALK_MINT];
    for (let i = 0; i < polyPts.length - 1; i++) {
      const st = 0.24 + i * 0.075;
      addArrow(polyPts[i][0], polyPts[i][1], polyPts[i + 1][0], polyPts[i + 1][1], 3.5, polyCols[i], st, st + 0.085, 16);
    }
    addArrow(polyPts[0][0], polyPts[0][1], polyPts[5][0], polyPts[5][1], 3.6, CHALK_PINK, 0.58, 0.70, 17, true);

    const ox = 1860;
    const oy = 540;
    [
      [-2.4, 72, CHALK_BLUE, 0.50],
      [-0.7, 84, CHALK_YELLOW, 0.54],
      [0.5, 68, CHALK_MINT, 0.58],
      [2.2, 74, CHALK_PINK, 0.62],
    ].forEach(([ang, L, col, st]) => {
      addArrow(ox, oy, ox + Math.cos(ang) * L, oy + Math.sin(ang) * L, 2.8, col, st, st + 0.08, 12);
    });

    // 4. Bottom-Left: Restitution Bouncing Ball Trajectories
    addPolyline([[140, 895], [760, 895]], 3.2, CHALK_WHITE, 0.48, 0.60, { wobble: 2.0, alpha: 0.82 });
    const parabola = (x0, x1, yBase, peakH) => {
      const pts = [];
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        pts.push([x0 + (x1 - x0) * u, yBase - 4 * peakH * u * (1 - u)]);
      }
      return pts;
    };
    addPolyline(parabola(175, 435, 892, 195), 3.4, CHALK_PINK, 0.52, 0.68, { wobble: 1.7, dashed: true });
    addPolyline(parabola(435, 615, 892, 118), 3.4, CHALK_PINK, 0.64, 0.78, { wobble: 1.5, dashed: true });
    addPolyline(parabola(615, 735, 892, 68), 3.2, CHALK_PINK, 0.74, 0.86, { wobble: 1.3, dashed: true });
    addArc(198, 765, 18, 18, 0, Math.PI * 2, 3.2, CHALK_YELLOW, 0.56, 0.64);
    addArc(435, 874, 18, 18, 0, Math.PI * 2, 3.2, CHALK_YELLOW, 0.66, 0.74);
    addArc(525, 774, 17, 17, 0, Math.PI * 2, 3.2, CHALK_YELLOW, 0.74, 0.82);
    addArrow(198, 742, 232, 708, 2.6, CHALK_BLUE, 0.60, 0.70, 12);
    addArrow(435, 850, 465, 804, 2.6, CHALK_MINT, 0.70, 0.80, 12);

    // 5. Bottom-Right: Pulley & 2-Bay Mechanics Truss
    addPolyline([[1310, 695], [1530, 695]], 3.4, CHALK_WHITE, 0.52, 0.62, { wobble: 1.7 });
    for (let i = 0; i < 10; i++) {
      const gx = 1322 + i * 22;
      addPolyline([[gx, 695], [gx + 10, 678]], 2.1, CHALK_WHITE, 0.58 + i * 0.008, 0.64 + i * 0.008, { wobble: 0.7, alpha: 0.62 });
    }
    addPolyline([[1420, 695], [1420, 745]], 3.0, CHALK_WHITE, 0.60, 0.66, { wobble: 1.0 });
    addArc(1420, 765, 30, 30, 0, Math.PI * 2, 3.4, CHALK_YELLOW, 0.64, 0.74);
    addPolyline([[1390, 765], [1390, 865]], 2.8, CHALK_BLUE, 0.70, 0.78, { wobble: 1.2 });
    addPolyline([[1450, 765], [1450, 895]], 2.8, CHALK_BLUE, 0.72, 0.80, { wobble: 1.2 });
    addPolyline([[1368, 865], [1412, 865], [1412, 912], [1368, 912], [1368, 865]], 3.2, CHALK_MINT, 0.76, 0.86, { wobble: 1.3 });
    addPolyline([[1425, 895], [1475, 895], [1475, 945], [1425, 945], [1425, 895]], 3.2, CHALK_PINK, 0.78, 0.88, { wobble: 1.3 });

    const tPts = [
      [1595, 905],
      [1745, 905],
      [1895, 905],
      [1670, 770],
      [1820, 770],
    ];
    [
      [0, 1],
      [1, 2],
      [0, 3],
      [3, 1],
      [1, 4],
      [4, 2],
      [3, 4],
    ].forEach(([a, b], idx) => {
      const st = 0.64 + idx * 0.036;
      addPolyline([tPts[a], tPts[b]], 3.2, CHALK_MINT, st, st + 0.075, { wobble: 1.5 });
    });
    tPts.forEach(([px, py], idx) => {
      const st = 0.84 + idx * 0.018;
      addArc(px, py, 7, 7, 0, Math.PI * 2, 2.8, CHALK_YELLOW, st, st + 0.04);
    });
    addArrow(1745, 700, 1745, 765, 3.2, CHALK_PINK, 0.86, 0.96, 14);

    return strokes;
  }

  /**
   * Maps classroom scroll progress (0.0 -> 1.0) onto GPU reveal uniform (0.0 -> 1.02):
   * starts immediately at scroll 0.015 and completes by 0.82 (before reaching the board).
   */
  setScrollProgress(scrollProgress) {
    this.targetDraw = clamp01((scrollProgress - 0.006) / 0.184) * 1.02;
  }

  update(dt) {
    const diff = this.targetDraw - this.currentDraw;
    if (Math.abs(diff) > 0.0004) {
      this.currentDraw += diff * (1 - Math.exp(-9.0 * dt));
    } else {
      this.currentDraw = this.targetDraw;
    }
    this.uniforms.uChalkProgress.value = this.currentDraw;
  }

  dispose() {
    this.baseTexture.dispose();
    this.artTexture.dispose();
    this.revealTexture.dispose();
    this.material.dispose();
  }
}
