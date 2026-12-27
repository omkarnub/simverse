/**
 * GlyphMound Voice Visualizer (vanilla JS Canvas 2D port).
 * Renders a shimmering white monospace glyph sand-pile directly inside the
 * unified frosted-glass composer prompt box, reacting smoothly to live mic RMS
 * energy (when available) or organic speech pulses.
 */

const TIER_FAINT = ".,:;~-=+'";
const TIER_LOW = "()/|1?ijltfrxvnuczj";
const TIER_MID = "JUYXCLQ0Zmwqpdbkhao";
const TIER_HIGH = "*#%&8$BMW@";

const hn = (a, b, c) => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};

function pickChar(v) {
  const tier = v < 0.12 ? TIER_FAINT : v < 0.38 ? TIER_LOW : v < 0.62 ? TIER_MID : TIER_HIGH;
  return tier[(Math.random() * tier.length) | 0];
}

export function createGlyphMoundCanvas(canvas, hostEl) {
  const ctx = canvas.getContext('2d');
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  let active = false;
  let raf = 0;
  let clock = 0;
  let last = 0;
  let env = 0;
  let chars = [];
  let w = 0;
  let h = 0;
  let dpr = 1;
  let targetEnergy = 0.25;
  let smoothEnergy = 0.25;

  const resize = () => {
    const r = (hostEl || canvas).getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width;
    h = r.height;
    if (w <= 0 || h <= 0) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  };

  const ro = new ResizeObserver(resize);
  ro.observe(hostEl || canvas);

  // Center slightly left of the stop button so glyphs never collide with it
  const moundCentre = (t) => w * (0.46 + 0.04 * Math.sin(t * 0.9) + 0.025 * Math.sin(t * 2.3 + 1));

  const shape = (x, t, still) => {
    const c = still ? w * 0.46 : moundCentre(t);
    const dx = Math.abs(x - c) / (w * 0.34);
    const tri = dx < 1 ? (1 - dx) ** 1.15 : 0;
    const gau = Math.exp(-(((x - c) / (w * 0.15)) ** 2));
    const so = still ? w * 0.08 : w * 0.095 * Math.sin(t * 1.3 + 1);
    const sec = 0.30 * Math.exp(-(((x - c - so) / (w * 0.062)) ** 2));
    const so2 = still ? -w * 0.11 : -w * 0.13 * Math.sin(t * 0.7 + 2);
    const third = still ? 0 : 0.24 * Math.max(0, Math.sin(t * 1.9)) * Math.exp(-(((x - c - so2) / (w * 0.052)) ** 2));
    const energyScale = 0.58 + smoothEnergy * 0.65;
    const loud = still
      ? 1
      : energyScale * (0.76 + 0.20 * (0.5 + 0.5 * Math.sin(t * 8.3)) * (0.5 + 0.5 * Math.sin(t * 2.9 + 1)) + 0.08 * Math.sin(t * 11.3 + x * 0.035));
    return ((0.6 * tri + 0.4 * gau + sec + third) / 1.05) * loud;
  };

  const tick = (now) => {
    if (!active && env <= 0.005) {
      raf = 0;
      if (w > 0 && h > 0) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    clock += dt;

    // Smoothly track live audio energy and gently decay toward idle shimmer
    smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 14);
    targetEnergy = Math.max(0.22, targetEnergy - dt * 1.1);

    const targetEnv = active ? 1 : 0;
    env += (targetEnv - env) * Math.min(1, dt * (active ? 5.2 : 8.5));

    if (w <= 0 || h <= 0) resize();
    if (w <= 0 || h <= 0) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const still = mqReduce.matches;
    const base = h - 4;
    const cw = 5.4;
    const rh = 7.4;
    // Leave clean breathing room on left (10px) and right (46px for stop button)
    const usableW = Math.max(60, w - 56);
    const cols = Math.floor(usableW / cw);
    const x0 = 10;
    const maxPeakH = Math.max(24, h - 10);
    const rows = Math.max(4, Math.min(9, Math.floor((h - 6) / rh)));
    if (chars.length !== cols * rows) chars = new Array(cols * rows).fill('');

    ctx.font = '500 7.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const c = still ? w * 0.46 : moundCentre(clock);
    const eSmooth = smooth(env);

    for (let ci = 0; ci < cols; ci++) {
      const x = x0 + (ci + 0.5) * cw;
      // Softly taper near right edge so glyphs never touch the Stop button
      const rightFade = clamp01((w - 44 - x) / 28);
      if (rightFade <= 0.02) continue;

      const hp = eSmooth * maxPeakH * shape(x, clock, still) * rightFade;
      const floor = eSmooth * Math.exp(-(((x - c) / (w * 0.34)) ** 8)) * rightFade;

      for (let r = 0; r < rows; r++) {
        const yc = r * rh + rh / 2;
        const d = hp - yc;
        let lv = d > 0 ? clamp01(d / (22 * Math.max(0.45, eSmooth)) + 0.28) : -1;
        if (r === 0 && floor > 0.2) lv = Math.max(lv, 0.18 + 0.28 * floor);
        let alpha;
        if (lv < 0) {
          if (d < -10 || still || Math.abs(x - c) > w * 0.34) continue;
          const idx = ci * rows + r;
          const seed = Math.sin(idx * 12.9898 + Math.floor(clock * 9) * 78.233) * 43758.5453;
          if (seed - Math.floor(seed) > 0.10 * eSmooth) continue;
          lv = 0.05;
          alpha = 0.28 * eSmooth * rightFade;
        } else {
          const n = still ? 0.7 : hn(ci, r, Math.floor(clock * 12));
          if (r > 0 && n < 0.12 * (1 - lv)) continue;
          lv = clamp01(lv * (0.75 + 0.4 * n));
          alpha = (0.24 + 0.76 * lv) * Math.min(1, eSmooth * 2.8) * rightFade;
        }
        const idx = ci * rows + r;
        if (!chars[idx] || (!still && Math.random() < 0.32)) chars[idx] = pickChar(lv);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.fillText(chars[idx], x, base - yc + 1);
      }
    }

    if ('filter' in ctx && !still) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.50;
      ctx.filter = `blur(${(2.2 * dpr).toFixed(1)}px)`;
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
  };

  return {
    start() {
      active = true;
      last = performance.now();
      targetEnergy = 0.45;
      resize();
      if (!raf) raf = requestAnimationFrame(tick);
    },
    setEnergy(v) {
      targetEnergy = Math.max(targetEnergy, clamp01(v));
    },
    pulse() {
      targetEnergy = 1.0;
    },
    stop() {
      active = false;
    },
    destroy() {
      active = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}
