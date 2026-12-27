/**
 * 1:1 SimVerse Preloader & Quality-Switch Transition Controller.
 *
 * - Initial Load: White full-screen SimVerse® preloader with static brand wordmark,
 *   4px black progress bar + huge tabular-nums 0-100% counter tied smoothly to real
 *   3D classroom load progress. On 100%, loader content lifts out, the rectangular
 *   3D hero portal glides smoothly from the bottom of the screen to dead center
 *   (cubic-bezier(0.22, 1, 0.36, 1)), then expands full-screen (inset(37% 34%) ->
 *   inset(0% 0%), expo.inOut), firing `onExpandAlmostDone` right as the expand
 *   begins so the 3D camera starts its overhead-to-eye-level crane descent seamlessly.
 * - Graphics Switch: Reuses the exact same clean preloader curtain & bottom-to-center
 *   portal reveal when switching Lite / Standard / High.
 */
const BRAND_MARK = 'SimVerse®';

// Exact cubic-bezier(0.22, 1, 0.36, 1) ease for the bottom-to-center portal rise
// (soft bottom entry, zero sudden pop, zero bounce, feather-soft settle into center)
function makeCubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i += 1) {
      const err = sampleX(t) - x;
      const d = sampleDX(t);
      if (Math.abs(err) < 1e-5 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(Math.max(0, Math.min(1, t)));
  };
}
const EASE_PORTAL_RISE = makeCubicBezier(0.22, 1, 0.36, 1);

function waitFrames(count = 2) {
  return new Promise((resolve) => {
    let n = count;
    const step = () => {
      n -= 1;
      if (n <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

export class Preloader {
  constructor() {
    this.rootEl = document.getElementById('framer-loader');
    this.brandEl = document.getElementById('fl-brand');
    this.statusEl = document.getElementById('fl-status-label');
    this.barLineEl = document.getElementById('fl-bar-line');
    this.counterNumEl = document.getElementById('fl-counter-num');
    this.heroStage = document.getElementById('hero-stage');
    this.flParts = document.querySelectorAll('.fl-top-block, .fl-middle, .fl-counter-wrapper');
    this.gfxSwitcher = document.getElementById('gfx-switcher');
    this.topNav = document.getElementById('top-nav');
    this.railProgress = document.getElementById('rail-progress');

    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.displayProgress = 0;
    this.targetProgress = 0;
    this._rafId = null;
    this._isTransitioning = false;
    this._exitTl = null;
  }

  _getPortalInset() {
    const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    return isPortrait ? { v: 34, h: 16 } : { v: 37, h: 34 };
  }

  _parkPortalAtBottom() {
    if (!this.heroStage) return;
    const { v, h } = this._getPortalInset();
    this.heroStage.style.willChange = 'clip-path, transform';
    this.heroStage.style.clipPath = `inset(${v}% ${h}% ${v}% ${h}%)`;
    if (window.gsap) {
      window.gsap.set(this.heroStage, { y: '64vh', force3D: true });
    } else {
      this.heroStage.style.transform = 'translate3d(0, 64vh, 0)';
    }
  }

  _clearPortalStyles() {
    if (!this.heroStage) return;
    this.heroStage.style.clipPath = 'none';
    if (window.gsap) {
      window.gsap.set(this.heroStage, { clearProps: 'transform' });
    } else {
      this.heroStage.style.transform = '';
    }
    this.heroStage.style.willChange = 'auto';
  }

  /**
   * Crisp editorial mask-reveal for top navigation (INDEX + 3-line menu bars)
   * and bottom-right progress cue right as the viewport transition finishes.
   * The top-left SimVerse® brand badge stays permanently visible.
   */
  playChromeReveal() {
    this.gfxSwitcher?.classList.add('is-visible');
    this.topNav?.classList.add('is-visible');
    this.railProgress?.classList.add('is-visible');

    const gsap = window.gsap;
    if (!gsap || this.prefersReducedMotion) return;

    const indexInner = this.topNav?.querySelector('#nav-index-link .reveal-inner');
    const menuBars = this.topNav?.querySelectorAll('.menu-trigger span');
    const progressLabel = this.railProgress?.querySelector('.rail-progress-label');
    const progressTrack = this.railProgress?.querySelector('.rail-progress-track');

    const tl = gsap.timeline();
    if (indexInner) {
      gsap.set(indexInner, { yPercent: 115, opacity: 0 });
      tl.to(indexInner, { yPercent: 0, opacity: 1, duration: 0.68, ease: 'expo.out' }, 0.04);
    }
    if (menuBars?.length) {
      gsap.set(menuBars, { scaleX: 0, transformOrigin: 'right center' });
      tl.to(menuBars, { scaleX: 1, duration: 0.52, stagger: 0.06, ease: 'expo.out' }, 0.12);
    }
    if (progressLabel) {
      gsap.set(progressLabel, { yPercent: 115, opacity: 0 });
      tl.to(progressLabel, { yPercent: 0, opacity: 1, duration: 0.65, ease: 'expo.out' }, 0.16);
    }
    if (progressTrack) {
      gsap.set(progressTrack, { scaleX: 0, transformOrigin: 'left center' });
      tl.to(progressTrack, { scaleX: 1, duration: 0.62, ease: 'expo.out' }, 0.22);
    }
  }

  /**
   * Staggered line-mask reveal for the opening hero caption right after transition ends.
   */
  playHeroCaptionReveal(captionEl) {
    if (!captionEl) return;
    const gsap = window.gsap;
    const inners = captionEl.querySelectorAll('.reveal-inner');
    if (!gsap || this.prefersReducedMotion || !inners.length) {
      captionEl.classList.add('is-initial-reveal');
      return;
    }

    gsap.set(captionEl, { opacity: 1, y: 0 });
    gsap.set(inners, { yPercent: 112, opacity: 0 });
    gsap.to(inners, {
      yPercent: 0,
      opacity: 1,
      duration: 0.82,
      stagger: 0.085,
      ease: 'expo.out',
      clearProps: 'transform,opacity',
      onComplete: () => {
        captionEl.classList.add('is-initial-reveal');
      },
    });
  }

  _setStaticBrand() {
    if (this.brandEl) this.brandEl.textContent = BRAND_MARK;
  }

  _renderProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    this.barLineEl.style.transform = `scaleX(${Math.max(0.001, clamped)})`;
    this.counterNumEl.textContent = String(Math.round(clamped * 100));
  }

  _startSmoothTicker(speed = 0.09) {
    cancelAnimationFrame(this._rafId);
    const tick = () => {
      const diff = this.targetProgress - this.displayProgress;
      if (Math.abs(diff) > 0.0005) {
        this.displayProgress += diff * speed;
      } else {
        this.displayProgress = this.targetProgress;
      }
      this._renderProgress(this.displayProgress);
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _stopSmoothTicker() {
    cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  /**
   * Starts the initial 1:1 page preloader immediately while 3D assets load in parallel.
   */
  startInitial() {
    document.body.classList.add('is-locked');
    this.rootEl.classList.remove('is-done');
    this.rootEl.style.opacity = '1';
    this.statusEl.textContent = '';
    this.gfxSwitcher?.classList.remove('is-visible');
    this._parkPortalAtBottom();

    this.displayProgress = 0;
    this.targetProgress = 0.08;
    this._renderProgress(0);

    this._setStaticBrand();
    const gsap = window.gsap;
    if (gsap && !this.prefersReducedMotion) {
      gsap.set(this.flParts, { clearProps: 'all' });
    }

    this._startSmoothTicker(0.14);
  }

  /**
   * Updates target loading progress (0..100). Caps at 96% until finishAndReveal() is called.
   */
  setProgress(pct) {
    const normalized = Math.max(0, Math.min(0.96, pct / 100));
    if (normalized > this.targetProgress) {
      this.targetProgress = normalized;
    }
  }

  /**
   * Completes the bar to 100%, glides the rectangular portal smoothly from the bottom
   * edge to dead center, then plays the full-screen clip-path expand and fires
   * `onExpandAlmostDone()` right as the expansion begins.
   */
  async finishAndReveal({ onExpandAlmostDone, onComplete } = {}) {
    this.targetProgress = 1.0;
    await new Promise((resolve) => {
      const check = () => {
        if (this.displayProgress >= 0.99) {
          this.displayProgress = 1.0;
          this._renderProgress(1.0);
          resolve();
        } else {
          this.displayProgress += (1.0 - this.displayProgress) * 0.28;
          this._renderProgress(this.displayProgress);
          requestAnimationFrame(check);
        }
      };
      requestAnimationFrame(check);
    });
    this._stopSmoothTicker();

    // Ensure 2 live WebGL frames are rendered cleanly before revealing the portal
    await waitFrames(2);

    const gsap = window.gsap;
    if (!gsap || this.prefersReducedMotion) {
      this._clearPortalStyles();
      this.rootEl.classList.add('is-done');
      document.body.classList.remove('is-locked');
      this.playChromeReveal();
      onExpandAlmostDone?.();
      onComplete?.();
      return;
    }

    // Crisp brief hold at 100%
    await new Promise((r) => setTimeout(r, 70));

    const isMobileReveal =
      window.innerWidth <= 768 || window.matchMedia?.('(pointer: coarse)').matches;

    if (isMobileReveal) {
      return new Promise((resolve) => {
        if (this._exitTl) this._exitTl.kill();
        this._clearPortalStyles();
        this._exitTl = gsap.timeline({
          onComplete: () => {
            this.rootEl.classList.add('is-done');
            this.rootEl.style.opacity = '';
            document.body.classList.remove('is-locked');
            this.playChromeReveal();
            onComplete?.();
            resolve();
          },
        });
        this._exitTl
          .to(this.flParts, { y: -32, opacity: 0, duration: 0.42, stagger: 0.05, ease: 'power3.in' }, 0)
          .call(() => onExpandAlmostDone?.(), null, 0.25)
          .to(this.rootEl, { opacity: 0, duration: 0.55, ease: 'power2.out' }, 0.25);
      });
    }

    return new Promise((resolve) => {
      if (this._exitTl) this._exitTl.kill();

      const win = this._getPortalInset();
      const applyClip = () => {
        this.heroStage.style.clipPath = `inset(${win.v}% ${win.h}% ${win.v}% ${win.h}%)`;
      };
      this._parkPortalAtBottom();

      this._exitTl = gsap.timeline({
        onComplete: () => {
          this._clearPortalStyles();
          this.rootEl.classList.add('is-done');
          document.body.classList.remove('is-locked');
          this.playChromeReveal();
          onComplete?.();
          resolve();
        },
      });

      this._exitTl
        // 1. Preloader content exits upward
        .to(this.flParts, { y: -48, opacity: 0, duration: 0.5, stagger: 0.06, ease: 'power3.in' }, 0)
        // 2. Rectangular portal glides smoothly from bottom edge to dead center
        .to(this.heroStage, { y: '0vh', duration: 0.90, ease: EASE_PORTAL_RISE, force3D: true }, 0.42)
        // 3. Portal expands full-screen (1.35s -> 2.40s)
        .to(win, { v: 0, h: 0, duration: 1.05, ease: 'expo.inOut', onUpdate: applyClip }, 1.35)
        // 4. Start smooth top-to-eye-level crane shot together with the full-screen expand
        .call(() => {
          onExpandAlmostDone?.();
        }, null, 1.35);
    });
  }

  /**
   * Preloader-style transition curtain when switching graphics quality (Lite / Standard / High).
   */
  async playQualityTransition(qualityLabel, asyncSwitchFn) {
    if (this._isTransitioning) return;
    this._isTransitioning = true;

    const gsap = window.gsap;
    document.body.classList.add('is-locked');
    this.topNav?.classList.remove('is-visible');
    this.railProgress?.classList.remove('is-visible');

    // Bring white preloader curtain back cleanly
    this.rootEl.classList.remove('is-done');
    this.statusEl.textContent = `SWITCHING TO ${String(qualityLabel).toUpperCase()}`;
    this.displayProgress = 0;
    this.targetProgress = 0.25;
    this._renderProgress(0);

    this._setStaticBrand();

    if (gsap && !this.prefersReducedMotion) {
      if (this._exitTl) this._exitTl.kill();
      gsap.set(this.flParts, { clearProps: 'all' });
      this.rootEl.style.zIndex = '1002';
      gsap.set(this.rootEl, { opacity: 0 });
      this._clearPortalStyles();

      // Smooth fade-in of the white preloader OVER the current 3D frame
      await new Promise((resolve) => {
        gsap.to(this.rootEl, {
          opacity: 1,
          duration: 0.26,
          ease: 'power2.out',
          onComplete: resolve,
        });
      });

      // Park rectangular portal at bottom and drop curtain zIndex back to 1000 so hero rises on top
      this._parkPortalAtBottom();
      this.rootEl.style.zIndex = '';
    } else {
      this.rootEl.style.opacity = '1';
    }

    this._startSmoothTicker(0.14);

    try {
      this.targetProgress = 0.55;
      await asyncSwitchFn();
      this.targetProgress = 0.92;
      // Let WebGL compile shaders & render 3 warm-up frames behind the curtain
      await waitFrames(3);
    } finally {
      this.targetProgress = 1.0;
      await new Promise((resolve) => {
        const check = () => {
          if (this.displayProgress >= 0.99) {
            this.displayProgress = 1.0;
            this._renderProgress(1.0);
            resolve();
          } else {
            this.displayProgress += (1.0 - this.displayProgress) * 0.24;
            this._renderProgress(this.displayProgress);
            requestAnimationFrame(check);
          }
        };
        requestAnimationFrame(check);
      });
      this._stopSmoothTicker();

      if (!gsap || this.prefersReducedMotion) {
        this._clearPortalStyles();
        this.rootEl.classList.add('is-done');
        document.body.classList.remove('is-locked');
        this.playChromeReveal();
        this._isTransitioning = false;
        return;
      }

      await new Promise((r) => setTimeout(r, 90));

      await new Promise((resolve) => {
        const win = this._getPortalInset();
        const applyClip = () => {
          this.heroStage.style.clipPath = `inset(${win.v}% ${win.h}% ${win.v}% ${win.h}%)`;
        };
        this._parkPortalAtBottom();

        this._exitTl = gsap.timeline({
          onComplete: () => {
            this._clearPortalStyles();
            this.rootEl.classList.add('is-done');
            document.body.classList.remove('is-locked');
            this.playChromeReveal();
            this._isTransitioning = false;
            resolve();
          },
        });

        this._exitTl
          .to(this.flParts, { y: -38, opacity: 0, duration: 0.36, stagger: 0.04, ease: 'power3.in' }, 0)
          .to(this.heroStage, { y: '0vh', duration: 0.68, ease: EASE_PORTAL_RISE, force3D: true }, 0.30)
          .to(win, { v: 0, h: 0, duration: 0.78, ease: 'expo.inOut', onUpdate: applyClip }, 1.00);
      });
    }
  }
}
