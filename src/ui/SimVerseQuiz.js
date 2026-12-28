import '../styles/simverse-quiz.css';
import { SIMS } from '../config/sims.js';
import { QUIZ_BANK } from '../data/quizBank.js';

const DEFAULT_WORKER_URL = 'https://simverse-ai.126omkar4024.workers.dev';
const HISTORY_KEY = 'simverse_quiz_history_v2';
const SEEN_STEMS_KEY = 'simverse_quiz_seen_v2';
const QUIZ_FETCH_TIMEOUT_MS = 24000;
const MAX_PIXEL_CELLS = 36000;

const LOAD_SUBTITLES = [
  'Generating fresh questions...',
  'Balancing formulas & difficulty...',
  'Checking numerical accuracy...',
  'Shuffling options & preparing canvas...',
];

const SVG_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const SVG_BACK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;
const SVG_COPY = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="1"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const SVG_CHECK = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

// Crisp large bespoke apparatus SVGs for all 9 Engineering Mechanics labs + Select All
const LAB_SVGS = {
  'lami-theorem': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="3.2"/><line x1="24" y1="20.8" x2="24" y2="6"/><polyline points="20.5 9.5 24 6 27.5 9.5"/><line x1="21.3" y1="25.8" x2="9" y2="35"/><polyline points="9.5 30.5 9 35 13.5 35.5"/><line x1="26.7" y1="25.8" x2="39" y2="35"/><polyline points="34.5 35.5 39 35 38.5 30.5"/><circle cx="24" cy="24" r="10.5" stroke-dasharray="2.5 3" opacity="0.55"/></svg>`,
  'polygon-forces': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="24,7 39,17 34,36 14,36 9,17"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/><line x1="24" y1="24" x2="24" y2="7" opacity="0.55"/><line x1="24" y1="24" x2="39" y2="17" opacity="0.55"/><line x1="24" y1="24" x2="34" y2="36" opacity="0.55"/><line x1="24" y1="24" x2="14" y2="36" opacity="0.55"/><line x1="24" y1="24" x2="9" y2="17" opacity="0.55"/></svg>`,
  'bell-crank-lever': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10 V32 H39" stroke-width="2.4"/><circle cx="16" cy="32" r="3.5" fill="rgba(255,255,255,0.18)"/><path d="M11 40 L16 35.5 L21 40 Z"/><line x1="39" y1="32" x2="39" y2="41"/><rect x="35.5" y="41" width="7" height="4"/><line x1="7" y1="10" x2="16" y2="10"/><polyline points="10.5 7 7 10 10.5 13"/></svg>`,
  'simply-supported-beam': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="23" width="36" height="5"/><polygon points="10,28 6,36 14,36"/><circle cx="38" cy="32" r="3.5"/><line x1="33" y1="36" x2="43" y2="36"/><line x1="19" y1="9" x2="19" y2="21"/><polyline points="15.5 17.5 19 21 22.5 17.5"/><line x1="31" y1="12" x2="31" y2="21"/><polyline points="27.5 17.5 31 21 34.5 17.5"/></svg>`,
  'friction': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="38" x2="42" y2="38"/><line x1="6" y1="38" x2="39" y2="15"/><path d="M18 38 A12 12 0 0 0 15.8 31.2" opacity="0.7"/><g transform="translate(23 23) rotate(-35)"><rect x="-7" y="-8" width="14" height="9"/></g><line x1="39" y1="15" x2="42" y2="15"/><circle cx="40.5" cy="15" r="2.2"/></svg>`,
  'projectile-motion': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12 Q12 24 22 24 H28"/><line x1="28" y1="24" x2="28" y2="40"/><line x1="6" y1="40" x2="43" y2="40"/><circle cx="15" cy="19.5" r="3.5" fill="rgba(255,255,255,0.18)"/><circle cx="25" cy="20.5" r="3.5"/><path d="M29 21 Q36 22 39 39" stroke-dasharray="2.5 2.5" opacity="0.8"/></svg>`,
  'restitution': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="39" x2="42" y2="39" stroke-width="2.2"/><circle cx="14" cy="12" r="4"/><path d="M14 16 V35 Q19 20 27 20 Q33 20 36 35" stroke-dasharray="2.5 2.5"/><circle cx="27" cy="20" r="3.4" fill="rgba(255,255,255,0.2)"/><circle cx="36" cy="29" r="2.8"/></svg>`,
  'truss-reactions': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="7,34 24,11 41,34"/><line x1="24" y1="11" x2="24" y2="34"/><line x1="15.5" y1="22.5" x2="24" y2="34"/><line x1="32.5" y1="22.5" x2="24" y2="34"/><circle cx="7" cy="34" r="2.2" fill="currentColor"/><circle cx="24" cy="11" r="2.2" fill="currentColor"/><circle cx="41" cy="34" r="2.2" fill="currentColor"/><circle cx="24" cy="34" r="2.2" fill="currentColor"/></svg>`,
  'icr-slider-crank': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="30" r="8" stroke-dasharray="2.5 2.5" opacity="0.55"/><circle cx="13" cy="30" r="2.4" fill="currentColor"/><line x1="13" y1="30" x2="18.5" y2="23.5" stroke-width="2"/><line x1="18.5" y1="23.5" x2="36" y2="30" stroke-width="2"/><rect x="33" y="26.5" width="9" height="7"/><line x1="18.5" y1="23.5" x2="36" y2="9" stroke-dasharray="2 2.5" opacity="0.7"/><line x1="36" y1="26.5" x2="36" y2="9" stroke-dasharray="2 2.5" opacity="0.7"/><circle cx="36" cy="9" r="2.4" fill="currentColor"/></svg>`,
  'select-all': `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13"/><rect x="27" y="8" width="13" height="13"/><rect x="8" y="27" width="13" height="13"/><rect x="27" y="27" width="13" height="13"/><polyline points="11.5 14.5 14 17 18.5 12"/><polyline points="30.5 14.5 33 17 37.5 12"/><polyline points="11.5 33.5 14 36 18.5 31"/><polyline points="30.5 33.5 33 36 37.5 31"/></svg>`,
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatMathText(str) {
  return escapeHtml(str)
    .replace(/\b([A-Za-z0-9/]+)\^(-?[0-9A-Za-z]+)\b/g, '$1<sup>$2</sup>')
    .replace(/\b([A-Za-z])_([A-Za-z0-9]{1,4})\b/g, '$1<sub>$2</sub>')
    .replace(/\b(omega|theta|alpha|beta|gamma|mu)_([A-Za-z0-9]{1,5})\b/gi, '$1<sub>$2</sub>');
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadHistory() {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistoryEntry(entry) {
  try {
    const prev = loadHistory();
    const next = [entry, ...prev].slice(0, 40);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function clearHistoryStore() {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}

function loadSeenStems() {
  try {
    const raw = window.localStorage.getItem(SEEN_STEMS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch {
    return [];
  }
}

function recordSeenStems(questions) {
  try {
    const prev = loadSeenStems();
    const next = [...prev, ...questions.map((q) => String(q.question || '').slice(0, 80))].slice(-40);
    window.localStorage.setItem(SEEN_STEMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function randomizeOptionOrder(q) {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
  const mixed = shuffle(indexed);
  return {
    ...q,
    options: mixed.map((o) => o.text),
    correctIndex: mixed.findIndex((o) => o.isCorrect),
  };
}

function sanitizeQuestion(raw, fallbackTopic) {
  if (!raw || typeof raw !== 'object') return null;
  const question = String(raw.question || '').trim();
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => String(o || '').trim()).filter(Boolean)
    : [];
  const correctIndex = Number(raw.correctIndex);
  const explanation = String(raw.explanation || '').trim();
  if (!question || options.length !== 4) return null;
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) return null;
  const uniq = new Set(options.map((o) => o.toLowerCase()));
  if (uniq.size < 4) return null;
  return {
    question,
    options,
    correctIndex,
    explanation: explanation || 'Check the governing equilibrium or kinematic equation for this experiment.',
    topic: String(raw.topic || fallbackTopic || 'Engineering Mechanics').trim(),
    simId: raw.simId || null,
  };
}

function pickLocalFallbackQuestions(simIds, difficulty, count, excludeQuestions = []) {
  const excludeSet = new Set(excludeQuestions.map((q) => String(q.question || '').toLowerCase().slice(0, 60)));
  const activeIds = simIds.length ? simIds : SIMS.map((s) => s.id);

  let pool = [];
  for (const id of activeIds) {
    const sim = SIMS.find((s) => s.id === id);
    const items = (QUIZ_BANK[id] || []).map((q) => ({
      ...q,
      simId: id,
      topic: q.topic || sim?.title || 'Engineering Mechanics',
    }));
    pool.push(...items);
  }

  pool = pool.filter((q) => !excludeSet.has(String(q.question || '').toLowerCase().slice(0, 60)));

  const exactDiff = shuffle(pool.filter((q) => q.difficulty === difficulty));
  const otherDiff = shuffle(pool.filter((q) => q.difficulty !== difficulty));
  const combined = [...exactDiff, ...otherDiff];

  const picked = [];
  const usedIds = new Set();
  const byLab = new Map();
  for (const id of activeIds) byLab.set(id, []);
  for (const q of combined) {
    if (byLab.has(q.simId)) byLab.get(q.simId).push(q);
  }

  let added = true;
  while (picked.length < count && added) {
    added = false;
    for (const id of activeIds) {
      if (picked.length >= count) break;
      const bucket = byLab.get(id);
      if (bucket && bucket.length > 0) {
        const nextQ = bucket.shift();
        const key = nextQ.id || nextQ.question.slice(0, 60);
        if (!usedIds.has(key)) {
          usedIds.add(key);
          picked.push(randomizeOptionOrder({ ...nextQ, _source: 'local' }));
          added = true;
        }
      }
    }
  }

  if (picked.length < count && combined.length > 0) {
    let idx = 0;
    while (picked.length < count && idx < combined.length * 3) {
      const q = combined[idx % combined.length];
      picked.push(randomizeOptionOrder({ ...q, _source: 'local' }));
      idx++;
    }
  }

  return picked;
}

/* ============================================================================
 * EXACT SIM SLIDER — ASSET 5 Slide-Only Mistouch-Proof InlineSlider
 * Ported directly from public/sims/friction.html
 * ============================================================================ */
function snapVal(raw, min, max, step) {
  const clamped = Math.min(max, Math.max(min, raw));
  const steps = Math.round((clamped - min) / step);
  const snapped = min + steps * step;
  const decimals = (String(step).split('.')[1] || '').length;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(decimals));
}

function setSliderVisual(sliderEl, value) {
  const min = Number(sliderEl.dataset.min);
  const max = Number(sliderEl.dataset.max);
  const step = Number(sliderEl.dataset.step);
  const v = snapVal(value, min, max, step);
  sliderEl.dataset.value = String(v);
  sliderEl.setAttribute('aria-valuemin', String(min));
  sliderEl.setAttribute('aria-valuemax', String(max));
  sliderEl.setAttribute('aria-valuenow', String(v));
  const ratio = max > min ? (v - min) / (max - min) : 0;
  sliderEl.style.setProperty('--ratio', ratio.toFixed(4));
  sliderEl.style.setProperty('--pct', `${(ratio * 100).toFixed(2)}%`);
  sliderEl.classList.toggle('is-parted', ratio < 0.34 || ratio > 0.74);
  return v;
}

function wireSlideOnlySlider(sliderEl, onChange) {
  if (!sliderEl) return;
  let drag = null;

  sliderEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startVal: Number(sliderEl.dataset.value),
      width: sliderEl.getBoundingClientRect().width || 260,
      locked: false,
      cancelled: false,
    };
  });

  sliderEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || drag.cancelled) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.locked) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.cancelled = true;
        return;
      }
      if (Math.abs(dx) >= 6 && Math.abs(dx) >= Math.abs(dy)) {
        drag.locked = true;
        sliderEl.classList.add('is-sliding');
        try {
          sliderEl.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        return;
      }
    }
    const min = Number(sliderEl.dataset.min);
    const max = Number(sliderEl.dataset.max);
    const step = Number(sliderEl.dataset.step);
    const deltaVal = (dx / Math.max(80, drag.width - 16)) * (max - min);
    const nextVal = snapVal(drag.startVal + deltaVal, min, max, step);
    if (nextVal !== Number(sliderEl.dataset.value)) {
      const applied = setSliderVisual(sliderEl, nextVal);
      onChange(applied);
    }
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    sliderEl.classList.remove('is-sliding');
    try {
      if (drag.locked) sliderEl.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    drag = null;
  };
  sliderEl.addEventListener('pointerup', endDrag);
  sliderEl.addEventListener('pointercancel', endDrag);

  sliderEl.addEventListener('keydown', (e) => {
    const min = Number(sliderEl.dataset.min);
    const max = Number(sliderEl.dataset.max);
    const step = Number(sliderEl.dataset.step);
    const cur = Number(sliderEl.dataset.value);
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = cur + step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = cur - step;
    else if (e.key === 'PageUp') next = cur + step * 5;
    else if (e.key === 'PageDown') next = cur - step * 5;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next !== null) {
      e.preventDefault();
      const applied = setSliderVisual(sliderEl, next);
      onChange(applied);
    }
  });
}

/* ============================================================================
 * PIXEL-FIELD RADIAL DISSOLVE REVEAL (Exact port from github.com/omkarnub/friction)
 * ============================================================================ */
function pxHash(v) {
  let n = Math.imul(v ^ 0x9e3779b9, 0x85ebca6b);
  n ^= n >>> 13;
  n = Math.imul(n, 0xc2b2ae35);
  n ^= n >>> 16;
  return n >>> 0;
}

function createPixelDissolver() {
  let rafId = 0;

  return {
    cancel() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    trigger(canvas, containerEl, { durationMs = 560, originFrac = { x: 0.5, y: 0.45 }, cellMin = 10 } = {}) {
      if (!canvas || !containerEl) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        canvas.style.opacity = '0';
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      this.cancel();

      const width = Math.max(100, containerEl.clientWidth || window.innerWidth);
      const height = Math.max(100, containerEl.clientHeight || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvas.style.opacity = '1';

      let cell = Math.max(cellMin, Math.ceil(Math.sqrt((width * height) / MAX_PIXEL_CELLS)));
      while (Math.ceil(width / cell) * Math.ceil(height / cell) > MAX_PIXEL_CELLS) cell++;
      const gap = cell >= 4 ? 1 : 0;
      const cols = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);
      const count = cols * rows;
      const seed = (Date.now() & 0xfffffff) ^ 0x5bd1e995;

      const palette = {
        base: '#0a0a0c',
        shades: ['#121216', '#18181d', '#222229'],
        flash: '#f4f4f6',
      };

      const paintCell = (i, color) => {
        const x = (i % cols) * cell;
        const y = Math.floor(i / cols) * cell;
        ctx.fillStyle = palette.base;
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = color;
        ctx.fillRect(x, y, cell - gap, cell - gap);
      };
      const clearCell = (i) => {
        ctx.clearRect((i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
      };

      ctx.fillStyle = palette.base;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < count; i++) {
        const h = pxHash(i + seed) % 10;
        paintCell(i, palette.shades[h < 6 ? 0 : h < 9 ? 1 : 2]);
      }

      const ox = width * (originFrac ? originFrac.x : 0.5);
      const oy = height * (originFrac ? originFrac.y : 0.45);
      const reach =
        Math.max(
          Math.hypot(ox, oy),
          Math.hypot(width - ox, oy),
          Math.hypot(ox, height - oy),
          Math.hypot(width - ox, height - oy)
        ) || 1;
      const flash = Math.min(72, durationMs * 0.13);
      const jitter = durationMs * 0.22;
      const spread = Math.max(0, durationMs - flash - jitter);

      const start = new Float32Array(count);
      const order = new Uint32Array(count);
      for (let i = 0; i < count; i++) {
        const cx = (i % cols) * cell + cell * 0.5;
        const cy = Math.floor(i / cols) * cell + cell * 0.5;
        start[i] =
          (Math.hypot(cx - ox, cy - oy) / reach) * spread +
          ((pxHash(i ^ seed) % 1000) / 1000) * jitter;
        order[i] = i;
      }
      order.sort((a, b) => start[a] - start[b]);

      let lit = 0;
      let cleared = 0;
      let startedAt = -1;

      const frame = (now) => {
        if (startedAt < 0) startedAt = now;
        const elapsed = now - startedAt;
        while (lit < count && start[order[lit]] <= elapsed) {
          paintCell(order[lit++], palette.flash);
        }
        while (cleared < lit && start[order[cleared]] + flash <= elapsed) {
          clearCell(order[cleared++]);
        }
        if (cleared < count) {
          rafId = window.requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, width, height);
          canvas.style.opacity = '0';
          rafId = 0;
        }
      };

      rafId = window.requestAnimationFrame(frame);
    },
  };
}

/**
 * Mounts the full-screen frameless SimVerse Quiz over the blurred 3D classroom.
 */
export function initSimVerseQuiz({
  workerUrl = import.meta.env.VITE_SIMVERSE_AI_URL || DEFAULT_WORKER_URL,
  onJumpToLab,
  onAskAI,
  onOpenChange,
} = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'svq-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'SimVerse Quiz');
  backdrop.setAttribute('aria-hidden', 'true');

  backdrop.innerHTML = `
    <canvas class="svq-pixel-screen" data-pixel-screen aria-hidden="true"></canvas>
    <header class="svq-topbar">
      <div class="svq-topbar-left">
        <button type="button" class="svq-icon-btn" data-back title="Back to Quiz Setup" aria-label="Back to Quiz Setup" style="display:none">${SVG_BACK}</button>
        <span class="svq-source-pill" data-source-pill style="display:none"></span>
      </div>
      <div class="svq-topbar-right">
        <button type="button" class="svq-icon-btn" data-close title="Close Quiz (Esc)" aria-label="Close Quiz">${SVG_CLOSE}</button>
      </div>
    </header>
    <main class="svq-canvas" data-canvas></main>
  `;
  document.body.appendChild(backdrop);

  const screenPixelCanvas = backdrop.querySelector('[data-pixel-screen]');
  const backBtn = backdrop.querySelector('[data-back]');
  const closeBtn = backdrop.querySelector('[data-close]');
  const sourcePillEl = backdrop.querySelector('[data-source-pill]');
  const canvasEl = backdrop.querySelector('[data-canvas]');

  ['wheel', 'touchmove'].forEach((evt) => {
    backdrop.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  });

  const screenDissolver = createPixelDissolver();
  const localDissolver = createPixelDissolver();

  let isOpen = false;
  let view = 'setup'; // 'setup' | 'loading' | 'active' | 'scorecard' | 'history'

  // Setup configuration state
  let selectedDifficulty = 'medium'; // 'easy' | 'medium' | 'hard'
  let countMode = '10'; // '5' | '10' | '15' | '20' | 'custom'
  let customCount = 25; // 1..50
  let timerEnabled = false;
  let timerSeconds = 45; // 10..120
  let selectedSimIds = new Set(SIMS.map((s) => s.id)); // default: all 9 selected

  // Active quiz session state
  let questions = [];
  let currentIdx = 0;
  let answers = [];
  let currentStreak = 0;
  let bestStreak = 0;
  let timerInterval = 0;
  let secondsLeft = 0;
  let activeFetchAbort = null;
  let loadingTimers = [];
  let lastSourceInfo = { mode: 'ai', aiCount: 0, localCount: 0, model: '', note: '' };

  function getActiveQuestionCount() {
    if (countMode === 'custom') return Math.min(50, Math.max(1, Number(customCount) || 1));
    return Number(countMode) || 10;
  }

  function clearQuestionTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = 0;
    }
  }

  function clearLoadingTimers() {
    for (const id of loadingTimers) {
      window.clearInterval(id);
      window.clearTimeout(id);
    }
    loadingTimers = [];
  }

  function updateTopBar() {
    const showBack = view === 'active' || view === 'scorecard' || view === 'history';
    backBtn.style.display = showBack ? '' : 'none';

    if (view === 'active' || view === 'scorecard') {
      const { mode, aiCount, localCount, model, note } = lastSourceInfo;
      sourcePillEl.style.display = 'inline-flex';
      sourcePillEl.className = `svq-source-pill ${mode === 'ai' ? 'is-ai' : mode === 'hybrid' ? 'is-hybrid' : 'is-local'}`;
      const label =
        mode === 'ai'
          ? `AI QUESTIONS (${aiCount})`
          : mode === 'hybrid'
            ? `AI ${aiCount} + LOCAL ${localCount}`
            : `LOCAL BANK (${localCount})`;
      sourcePillEl.innerHTML = `<span class="svq-source-dot" aria-hidden="true"></span><span>${label}</span>`;
      sourcePillEl.title =
        mode === 'ai'
          ? `Freshly generated via ${model || 'Gemini AI'}`
          : note || 'Emergency local bank fallback';
    } else {
      sourcePillEl.style.display = 'none';
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    backdrop.classList.toggle('is-open', isOpen);
    backdrop.setAttribute('aria-hidden', String(!isOpen));
    onOpenChange?.(isOpen);
    if (!isOpen) {
      clearQuestionTimer();
      clearLoadingTimers();
      screenDissolver.cancel();
      localDissolver.cancel();
      activeFetchAbort?.abort();
      activeFetchAbort = null;
    }
  }

  /* ==========================================================================
   * 1. SETUP SCREEN (Frameless, Borderless Bigger Grid, Exact Sim Sliders)
   * ========================================================================== */
  function renderSetup() {
    view = 'setup';
    clearQuestionTimer();
    clearLoadingTimers();
    screenDissolver.cancel();
    localDissolver.cancel();
    activeFetchAbort?.abort();
    activeFetchAbort = null;
    updateTopBar();

    const allSelected = selectedSimIds.size === SIMS.length;
    const countOptions = [
      { id: '5', label: '5' },
      { id: '10', label: '10' },
      { id: '15', label: '15' },
      { id: '20', label: '20' },
      { id: 'custom', label: 'Custom' },
    ];

    const slidersHtml = [
      countMode === 'custom'
        ? `
          <div class="svq-inline-slider" data-inline-slider="count" role="slider" tabindex="0"
               aria-label="Custom number of questions"
               data-min="1" data-max="50" data-step="1" data-value="${customCount}">
            <div class="svq-inline-slider-fill"></div>
            <div class="svq-inline-slider-ticks" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
            <div class="svq-inline-slider-meta">
              <span class="svq-inline-slider-label">Questions</span>
              <span class="svq-inline-slider-val" data-count-val>${customCount} Qs</span>
            </div>
            <div class="svq-inline-slider-thumb" aria-hidden="true">
              <span class="thumb-dot thumb-dot-top"></span>
              <span class="thumb-stem"></span>
              <span class="thumb-dot thumb-dot-bot"></span>
            </div>
          </div>
        `
        : '',
      timerEnabled
        ? `
          <div class="svq-inline-slider" data-inline-slider="timer" role="slider" tabindex="0"
               aria-label="Seconds per question"
               data-min="10" data-max="120" data-step="5" data-value="${timerSeconds}">
            <div class="svq-inline-slider-fill"></div>
            <div class="svq-inline-slider-ticks" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
            <div class="svq-inline-slider-meta">
              <span class="svq-inline-slider-label">Time / Question</span>
              <span class="svq-inline-slider-val" data-timer-val>${timerSeconds}s</span>
            </div>
            <div class="svq-inline-slider-thumb" aria-hidden="true">
              <span class="thumb-dot thumb-dot-top"></span>
              <span class="thumb-stem"></span>
              <span class="thumb-dot thumb-dot-bot"></span>
            </div>
          </div>
        `
        : '',
    ]
      .filter(Boolean)
      .join('');

    const expItemsHtml = SIMS.map((sim) => {
      const selected = selectedSimIds.has(sim.id);
      return `
        <button type="button" class="svq-exp-item ${selected ? 'is-selected' : ''}" data-exp-id="${sim.id}" aria-pressed="${selected}">
          <span class="svq-exp-svg-wrap" aria-hidden="true">
            ${LAB_SVGS[sim.id] || ''}
            <span class="svq-exp-check">✓</span>
          </span>
          <span class="svq-exp-name">${escapeHtml(sim.title)}</span>
        </button>
      `;
    }).join('');

    const selectAllItemHtml = `
      <button type="button" class="svq-exp-item svq-exp-item--all ${allSelected ? 'is-selected' : ''}" data-select-all aria-pressed="${allSelected}">
        <span class="svq-exp-svg-wrap" aria-hidden="true">
          ${LAB_SVGS['select-all']}
          <span class="svq-exp-check">✓</span>
        </span>
        <span class="svq-exp-name">${allSelected ? 'Deselect All' : 'Select All'}</span>
      </button>
    `;

    canvasEl.innerHTML = `
      <div class="svq-stage">
        <h1 class="svq-hero-title">QUIZ</h1>

        <div class="svq-controls-wrap">
          <div class="svq-control-block">
            <span class="svq-control-label">Difficulty</span>
            <div class="svq-box-bar" role="group" aria-label="Difficulty">
              ${['easy', 'medium', 'hard']
                .map(
                  (d) =>
                    `<button type="button" class="svq-box-btn ${selectedDifficulty === d ? 'is-active' : ''}" data-diff="${d}">${d}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="svq-control-block">
            <span class="svq-control-label">Questions</span>
            <div class="svq-box-bar" role="group" aria-label="Question Count">
              ${countOptions
                .map(
                  (opt) =>
                    `<button type="button" class="svq-box-btn ${countMode === opt.id ? 'is-active' : ''}" data-count="${opt.id}">${opt.label}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="svq-control-block">
            <span class="svq-control-label">Timer</span>
            <div class="svq-box-bar" role="group" aria-label="Timer">
              <button type="button" class="svq-box-btn ${!timerEnabled ? 'is-active' : ''}" data-timer="off">Off</button>
              <button type="button" class="svq-box-btn ${timerEnabled ? 'is-active' : ''}" data-timer="on">On</button>
            </div>
          </div>
        </div>

        <div class="svq-sliders-tray">${slidersHtml}</div>

        <div class="svq-exp-header">
          <span class="svq-exp-hint">Select Experiments (${selectedSimIds.size} / ${SIMS.length})</span>
        </div>

        <div class="svq-exp-grid">
          ${expItemsHtml}
          ${selectAllItemHtml}
        </div>

        <div class="svq-setup-actions">
          <button type="button" class="svq-action-btn" data-check-scores>Check Old Scores</button>
          <button type="button" class="svq-action-btn svq-action-btn--primary" data-start-quiz ${selectedSimIds.size === 0 ? 'disabled' : ''}>Start</button>
        </div>
      </div>
    `;

    // Bind Difficulty
    canvasEl.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDifficulty = btn.dataset.diff;
        renderSetup();
      });
    });

    // Bind Question Count
    canvasEl.querySelectorAll('[data-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        countMode = btn.dataset.count;
        renderSetup();
      });
    });

    // Bind Timer toggle
    canvasEl.querySelectorAll('[data-timer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timerEnabled = btn.dataset.timer === 'on';
        renderSetup();
      });
    });

    // Wire Exact Sim InlineSlider for Custom Count
    const countSlider = canvasEl.querySelector('[data-inline-slider="count"]');
    const countValEl = canvasEl.querySelector('[data-count-val]');
    if (countSlider) {
      setSliderVisual(countSlider, customCount);
      wireSlideOnlySlider(countSlider, (v) => {
        customCount = v;
        if (countValEl) countValEl.textContent = `${v} Qs`;
      });
    }

    // Wire Exact Sim InlineSlider for Timer
    const timerSlider = canvasEl.querySelector('[data-inline-slider="timer"]');
    const timerValEl = canvasEl.querySelector('[data-timer-val]');
    if (timerSlider) {
      setSliderVisual(timerSlider, timerSeconds);
      wireSlideOnlySlider(timerSlider, (v) => {
        timerSeconds = v;
        if (timerValEl) timerValEl.textContent = `${v}s`;
      });
    }

    // Bind borderless Experiment multi-select items
    canvasEl.querySelectorAll('[data-exp-id]').forEach((item) => {
      item.addEventListener('click', () => {
        const id = item.dataset.expId;
        if (selectedSimIds.has(id)) selectedSimIds.delete(id);
        else selectedSimIds.add(id);
        renderSetup();
      });
    });

    // Bind Select All item
    canvasEl.querySelector('[data-select-all]')?.addEventListener('click', () => {
      if (selectedSimIds.size === SIMS.length) {
        selectedSimIds.clear();
      } else {
        selectedSimIds = new Set(SIMS.map((s) => s.id));
      }
      renderSetup();
    });

    // Bind Bottom 2 Buttons
    canvasEl.querySelector('[data-check-scores]')?.addEventListener('click', () => {
      renderHistory();
    });

    canvasEl.querySelector('[data-start-quiz]')?.addEventListener('click', () => {
      if (selectedSimIds.size === 0) return;
      startQuizSession();
    });
  }

  /* ==========================================================================
   * 2. FRESH AI QUESTION FETCHER (With Emergency Local Fallback + Debug Source)
   * ========================================================================== */
  async function fetchFreshQuestions(simIds, difficulty, count) {
    activeFetchAbort?.abort();
    const controller = new AbortController();
    activeFetchAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), QUIZ_FETCH_TIMEOUT_MS);

    const avoidStems = loadSeenStems().slice(-18);
    const seed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    let aiQuestions = [];
    let usedModel = '';
    let fallbackReason = '';

    try {
      const res = await fetch(workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'quiz',
          simIds,
          difficulty,
          count,
          avoidStems,
          seed,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.questions) && data.questions.length > 0) {
        usedModel = data.model || 'Gemini';
        const seenLower = new Set();
        for (const raw of data.questions) {
          const fallbackSim = SIMS.find((s) => s.id === raw?.simId) || SIMS.find((s) => s.id === simIds[0]);
          const clean = sanitizeQuestion(raw, fallbackSim?.title || 'Engineering Mechanics');
          if (!clean) continue;
          const key = clean.question.toLowerCase().slice(0, 60);
          if (seenLower.has(key)) continue;
          seenLower.add(key);
          aiQuestions.push(randomizeOptionOrder({ ...clean, _source: 'ai' }));
          if (aiQuestions.length >= count) break;
        }
      } else {
        fallbackReason = data?.error || `HTTP ${res.status}`;
      }
    } catch (err) {
      fallbackReason = err?.name === 'AbortError' ? 'AI request timed out' : String(err?.message || 'Network error');
    } finally {
      window.clearTimeout(timeoutId);
      if (activeFetchAbort === controller) activeFetchAbort = null;
    }

    let finalQuestions = aiQuestions.slice();
    if (finalQuestions.length < count) {
      const needed = count - finalQuestions.length;
      const fallback = pickLocalFallbackQuestions(simIds, difficulty, needed, finalQuestions);
      finalQuestions = [...finalQuestions, ...fallback];
    }

    const aiCount = finalQuestions.filter((q) => q._source === 'ai').length;
    const localCount = finalQuestions.length - aiCount;

    lastSourceInfo = {
      mode: aiCount > 0 && localCount === 0 ? 'ai' : aiCount > 0 ? 'hybrid' : 'local',
      aiCount,
      localCount,
      model: usedModel,
      note: fallbackReason ? `Fallback reason: ${fallbackReason}` : '',
    };

    recordSeenStems(finalQuestions);
    return finalQuestions;
  }

  /* ==========================================================================
   * 3. START QUIZ + SIMPLE WHITE PROGRESS BAR + FULL-SCREEN PIXEL DISSOLVE
   * ========================================================================== */
  async function startQuizSession() {
    view = 'loading';
    clearQuestionTimer();
    clearLoadingTimers();
    updateTopBar();
    canvasEl.scrollTop = 0;

    const simIds = Array.from(selectedSimIds);
    const totalCount = getActiveQuestionCount();

    canvasEl.innerHTML = `
      <div class="svq-loading-stage">
        <div class="svq-load-top">
          <span>GENERATING FRESH QUESTIONS</span>
          <span class="svq-load-pct" data-load-pct>0%</span>
        </div>
        <div class="svq-load-track">
          <span class="svq-load-fill" data-load-fill></span>
        </div>
        <p class="svq-load-sub" data-load-sub>${LOAD_SUBTITLES[0]}</p>
      </div>
    `;

    const pctEl = canvasEl.querySelector('[data-load-pct]');
    const fillEl = canvasEl.querySelector('[data-load-fill]');
    const subEl = canvasEl.querySelector('[data-load-sub]');

    let progress = 0;
    const progInterval = window.setInterval(() => {
      const step = progress < 50 ? 4.5 : progress < 78 ? 1.8 : 0.45;
      progress = Math.min(88, progress + step);
      if (pctEl) pctEl.textContent = `${Math.round(progress)}%`;
      if (fillEl) fillEl.style.transform = `scaleX(${(progress / 100).toFixed(3)})`;
    }, 90);
    loadingTimers.push(progInterval);

    let subIdx = 0;
    const subInterval = window.setInterval(() => {
      subIdx = (subIdx + 1) % LOAD_SUBTITLES.length;
      if (!subEl) return;
      subEl.style.opacity = '0';
      const swapT = window.setTimeout(() => {
        subEl.textContent = LOAD_SUBTITLES[subIdx];
        subEl.style.opacity = '1';
      }, 160);
      loadingTimers.push(swapT);
    }, 1150);
    loadingTimers.push(subInterval);

    const minWait = new Promise((r) => window.setTimeout(r, 620));
    const [fetched] = await Promise.all([
      fetchFreshQuestions(simIds, selectedDifficulty, totalCount),
      minWait,
    ]);

    if (!isOpen || view !== 'loading') return;
    clearLoadingTimers();

    if (pctEl) pctEl.textContent = '100%';
    if (fillEl) fillEl.style.transform = 'scaleX(1)';
    await new Promise((r) => window.setTimeout(r, 220));
    if (!isOpen || view !== 'loading') return;

    questions = fetched;
    currentIdx = 0;
    answers = [];
    currentStreak = 0;
    bestStreak = 0;

    renderActiveQuestion({ fullScreenReveal: true });
  }

  /* ==========================================================================
   * 4. ACTIVE QUIZ SCREEN (Frameless + Local Pixel Dissolve Between Questions)
   * ========================================================================== */
  function renderActiveQuestion({ fullScreenReveal = false, localPixelReveal = false } = {}) {
    view = 'active';
    clearQuestionTimer();
    updateTopBar();
    canvasEl.scrollTop = 0;

    const q = questions[currentIdx];
    if (!q) {
      renderScorecard();
      return;
    }

    const total = questions.length;
    const scoreSoFar = answers.filter((a) => a.correct).length;
    const letters = ['A', 'B', 'C', 'D'];

    canvasEl.innerHTML = `
      <div class="svq-stage svq-stage--narrow">
        <div class="svq-active-meta">
          <div class="svq-active-stats">
            <span>Q <strong>${String(currentIdx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}</strong></span>
            <span>SCORE <strong>${scoreSoFar}</strong></span>
            <span>STREAK <strong>${currentStreak}</strong></span>
          </div>
          ${timerEnabled ? `<span class="svq-timer-readout" data-timer-display>${timerSeconds}s</span>` : ''}
        </div>

        <div class="svq-prog-track">
          <span class="svq-prog-fill" style="transform:scaleX(${((currentIdx + 1) / total).toFixed(4)})"></span>
        </div>

        <div class="svq-q-region" data-q-region>
          <canvas class="svq-pixel-local" data-pixel-local aria-hidden="true"></canvas>

          <div class="svq-q-topic-row">
            <span class="svq-q-topic">${escapeHtml(q.topic || 'Engineering Mechanics')} · ${selectedDifficulty}</span>
            <span class="svq-q-kbd">KEYS A–D · ENTER</span>
          </div>

          <h2 class="svq-q-text">${formatMathText(q.question)}</h2>

          <div class="svq-options" data-options>
            ${q.options
              .map(
                (opt, idx) => `
              <button type="button" class="svq-opt" data-opt-idx="${idx}">
                <span class="svq-opt-key">${letters[idx]}</span>
                <span class="svq-opt-text">${formatMathText(opt)}</span>
                <span class="svq-opt-mark" aria-hidden="true"></span>
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div data-feedback-slot></div>
      </div>
    `;

    const qRegionEl = canvasEl.querySelector('[data-q-region]');
    const localPixelCanvas = canvasEl.querySelector('[data-pixel-local]');

    if (fullScreenReveal) {
      window.requestAnimationFrame(() => {
        screenDissolver.trigger(screenPixelCanvas, backdrop, {
          durationMs: 660,
          originFrac: { x: 0.5, y: 0.48 },
          cellMin: 14,
        });
      });
    } else if (localPixelReveal && qRegionEl && localPixelCanvas) {
      window.requestAnimationFrame(() => {
        localDissolver.trigger(localPixelCanvas, qRegionEl, {
          durationMs: 480,
          originFrac: { x: 0.2, y: 0.28 },
          cellMin: 10,
        });
      });
    }

    canvasEl.querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleAnswer(Number(btn.dataset.optIdx), false);
      });
    });

    if (timerEnabled) {
      secondsLeft = timerSeconds;
      const timerDisplay = canvasEl.querySelector('[data-timer-display]');
      timerInterval = window.setInterval(() => {
        secondsLeft -= 1;
        if (timerDisplay) {
          timerDisplay.textContent = `${Math.max(0, secondsLeft)}s`;
          timerDisplay.classList.toggle('is-urgent', secondsLeft <= 10);
        }
        if (secondsLeft <= 0) {
          clearQuestionTimer();
          handleAnswer(-1, true);
        }
      }, 1000);
    }
  }

  function handleAnswer(selectedIndex, timedOut) {
    if (answers[currentIdx]) return;
    clearQuestionTimer();

    const q = questions[currentIdx];
    const correct = !timedOut && selectedIndex === q.correctIndex;
    answers[currentIdx] = { selectedIndex, correct, timedOut };

    if (correct) {
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }

    const optBtns = Array.from(canvasEl.querySelectorAll('[data-opt-idx]'));
    optBtns.forEach((btn, idx) => {
      btn.disabled = true;
      const mark = btn.querySelector('.svq-opt-mark');
      if (idx === q.correctIndex) {
        btn.classList.add('is-correct');
        if (mark) mark.textContent = '✓';
      } else if (idx === selectedIndex && !correct) {
        btn.classList.add('is-wrong');
        if (mark) mark.textContent = '✕';
      } else {
        btn.classList.add('is-dim');
      }
    });

    const isLast = currentIdx === questions.length - 1;
    const feedbackSlot = canvasEl.querySelector('[data-feedback-slot]');
    if (feedbackSlot) {
      feedbackSlot.innerHTML = `
        <div class="svq-feedback ${correct ? '' : 'is-wrong'}">
          <div class="svq-feedback-head">${timedOut ? "Time's Up" : correct ? 'Correct' : 'Incorrect'}</div>
          <p class="svq-feedback-text">${formatMathText(q.explanation)}</p>
        </div>
        <div class="svq-next-row">
          <button type="button" class="svq-action-btn svq-action-btn--primary" data-next-q>
            ${isLast ? 'View Results →' : 'Next Question →'}
          </button>
        </div>
      `;

      feedbackSlot.querySelector('[data-next-q]')?.addEventListener('click', advanceToNext);
    }
  }

  function advanceToNext() {
    if (currentIdx >= questions.length - 1) {
      renderScorecard();
      return;
    }
    currentIdx += 1;
    renderActiveQuestion({ localPixelReveal: true });
  }

  /* ==========================================================================
   * 5. END-OF-QUIZ SCORECARD + COMPACT ASK-SIMVERSE-AI MASCOT BUTTON
   * ========================================================================== */
  function buildCompactWrongPrompt(missedItems) {
    if (!missedItems.length) {
      return `I scored 100% on a ${selectedDifficulty} SimVerse quiz! Give me 2 quick advanced viva tips for my selected experiments.`;
    }
    // Compact, token-efficient summary capped cleanly within worker limits
    const header = `Explain these ${missedItems.length} missed SimVerse quiz questions one by one in simple, short steps (max 2 concise lines each):`;
    const lines = [header];
    let charCount = header.length;
    for (let i = 0; i < missedItems.length; i++) {
      const m = missedItems[i];
      const lab = (m.q.topic || 'Mechanics').slice(0, 32);
      const qShort = String(m.q.question || '').slice(0, 140);
      const rightAns = String(m.q.options[m.q.correctIndex] || '').slice(0, 80);
      const userAns = m.a.timedOut ? 'Timeout' : String(m.q.options[m.a.selectedIndex] || 'None').slice(0, 60);
      const line = `${i + 1}. [${lab}] ${qShort} | Ans: ${rightAns} | Picked: ${userAns}`;
      if (charCount + line.length + 1 > 3600) {
        lines.push(`(+${missedItems.length - i} more missed questions — ask me to continue if needed)`);
        break;
      }
      lines.push(line);
      charCount += line.length + 1;
    }
    return lines.join('\n');
  }

  function renderScorecard() {
    view = 'scorecard';
    clearQuestionTimer();
    updateTopBar();
    canvasEl.scrollTop = 0;

    const total = questions.length;
    const correctCount = answers.filter((a) => a?.correct).length;
    const wrongCount = total - correctCount;
    const pct = total ? Math.round((correctCount / total) * 100) : 0;

    const labLabel =
      selectedSimIds.size === SIMS.length
        ? 'All 9 Experiments'
        : selectedSimIds.size === 1
          ? SIMS.find((s) => selectedSimIds.has(s.id))?.title || '1 Experiment'
          : `${selectedSimIds.size} Selected Experiments`;

    saveHistoryEntry({
      ts: Date.now(),
      labLabel,
      difficulty: selectedDifficulty,
      score: correctCount,
      total,
      pct,
      source: lastSourceInfo.mode,
    });

    const missedItems = questions
      .map((q, i) => ({ q, a: answers[i] || { selectedIndex: -1, correct: false, timedOut: true }, idx: i }))
      .filter((item) => !item.a.correct);

    const compactPrompt = buildCompactWrongPrompt(missedItems);

    const reviewRowsHtml = questions
      .map((q, i) => {
        const a = answers[i] || { selectedIndex: -1, correct: false, timedOut: true };
        const rightText = q.options[q.correctIndex];
        const pickedText = a.timedOut ? 'Timed out' : q.options[a.selectedIndex] || '—';
        return `
          <div class="svq-review-item">
            <div class="svq-rev-top">
              <div class="svq-rev-q"><span class="svq-rev-num">${String(i + 1).padStart(2, '0')}.</span>${formatMathText(q.question)}</div>
              <span class="svq-rev-badge ${a.correct ? 'is-ok' : 'is-no'}">${a.correct ? 'Correct' : a.timedOut ? 'Timeout' : 'Wrong'}</span>
            </div>
            <div class="svq-rev-ans">
              ${!a.correct ? `<span class="svq-rev-wrong">Your answer: ${formatMathText(pickedText)}</span>` : ''}
              <span class="svq-rev-right">Correct: ${formatMathText(rightText)}</span>
            </div>
            <p class="svq-rev-exp">${formatMathText(q.explanation)}</p>
          </div>
        `;
      })
      .join('');

    canvasEl.innerHTML = `
      <div class="svq-stage svq-stage--narrow">
        <div class="svq-score-hero">
          <div class="svq-score-kicker">${escapeHtml(labLabel)} · ${selectedDifficulty}</div>
          <div class="svq-score-big">${correctCount} / ${total}</div>
          <div class="svq-score-stats">
            <span>ACCURACY <strong>${pct}%</strong></span>
            <span>BEST STREAK <strong>${bestStreak}</strong></span>
            <span>WRONG <strong>${wrongCount}</strong></span>
          </div>
        </div>

        <div class="svq-score-actions">
          <div class="svq-askai-wrap">
            <button type="button" class="svq-askai-btn" data-ask-ai-wrong>
              <span class="svq-mascot" aria-hidden="true">
                <span class="svq-mascot-eyes">
                  <span class="svq-mascot-eye"></span>
                  <span class="svq-mascot-eye"></span>
                </span>
              </span>
              <span class="svq-askai-copy">
                <span class="svq-askai-title">Ask SimVerse AI</span>
                <span class="svq-askai-sub">${wrongCount > 0 ? `Solve all ${wrongCount} wrong question${wrongCount > 1 ? 's' : ''} briefly` : 'Get quick viva tips'}</span>
              </span>
            </button>
            <button type="button" class="svq-askai-copy-btn" data-copy-wrong title="Copy summary prompt" aria-label="Copy summary prompt">${SVG_COPY}</button>
          </div>

          <button type="button" class="svq-action-btn svq-action-btn--primary" data-retry>New Fresh Quiz</button>
          <button type="button" class="svq-action-btn" data-back-setup>Setup</button>
        </div>

        <div class="svq-review-head">Question Review (${correctCount} Correct · ${wrongCount} Incorrect)</div>
        <div class="svq-review-list">${reviewRowsHtml}</div>
      </div>
    `;

    canvasEl.querySelector('[data-ask-ai-wrong]')?.addEventListener('click', () => {
      onAskAI?.(compactPrompt);
    });

    const copyBtn = canvasEl.querySelector('[data-copy-wrong]');
    copyBtn?.addEventListener('click', () => {
      navigator.clipboard?.writeText(compactPrompt).catch(() => {});
      copyBtn.innerHTML = SVG_CHECK;
      window.setTimeout(() => {
        copyBtn.innerHTML = SVG_COPY;
      }, 1500);
    });

    canvasEl.querySelector('[data-retry]')?.addEventListener('click', () => {
      startQuizSession();
    });

    canvasEl.querySelector('[data-back-setup]')?.addEventListener('click', () => {
      renderSetup();
    });
  }

  /* ==========================================================================
   * 6. OLD SCORES HISTORY VIEW
   * ========================================================================== */
  function renderHistory() {
    view = 'history';
    updateTopBar();
    canvasEl.scrollTop = 0;
    const list = loadHistory();

    const rowsHtml = list.length
      ? list
          .map((item) => {
            const dt = new Date(item.ts);
            const dateStr = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            const timeStr = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
            const srcLabel = item.source === 'ai' ? 'AI' : item.source === 'hybrid' ? 'AI+LOCAL' : 'LOCAL';
            return `
              <div class="svq-history-row">
                <div>
                  <div class="svq-history-title">${escapeHtml(item.labLabel)}</div>
                  <div class="svq-history-meta">${dateStr} · ${timeStr} · ${escapeHtml(item.difficulty)} · ${srcLabel}</div>
                </div>
                <div class="svq-history-score">
                  <strong>${item.score} / ${item.total}</strong>
                  <span>${item.pct}%</span>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="svq-empty-state">No quiz attempts saved yet. Start a quiz to track your scores here.</div>`;

    canvasEl.innerHTML = `
      <div class="svq-stage svq-stage--narrow">
        <h1 class="svq-hero-title">OLD SCORES</h1>
        <div class="svq-history-list">${rowsHtml}</div>
        <div class="svq-setup-actions">
          <button type="button" class="svq-action-btn svq-action-btn--primary" data-history-back>Back to Setup</button>
          ${list.length ? `<button type="button" class="svq-action-btn" data-clear-history>Clear History</button>` : ''}
        </div>
      </div>
    `;

    canvasEl.querySelector('[data-history-back]')?.addEventListener('click', renderSetup);
    canvasEl.querySelector('[data-clear-history]')?.addEventListener('click', () => {
      clearHistoryStore();
      renderHistory();
    });
  }

  /* ==========================================================================
   * Global Controls & Layered Keyboard Shortcuts
   * ========================================================================== */
  closeBtn.addEventListener('click', () => setOpen(false));
  backBtn.addEventListener('click', () => renderSetup());

  window.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    // If SimVerse AI panel is open on top of the quiz, let SimVerse AI handle Escape/keys first
    if (document.querySelector('.svai-root.is-open')) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (view !== 'active') return;
    const key = e.key.toLowerCase();
    const map = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
    if (key in map && !answers[currentIdx]) {
      e.preventDefault();
      handleAnswer(map[key], false);
    } else if ((e.key === 'Enter' || e.key === ' ') && answers[currentIdx]) {
      e.preventDefault();
      advanceToNext();
    }
  });

  return {
    openPicker(preselectSimId = null) {
      if (preselectSimId && SIMS.some((s) => s.id === preselectSimId)) {
        selectedSimIds = new Set([preselectSimId]);
      } else if (selectedSimIds.size === 0) {
        selectedSimIds = new Set(SIMS.map((s) => s.id));
      }
      renderSetup();
      setOpen(true);
    },
    startLab(simId) {
      if (simId && SIMS.some((s) => s.id === simId)) {
        selectedSimIds = new Set([simId]);
      } else {
        selectedSimIds = new Set(SIMS.map((s) => s.id));
      }
      setOpen(true);
      startQuizSession();
    },
    close() {
      setOpen(false);
    },
    isOpen: () => isOpen,
  };
}
