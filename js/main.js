import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { TUNING as CONFIG_TUNING, LIGHTING_MODES } from './config.js';
import { SIMS } from './data/sims.js';
import { createEnvironment } from './env.js';
import { buildClassroomWorld } from './world.js';
import { createCameraRig } from './camera-rig.js';
import { createPostPipeline } from './post.js';
import { createInteractionController } from './interaction.js';
import { createFramerPreloader } from './preloader.js';

/**
 * SIMVERSE — Director's Cut v2 Orchestrator
 * - AgX Tone Mapping + Filmic Vibrance Grade (vibrant, zero washed-out haze)
 * - 1:1 Framer Preloader -> 2-Stage Doorway-Entry + Crane-Down Entrance Shot -> Auto-Written "SimVerse"
 * - Hidden ULTRA Realism Mode (Shift+U or triple-click SimVerse®) performs a clean full
 *   app teardown & rebuild into the RTX 5050 Ultra classroom (4K shadows, Clearcoat varnish,
 *   brass lab lamps, 2x synchronized DPR) without breaking Standard 60fps mode!
 */

export const TUNING = {
  lenisDuration: 1.25,
  throttledFrameMs: 66.6,
  entranceChalkTarget: 0.36,
  entranceChalkDuration: 2.35,
};

gsap.registerPlugin(ScrollTrigger);

let activeSessionCleanup = null;
let currentUltraFlag = false;

try {
  currentUltraFlag = window.sessionStorage?.getItem('simverse_quality') === 'ultra';
} catch {
  currentUltraFlag = false;
}

function bootApp({ isUltra = false, skipPreloader = false } = {}) {
  if (activeSessionCleanup) {
    activeSessionCleanup();
    activeSessionCleanup = null;
  }

  let canvas = document.getElementById('lab-canvas');
  if (!canvas) return;
  if (skipPreloader && canvas.parentNode) {
    const freshCanvas = canvas.cloneNode(false);
    canvas.parentNode.replaceChild(freshCanvas, canvas);
    canvas = freshCanvas;
  }

  const preloader = !skipPreloader ? createFramerPreloader() : null;
  if (preloader) preloader.start();

  const isMobile = window.innerWidth <= CONFIG_TUNING.mobileBreakpoint;
  const targetDpr = isUltra
    ? Math.min(window.devicePixelRatio || 1, CONFIG_TUNING.pixelRatioUltra)
    : Math.min(window.devicePixelRatio || 1, isMobile ? CONFIG_TUNING.pixelRatioMobile : CONFIG_TUNING.pixelRatioDesktop);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(targetDpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // AgX Tone Mapping preserves rich chromatic saturation in bright sunlit oak & brass!
  renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING_MODES.morning.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(49, window.innerWidth / window.innerHeight, 0.1, 65);

  const env = createEnvironment(renderer, scene, { isUltra });
  const world = buildClassroomWorld(scene, { isUltra });
  const cameraRig = createCameraRig(camera);
  cameraRig.setMobile(isMobile);
  const post = createPostPipeline(renderer, scene, camera, { isUltra });

  const lenis = new Lenis({
    duration: TUNING.lenisDuration,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.4,
  });
  lenis.stop();

  let isThrottled = false;
  let scrollLocked = true;
  let rafId = 0;

  const chalkState = { intro: 0 };
  let currentProgress = 0;

  function syncChalk() {
    const scrollMapped = TUNING.entranceChalkTarget + currentProgress * (1 - TUNING.entranceChalkTarget);
    world.updateChalk(Math.max(chalkState.intro, scrollMapped));
  }

  function jumpToProgress(p, duration = 1.32) {
    interaction.togglePencil(false);
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollLocked = true;
    lenis.stop();
    cameraRig.glideToProgress(p, duration, () => {
      currentProgress = p;
      window.scrollTo(0, p * maxScroll);
      lenis.scrollTo(p * maxScroll, { immediate: true, force: true });
      cameraRig.setScrollProgress(p);
      updateEditorialUI(p);
      syncChalk();
      scrollLocked = false;
      lenis.start();
    });
  }

  const interaction = createInteractionController({
    canvas,
    camera,
    cameraRig,
    stationModels: world.stationModels,
    hitMeshes: world.hitMeshes,
    miniInteractables: world.miniInteractables,
    indexBook: world.indexBook,
    onMiniAction: (data) => {
      if (data.miniAction === 'toggleLighting') {
        const nextMode = currentMode === 'morning' ? 'sunset' : 'morning';
        applyMode(nextMode);
        interaction.showToast(nextMode === 'sunset' ? 'Sunset Lighting' : 'Morning Daylight');
      } else if (data.miniAction === 'toggleCeilingLights') {
        const on = world.toggleCeilingLights();
        interaction.showToast(on ? 'Classroom Lights On' : 'Classroom Lights Off');
      } else if (data.miniAction === 'toggleLamp') {
        const on = world.toggleLamp(data.lampIndex);
        interaction.showToast(on ? 'Desk Lamp On' : 'Desk Lamp Off');
      }
    },
    onJumpToSim: (sim) => jumpToProgress(sim.scrollJump, 1.35),
    onThrottleChange: (throttled) => {
      isThrottled = throttled;
    },
    onScrollLockChange: (locked) => {
      scrollLocked = locked;
      if (locked) {
        lenis.stop();
        document.body.classList.add('is-locked');
      } else {
        document.body.classList.remove('is-locked');
        lenis.start();
      }
    },
  });

  // UI Elements
  const hudBrand = document.getElementById('hud-brand');
  const ultraPip = document.getElementById('ultra-pip');
  const ultraVeil = document.getElementById('ultra-veil');
  const ultraVeilLabel = document.getElementById('ultra-veil-label');
  const heroIntro = document.getElementById('hero-intro');
  const indexCue = document.getElementById('index-cue');
  const lightingToggle = document.getElementById('lighting-toggle');
  const lightingLabel = document.getElementById('lighting-label');

  const stationText = document.getElementById('station-text');
  const stIndex = document.getElementById('st-index');
  const stSubject = document.getElementById('st-subject');
  const stTitle = document.getElementById('st-title');
  const stGroup = document.getElementById('st-group');
  const stDesc = document.getElementById('st-desc');
  const stCta = document.getElementById('st-cta');
  const stCtaLabel = document.getElementById('st-cta-label');
  const stBackIndex = document.getElementById('st-back-index');

  const hudChapter = document.getElementById('hud-chapter');
  const hudProgressPill = document.getElementById('hud-progress-pill');
  const hudDots = Array.from(document.querySelectorAll('.hud-dot-btn'));

  ultraPip?.classList.toggle('is-on', isUltra);

  // Full-Restart Hidden ULTRA Mode Toggle (Shift + U or triple-click SimVerse®)
  function triggerQualityRestart() {
    const nextUltra = !currentUltraFlag;
    currentUltraFlag = nextUltra;
    try {
      window.sessionStorage?.setItem('simverse_quality', nextUltra ? 'ultra' : 'standard');
    } catch {
      // ignore storage errors in sandboxed iframes
    }

    if (ultraVeilLabel) {
      ultraVeilLabel.textContent = nextUltra
        ? 'SWITCHING TO ULTRA REALISM'
        : 'SWITCHING TO STANDARD MODE';
    }
    ultraVeil?.classList.add('is-active');

    setTimeout(() => {
      window.scrollTo(0, 0);
      bootApp({ isUltra: nextUltra, skipPreloader: true });
      setTimeout(() => {
        ultraVeil?.classList.remove('is-active');
      }, 280);
    }, 380);
  }

  const onUltraKey = (e) => {
    if (e.shiftKey && e.key.toLowerCase() === 'u') {
      triggerQualityRestart();
    }
  };
  window.addEventListener('keydown', onUltraKey);

  let brandClicks = 0;
  let brandClickTimer = null;
  const onBrandClick = () => {
    brandClicks++;
    clearTimeout(brandClickTimer);
    if (brandClicks >= 3) {
      brandClicks = 0;
      triggerQualityRestart();
      return;
    }
    brandClickTimer = setTimeout(() => {
      if (brandClicks === 1) jumpToProgress(0, 1.1);
      brandClicks = 0;
    }, 280);
  };
  hudBrand?.addEventListener('click', onBrandClick);

  let currentMode = 'morning';
  function applyMode(modeKey) {
    currentMode = modeKey;
    world.setLightingMode(modeKey);
    env.applyEnv(modeKey);
    post.applyLightingMode(modeKey);
    if (lightingLabel) lightingLabel.textContent = LIGHTING_MODES[modeKey].label;
  }
  applyMode('morning');

  const onLightingClick = () => {
    applyMode(currentMode === 'morning' ? 'sunset' : 'morning');
  };
  lightingToggle?.addEventListener('click', onLightingClick);

  const jumpBtns = Array.from(document.querySelectorAll('[data-jump]'));
  const jumpHandlers = jumpBtns.map((btn) => {
    const fn = () => {
      const target = parseFloat(btn.getAttribute('data-jump') || '0');
      jumpToProgress(target);
    };
    btn.addEventListener('click', fn);
    return { btn, fn };
  });

  const onBackIndexClick = () => jumpToProgress(0.21, 1.15);
  stBackIndex?.addEventListener('click', onBackIndexClick);

  let displayedSimId = null;
  const onCtaClick = () => {
    if (displayedSimId) interaction.openStation(displayedSimId);
  };
  stCta?.addEventListener('click', onCtaClick);

  function updateEditorialUI(progress) {
    if (hudProgressPill) {
      hudProgressPill.textContent = `${String(Math.round(progress * 100)).padStart(2, '0')}%`;
    }

    if (heroIntro) {
      const heroAlpha = Math.max(0, Math.min(1, 1 - (progress - 0.01) / 0.11));
      heroIntro.style.opacity = String(heroAlpha);
      heroIntro.style.transform = `translate3d(0, ${(-14 * (1 - heroAlpha)).toFixed(1)}px, 0)`;
    }

    const onIndexBook = progress >= 0.16 && progress <= 0.28 && !interaction.isActive();
    indexCue?.classList.toggle('is-visible', onIndexBook);
    indexCue?.setAttribute('aria-hidden', String(!onIndexBook));
    if (!onIndexBook && world.indexBook.isPencilActive()) {
      interaction.togglePencil(false);
    }

    const active = !interaction.isActive()
      ? SIMS.find((s) => progress >= s.scrollRange[0] && progress <= s.scrollRange[1])
      : null;

    cameraRig.setProjectFocus(active ? active.id : null);
    world.setFocusedStation(active || null);

    if (active) {
      if (displayedSimId !== active.id) {
        displayedSimId = active.id;
        stationText?.style.setProperty('--st-accent', active.accent);
        if (stIndex) stIndex.textContent = active.index;
        if (stSubject) stSubject.textContent = active.subject.toUpperCase();
        if (stTitle) stTitle.textContent = active.title;
        if (stGroup) stGroup.textContent = active.group;
        if (stDesc) stDesc.textContent = active.tagline;
        if (stCtaLabel) {
          stCtaLabel.textContent = active.status === 'open' ? 'Submit your project' : 'Open simulation';
        }
        world.triggerStationImpulse(active.id);
        if (stationText) {
          gsap.fromTo(
            Array.from(stationText.children),
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.52, stagger: 0.05, ease: 'power3.out', overwrite: true }
          );
        }
      }
      stationText?.classList.add('is-visible');
      stationText?.setAttribute('aria-hidden', 'false');
    } else {
      displayedSimId = null;
      stationText?.classList.remove('is-visible');
      stationText?.setAttribute('aria-hidden', 'true');
    }

    let idx = 0;
    let label = '01 · ENTRANCE';
    if (progress >= 0.92) { idx = 6; label = '07 · CHALKBOARD'; }
    else if (progress >= 0.80) { idx = 5; label = '06 · OPEN SLOT'; }
    else if (progress >= 0.64) { idx = 4; label = '05 · POLYGON OF FORCES'; }
    else if (progress >= 0.48) { idx = 3; label = '04 · RESTITUTION'; }
    else if (progress >= 0.32) { idx = 2; label = '03 · FRICTION'; }
    else if (progress >= 0.16) { idx = 1; label = '02 · INDEX FILE'; }

    if (hudChapter) hudChapter.textContent = label;
    hudDots.forEach((dot, i) => dot.classList.toggle('is-active', i === idx));
  }

  const stTrigger = ScrollTrigger.create({
    trigger: '#scroll-runway',
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      currentProgress = self.progress;
      cameraRig.setScrollProgress(currentProgress);
      syncChalk();
      updateEditorialUI(currentProgress);
    },
  });

  lenis.on('scroll', ScrollTrigger.update);

  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const mobile = w <= CONFIG_TUNING.mobileBreakpoint;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    cameraRig.setMobile(mobile);
    renderer.setSize(w, h);
    post.resize(w, h);
    ScrollTrigger.refresh();
  };
  window.addEventListener('resize', onResize);

  let lastTime = performance.now();
  let lastRenderTime = 0;
  let elapsed = 0;

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      lastTime = now;
      return;
    }
    if (isThrottled && now - lastRenderTime < TUNING.throttledFrameMs) return;

    const dt = Math.min(0.05, (now - lastTime) * 0.001);
    lastTime = now;
    lastRenderTime = now;
    elapsed += dt;

    if (!scrollLocked) lenis.raf(now);
    world.update(dt, elapsed);
    cameraRig.update(dt);
    interaction.update(now);
    post.render(dt, isThrottled);
  }

  world.updateChalk(0);
  updateEditorialUI(0);
  post.render(0.016, false);
  rafId = requestAnimationFrame(tick);

  function startEntranceSequence() {
    cameraRig.playEntranceShot(() => {
      document.body.classList.remove('is-locked');
      scrollLocked = false;
      lenis.start();
      interaction.checkInitialHash();
      if (isUltra) {
        interaction.showToast('Ultra Realism Mode');
      }
    });

    gsap.to(chalkState, {
      intro: TUNING.entranceChalkTarget,
      duration: TUNING.entranceChalkDuration,
      delay: 0.45,
      ease: 'power2.inOut',
      onUpdate: syncChalk,
    });
  }

  if (preloader) {
    preloader.revealClassroom({ onSweepStart: startEntranceSequence });
  } else {
    startEntranceSequence();
  }

  // Register full cleanup so Ultra mode restart leaves ZERO dangling listeners or GPU leaks
  activeSessionCleanup = () => {
    cancelAnimationFrame(rafId);
    stTrigger.kill();
    lenis.destroy();
    interaction.dispose();
    cameraRig.dispose();
    post.dispose();
    env.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss?.(); } catch {}
    window.removeEventListener('keydown', onUltraKey);
    window.removeEventListener('resize', onResize);
    hudBrand?.removeEventListener('click', onBrandClick);
    lightingToggle?.removeEventListener('click', onLightingClick);
    stBackIndex?.removeEventListener('click', onBackIndexClick);
    stCta?.removeEventListener('click', onCtaClick);
    jumpHandlers.forEach(({ btn, fn }) => btn.removeEventListener('click', fn));
  };
}

bootApp({ isUltra: currentUltraFlag, skipPreloader: false });
