/**
 * GlyphMound Voice Visualizer + Glyph-to-Word Crystallizer (vanilla JS Canvas 2D).
 * Renders the shimmering white monospace ASCII sand-pile inside the unified
 * frosted-glass prompt box and materializes each newly spoken word directly
 * out of the same ASCII glyph tiers.
 */

const TIER_FAINT = ".,:;~-=+'";
const TIER_LOW = "()/|1?ijltfrxvnuczj";
const TIER_MID = "JUYXCLQ0Zmwqpdbkhao";
const TIER_HIGH = "*#%&8$BMW@";
const GLYPH_POOL = TIER_LOW + TIER_MID + TIER_HIGH;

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

export const GLYPH_FLIGHT_MS = 380;

/**
 * Materializes a spoken word out of the shimmering ASCII glyphs into crisp white text.
 */
export function animateWordFromGlyphs(el, word, delayMs = 0) {
  const target = String(word || '');
  el.dataset.targetWord = target;
  if (!target) {
    el.textContent = '';
    return;
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    el.textContent = target;
    return;
  }

  const startMs = performance.now() + delayMs;
  const durationMs = Math.min(260, 120 + target.length * 16);

  // Show initial glyph form immediately so it visibly emerges from the mound
  let initStr = '';
  for (let i = 0; i < target.length; i++) {
    initStr += GLYPH_POOL[(Math.random() * GLYPH_POOL.length) | 0];
  }
  el.textContent = initStr;
  el.classList.add('is-morphing');

  const step = (now) => {
    // Abort if element was removed or replaced with a different word
    if (!el.isConnected || el.dataset.targetWord !== target) return;
    if (now < startMs) {
      requestAnimationFrame(step);
      return;
    }
    const p = clamp01((now - startMs) / durationMs);
    if (p >= 1) {
      el.textContent = target;
      el.classList.remove('is-morphing');
      return;
    }
    const settled = Math.floor(p * target.length);
    let out = target.slice(0, settled);
    for (let i = settled; i < target.length; i++) {
      out += GLYPH_POOL[(Math.random() * GLYPH_POOL.length) | 0];
    }
    el.textContent = out;
    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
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
  let particles = [];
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

  // Center in the clear zone left of the Stop + Send buttons
  const moundCentre = (t) => w * (0.38 + 0.045 * Math.sin(t * 0.9) + 0.025 * Math.sin(t * 2.3 + 1));

  const shape = (x, t, still) => {
    const c = still ? w * 0.38 : moundCentre(t);
    const dx = Math.abs(x - c) / (w * 0.32);
    const tri = dx < 1 ? (1 - dx) ** 1.15 : 0;
    const gau = Math.exp(-(((x - c) / (w * 0.145)) ** 2));
    const so = still ? w * 0.075 : w * 0.09 * Math.sin(t * 1.3 + 1);
    const sec = 0.30 * Math.exp(-(((x - c - so) / (w * 0.06)) ** 2));
    const so2 = still ? -w * 0.10 : -w * 0.12 * Math.sin(t * 0.7 + 2);
    const third = still ? 0 : 0.24 * Math.max(0, Math.sin(t * 1.9)) * Math.exp(-(((x - c - so2) / (w * 0.05)) ** 2));
    const energyScale = 0.36 + smoothEnergy * 0.94;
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

    smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 14);
    targetEnergy = Math.max(0.12, targetEnergy - dt * 1.6);

    const targetEnv = active ? 1 : 0;
    env += (targetEnv - env) * Math.min(1, dt * (active ? 5.2 : 8.5));

    if (w <= 0 || h <= 0) resize();
    if (w <= 0 || h <= 0) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const still = mqReduce.matches;
    const base = h - 4;
    const cw = 5.4;
    const rh = 7.2;
    // Leave 92px on the right so glyphs never touch Stop + Send buttons
    const rightLimit = w - 92;
    const usableW = Math.max(60, rightLimit - 10);
    const cols = Math.floor(usableW / cw);
    const x0 = 10;
    // The canvas covers the whole composer so glyphs can fly up to the words;
    // the mound itself stays below the transcript row.
    const maxPeakH = Math.max(22, h - 42);
    const rows = Math.max(4, Math.min(9, Math.floor((h - 38) / rh)));
    if (chars.length !== cols * rows) chars = new Array(cols * rows).fill('');

    ctx.font = '500 7.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const c = still ? w * 0.38 : moundCentre(clock);
    const eSmooth = smooth(env);

    for (let ci = 0; ci < cols; ci++) {
      const x = x0 + (ci + 0.5) * cw;
      const rightFade = clamp01((rightLimit - x) / 26);
      if (rightFade <= 0.02) continue;

      const hp = eSmooth * maxPeakH * shape(x, clock, still) * rightFade;
      const floor = eSmooth * Math.exp(-(((x - c) / (w * 0.32)) ** 8)) * rightFade;

      for (let r = 0; r < rows; r++) {
        const yc = r * rh + rh / 2;
        const d = hp - yc;
        let lv = d > 0 ? clamp01(d / (22 * Math.max(0.45, eSmooth)) + 0.28) : -1;
        if (r === 0 && floor > 0.2) lv = Math.max(lv, 0.18 + 0.28 * floor);
        let alpha;
        if (lv < 0) {
          if (d < -10 || still || Math.abs(x - c) > w * 0.32) continue;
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

    if (particles.length) {
      ctx.font = '500 8.4px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      particles = particles.filter((p) => {
        const u = (now - p.born) / p.dur;
        if (u >= 1.3) return false;
        if (u < 0) return true;
        const m = Math.min(1, u);
        const q = m < 0.5 ? 4 * m * m * m : 1 - (-2 * m + 2) ** 3 / 2;
        const a = 1 - q;
        const x = a * a * p.x0 + 2 * a * q * p.cx + q * q * p.x1;
        const y = a * a * p.y0 + 2 * a * q * p.cy + q * q * p.y1;
        const fade = u <= 1 ? 1 : 1 - (u - 1) / 0.3;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`;
        ctx.fillText(p.ch, x, y);
        return true;
      });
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
      targetEnergy = 0.38;
      particles = [];
      resize();
      if (!raf) raf = requestAnimationFrame(tick);
    },
    setEnergy(v) {
      targetEnergy = Math.max(targetEnergy, clamp01(v));
    },
    pulse() {
      targetEnergy = 1.0;
    },
    /** Stream glyphs from the top of the mound to a word element. */
    emit(el, length, delayMs = 0) {
      if (!active || w <= 0) return;
      const host = canvas.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const c = moundCentre(clock);
      const n = Math.min(24, 10 + length * 2);
      const born = performance.now() + delayMs;
      for (let k = 0; k < n; k++) {
        const x0 = c + (Math.random() - 0.5) * w * 0.14;
        const y0 = h - 4 - smooth(env) * Math.max(22, h - 42) * shape(x0, clock, false) + 4;
        const x1 = r.left - host.left + Math.random() * r.width;
        const y1 = r.top - host.top + r.height / 2 + (Math.random() - 0.5) * r.height * 0.6;
        particles.push({
          born: born + Math.random() * 90,
          dur: GLYPH_FLIGHT_MS * (0.75 + Math.random() * 0.25),
          x0,
          y0,
          x1,
          y1,
          cx: (x0 + x1) / 2 + (Math.random() - 0.3) * 40,
          cy: Math.min(y0, y1) - 4 - Math.random() * 18,
          ch: GLYPH_POOL[(Math.random() * GLYPH_POOL.length) | 0],
        });
      }
    },
    stop() {
      active = false;
      particles = [];
    },
    destroy() {
      active = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}
