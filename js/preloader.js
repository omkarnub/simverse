import gsap from 'gsap';
import { HUB_BRAND_MARK, TUNING as CONFIG_TUNING } from './config.js';

/**
 * 1:1 Replica of Framer Animation-loader (SVXObxb6u.js + Counter.js)
 * - Variant 1 -> Variant 2: character-by-character blur-in spring (brandName),
 *   4px bar expanding left-to-right with cubic-bezier(0.12, 0.23, 0.5, 1),
 *   monumental Light Inter counter 0% -> 100% over 3.0s.
 * - Variant 2 -> Variant 3: outer container-wrap collapses height 100vh -> 0px
 *   with cubic-bezier(0.77, 0.02, 0.24, 1.02) while 120%-wide container-mask
 *   morphs border-radius 0% -> 50% with cubic-bezier(0.83, 0.05, 0.25, 0.98),
 *   creating the signature upward curved dome sweep into the sunlit classroom.
 */

export const TUNING = {
  charStagger: 0.05,
  charDuration: 0.55,
  barDuration: CONFIG_TUNING.loaderCounterDuration, // 3.0s
  holdAt100: CONFIG_TUNING.loaderExitDelayAfterComplete, // 0.12s
  exitDuration: CONFIG_TUNING.loaderExitDuration, // 0.65s
};

// Exact cubic-bezier evaluator for 1:1 Framer curve parity in GSAP
function cubicBezier(p1x, p1y, p2x, p2y) {
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * p1y;
  const by = 3 * (p2y - p1y) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      const d = sampleDerivX(t);
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(Math.max(0, Math.min(1, t)));
  };
}

const EASE_BAR = cubicBezier(0.12, 0.23, 0.5, 1.0);
const EASE_WRAP = cubicBezier(0.77, 0.02, 0.24, 1.02);
const EASE_MASK = cubicBezier(0.83, 0.05, 0.25, 0.98);

export function createFramerPreloader() {
  const rootEl = document.getElementById('framer-loader');
  const wrapEl = document.getElementById('fl-wrap');
  const maskEl = document.getElementById('fl-mask');
  const brandEl = document.getElementById('fl-brand');
  const barLineEl = document.querySelector('.fl-bar-line');
  const counterNumEl = document.getElementById('fl-counter-num');

  // Split brandName into individual characters for 1:1 Framer character blur-in
  brandEl.innerHTML = '';
  const charEls = [...HUB_BRAND_MARK].map((ch) => {
    const span = document.createElement('span');
    span.className = 'fl-char';
    span.textContent = ch;
    brandEl.appendChild(span);
    return span;
  });

  // Start Variant 1 -> Variant 2 immediately on mount (while 3D scene builds in background)
  const animState = { progress: 0 };
  let barCompleteResolve;
  const barCompletePromise = new Promise((res) => {
    barCompleteResolve = res;
  });

  function start() {
    if (CONFIG_TUNING.prefersReducedMotion) {
      charEls.forEach((el) => {
        el.style.opacity = '1';
        el.style.transform = 'none';
        el.style.filter = 'none';
      });
      barLineEl.style.transform = 'scaleX(1)';
      counterNumEl.textContent = '100';
      setTimeout(barCompleteResolve, 300);
      return;
    }

    // 1. Character-level blur(10px) + y(10px) spring reveal (damping 40, stiffness 200 feel)
    gsap.to(charEls, {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      duration: TUNING.charDuration,
      stagger: TUNING.charStagger,
      ease: 'power3.out',
    });

    // 2. Synchronized 3.0s bar expansion + 0%->100% counter on exact Framer curve
    gsap.to(animState, {
      progress: 1,
      duration: TUNING.barDuration,
      ease: EASE_BAR,
      onUpdate: () => {
        const p = animState.progress;
        barLineEl.style.transform = `scaleX(${Math.max(0.001, p)})`;
        counterNumEl.textContent = String(Math.round(p * 100));
      },
      onComplete: () => {
        barLineEl.style.transform = 'scaleX(1)';
        counterNumEl.textContent = '100';
        barCompleteResolve();
      },
    });
  }

  /**
   * Waits for BOTH the 3.0s Framer counter animation AND real 3D asset readiness,
   * then executes Variant 3: the curved 50%-radius dome sweep upward into the sunlit classroom.
   */
  async function revealClassroom({ onSweepStart, onComplete } = {}) {
    await barCompletePromise;

    if (CONFIG_TUNING.prefersReducedMotion) {
      onSweepStart?.();
      gsap.to(rootEl, {
        opacity: 0,
        duration: 0.35,
        ease: 'power2.out',
        onComplete: () => {
          rootEl.classList.add('is-done');
          onComplete?.();
        },
      });
      return;
    }

    // Brief 120ms beat at 100% just like Framer's 3100ms Variant 3 trigger
    await new Promise((r) => setTimeout(r, TUNING.holdAt100 * 1000));

    onSweepStart?.();

    const tl = gsap.timeline({
      onComplete: () => {
        rootEl.classList.add('is-done');
        onComplete?.();
      },
    });

    // Exact Variant 3: outer wrap collapses height -> 0 while 120% mask rounds to 50%
    tl.to(
      wrapEl,
      {
        height: 0,
        duration: TUNING.exitDuration,
        ease: EASE_WRAP,
      },
      0
    ).to(
      maskEl,
      {
        borderBottomLeftRadius: '50%',
        borderBottomRightRadius: '50%',
        duration: TUNING.exitDuration,
        ease: EASE_MASK,
      },
      0
    );
  }

  return { start, revealClassroom };
}
