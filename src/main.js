import * as THREE from 'three';
import { QUALITY_PRESETS, getSavedQuality, saveQuality, isAutoQuality, getAutoQuality, useAutoQuality, watchFrameRate } from './config/quality.js';
import { LIGHTING_MODES, DEFAULT_LIGHTING_MODE } from './config/lighting.js';
import { SIMS } from './config/sims.js';
import { createMobileIndex } from './ui/MobileIndex.js';

import { Engine } from './core/Engine.js';
import { ModelLoader } from './core/ModelLoader.js';
import { CameraController, CINEMA_STOPS, REGISTER_HOLD_CENTER_T, TABLE_TOUR_STOPS } from './core/CameraController.js';
import { AmbientAudio } from './core/AmbientAudio.js';

import { buildRoomShell } from './room/RoomShell.js';
import { buildWindowsAndSky } from './room/WindowsAndSky.js';
import { buildChalkboardStage } from './room/ChalkboardStage.js';
import { LightingRig } from './room/LightingRig.js';
import { buildClassroomFurniture } from './room/ClassroomFurniture.js';
import { buildLabStations } from './labs/LabStations.js';
import { buildDeskSakuraTrees, APP_QR_ID } from './labs/VoxelQR.js';
import { Preloader } from './ui/Preloader.js';
import { initSimVerseAI } from './ui/SimVerseAI.js';
import { initGuidedMode } from './ui/GuidedMode.js';
import { scrapeSimReadings, setSimParam, triggerSimAction } from './ui/SimBridge.js';
import { buildQuizDesk } from './room/QuizDesk.js';
import { initSimVerseQuiz } from './ui/SimVerseQuiz.js';

// Capture PWA install prompt early (before async 3D asset loading finishes)
let deferredInstallPrompt = null;
let pwaInstallReadyCb = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    pwaInstallReadyCb?.();
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          // Warm-cache Google Fonts CSS + every .woff2 file through the SW so all 5 fonts work 100% offline
          document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com"]').forEach((link) => {
            const cssUrl = link.getAttribute('href');
            if (!cssUrl) return;
            fetch(cssUrl)
              .then((res) => (res.ok ? res.text() : ''))
              .then((cssText) => {
                const matches = cssText.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [];
                new Set(matches).forEach((fontUrl) => {
                  fetch(fontUrl).catch(() => {});
                });
              })
              .catch(() => {});
          });
        })
        .catch(() => {});
    });
  }
}

async function bootstrap() {
  const canvas = document.getElementById('classroom-canvas');
  if (!canvas) return;

  const preloader = new Preloader();
  preloader.startInitial();

  let currentQualityId = getSavedQuality();
  let currentLightingId = DEFAULT_LIGHTING_MODE;

  const qualityConfig = QUALITY_PRESETS[currentQualityId];

  // 1. Core WebGL Engine, Post-Processing Composer & Camera
  let engine;
  try {
    engine = new Engine(canvas, qualityConfig);
  } catch (err) {
    console.error('[SimVerse] WebGL initialization failed:', err);
    const loaderEl = document.getElementById('framer-loader');
    if (loaderEl) {
      loaderEl.innerHTML = '<div style="display:grid;place-items:center;height:100vh;padding:24px;text-align:center;font-family:Inter,sans-serif;color:#111;"><div><h1 style="font-size:1.5rem;margin-bottom:8px;">SimVerse requires WebGL</h1><p style="opacity:0.7;max-width:42ch;">Enable hardware acceleration in your browser settings or open this page in Chrome, Edge, Brave, or Safari.</p></div></div>';
    }
    return;
  }
  const cameraController = new CameraController(engine.camera, canvas);
  cameraController.snapToIntroTop();

  // Defer late font re-bakes until user is NOT actively scrolling (prevents mid-scroll freezes on mobile)
  window.__simverseWhenScrollIdle = (fn) => {
    const tryRun = () => {
      const scrolling =
        Math.abs(cameraController.targetProgress - cameraController.smoothProgress) > 0.001 ||
        cameraController.isAnimating;
      if (scrolling) {
        window.setTimeout(tryRun, 250);
        return;
      }
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => fn(), { timeout: 1200 });
      } else {
        window.setTimeout(fn, 60);
      }
    };
    tryRun();
  };

  const loader = new ModelLoader(engine.renderer);
  loader.maxAnisotropy = qualityConfig.id === 'lite' ? 4 : 8;
  const ambientAudio = new AmbientAudio();

  // 2. Lighting Rig & Room Shell (High-mode systems are lazy-instantiated ONLY when High is active)
  const lightingRig = new LightingRig(engine.scene, engine, qualityConfig);
  const roomShell = buildRoomShell(engine.scene, engine.isMobileLite);
  let highModeShell = null;
  let irradianceVolume = null;
  let reflectionProbes = null;
  let highMaterials = null;
  let highLivedInProps = null;
  let volumetricSun = null;

  let highSystemsPromise = null;
  async function ensureHighSystems() {
    if (highModeShell) return;
    if (!highSystemsPromise) {
      highSystemsPromise = Promise.all([
        import('./room/HighModeShell.js'),
        import('./room/IrradianceVolume.js'),
        import('./room/ReflectionProbeManager.js'),
        import('./room/HighMaterialsAndDecals.js'),
        import('./room/HighLivedInProps.js'),
        import('./room/VolumetricSunAndDust.js'),
      ]).then(([mShell, mIrr, mRefl, mMat, mProps, mSun]) => {
        if (!highModeShell) highModeShell = new mShell.HighModeShell(engine.scene, loader, engine);
        if (!irradianceVolume) irradianceVolume = new mIrr.IrradianceVolume(engine.scene);
        if (!reflectionProbes) reflectionProbes = new mRefl.ReflectionProbeManager(engine);
        if (!highMaterials) highMaterials = new mMat.HighMaterialsAndDecals(engine.scene);
        if (!highLivedInProps) highLivedInProps = new mProps.HighLivedInProps(engine.scene, loader);
        if (!volumetricSun) volumetricSun = new mSun.VolumetricSunAndDust(engine.scene);
      });
    }
    await highSystemsPromise;
  }
  if (currentQualityId === 'high') {
    await ensureHighSystems();
  }
  const labStations = buildLabStations(engine.scene);
  const deskSakuraTrees = buildDeskSakuraTrees(engine.scene, currentQualityId, currentLightingId);

  let windowsAndSky = null;
  let classroomFurniture = null;

  async function syncHighModeShell(qualityId) {
    const isHigh = qualityId === 'high';
    roomShell.applyHighModeLook(isHigh, currentLightingId);

    if (isHigh) {
      await ensureHighSystems();
      volumetricSun.setActive(true);
      volumetricSun.applyLighting(currentLightingId, lightingRig.sun.position, lightingRig.sun.target.position);
      try {
        await Promise.all([
          highModeShell.ensureLoaded(currentLightingId),
          irradianceVolume.ensureLoaded(),
          reflectionProbes.ensureLoaded(currentLightingId),
          highLivedInProps.ensureLoaded(),
          classroomFurniture?.syncHighModels?.(true),
        ]);
        if (currentQualityId !== 'high') return;

        highModeShell.setActive(true);
        highModeShell.applyLighting(currentLightingId);
        roomShell.setBakedShellActive(highModeShell.hasBakedGi);

        irradianceVolume.setActive(true);
        irradianceVolume.applyLighting(currentLightingId);
        irradianceVolume.update(engine.camera.position);

        reflectionProbes.setActive(true);
        highMaterials.setActive(true);
        highLivedInProps.setActive(true);
        reflectionProbes.applyLighting(currentLightingId);
        reflectionProbes.update(engine.camera.position);

        windowsAndSky?.setHdrSkyActive(highModeShell.hasHdrSky);
        engine.resetTemporalAccumulation();
      } catch (err) {
        console.warn('[SimVerse High] High assets unavailable, falling back cleanly:', err);
        roomShell.setBakedShellActive(false);
        highModeShell.setActive(false);
        irradianceVolume.setActive(false);
        reflectionProbes.setActive(false);
        highMaterials.setActive(false);
        highLivedInProps.setActive(false);
        windowsAndSky?.setHdrSkyActive(false);
      }
    } else {
      roomShell.setBakedShellActive(false);
      volumetricSun?.setActive(false);
      highModeShell?.setActive(false);
      irradianceVolume?.setActive(false);
      reflectionProbes?.setActive(false);
      highMaterials?.setActive(false);
      highLivedInProps?.setActive(false);
      classroomFurniture?.syncHighModels?.(false);
      windowsAndSky?.setHdrSkyActive(false);
    }
  }

  async function applyQualitySwitch(nextId) {
    if (!QUALITY_PRESETS[nextId]) return;
    currentQualityId = nextId;
    const nextCfg = QUALITY_PRESETS[nextId];
    loader.maxAnisotropy = nextId === 'lite' ? 4 : 8;
    engine.applyQuality(nextCfg);
    lightingRig.applyQuality(nextCfg);
    windowsAndSky?.applyQuality(nextCfg);
    windowsAndSky?.applyLighting(currentLightingId);
    classroomFurniture?.applyQuality(nextCfg);
    teacherRegister?.applyQuality(nextCfg);
    deskSakuraTrees?.applyQuality(nextCfg);
    await syncHighModeShell(nextId);
  }

  let isSwitchingLighting = false;
  function toggleLighting() {
    if (isSwitchingLighting) return;
    const nextLightingId = currentLightingId === 'golden' ? 'morning' : 'golden';
    const nextCfg = LIGHTING_MODES[nextLightingId];
    isSwitchingLighting = true;
    closeQRView();
    setMenuOpen(false);
    cameraController.setRailLocked(true);

    preloader
      .playQualityTransition(nextCfg.label, async () => {
        currentLightingId = nextLightingId;
        if (currentQualityId === 'high') {
          await ensureHighSystems();
          await Promise.all([
            highModeShell.ensureModeAssets(currentLightingId),
            reflectionProbes.ensureModeProbes(currentLightingId),
          ]);
        }
        lightingRig.applyMode(currentLightingId);
        windowsAndSky?.applyLighting(currentLightingId);
        deskSakuraTrees?.applyLighting(currentLightingId);
        roomShell.applyHighModeLook(currentQualityId === 'high', currentLightingId);
        highModeShell?.applyLighting(currentLightingId);
        if (currentQualityId === 'high') {
          irradianceVolume?.applyLighting(currentLightingId);
          irradianceVolume?.update(engine.camera.position);
          reflectionProbes?.applyLighting(currentLightingId);
          reflectionProbes?.update(engine.camera.position);
          volumetricSun?.applyLighting(currentLightingId, lightingRig.sun.position, lightingRig.sun.target.position);
          engine.resetTemporalAccumulation();
        }
      })
      .finally(() => {
        isSwitchingLighting = false;
        cameraController.setRailLocked(false);
      });

    return nextCfg.label;
  }

  // 3b. Top-Left SimVerse® Badge + Top-Right INDEX Hyperlink & 3-Line Minimal Menu
  const brandBadge = document.getElementById('brand-badge');
  const navIndexLink = document.getElementById('nav-index-link');
  const menuTrigger = document.getElementById('menu-trigger');
  const topMenu = document.getElementById('top-menu');
  const soundButtons = Array.from(document.querySelectorAll('.gfx-btn[data-sound]'));
  const syncSoundUI = (enabled) => {
    soundButtons.forEach((btn) => {
      const isActive = (btn.dataset.sound === 'on') === Boolean(enabled);
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  };
  syncSoundUI(false);
  soundButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.sound === 'on';
      const active = ambientAudio.setEnabled(next);
      syncSoundUI(active);
    });
  });

  const menuRateLink = document.getElementById('menu-rate-link');
  const rateInline = document.getElementById('rate-inline');
  const rateStars = Array.from(document.querySelectorAll('.rate-star[data-star]'));
  const rateStatus = document.getElementById('rate-status');
  const menuQuizLink = document.getElementById('menu-quiz-link');
  const menuContributorsLink = document.getElementById('menu-contributors-link');
  const menuInstallLink = document.getElementById('menu-install-link');
  const menuInstallHint = document.getElementById('menu-install-hint');
  const creditsOverlay = document.getElementById('credits-overlay');

  // Wire PWA "Install app" option inside frosted glass menu (Android/Chrome/Edge + iOS Safari)
  const isStandaloneApp = () =>
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIosSafari = () =>
    /iPad|iPhone|iPod/.test(window.navigator.userAgent) && !window.MSStream;

  const setInstallHint = (msg) => {
    if (!menuInstallHint) return;
    menuInstallHint.textContent = msg;
    const show = Boolean(msg);
    menuInstallHint.classList.toggle('is-visible', show);
    menuInstallHint.setAttribute('aria-hidden', String(!show));
  };

  const syncInstallUI = () => {
    if (!menuInstallLink) return;
    if (isStandaloneApp()) {
      menuInstallLink.textContent = 'App installed ✓';
      menuInstallLink.classList.add('is-installed');
      menuInstallLink.setAttribute('aria-disabled', 'true');
      setInstallHint('');
    } else {
      menuInstallLink.textContent = 'Install app';
      menuInstallLink.classList.remove('is-installed');
      menuInstallLink.removeAttribute('aria-disabled');
    }
  };

  pwaInstallReadyCb = () => {
    setInstallHint('');
    syncInstallUI();
  };
  syncInstallUI();

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (menuInstallLink) {
      menuInstallLink.textContent = 'App installed ✓';
      menuInstallLink.classList.add('is-installed');
      menuInstallLink.setAttribute('aria-disabled', 'true');
    }
    setInstallHint('');
  });

  menuInstallLink?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (isStandaloneApp() || menuInstallLink.classList.contains('is-installed')) return;

    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredInstallPrompt = null;
          setMenuOpen(false);
        }
      } catch {
        setInstallHint('Use browser menu → Install app');
      }
      return;
    }

    if (isIosSafari()) {
      setInstallHint('Tap Share (↑) → Add to Home Screen');
    } else {
      setInstallHint('Open browser menu (⋮) → Install app');
    }
  });
  const creditsCloseLink = document.getElementById('credits-close-link');

  const topNavEl = document.getElementById('top-nav');
  const smBackdrop = document.getElementById('sm-backdrop');
  const smPrelayers = Array.from(document.querySelectorAll('.sm-prelayer'));
  const smItemLabels = Array.from(document.querySelectorAll('#top-menu .sm-panel-itemLabel'));
  const smNumberItems = Array.from(document.querySelectorAll('#top-menu .sm-panel-item'));
  const smFooterControls = document.querySelector('#top-menu .sm-footer-controls');
  const menuBars = menuTrigger ? Array.from(menuTrigger.querySelectorAll('span')) : [];
  let menuOpen = false;
  let menuTl = null;
  const lightButtons = Array.from(document.querySelectorAll('.gfx-btn[data-light]'));
  let menuHideUntil = 0;
  // Same breakpoint as the CSS that makes the drawer full width.
  const fullWidthMenu = window.matchMedia('(max-width: 1024px)');

  if (window.gsap && topMenu) {
    document.documentElement.classList.add('sm-gsap-ready');
    window.gsap.set([topMenu, ...smPrelayers], { xPercent: 100, x: 0 });
    if (menuBars.length === 3) {
      window.gsap.set(menuBars[0], { y: -6.5, rotation: 0, transformOrigin: '50% 50%' });
      window.gsap.set(menuBars[1], { y: 0, opacity: 1, scaleX: 1, transformOrigin: '50% 50%' });
      window.gsap.set(menuBars[2], { y: 6.5, rotation: 0, transformOrigin: '50% 50%' });
    }
  }

  const setMenuOpen = (open) => {
    const next = Boolean(open);
    if (next === menuOpen) return;
    menuOpen = next;
    if (menuOpen) {
      lightButtons.forEach((btn) => {
        const active = btn.dataset.light === currentLightingId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }
    // Keep the 3D scene paused until the close slide (260ms) has finished.
    if (!menuOpen) menuHideUntil = performance.now() + 280;
    topNavEl?.classList.toggle('is-menu-open', menuOpen);
    menuTrigger?.classList.toggle('is-open', menuOpen);
    menuTrigger?.setAttribute('aria-expanded', String(menuOpen));
    menuTrigger?.setAttribute('aria-label', menuOpen ? 'Close menu' : 'Open menu');
    topMenu?.classList.toggle('is-open', menuOpen);
    topMenu?.setAttribute('aria-hidden', String(!menuOpen));
    smBackdrop?.classList.toggle('is-open', menuOpen);
    smBackdrop?.setAttribute('aria-hidden', String(!menuOpen));
    if (!menuOpen) {
      rateInline?.classList.remove('is-open');
      rateInline?.setAttribute('aria-hidden', 'true');
    }

    const gsapLib = window.gsap;
    if (gsapLib && topMenu) {
      document.documentElement.classList.add('sm-gsap-ready');
      menuTl?.kill();
      if (menuBars.length === 3) {
        gsapLib.to(menuBars[0], { y: menuOpen ? 0 : -6.5, rotation: menuOpen ? 45 : 0, duration: 0.34, ease: 'power3.out', overwrite: 'auto' });
        gsapLib.to(menuBars[1], { opacity: menuOpen ? 0 : 1, scaleX: menuOpen ? 0 : 1, duration: 0.22, ease: 'power2.out', overwrite: 'auto' });
        gsapLib.to(menuBars[2], { y: menuOpen ? 0 : 6.5, rotation: menuOpen ? -45 : 0, duration: 0.34, ease: 'power3.out', overwrite: 'auto' });
      }
      if (menuOpen) {
        gsapLib.set(smItemLabels, { yPercent: 140, rotate: 10 });
        gsapLib.set(smNumberItems, { '--sm-num-opacity': 0 });
        if (smFooterControls) gsapLib.set(smFooterControls, { y: 25, opacity: 0 });
        menuTl = gsapLib.timeline();
        smPrelayers.forEach((layer, i) => {
          menuTl.fromTo(layer, { xPercent: 100, x: 0 }, { xPercent: 0, x: 0, duration: 0.5, ease: 'power4.out' }, i * 0.07);
        });
        const panelStart = smPrelayers.length ? (smPrelayers.length - 1) * 0.07 + 0.08 : 0;
        const panelDuration = 0.65;
        menuTl.fromTo(topMenu, { xPercent: 100, x: 0 }, { xPercent: 0, x: 0, duration: panelDuration, ease: 'power4.out' }, panelStart);
        const itemsStart = panelStart + panelDuration * 0.15;
        menuTl.to(smItemLabels, { yPercent: 0, rotate: 0, duration: 1, ease: 'power4.out', stagger: { each: 0.1, from: 'start' } }, itemsStart);
        menuTl.to(smNumberItems, { '--sm-num-opacity': 1, duration: 0.6, ease: 'power2.out', stagger: { each: 0.08, from: 'start' } }, itemsStart + 0.1);
        if (smFooterControls) {
          menuTl.to(smFooterControls, { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out' }, panelStart + panelDuration * 0.4);
        }
      } else {
        menuTl = gsapLib.timeline();
        menuTl.to([topMenu, ...smPrelayers], { xPercent: 100, x: 0, duration: 0.26, ease: 'power3.out' });
      }
    } else if (topMenu) {
      topMenu.style.transform = menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)';
      smPrelayers.forEach((layer, i) => {
        layer.style.transitionDelay = menuOpen ? `${i * 70}ms` : '0ms';
        layer.style.transform = menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)';
      });
    }
  };

  smBackdrop?.addEventListener('click', () => setMenuOpen(false));

  const setCreditsOpen = (open) => {
    const isOpen = Boolean(open);
    creditsOverlay?.classList.toggle('is-open', isOpen);
    creditsOverlay?.setAttribute('aria-hidden', String(!isOpen));
    cameraController.setRailLocked(isOpen);
  };


  // 3c. Overhead Voxel Sakura QR View & Share/Save Card Actions
  const qrShareBar = document.getElementById('qr-share-bar');
  const qrShareKicker = document.getElementById('qr-share-kicker');
  const qrShareTitle = document.getElementById('qr-share-title');
  const qrShareBtn = document.getElementById('qr-share-btn');
  const qrShareBtnLabel = document.getElementById('qr-share-btn-label');
  const qrSaveBtn = document.getElementById('qr-save-btn');
  const qrSaveBtnLabel = document.getElementById('qr-save-btn-label');
  const qrCloseBtn = document.getElementById('qr-close-btn');

  let activeQRSimId = null;
  let qrBarRevealTimer = null;
  let qrShareResetTimer = null;
  let qrSaveResetTimer = null;
  // True once the flat 2D code covers the tile: the classroom stops rendering (idle GPU).
  let qrFrozen = false;

  const flashLabel = (labelEl, defaultText, tempText, timerSetter) => {
    if (!labelEl) return;
    labelEl.textContent = tempText;
    timerSetter(window.setTimeout(() => {
      labelEl.textContent = defaultText;
    }, 1900));
  };

  const copyTextFallback = async (text) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  };

  const qrFileName = (entry) =>
    entry.sim.id === APP_QR_ID ? 'simverse-app-qr.png' : `simverse-table-${entry.sim.index}-${entry.sim.id}-qr.png`;

  const openQRView = (simId) => {
    const entry = deskSakuraTrees.getEntry(simId);
    if (!entry || isSimEmbedOpen || isQuizOpen || cameraController.isAnimating) return;
    window.clearTimeout(qrBarRevealTimer);
    setMenuOpen(false);
    setCreditsOpen(false);

    activeQRSimId = simId;
    document.body.classList.add('qr-open');
    qrFrozen = false;
    cameraController.setRailLocked(true);
    deskSakuraTrees.setHoveredTree(null);
    deskSakuraTrees.setActiveTree(simId);

    if (qrShareKicker) qrShareKicker.textContent = entry.sim.tableLabel.toUpperCase();
    if (qrShareTitle) qrShareTitle.textContent = entry.sim.title;
    if (qrShareBtnLabel) qrShareBtnLabel.textContent = 'Share QR';
    if (qrSaveBtnLabel) qrSaveBtnLabel.textContent = 'Save QR';

    cameraController.flyToQRTree(entry.worldCenter, entry.traySize, 0.85);

    qrBarRevealTimer = window.setTimeout(() => {
      if (activeQRSimId === simId && qrShareBar) {
        qrShareBar.classList.add('is-open');
        qrShareBar.setAttribute('aria-hidden', 'false');
      }
    }, 260);
  };

  const closeQRView = (skipCameraReturn = false) => {
    if (!activeQRSimId) return;
    window.clearTimeout(qrBarRevealTimer);
    activeQRSimId = null;
    qrFrozen = false;
    document.body.classList.remove('qr-open');
    deskSakuraTrees.setActiveTree(null);

    if (qrShareBar) {
      qrShareBar.classList.remove('is-open');
      qrShareBar.setAttribute('aria-hidden', 'true');
    }

    if (skipCameraReturn) {
      deskSakuraTrees.reset();
      cameraController.isViewingQR = false;
      cameraController.setRailLocked(false);
      return;
    }

    cameraController.returnFromQR(0.72, () => {
      cameraController.setRailLocked(false);
    });
  };

  // Menu "Share app": fly to the teacher's desk from wherever the visitor is,
  // waiting out any camera move (or another open code) first.
  let shareAppPending = false;
  const shareApp = () => {
    if (shareAppPending || activeQRSimId === APP_QR_ID) return;
    closeQRView();
    shareAppPending = true;
    const openWhenStill = () => {
      if (cameraController.isAnimating) {
        window.requestAnimationFrame(openWhenStill);
        return;
      }
      shareAppPending = false;
      openQRView(APP_QR_ID);
    };
    openWhenStill();
  };

  document.getElementById('menu-share-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuOpen(false);
    setCreditsOpen(false);
    shareApp();
  });

  qrCloseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeQRView();
  });

  qrSaveBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!activeQRSimId) return;
    const entry = deskSakuraTrees.getEntry(activeQRSimId);
    if (!entry) return;
    window.clearTimeout(qrSaveResetTimer);
    try {
      const blob = await deskSakuraTrees.renderShareCard(activeQRSimId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = qrFileName(entry);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      flashLabel(qrSaveBtnLabel, 'Save QR', 'Saved ✓', (t) => { qrSaveResetTimer = t; });
    } catch (err) {
      console.warn('[SimVerse QR] Save failed:', err);
      flashLabel(qrSaveBtnLabel, 'Save QR', 'Save failed', (t) => { qrSaveResetTimer = t; });
    }
  });

  qrShareBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!activeQRSimId) return;
    const entry = deskSakuraTrees.getEntry(activeQRSimId);
    if (!entry) return;
    window.clearTimeout(qrShareResetTimer);
    const isApp = entry.sim.id === APP_QR_ID;
    const shareTitle = isApp ? 'SimVerse' : `${entry.sim.tableLabel} · ${entry.sim.title} — SimVerse`;
    const shareText = isApp
      ? `Explore SimVerse, a ${entry.sim.title.toLowerCase()}`
      : `Open ${entry.sim.title} (${entry.sim.tableLabel}) in SimVerse`;

    try {
      const blob = await deskSakuraTrees.renderShareCard(activeQRSimId);
      const file = new File([blob], qrFileName(entry), { type: 'image/png' });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: shareTitle, text: shareText, url: entry.url, files: [file] });
        flashLabel(qrShareBtnLabel, 'Share QR', 'Shared ✓', (t) => { qrShareResetTimer = t; });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: entry.url });
        flashLabel(qrShareBtnLabel, 'Share QR', 'Shared ✓', (t) => { qrShareResetTimer = t; });
        return;
      }
      await copyTextFallback(entry.url);
      flashLabel(qrShareBtnLabel, 'Share QR', 'Link copied ✓', (t) => { qrShareResetTimer = t; });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await copyTextFallback(entry.url);
        flashLabel(qrShareBtnLabel, 'Share QR', 'Link copied ✓', (t) => { qrShareResetTimer = t; });
      } catch {
        flashLabel(qrShareBtnLabel, 'Share QR', 'Copy failed', (t) => { qrShareResetTimer = t; });
      }
    }
  });

  brandBadge?.addEventListener('click', (e) => {
    e.preventDefault();
    closeQRView(true);
    setMenuOpen(false);
    setCreditsOpen(false);
    cameraController.goToStopIndex(0, 1.35);
  });

  navIndexLink?.addEventListener('click', (e) => {
    e.preventDefault();
    closeQRView(true);
    setMenuOpen(false);
    setCreditsOpen(false);
    cameraController.flyToRailStop(REGISTER_HOLD_CENTER_T, 1.85);
  });

  menuTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    setMenuOpen(!menuOpen);
  });

  document.addEventListener('click', (e) => {
    if (menuOpen && topMenu && !topMenu.contains(e.target) && !menuTrigger?.contains(e.target)) {
      setMenuOpen(false);
    }
  });

  // Keyboard shortcuts (Esc, Register arrows/Enter, Table arrows, 1-9, I) are wired below on cameraController.onKeyIntercept

  // Inline 5-star project rating
  let savedRating = Number(localStorage.getItem('simverse_rating_v1') || 0);
  const paintStars = (val) => {
    rateStars.forEach((btn) => {
      btn.classList.toggle('is-lit', Number(btn.dataset.star) <= val);
    });
    if (rateStatus) {
      rateStatus.textContent = savedRating > 0 ? `Thanks · ${savedRating}/5` : '';
    }
  };
  paintStars(savedRating);

  menuRateLink?.addEventListener('click', (e) => {
    e.preventDefault();
    const next = !rateInline?.classList.contains('is-open');
    rateInline?.classList.toggle('is-open', next);
    rateInline?.setAttribute('aria-hidden', String(!next));
  });

  rateStars.forEach((btn) => {
    btn.addEventListener('mouseenter', () => paintStars(Number(btn.dataset.star)));
    btn.addEventListener('mouseleave', () => paintStars(savedRating));
    btn.addEventListener('click', () => {
      savedRating = Number(btn.dataset.star);
      try {
        localStorage.setItem('simverse_rating_v1', String(savedRating));
      } catch {}
      paintStars(savedRating);
    });
  });

  document.getElementById('menu-experiments-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeQRView(true);
    setMenuOpen(false);
    setCreditsOpen(false);
    cameraController.flyToRailStop(REGISTER_HOLD_CENTER_T, 1.85);
  });

  document.getElementById('menu-ai-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuOpen(false);
    setCreditsOpen(false);
    simverseAI.open();
  });

  lightButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.light !== currentLightingId) toggleLighting();
    });
  });

  menuContributorsLink?.addEventListener('click', (e) => {
    e.preventDefault();
    setMenuOpen(false);
    if (window.matchMedia('(max-width: 768px)').matches) {
      setCreditsOpen(true);
    } else {
      setCreditsOpen(false);
      cameraController.flyToNoticeBoard(1.3);
    }
  });

  creditsCloseLink?.addEventListener('click', (e) => {
    e.preventDefault();
    setCreditsOpen(false);
  });

  creditsOverlay?.addEventListener('click', (e) => {
    if (e.target === creditsOverlay) setCreditsOpen(false);
  });

  // 3. Minimal Text-Only Graphics Switcher (uses Preloader-style transition curtain)
  const gfxButtons = Array.from(document.querySelectorAll('.gfx-btn[data-quality]'));
  const syncGfxButtons = () => {
    const auto = isAutoQuality();
    gfxButtons.forEach((btn) => {
      const id = btn.dataset.quality;
      const isActive = id === currentQualityId || (id === 'auto' && auto);
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  };
  syncGfxButtons();

  let isSwitchingQuality = false;
  const changeQuality = (nextId) => {
    if (isSwitchingQuality || !QUALITY_PRESETS[nextId] || nextId === currentQualityId) return;
    isSwitchingQuality = true;
    closeQRView(true);
    setMenuOpen(false);
    cameraController.setRailLocked(true);
    preloader
      .playQualityTransition(QUALITY_PRESETS[nextId].label || nextId, async () => {
        await applyQualitySwitch(nextId);
        syncGfxButtons();
      })
      .finally(() => {
        isSwitchingQuality = false;
        cameraController.setRailLocked(false);
      });
  };

  gfxButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.quality;
      if (id === 'auto') {
        useAutoQuality();
        changeQuality(getAutoQuality());
      } else {
        saveQuality(id); // an explicit pick always wins over Auto
        changeQuality(id);
      }
      syncGfxButtons();
    });
  });

  // 4. Load ALL Classroom + High-Mode Assets IN PARALLEL
  let completedSteps = 0;
  const totalSteps = currentQualityId === 'high' ? 5 : 3;
  const markStep = () => {
    completedSteps += 1;
    preloader.setProgress(Math.round((completedSteps / totalSteps) * 86));
  };

  const highPreloadTasks =
    currentQualityId === 'high'
      ? [
          highModeShell.ensureLoaded(currentLightingId).then(markStep),
          Promise.all([irradianceVolume.ensureLoaded(), reflectionProbes.ensureLoaded(currentLightingId)]).then(markStep),
        ]
      : [];

  const [winRes, stageRes, furnRes] = await Promise.all([
    buildWindowsAndSky(engine.scene, loader, qualityConfig).then((r) => {
      markStep();
      return r;
    }),
    buildChalkboardStage(engine.scene, loader, qualityConfig).then((r) => {
      markStep();
      return r;
    }),
    buildClassroomFurniture(engine.scene, loader, qualityConfig).then((r) => {
      markStep();
      return r;
    }),
    ...highPreloadTasks,
  ]);

  windowsAndSky = winRes;
  const chalkboardStage = stageRes;
  const clockHitMesh = chalkboardStage?.userData?.clockHitMesh || null;
  const contributorsBoardMesh = chalkboardStage?.userData?.contributorsBoardMesh || null;
  const chalkboardWriter = chalkboardStage?.userData?.chalkboardWriter || null;
  const teacherRegister = chalkboardStage?.userData?.teacherRegister || null;
  if (teacherRegister) deskSakuraTrees.placeTeacherTree(teacherRegister.group.position.y);

  const caption1 = document.getElementById('caption-1');
  const caption2 = document.getElementById('caption-2');
  const caption3 = document.getElementById('caption-3');
  const caption4 = document.getElementById('caption-4');
  const captionRestartLink = document.getElementById('caption-restart-link');
  const railProgressLabel = document.getElementById('rail-progress-label');
  const railProgressFill = document.getElementById('rail-progress-fill');
  const stationBar = document.getElementById('station-bar');
  const stationKicker = document.getElementById('station-kicker');
  const stationTitle = document.getElementById('station-title');
  const stationCaption = document.getElementById('station-caption');
  const stationFormula = document.getElementById('station-formula');
  const stationLaunchBtn = document.getElementById('station-launch-btn');
  const stationQuizBtn = document.getElementById('station-quiz-btn');
  const stationBackBtn = document.getElementById('station-back-btn');

  let captionRevealed = false;
  let scrollDrivenCaptions = false;
  let displayedStationId = null;
  let lastProgressStopIdx = -1;
  let lastProgressScale = -1;

  const formatStopLabel = (idx) => {
    const total = CINEMA_STOPS.length;
    const num = String(idx + 1).padStart(2, '0');
    const tot = String(total).padStart(2, '0');
    const stop = CINEMA_STOPS[idx];
    if (!stop) return `${num} / ${tot}`;
    if (stop.id === 'hero') return `${num} / ${tot} · INTRO`;
    if (stop.id === 'aisle') return `${num} / ${tot} · AISLE`;
    if (stop.id === 'board') return `${num} / ${tot} · BOARD`;
    if (stop.id === 'register') return `${num} / ${tot} · REGISTER`;
    if (stop.id === 'quiz') return `${num} / ${tot} · QUIZ DESK`;
    if (stop.id === 'finale') return `${num} / ${tot} · FINALE`;
    const tableNum = String(idx - 3).padStart(2, '0');
    return `${num} / ${tot} · TABLE ${tableNum}`;
  };

  let stationSettledAt = 0;
  const updateStationBarUI = (sim) => {
    if (!sim) {
      if (displayedStationId !== null) {
        displayedStationId = null;
        stationSettledAt = 0;
        stationBar?.classList.remove('is-visible');
        stationBar?.setAttribute('aria-hidden', 'true');
      }
      return;
    }

    if (displayedStationId !== sim.id) {
      displayedStationId = sim.id;
      stationSettledAt = performance.now();
      if (stationKicker) stationKicker.textContent = `${sim.tableLabel} · ${sim.co} · ${sim.unit}`;
      if (stationTitle) stationTitle.textContent = sim.title;
      if (stationCaption) stationCaption.textContent = sim.caption || '';
      if (stationFormula) stationFormula.textContent = sim.formula;
      if (stationLaunchBtn) {
        stationLaunchBtn.dataset.simId = sim.id;
        if (sim.id === 'quiz-desk') {
          stationLaunchBtn.textContent = 'Start Quiz ↗';
          stationLaunchBtn.classList.remove('is-disabled');
          stationLaunchBtn.setAttribute('aria-disabled', 'false');
        } else if (sim.url) {
          stationLaunchBtn.textContent = 'Open Lab';
          stationLaunchBtn.classList.remove('is-disabled');
          stationLaunchBtn.setAttribute('aria-disabled', 'false');
        } else {
          stationLaunchBtn.textContent = 'Coming soon';
          stationLaunchBtn.classList.add('is-disabled');
          stationLaunchBtn.setAttribute('aria-disabled', 'true');
        }
      }
      if (stationQuizBtn) {
        stationQuizBtn.style.display = sim.id === 'quiz-desk' ? 'none' : '';
      }
      stationBar?.classList.add('is-visible');
      stationBar?.setAttribute('aria-hidden', 'false');
    }
  };

  let registerSelectedIndex = -1;
  const setRegisterSelection = (idx) => {
    if (idx < 0 || idx >= SIMS.length) {
      registerSelectedIndex = -1;
      if (registerSelectedIndex < 0) teacherRegister?.setHoveredSim(null);
      return;
    }
    registerSelectedIndex = idx;
    teacherRegister?.setHoveredSim(SIMS[idx].id);
  };

  // Unified jump to any experiment table on the rail — scroll & keys remain immediately usable!
  const flyToExperimentById = (simId) => {
    closeQRView(true);
    const stop = TABLE_TOUR_STOPS.find((item) => item.sim.id === simId);
    if (!stop) return;
    setRegisterSelection(-1);
    cameraController.flyToRailStop(stop.t, 1.45);
  };

  // Global & Context-Aware Keyboard Shortcuts:
  // - Esc: Close overlay/menu -> OR stop midway scroll immediately -> OR exit table/register
  // - On Register: ↑↓←→ move between the 9 experiment entries, Enter/Space opens the highlighted table
  // - Anywhere: 1-9 jump directly to Table 01-09, I jumps to INDEX (Register)
  cameraController.onKeyIntercept = (e) => {
    const code = e.code;

    if (code === 'Escape') {
      if (isSimEmbedOpen) {
        e.preventDefault();
        closeSimEmbed();
        return true;
      }
      if (activeQRSimId) {
        e.preventDefault();
        closeQRView();
        return true;
      }
      if (creditsOverlay?.classList.contains('is-open')) {
        e.preventDefault();
        setCreditsOpen(false);
        return true;
      }
      if (menuOpen) {
        e.preventDefault();
        setMenuOpen(false);
        return true;
      }
      if (cameraController.isAnimating) {
        e.preventDefault();
        cameraController.stopMidway();
        return true;
      }
      if (!cameraController.railEnabled || cameraController.railLocked) return false;
      if (cameraController.isViewingNoticeBoard) {
        e.preventDefault();
        cameraController.goToStopIndex(cameraController.currentStopIndex, 1.15);
        return true;
      }
      const idx = cameraController.currentStopIndex;
      if (idx >= 4 && idx <= 13) {
        e.preventDefault();
        setRegisterSelection(-1);
        cameraController.flyToRailStop(REGISTER_HOLD_CENTER_T, 1.3);
        return true;
      }
      if (idx === 3) {
        e.preventDefault();
        setRegisterSelection(-1);
        cameraController.goToStopIndex(0, 1.4);
        return true;
      }
      return false;
    }

    if (!cameraController.railEnabled || cameraController.railLocked) return false;

    // Direct 1-9 shortcuts to jump to Table 01-09
    if (code.startsWith('Digit') && code.length === 6) {
      const n = Number(code.charAt(5));
      if (n >= 1 && n <= SIMS.length) {
        e.preventDefault();
        setMenuOpen(false);
        flyToExperimentById(SIMS[n - 1].id);
        return true;
      }
    }

    // Shortcut 'I' -> open 3D Register (INDEX)
    if (code === 'KeyI') {
      e.preventDefault();
      setMenuOpen(false);
      setRegisterSelection(0);
      cameraController.flyToRailStop(REGISTER_HOLD_CENTER_T, 1.45);
      return true;
    }

    // Register-specific arrow & Enter navigation across all 9 entries (Left Page 0-4, Right Page 5-8)
    const activeStop = cameraController.getCurrentStop();
    const isAtRegister =
      activeStop?.id === 'register' &&
      !cameraController.isAnimating &&
      !cameraController.isPausedMidway &&
      teacherRegister?.openProgress >= 0.72;

    if (isAtRegister) {
      if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        if (registerSelectedIndex < SIMS.length - 1) {
          setRegisterSelection(registerSelectedIndex < 0 ? 0 : registerSelectedIndex + 1);
        } else {
          setRegisterSelection(-1);
          cameraController.stepBy(1);
        }
        return true;
      }
      if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        if (registerSelectedIndex > 0) {
          setRegisterSelection(registerSelectedIndex - 1);
        } else {
          setRegisterSelection(-1);
          cameraController.stepBy(-1);
        }
        return true;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        if (registerSelectedIndex < 0) {
          setRegisterSelection(5);
        } else if (registerSelectedIndex < 5) {
          setRegisterSelection(Math.min(SIMS.length - 1, registerSelectedIndex + 5));
        } else {
          setRegisterSelection(-1);
          cameraController.stepBy(1);
        }
        return true;
      }
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        if (registerSelectedIndex >= 5) {
          setRegisterSelection(registerSelectedIndex - 5);
        } else {
          setRegisterSelection(-1);
          cameraController.stepBy(-1);
        }
        return true;
      }
      if ((code === 'Enter' || code === 'Space') && registerSelectedIndex >= 0) {
        e.preventDefault();
        flyToExperimentById(SIMS[registerSelectedIndex].id);
        return true;
      }
    }

    // Shortcut: Enter or 'O' opens the active table's simulation when settled on a live station
    if (
      (code === 'Enter' || code === 'KeyO') &&
      displayedStationId &&
      !cameraController.isAnimating &&
      !cameraController.isViewingNoticeBoard &&
      !isSimEmbedOpen
    ) {
      if (displayedStationId === 'quiz-desk') {
        e.preventDefault();
        simverseQuiz?.openPicker();
        return true;
      }
      const activeSim = SIMS.find((s) => s.id === displayedStationId);
      if (activeSim?.url) {
        e.preventDefault();
        openSimEmbed(activeSim);
        return true;
      }
    }

    return false;
  };

  // Fullscreen in-app embedded simulation viewer with synchronized 3D camera dolly-dive & pull-out
  const simEmbedOverlay = document.getElementById('sim-embed-overlay');
  const simEmbedClose = document.getElementById('sim-embed-close');
  const simEmbedTitle = document.getElementById('sim-embed-title');
  const simEmbedHost = document.getElementById('sim-embed-frame-host');
  let isSimEmbedOpen = false;
  let isSimTransitioning = false;
  let activeEmbedIframe = null;
  const guidedMode = initGuidedMode({
    bar: simEmbedOverlay.querySelector('.sim-embed-bar'),
    host: simEmbedHost,
    onCheck: (prompt) => simverseAI.askQuestion(prompt),
  });
  let embedRevealTimer = null;
  let embedCloseTimer = null;

  const openSimEmbed = (sim) => {
    if (!sim?.url || !simEmbedOverlay || !simEmbedHost || isSimEmbedOpen || isSimTransitioning) return;
    guidedMode.setSim(sim);
    window.clearTimeout(embedRevealTimer);
    window.clearTimeout(embedCloseTimer);
    setMenuOpen(false);
    setCreditsOpen(false);
    isSimTransitioning = true;
    cameraController.setRailLocked(true);

    // Prepare iframe immediately so it loads concurrently with the camera dive
    if (simEmbedTitle) simEmbedTitle.textContent = `${sim.tableLabel} · ${sim.title}`;
    simEmbedHost.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.src = sim.url;
    iframe.title = sim.title;
    iframe.setAttribute('allow', 'fullscreen; accelerometer; gyroscope');
    iframe.addEventListener('load', () => {
      if (iframe === activeEmbedIframe) iframe.classList.add('is-ready');
    });
    simEmbedHost.appendChild(iframe);
    activeEmbedIframe = iframe;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stop = TABLE_TOUR_STOPS.find((s) => s.sim.id === sim.id);

    const revealOverlay = () => {
      simEmbedOverlay.classList.remove('is-closing');
      void simEmbedOverlay.offsetWidth;
      simEmbedOverlay.classList.add('is-open');
      simEmbedOverlay.setAttribute('aria-hidden', 'false');
      simEmbedClose?.focus({ preventScroll: true });
    };

    if (reduceMotion || !stop) {
      revealOverlay();
      isSimEmbedOpen = true;
      isSimTransitioning = false;
      return;
    }

    // 1. Dolly camera smoothly straight into the physical 3D apparatus
    cameraController.flyToDivePose(stop.target, 0.54, () => {
      isSimEmbedOpen = true;
      isSimTransitioning = false;
    });

    // 2. Halfway through the dive, cross-dissolve seamlessly into the live lab
    embedRevealTimer = window.setTimeout(revealOverlay, 240);
  };

  const closeSimEmbed = () => {
    guidedMode.setSim(null);
    if (!isSimEmbedOpen && !isSimTransitioning) return;
    window.clearTimeout(embedRevealTimer);
    window.clearTimeout(embedCloseTimer);

    // Immediately resume classroom WebGL render loop so the full 3D zoom-out is visible
    isSimEmbedOpen = false;
    isSimTransitioning = true;

    // Fast shrink-out overlay dissolve so the user sees the 3D camera pulling smoothly back out!
    simEmbedOverlay?.classList.remove('is-open');
    simEmbedOverlay?.classList.add('is-closing');
    simEmbedOverlay?.setAttribute('aria-hidden', 'true');

    cameraController.returnFromDive(0.88, () => {
      isSimTransitioning = false;
      cameraController.setRailLocked(false);
    });

    // Destroy iframe after fast exit dissolve completes so 100% of WebGL memory is freed cleanly
    const closingFrame = activeEmbedIframe;
    activeEmbedIframe = null;
    embedCloseTimer = window.setTimeout(() => {
      simEmbedOverlay?.classList.remove('is-closing');
      if (closingFrame) {
        closingFrame.src = 'about:blank';
        closingFrame.remove();
      }
      if (!isSimEmbedOpen && simEmbedHost) simEmbedHost.innerHTML = '';
    }, 380);
  };

  simEmbedClose?.addEventListener('click', closeSimEmbed);
  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin) return;
    if (e.data && e.data.type === 'simverse:close' && isSimEmbedOpen) {
      closeSimEmbed();
    }
  });

  let isQuizOpen = false;
  let simverseQuiz = null;

  stationLaunchBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    const simId = stationLaunchBtn.dataset.simId;
    if (simId === 'quiz-desk') {
      simverseQuiz?.openPicker();
      return;
    }
    const sim = SIMS.find((s) => s.id === simId);
    if (sim?.url) openSimEmbed(sim);
  });

  stationQuizBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    if (displayedStationId && displayedStationId !== 'quiz-desk') {
      simverseQuiz?.openForLab(displayedStationId);
    } else {
      simverseQuiz?.openPicker();
    }
  });

  menuQuizLink?.addEventListener('click', (e) => {
    e.preventDefault();
    setMenuOpen(false);
    setCreditsOpen(false);
    const quizStopIdx = CINEMA_STOPS.findIndex((s) => s.id === 'quiz');
    if (quizStopIdx >= 0) {
      cameraController.goToStopIndex?.(quizStopIdx, 1.15);
    }
    simverseQuiz?.openPicker();
  });

  stationBackBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    cameraController.flyToRailStop(REGISTER_HOLD_CENTER_T, 1.35);
  });

  captionRestartLink?.addEventListener('click', (e) => {
    e.preventDefault();
    cameraController.goToStopIndex(0, 1.55);
  });

  const smoothstep = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  const captionCache = new WeakMap();
  const applyCaptionState = (el, opacity, yPx) => {
    if (!el) return;
    const opStr = opacity.toFixed(3);
    const yStr = yPx.toFixed(1);
    const hiddenStr = opacity < 0.05 ? 'true' : 'false';
    const prev = captionCache.get(el);
    if (prev && prev.op === opStr && prev.y === yStr && prev.hidden === hiddenStr) return;
    captionCache.set(el, { op: opStr, y: yStr, hidden: hiddenStr });
    el.style.opacity = opStr;
    el.style.transform = `translate3d(0, ${yStr}px, 0)`;
    if (!prev || prev.hidden !== hiddenStr) {
      el.setAttribute('aria-hidden', hiddenStr);
    }
  };
  classroomFurniture = furnRes;

  if (currentQualityId === 'high') {
    await syncHighModeShell('high');
  }

  // 5. Start Render Loop ONLY after assets finish decoding
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  let lastResizeW = window.innerWidth;
  let lastResizeH = window.innerHeight;
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w === lastResizeW && Math.abs(h - lastResizeH) < 90) return;
    lastResizeW = w;
    lastResizeH = h;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      engine.applySize();
      deskSakuraTrees.relayout();
      qrFrozen = false; // redraw, then re-fit the flat code
    }, 120);
  });
  window.addEventListener('orientationchange', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      lastResizeW = window.innerWidth;
      lastResizeH = window.innerHeight;
      engine.applySize();
      deskSakuraTrees.relayout();
      qrFrozen = false;
    }, 120);
  });
  document.addEventListener('visibilitychange', () => ambientAudio.setPaused(document.hidden));

  let lastTs = performance.now();
  let elapsed = 0;

  const _focusProjVec = new THREE.Vector3();
  const _focusUvVec = new THREE.Vector2();
  const updateMobileIndex = createMobileIndex((id) => flyToExperimentById(id), cameraController);

  function tick(now) {
    requestAnimationFrame(tick);
    // A full-width drawer hides the classroom, so don't spend frames drawing it.
    const coveredByMenu = fullWidthMenu.matches && (menuOpen || now < menuHideUntil);
    if (document.hidden || isSimEmbedOpen || isQuizOpen || coveredByMenu || qrFrozen) {
      lastTs = now;
      return;
    }

    // Phones (Lite and Standard): on 120Hz+ screens draw every other refresh for even pacing.
    // The 10ms floor leaves 60Hz and 90Hz screens at their native rate.
    if (isCoarsePointer && currentQualityId !== 'high' && now - lastTs < 10) return;

    const dt = Math.min(0.05, (now - lastTs) * 0.001);
    lastTs = now;
    elapsed += dt;

    cameraController.update(dt);
    roomShell.update(dt);
    chalkboardWriter?.update(dt);
    windowsAndSky?.update(elapsed);
    if (currentQualityId === 'high') volumetricSun?.update(elapsed);
    const estSimIdx = cameraController.currentStopIndex >= 4 && cameraController.currentStopIndex <= 12
      ? cameraController.currentStopIndex - 4
      : -1;
    labStations.update(elapsed, estSimIdx, currentQualityId === 'lite');
    deskSakuraTrees.update(dt, elapsed);

    const railProgress = cameraController.getRailProgress();

    // Update subtle bottom-right journey progress cue (zero DOM churn when idle)
    const stopIdx = cameraController.isViewingNoticeBoard ? -2 : cameraController.currentStopIndex;
    if (stopIdx !== lastProgressStopIdx) {
      lastProgressStopIdx = stopIdx;
      if (railProgressLabel) {
        railProgressLabel.textContent = stopIdx === -2 ? 'CONTRIBUTORS' : formatStopLabel(stopIdx);
      }
    }
    const fillScale = Math.max(1 / CINEMA_STOPS.length, Math.min(1, railProgress || 1 / CINEMA_STOPS.length));
    if (Math.abs(fillScale - lastProgressScale) >= 0.001) {
      lastProgressScale = fillScale;
      if (railProgressFill) railProgressFill.style.transform = `scaleX(${fillScale.toFixed(4)})`;
    }

    // Drive editorial captions across Act 1 (Hero -> Board) & Act 4 (Back Center Finale)
    if (captionRevealed) {
      if (railProgress > 0.002 && !scrollDrivenCaptions) {
        scrollDrivenCaptions = true;
        caption1?.classList.remove('is-initial-reveal');
      }

      if (scrollDrivenCaptions) {
        const c1Out = smoothstep(0.012, 0.065, railProgress);
        applyCaptionState(caption1, 1 - c1Out, -c1Out * 28);

        const c2In = smoothstep(0.075, 0.10, railProgress);
        const c2Out = smoothstep(0.125, 0.15, railProgress);
        applyCaptionState(caption2, c2In * (1 - c2Out), (1 - c2In) * 22 - c2Out * 24);

        const c3In = smoothstep(0.155, 0.185, railProgress);
        const c3Out = smoothstep(0.22, 0.255, railProgress);
        applyCaptionState(caption3, c3In * (1 - c3Out), (1 - c3In) * 22 - c3Out * 24);

        const c4In = smoothstep(0.955, 0.99, railProgress);
        applyCaptionState(caption4, c4In, (1 - c4In) * 20);
        caption4?.classList.toggle('is-interactive', c4In > 0.6);
      }
    }

    // Drive multi-color chalk handwriting & diagrams immediately on scroll (0.006 -> 0.19)
    chalkboardWriter?.setScrollProgress(railProgress);

    // Act 2: Open 3D Lab Register (0.255 -> 0.335), hold wide open (0.335 -> 0.405), close smoothly (0.405 -> 0.46)
    if (teacherRegister) {
      const openIn = smoothstep(0.255, 0.335, railProgress);
      const closeOut = 1 - smoothstep(0.405, 0.46, railProgress);
      const regAmt = openIn * closeOut;
      teacherRegister.setOpenProgress(regAmt);
      if (regAmt < 0.72 && registerSelectedIndex !== -1) registerSelectedIndex = -1;
    }

    updateMobileIndex(cameraController.getRailProgress());

    // Act 3 (0.46 -> 0.96): Display right-side typography beside the active 3D model or Quiz Desk
    const quizRailStop = CINEMA_STOPS.find((s) => s.id === 'quiz');
    let activeStop = null;
    let isAtQuizStop = false;
    if (!cameraController.isAnimating && railProgress >= 0.46 && railProgress <= 0.96) {
      let bestDist = 0.025;
      for (const stop of TABLE_TOUR_STOPS) {
        const d = Math.abs(railProgress - stop.t);
        if (d < bestDist) {
          bestDist = d;
          activeStop = stop;
        }
      }
      if (!activeStop && quizRailStop && Math.abs(railProgress - quizRailStop.t) < 0.025) {
        isAtQuizStop = true;
      }
    }
    const quizDeskStation = isAtQuizStop
      ? {
          id: 'quiz-desk',
          tableLabel: 'VIVA & QUIZ DESK',
          co: 'ALL 9 LABS',
          unit: 'PRACTICE & VIVA',
          title: 'Engineering Mechanics Quiz',
          caption: 'Fresh conceptual, viva, and numerical questions across every lab station.',
          formula: 'Easy · Medium · Hard  |  5 or 10 Questions',
        }
      : null;
    updateStationBarUI(activeQRSimId ? null : (activeStop ? activeStop.sim : quizDeskStation));
    lightingRig.updateTableStudioLight(activeStop ? activeStop.sim : null, dt);

    if (currentQualityId === 'high') {
      irradianceVolume?.update(engine.camera.position);
      reflectionProbes?.update(engine.camera.position);
    }

    const focusDist = engine.camera.position.distanceTo(cameraController.currentTarget);
    let focusBlurTarget = 0.0;
    let focusCenterUv = null;
    if (activeStop && !cameraController.isViewingNoticeBoard && !cameraController.isViewingQR && !activeQRSimId && !isCoarsePointer) {
      focusBlurTarget = 0.76;
      _focusProjVec
        .set(activeStop.target[0] + 0.12, activeStop.target[1], activeStop.target[2] + 0.06)
        .project(engine.camera);
      _focusUvVec.set(
        THREE.MathUtils.clamp(_focusProjVec.x * 0.5 + 0.5, 0.25, 0.72),
        THREE.MathUtils.clamp(_focusProjVec.y * 0.5 + 0.5, 0.28, 0.72)
      );
      focusCenterUv = _focusUvVec;
    }
    engine.updateOptics(focusDist, dt, elapsed, focusBlurTarget, focusCenterUv);
    ambientAudio.setGustStrength(windowsAndSky?.getGustStrength?.() ?? 0.15);

    engine.render();

    if (activeQRSimId && !cameraController.isAnimating && deskSakuraTrees.isFlat()) {
      deskSakuraTrees.showOverlay(engine.camera);
      qrFrozen = true;
    }
  }

  requestAnimationFrame(tick);

  // 6. Raycast Direct 3D Lab Register Pages (9 experiments), Wall Clock, & Desk Stations
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const registerMeshes = teacherRegister ? teacherRegister.getInteractiveMeshes() : [];
  const quizDesk = buildQuizDesk(engine.scene);
  const interactTargets = [
    ...registerMeshes,
    ...(clockHitMesh ? [clockHitMesh] : []),
    ...(contributorsBoardMesh ? [contributorsBoardMesh] : []),
    ...(quizDesk?.hitMesh ? [quizDesk.hitMesh] : []),
    ...deskSakuraTrees.hitMeshes,
    ...labStations.interactables.map((entry) => entry.hitMesh),
  ];

  // Prioritize a desk's sakura QR tree over its own enclosing apparatus hitbox
  const pickPrimaryHit = (hits) => {
    if (!hits.length) return null;
    const top = hits[0];
    if (top.object.userData?.interaction === 'qr-tree') return top;
    const qrHit = hits.find(
      (h) =>
        h.object.userData?.interaction === 'qr-tree' &&
        (h.object.userData.simId === top.object.userData?.simId || h.distance <= top.distance + 0.42)
    );
    return qrHit || top;
  };

  let pointerDownPos = { x: 0, y: 0 };
  let pointerDownAt = 0;
  canvas.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    pointerDownAt = performance.now();
  });

  canvas.addEventListener('pointerup', (e) => {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    const tapMs = performance.now() - pointerDownAt;
    // Strict mistap filter (tight drag radius + crisp short tap duration on touch screens)
    if (Math.hypot(dx, dy) > 6) return;
    if (e.pointerType === 'touch' && tapMs > 320) return;

    pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, engine.camera);
    const hits = raycaster.intersectObjects(interactTargets, false);

    // If currently inspecting a QR code overhead, tapping anywhere on the 3D scene smoothly returns to the table
    if (activeQRSimId) {
      closeQRView();
      return;
    }

    if (!hits.length) return;

    const firstHit = pickPrimaryHit(hits);
    const hitObj = firstHit.object;

    // 0. Click a desk's miniature Voxel Sakura Tree -> swing overhead & flatten into scannable QR!
    if (hitObj.userData?.interaction === 'qr-tree' && hitObj.userData?.simId) {
      openQRView(hitObj.userData.simId);
      return;
    }

    // 1. Click any experiment row on the open 3D Register -> calm flight to its table on the unified rail
    if (hitObj.userData?.interaction === 'register-page' && teacherRegister) {
      const clickedSim = teacherRegister.getSimFromHit(firstHit);
      if (clickedSim) {
        flyToExperimentById(clickedSim.id);
      }
      return;
    }

    // 2. Click wall clock -> toggle Afternoon <-> Morning
    if (hitObj.userData?.interaction === 'toggle-lighting') {
      toggleLighting();
      return;
    }

    // 2b. Click right Contributors Notice Board -> smoothly move camera to frame all posters
    if (hitObj.userData?.interaction === 'contributors-board') {
      setMenuOpen(false);
      setCreditsOpen(false);
      cameraController.flyToNoticeBoard(1.25);
      return;
    }

    // 2c. Click 3D Viva & Quiz Desk -> fly to it, or open Quiz modal if already focused
    if (hitObj.userData?.interaction === 'quiz-desk') {
      const isAlreadyAtQuiz =
        displayedStationId === 'quiz-desk' &&
        !cameraController.isAnimating &&
        !cameraController.isViewingNoticeBoard;
      if (isAlreadyAtQuiz) {
        simverseQuiz?.openPicker();
      } else {
        const quizStopIdx = CINEMA_STOPS.findIndex((s) => s.id === 'quiz');
        if (quizStopIdx >= 0) {
          cameraController.goToStopIndex?.(quizStopIdx, 1.2);
        } else {
          simverseQuiz?.openPicker();
        }
      }
      return;
    }

    // 3. Click any physical 3D apparatus:
    //    - If not focused on it yet -> fly smoothly to that table
    //    - If already settled on that live table (>= 450ms on touch) -> launch simulation smoothly!
    const simId = hitObj.userData?.simId;
    if (simId) {
      const clickedSim = SIMS.find((s) => s.id === simId);
      const isAlreadyFocused =
        displayedStationId === simId &&
        !cameraController.isAnimating &&
        !cameraController.isViewingNoticeBoard;
      const settledLongEnough = e.pointerType !== 'touch' || (performance.now() - stationSettledAt >= 450);

      if (isAlreadyFocused && clickedSim?.url && settledLongEnough) {
        openSimEmbed(clickedSim);
      } else if (!isAlreadyFocused) {
        flyToExperimentById(simId);
      }
    }
  });

  let lastHoverRaycastTs = 0;
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return; // never raycast during touch scroll swipes
      const now = performance.now();
      if (now - lastHoverRaycastTs < 60) return;
      lastHoverRaycastTs = now;
      pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, engine.camera);
      const hits = raycaster.intersectObjects(interactTargets, false);

      if (hits.length && hits[0].object.userData?.interaction === 'register-page' && teacherRegister) {
        const hoveredSim = teacherRegister.getSimFromHit(hits[0]);
        if (hoveredSim) {
          registerSelectedIndex = SIMS.findIndex((s) => s.id === hoveredSim.id);
          teacherRegister.setHoveredSim(hoveredSim.id);
        } else if (registerSelectedIndex < 0) {
          teacherRegister.setHoveredSim(null);
        }
        canvas.style.cursor = hoveredSim ? 'pointer' : 'default';
        canvas.title = hoveredSim ? `${hoveredSim.tableLabel}: ${hoveredSim.title}` : '';
        return;
      }

      teacherRegister?.setHoveredSim(null);

      if (activeQRSimId) {
        deskSakuraTrees.setHoveredTree(null);
        canvas.style.cursor = 'zoom-out';
        canvas.title = 'Click anywhere or press Esc to return to table';
        return;
      }

      const hoverHit = pickPrimaryHit(hits);
      if (hoverHit && hoverHit.object.userData?.interaction === 'qr-tree') {
        const qrSimId = hoverHit.object.userData.simId;
        const qrSim = SIMS.find((s) => s.id === qrSimId);
        deskSakuraTrees.setHoveredTree(qrSimId);
        canvas.style.cursor = 'pointer';
        canvas.title = qrSim ? `Click sakura tree: Share QR for ${qrSim.tableLabel} (${qrSim.title})` : 'Click sakura tree: Share QR';
        return;
      }
      deskSakuraTrees.setHoveredTree(null);

      if (hits.length && hits[0].object.userData?.interaction === 'toggle-lighting') {
        canvas.style.cursor = 'pointer';
        canvas.title = currentLightingId === 'golden' ? 'Click clock: Switch to Clear Morning' : 'Click clock: Switch to Golden Afternoon';
        return;
      }

      if (hits.length && hits[0].object.userData?.interaction === 'contributors-board') {
        canvas.style.cursor = 'pointer';
        canvas.title = 'Click notice board: View Contributors';
        return;
      }

      if (hits.length && hits[0].object.userData?.interaction === 'quiz-desk') {
        canvas.style.cursor = 'pointer';
        canvas.title = 'Click Viva & Quiz Desk: Start Mechanics Quiz';
        return;
      }

      const hoveredId = hits.length ? hits[0].object.userData?.simId : null;
      canvas.style.cursor = hoveredId ? 'pointer' : 'default';
      if (hoveredId) {
        const hoveredSim = SIMS.find((s) => s.id === hoveredId);
        if (hoveredSim) {
          canvas.title =
            displayedStationId === hoveredId && hoveredSim.url
              ? `Click apparatus to open ${hoveredSim.title} (or press Enter / O)`
              : `${hoveredSim.tableLabel}: ${hoveredSim.title}`;
        } else {
          canvas.title = '';
        }
      } else {
        canvas.title = '';
      }
    },
    { passive: true }
  );

  // 7. Pre-load fonts, compile ALL shaders & upload ALL textures behind the preloader (zero mid-scroll lag!)
  preloader.setProgress(91);
  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => window.setTimeout(r, 1800)),
    ]);
  }
  preloader.setProgress(95);
  engine.prewarmScene(
    teacherRegister
      ? [
          teacherRegister.leftPageMesh,
          teacherRegister.rightPageMesh,
          teacherRegister.leftHighlight,
          teacherRegister.rightHighlight,
        ]
      : [],
    chalkboardWriter
      ? [chalkboardWriter.artTexture, chalkboardWriter.revealTexture]
      : [],
    () => {
      if (chalkboardWriter) chalkboardWriter.uniforms.uChalkProgress.value = 0.5;
    },
    () => {
      if (chalkboardWriter) chalkboardWriter.uniforms.uChalkProgress.value = 0.0;
    }
  );

  // Reveal Expanded 3D Hero Stage -> Trigger Super-Smooth Top-to-Eye-Level Camera Descent
  const revealOpeningCaption = () => {
    if (captionRevealed) return;
    captionRevealed = true;
    preloader.playHeroCaptionReveal(caption1);
  };

  // Mount voice-enabled SimVerse AI assistant (hidden during preloader, revealed once classroom opens)
  const simverseAI = initSimVerseAI({
    getContext: () => {
      const stop = cameraController.getCurrentStop?.();
      const sim =
        (displayedStationId && SIMS.find((s) => s.id === displayedStationId)) ||
        (stop && SIMS.find((s) => s.id === stop.id)) ||
        null;
      const stopLabels = {
        hero: 'Classroom Overview',
        aisle: 'Center Aisle',
        board: 'Front Chalkboard',
        register: '3D Lab Register',
        finale: 'Classroom Finale',
      };
      return {
        currentStopId: stop?.id || 'hero',
        currentStopLabel: sim ? `${sim.tableLabel} · ${sim.title}` : (stopLabels[stop?.id] || 'SimVerse Classroom'),
        activeSim: sim ? { id: sim.id, tableLabel: sim.tableLabel, title: sim.title, formula: sim.formula, status: sim.status } : null,
        isSimOpen: Boolean(isSimEmbedOpen),
        lightingMode: currentLightingId,
      };
    },
    requestLiveReadings: () =>
      new Promise((resolve) => {
        if (!isSimEmbedOpen || !activeEmbedIframe?.contentWindow) return resolve(null);
        const scraped = scrapeSimReadings(activeEmbedIframe);
        if (scraped) return resolve(scraped);
        const timer = window.setTimeout(() => {
          window.removeEventListener('message', onMsg);
          resolve(null);
        }, 160);
        const onMsg = (e) => {
          if (e.data && e.data.type === 'simverse:state') {
            window.clearTimeout(timer);
            window.removeEventListener('message', onMsg);
            resolve(e.data.data || null);
          }
        };
        window.addEventListener('message', onMsg);
        try {
          activeEmbedIframe.contentWindow.postMessage({ type: 'simverse:get-state' }, '*');
        } catch {
          window.clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          resolve(null);
        }
      }),
    onNavigate: (targetId) => {
      if (isSimEmbedOpen) closeSimEmbed();
      if (targetId === 'contributors') {
        cameraController.flyToNoticeBoard?.(1.25);
        return;
      }
      if (targetId === 'register') {
        cameraController.flyToRailStop?.(REGISTER_HOLD_CENTER_T, 1.35);
        return;
      }
      const stopIdx = CINEMA_STOPS.findIndex((s) => s.id === targetId);
      if (stopIdx >= 0) {
        cameraController.goToStopIndex?.(stopIdx, 1.25);
      }
    },
    onLaunchSim: (simId) => {
      const sim = SIMS.find((s) => s.id === simId);
      if (!sim || !sim.url) return;
      const flyAndOpen = () => {
        const stopIdx = CINEMA_STOPS.findIndex((s) => s.id === simId);
        if (stopIdx >= 0 && cameraController.getCurrentStop?.()?.id !== simId) {
          cameraController.goToStopIndex?.(stopIdx, 1.25, () => {
            window.setTimeout(() => openSimEmbed(sim), 240);
          });
        } else {
          openSimEmbed(sim);
        }
      };
      if (isSimEmbedOpen) {
        closeSimEmbed();
        window.setTimeout(flyAndOpen, 520);
      } else {
        flyAndOpen();
      }
    },
    onCloseSim: () => {
      if (isSimEmbedOpen) closeSimEmbed();
    },
    onSetLighting: (mode) => {
      if ((mode === 'morning' || mode === 'golden') && currentLightingId !== mode) {
        toggleLighting();
      }
    },
    onSetSimParam: (paramKey, value) => {
      if (!isSimEmbedOpen || !activeEmbedIframe) return { ok: false };
      return setSimParam(activeEmbedIframe, paramKey, value);
    },
    onSimAction: (actionName) => {
      if (!isSimEmbedOpen || !activeEmbedIframe) return { ok: false };
      return triggerSimAction(activeEmbedIframe, actionName);
    },
  });

  simverseQuiz = initSimVerseQuiz({
    onJumpToLab: (simId) => {
      if (simId && simId !== 'mixed') flyToExperimentById(simId);
    },
    onAskAI: (prompt) => {
      simverseAI.askQuestion(prompt);
    },
    onOpenChange: (open) => {
      isQuizOpen = open;
      document.body.classList.toggle('svq-quiz-open', open);
      cameraController.setRailLocked(open || isSimEmbedOpen);
      ambientAudio.setPaused(open || document.hidden);
    },
  });

  const deepLinkParam = new URLSearchParams(window.location.search).get('sim');
  const deepLinkSim = deepLinkParam ? SIMS.find((s) => s.id === deepLinkParam) : null;

  await preloader.finishAndReveal({
    onExpandAlmostDone: () => {
      cameraController.playIntroDescent(deepLinkSim ? 1.85 : 2.65, () => {
        revealOpeningCaption();
        if (deepLinkSim) {
          flyToExperimentById(deepLinkSim.id);
        }
      });
      window.setTimeout(() => {
        if (!deepLinkSim) revealOpeningCaption();
        simverseAI.show();
      }, 1080);
    },
  });

  // Auto mode only: step down one level if the device can't hold a smooth frame rate.
  window.setTimeout(() => {
    watchFrameRate({
      isBusy: () => document.hidden || menuOpen || isSimEmbedOpen || isQuizOpen || Boolean(activeQRSimId) || isSwitchingQuality || isSwitchingLighting,
      getQuality: () => currentQualityId,
      onSlow: changeQuality,
    });
  }, 5000);
}

bootstrap();
