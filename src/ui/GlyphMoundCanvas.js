/**
 * GlyphMound Voice Input (vanilla JS Canvas 2D port).
 * Renders a shimmering white monospace glyph sand-pile that reacts while
 * Web Speech Recognition is listening, with live timer and stop control.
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

export function createGlyphMoundVoice(container, { onStop } = {}) {
  container.innerHTML = `
    <div class="svai-gmv-card">
      <div class="svai-gmv-top">
        <span class="svai-gmv-transcript" data-gmv-text>Listening…</span>
        <span class="svai-gmv-status">
          <span class="svai-gmv-dot"></span>
          <span data-gmv-timer>0:00</span>
        </span>
      </div>
      <canvas class="svai-gmv-canvas" aria-hidden="true"></canvas>
      <button type="button" class="svai-gmv-stop" data-gmv-stop title="Stop listening" aria-label="Stop listening">
        <span class="svai-gmv-stop-sq"></span>
      </button>
    </div>
  `;

  const card = container.querySelector('.svai-gmv-card');
  const canvas = container.querySelector('.svai-gmv-canvas');
  const textEl = container.querySelector('[data-gmv-text]');
  const timerEl = container.querySelector('[data-gmv-timer]');
  const stopBtn = container.querySelector('[data-gmv-stop]');
  const ctx = canvas.getContext('2d');

  stopBtn.addEventListener('click', () => onStop?.());

  let active = false;
  let raf = 0;
  let startTs = 0;
  let clock = 0;
  let last = 0;
  let env = 0;
  let chars = [];
  let w = 0;
  let h = 0;
  let dpr = 1;
  let speechEnergy = 0;

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const resize = () => {
    const r = card.getBoundingClientRect();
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
  ro.observe(card);

  const moundCentre = (t) => w * (0.50 + 0.04 * Math.sin(t * 0.9) + 0.025 * Math.sin(t * 2.3 + 1));

  const shape = (x, t, still) => {
    const c = still ? w * 0.50 : moundCentre(t);
    const dx = Math.abs(x - c) / (w * 0.35);
    const tri = dx < 1 ? (1 - dx) ** 1.15 : 0;
    const gau = Math.exp(-(((x - c) / (w * 0.16)) ** 2));
    const so = still ? w * 0.08 : w * 0.10 * Math.sin(t * 1.3 + 1);
    const sec = 0.30 * Math.exp(-(((x - c - so) / (w * 0.065)) ** 2));
    const so2 = still ? -w * 0.12 : -w * 0.14 * Math.sin(t * 0.7 + 2);
    const third = still ? 0 : 0.24 * Math.max(0, Math.sin(t * 1.9)) * Math.exp(-(((x - c - so2) / (w * 0.055)) ** 2));
    const energyBoost = 0.72 + speechEnergy * 0.38;
    const loud = still
      ? 1
      : energyBoost * (0.76 + 0.20 * (0.5 + 0.5 * Math.sin(t * 8.3)) * (0.5 + 0.5 * Math.sin(t * 2.9 + 1)) + 0.08 * Math.sin(t * 11.3 + x * 0.035));
    return ((0.6 * tri + 0.4 * gau + sec + third) / 1.05) * loud;
  };

  const tick = (now) => {
    if (!active && env <= 0.005) {
      raf = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    clock += dt;
    speechEnergy = Math.max(0, speechEnergy - dt * 1.6);

    const targetEnv = active ? 1 : 0;
    env += (targetEnv - env) * Math.min(1, dt * (active ? 4.5 : 7.0));

    if (active) {
      const secs = Math.floor((now - startTs) / 1000);
      timerEl.textContent = `0:${String(Math.min(59, secs)).padStart(2, '0')}`;
    }

    if (w <= 0 || h <= 0) resize();
    if (w <= 0 || h <= 0) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const still = mqReduce.matches;
    const base = h - 4;
    const cw = 5.2;
    const rh = 7.6;
    const cols = Math.floor((w - 10) / cw);
    const x0 = (w - cols * cw) / 2;
    const rows = 9;
    if (chars.length !== cols * rows) chars = new Array(cols * rows).fill('');

    ctx.font = '500 7.6px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const c = still ? w * 0.50 : moundCentre(clock);
    const eSmooth = smooth(env);

    for (let ci = 0; ci < cols; ci++) {
      const x = x0 + (ci + 0.5) * cw;
      const hp = eSmooth * 46 * shape(x, clock, still);
      const floor = eSmooth * Math.exp(-(((x - c) / (w * 0.35)) ** 8));
      for (let r = 0; r < rows; r++) {
        const yc = r * rh + rh / 2;
        const d = hp - yc;
        let lv = d > 0 ? clamp01(d / (24 * Math.max(0.45, eSmooth)) + 0.28) : -1;
        if (r === 0 && floor > 0.2) lv = Math.max(lv, 0.18 + 0.28 * floor);
        let alpha;
        if (lv < 0) {
          if (d < -12 || still || Math.abs(x - c) > w * 0.36) continue;
          const idx = ci * rows + r;
          const seed = Math.sin(idx * 12.9898 + Math.floor(clock * 9) * 78.233) * 43758.5453;
          if (seed - Math.floor(seed) > 0.10 * eSmooth) continue;
          lv = 0.05;
          alpha = 0.30 * eSmooth;
        } else {
          const n = still ? 0.7 : hn(ci, r, Math.floor(clock * 12));
          if (r > 0 && n < 0.12 * (1 - lv)) continue;
          lv = clamp01(lv * (0.75 + 0.4 * n));
          alpha = (0.24 + 0.76 * lv) * Math.min(1, eSmooth * 2.8);
        }
        const idx = ci * rows + r;
        if (!chars[idx] || (!still && Math.random() < 0.32)) chars[idx] = pickChar(lv);
        ctx.fillStyle = `rgba(248, 248, 250, ${alpha.toFixed(3)})`;
        ctx.fillText(chars[idx], x, base - yc + 1);
      }
    }

    // Soft additive white glow pass
    if ('filter' in ctx && !still) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.filter = `blur(${(2.4 * dpr).toFixed(1)}px)`;
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
  };

  return {
    start() {
      active = true;
      startTs = performance.now();
      last = startTs;
      timerEl.textContent = '0:00';
      textEl.textContent = 'Listening…';
      container.classList.add('is-active');
      resize();
      if (!raf) raf = requestAnimationFrame(tick);
    },
    setTranscript(str) {
      textEl.textContent = str && str.trim() ? str.trim() : 'Listening…';
      speechEnergy = 1.0;
    },
    stop() {
      active = false;
      container.classList.remove('is-active');
    },
    destroy() {
      active = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}
