/**
 * 1:1 SimVerse Preloader & Quality-Switch Transition Controller.
 *
 * - Initial Load: White full-screen SimVerse® preloader with staggered char blur-up,
 *   4px black progress bar + huge tabular-nums 0-100% counter tied smoothly to real
 *   3D classroom load progress. On 100%, loader content lifts out, the 3D hero stage
 *   opens from the center (inset(50% 34%) -> inset(37% 34%) -> inset(0% 0%)), and
 *   fires `onExpandAlmostDone` right before the expand completes so the 3D camera
 *   starts its smooth overhead-to-eye-level crane descent seamlessly.
 * - Graphics Switch: Reuses the exact same clean preloader curtain when switching
 *   Lite / Standard / High so shader compilation & High-mode asset loading happen
 *   smoothly behind the curtain with zero visual flicker.
 */
const BRAND_MARK = 'SimVerse®';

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


  /**
   * Crisp editorial mask-reveal for top navigation (INDEX + 3-line menu bars)
   * and bottom-right progress cue right as the viewport transition finishes.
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
    this.heroStage.style.clipPath = 'inset(50% 34% 50% 34%)';
    this.gfxSwitcher?.classList.remove('is-visible');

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
   * Completes the bar to 100%, plays the exact center-window -> full-screen clip-path expand,
   * and fires `onExpandAlmostDone()` right as the expand is almost about to finish.
   */
  async finishAndReveal({ onExpandAlmostDone, onComplete } = {}) {
    // Allow bar to smoothly reach 100%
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

    // Ensure 2 live WebGL frames are rendered cleanly before opening the clip window
    await waitFrames(2);

    const gsap = window.gsap;
    if (!gsap || this.prefersReducedMotion) {
      this.heroStage.style.clipPath = 'none';
      this.rootEl.classList.add('is-done');
      document.body.classList.remove('is-locked');
      this.playChromeReveal();
      onExpandAlmostDone?.();
      onComplete?.();
      return;
    }

    // Crisp brief hold at 100%
    await new Promise((r) => setTimeout(r, 70));

    return new Promise((resolve) => {
      if (this._exitTl) this._exitTl.kill();

      const win = { v: 50, h: 34 };
      const applyClip = () => {
        this.heroStage.style.clipPath = `inset(${win.v}% ${win.h}% ${win.v}% ${win.h}%)`;
      };

      this._exitTl = gsap.timeline({
        onComplete: () => {
          this.heroStage.style.clipPath = 'none';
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
        // 2. Center window opens vertically
        .to(win, { v: 37, duration: 0.8, ease: 'expo.out', onUpdate: applyClip }, 0.45)
        // 3. Window expands full-screen (1.30s -> 2.35s)
        .to(win, { v: 0, h: 0, duration: 1.05, ease: 'expo.inOut', onUpdate: applyClip }, 1.3)
        // 4. Start smooth top-to-eye-level crane shot together with the full-screen expand (1.30s)
        .call(() => {
          onExpandAlmostDone?.();
        }, null, 1.3);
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
    this.gfxSwitcher?.classList.remove('is-visible');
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
      this.heroStage.style.clipPath = 'none';

      // Smooth fade-in of the white preloader OVER the current 3D frame
      await new Promise((resolve) => {
        gsap.to(this.rootEl, {
          opacity: 1,
          duration: 0.26,
          ease: 'power2.out',
          onComplete: resolve,
        });
      });

      // Now clip hero stage to center start and drop curtain zIndex back to 1000 so hero expands on top
      this.heroStage.style.clipPath = 'inset(50% 34% 50% 34%)';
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
        this.heroStage.style.clipPath = 'none';
        this.rootEl.classList.add('is-done');
        document.body.classList.remove('is-locked');
        this.playChromeReveal();
        this._isTransitioning = false;
        return;
      }

      await new Promise((r) => setTimeout(r, 90));

      await new Promise((resolve) => {
        const win = { v: 50, h: 34 };
        const applyClip = () => {
          this.heroStage.style.clipPath = `inset(${win.v}% ${win.h}% ${win.v}% ${win.h}%)`;
        };

        this._exitTl = gsap.timeline({
          onComplete: () => {
            this.heroStage.style.clipPath = 'none';
            this.rootEl.classList.add('is-done');
            document.body.classList.remove('is-locked');
            this.playChromeReveal();
            this._isTransitioning = false;
            resolve();
          },
        });

        this._exitTl
          .to(this.flParts, { y: -38, opacity: 0, duration: 0.36, stagger: 0.04, ease: 'power3.in' }, 0)
          .to(win, { v: 37, duration: 0.52, ease: 'expo.out', onUpdate: applyClip }, 0.32)
          .to(win, { v: 0, h: 0, duration: 0.78, ease: 'expo.inOut', onUpdate: applyClip }, 0.86);
      });
    }
  }
}
