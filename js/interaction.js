import * as THREE from 'three';
import { SIMS } from './data/sims.js';

/**
 * SIMVERSE — Interactive Controller v2
 * - Drag-to-look completely removed (keeps cinema framing locked)
 * - Interactive #2 Wooden Pencil: pick up to scribble live graphite notes directly
 *   onto the open Lab Register pages using exact Three.js UV raycasting!
 * - Clickable handwritten Index entries -> smooth camera glide to each hero station
 * - Clickable apparatus -> close-up fly-in -> circular iris wipe -> live simulation iframe
 */

export const TUNING = {
  raycastIntervalMs: 30,
  iframeFallbackMs: 6000,
  toastDurationMs: 3200,
};

export function createInteractionController({
  canvas,
  camera,
  cameraRig,
  stationModels,
  hitMeshes,
  miniInteractables = [],
  indexBook,
  onMiniAction,
  onJumpToSim,
  onThrottleChange,
  onScrollLockChange,
}) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(-9, -9);

  const irisWipe = document.getElementById('iris-wipe');
  const simViewer = document.getElementById('sim-viewer');
  const svAccentLine = document.getElementById('sv-accent-line');
  const svTitle = document.getElementById('sv-title');
  const svGroup = document.getElementById('sv-group');
  const svExtLink = document.getElementById('sv-ext-link');
  const svBackBtn = document.getElementById('sv-back-btn');
  const svIframe = document.getElementById('sv-iframe');
  const svLoader = document.getElementById('sv-loader');
  const svFallback = document.getElementById('sv-fallback');
  const svFallbackLink = document.getElementById('sv-fallback-link');

  const submitModal = document.getElementById('submit-modal');
  const submitBackdrop = document.getElementById('submit-backdrop');
  const submitClose = document.getElementById('submit-close');
  const submitForm = document.getElementById('submit-form');
  const toastEl = document.getElementById('toast');

  const hudTop = document.getElementById('hud-top');
  const hudBottom = document.getElementById('hud-bottom');
  const stationText = document.getElementById('station-text');
  const indexCue = document.getElementById('index-cue');
  const indexCueText = document.getElementById('index-cue-text');
  const pencilToggleBtn = document.getElementById('pencil-toggle-btn');
  const pencilClearBtn = document.getElementById('pencil-clear-btn');

  const modelById = new Map();
  for (const m of stationModels) modelById.set(m.sim.id, m);

  const allClickable = [
    ...(indexBook?.pencilHitMesh ? [indexBook.pencilHitMesh] : []),
    ...miniInteractables,
    ...(indexBook?.indexHitMeshes || []),
    ...hitMeshes,
  ];

  let hoveredStationId = null;
  let hoveredIndexId = null;
  let hoveredMiniData = null;
  let activeSim = null;
  let isTransitioning = false;
  let isScribbling = false;
  let lastRaycastTs = 0;
  let fallbackTimer = null;
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, TUNING.toastDurationMs);
  }

  function syncPencilUI() {
    const active = indexBook?.isPencilActive?.() || false;
    if (pencilToggleBtn) {
      pencilToggleBtn.textContent = active ? '✕ Put pencil down' : '✎ Pick up pencil';
      pencilToggleBtn.classList.toggle('is-active', active);
    }
    if (indexCueText) {
      indexCueText.textContent = active
        ? 'Click and drag directly on the open notebook pages to scribble graphite notes.'
        : 'Click any handwritten project to visit its bench, or pick up the pencil to scribble notes.';
    }
    if (pencilClearBtn) {
      pencilClearBtn.hidden = !(indexBook?.hasScribbles?.());
    }
    canvas.style.cursor = active ? 'crosshair' : 'default';
  }

  function togglePencil(forceState) {
    if (!indexBook) return;
    const next = typeof forceState === 'boolean' ? forceState : !indexBook.isPencilActive();
    indexBook.setPencilActive(next);
    isScribbling = false;
    if (next) {
      indexBook.setHoveredEntry(null);
      hoveredIndexId = null;
    }
    syncPencilUI();
  }

  function clearHover() {
    if (hoveredStationId) {
      modelById.get(hoveredStationId)?.setHovered(false);
      hoveredStationId = null;
    }
    if (hoveredIndexId) {
      indexBook?.setHoveredEntry(null);
      hoveredIndexId = null;
    }
    hoveredMiniData = null;
    if (!indexBook?.isPencilActive?.()) {
      canvas.style.cursor = 'default';
    }
  }

  function runRaycast(now) {
    if (activeSim || isTransitioning || submitModal?.classList.contains('is-open')) {
      clearHover();
      return;
    }
    if (indexBook?.isPencilActive?.()) {
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (now - lastRaycastTs < TUNING.raycastIntervalMs) return;
    lastRaycastTs = now;

    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(allClickable, false);
    const hitData = hits.length > 0 ? hits[0].object.userData : null;

    const nextIndexId = hitData?.indexJumpSimId || null;
    const nextStationId = hitData?.simId || null;
    const onPencil = Boolean(hitData?.isPencilToggle);
    hoveredMiniData = hitData?.miniAction ? hitData : null;

    if (nextIndexId !== hoveredIndexId) {
      hoveredIndexId = nextIndexId;
      indexBook?.setHoveredEntry(hoveredIndexId);
    }

    if (nextStationId !== hoveredStationId) {
      if (hoveredStationId) modelById.get(hoveredStationId)?.setHovered(false);
      hoveredStationId = nextStationId;
      if (hoveredStationId) modelById.get(hoveredStationId)?.setHovered(true);
    }

    canvas.style.cursor = hoveredIndexId || hoveredStationId || onPencil || hoveredMiniData ? 'pointer' : 'default';
  }

  function openSubmitModal() {
    if (!submitModal) return;
    togglePencil(false);
    clearHover();
    onScrollLockChange?.(true);
    submitModal.classList.add('is-open');
    submitModal.setAttribute('aria-hidden', 'false');
  }

  function closeSubmitModal() {
    if (!submitModal) return;
    submitModal.classList.remove('is-open');
    submitModal.setAttribute('aria-hidden', 'true');
    onScrollLockChange?.(false);
  }

  function openStation(simId, { fromHash = false } = {}) {
    const sim = SIMS.find((s) => s.id === simId);
    if (!sim || isTransitioning) return;

    togglePencil(false);

    if (sim.status === 'open' || !sim.url) {
      openSubmitModal();
      return;
    }

    if (activeSim?.id === sim.id) return;
    isTransitioning = true;
    activeSim = sim;
    clearHover();

    onScrollLockChange?.(true);
    hudTop?.classList.add('is-hidden');
    hudBottom?.classList.add('is-hidden');
    stationText?.classList.remove('is-visible');
    indexCue?.classList.remove('is-visible');

    if (!fromHash && window.location.hash !== `#${sim.id}`) {
      try {
        history.pushState({ simId: sim.id }, '', `#${sim.id}`);
      } catch {
        // ignore in sandboxed preview frames
      }
    }

    if (svAccentLine) svAccentLine.style.background = sim.accent;
    if (svTitle) svTitle.textContent = sim.title;
    if (svGroup) svGroup.textContent = sim.group;
    if (svExtLink) svExtLink.href = sim.url;
    if (svFallbackLink) svFallbackLink.href = sim.url;
    if (svFallback) svFallback.hidden = true;
    if (svLoader) svLoader.style.display = 'flex';

    cameraRig.flyToPose(sim.cameraPose?.close || sim.cameraPose, () => {
      irisWipe?.classList.add('is-expanding');
      setTimeout(() => {
        if (!activeSim) return;
        simViewer?.classList.add('is-open');
        simViewer?.setAttribute('aria-hidden', 'false');
        onThrottleChange?.(true);

        if (svIframe) {
          svIframe.src = sim.url;
          clearTimeout(fallbackTimer);
          fallbackTimer = setTimeout(() => {
            if (svLoader) svLoader.style.display = 'none';
            if (svFallback) svFallback.hidden = false;
          }, TUNING.iframeFallbackMs);
        }
        isTransitioning = false;
      }, 360);
    });
  }

  function closeStation({ fromPopState = false } = {}) {
    if (!activeSim || isTransitioning) return;
    isTransitioning = true;
    clearTimeout(fallbackTimer);

    simViewer?.classList.remove('is-open');
    simViewer?.setAttribute('aria-hidden', 'true');
    if (svIframe) svIframe.src = 'about:blank';

    onThrottleChange?.(false);

    setTimeout(() => {
      irisWipe?.classList.remove('is-expanding');
      cameraRig.flyBack(() => {
        activeSim = null;
        isTransitioning = false;
        hudTop?.classList.remove('is-hidden');
        hudBottom?.classList.remove('is-hidden');
        onScrollLockChange?.(false);
        if (!fromPopState && window.location.hash) {
          try {
            history.replaceState(null, '', window.location.pathname + window.location.search);
          } catch {
            // ignore in sandboxed preview frames
          }
        }
      });
    }, 220);
  }

  // Event Handlers (stored so dispose() cleans them up cleanly during Ultra full-restart!)
  const onIframeLoad = () => {
    if (!activeSim) return;
    clearTimeout(fallbackTimer);
    if (svLoader) svLoader.style.display = 'none';
  };
  const onBackClick = () => closeStation();
  const onSubmitForm = (e) => {
    e.preventDefault();
    submitForm.reset();
    closeSubmitModal();
    showToast('Sent for review — your bench slot request has been logged.');
  };
  const onPencilBtnClick = () => togglePencil();
  const onPencilClearClick = () => {
    indexBook?.clearScribbles();
    syncPencilUI();
  };

  const onPointerMove = (e) => {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    cameraRig.setPointer(ndc.x, ndc.y);

    // Real-time 3D pencil tracking & graphite scribbling on the open Index File!
    if (indexBook?.isPencilActive?.() && !activeSim && !isTransitioning) {
      raycaster.setFromCamera(ndc, camera);
      const pageHits = raycaster.intersectObject(indexBook.pageSurfaceMesh, false);
      if (pageHits.length > 0) {
        const hit = pageHits[0];
        indexBook.movePencilToWorld(hit.point, isScribbling);
        if (isScribbling && hit.uv) {
          indexBook.drawScribbleUV(hit.uv.x, hit.uv.y, false);
          if (pencilClearBtn) pencilClearBtn.hidden = false;
        }
      }
    }
  };

  const onCanvasPointerDown = (e) => {
    if (e.button !== 0 || activeSim || isTransitioning) return;
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    if (indexBook?.isPencilActive?.()) {
      // Clicking the resting pencil slot or outside puts it down; clicking the page starts scribbling
      const pageHits = raycaster.intersectObject(indexBook.pageSurfaceMesh, false);
      if (pageHits.length > 0 && pageHits[0].uv) {
        isScribbling = true;
        indexBook.movePencilToWorld(pageHits[0].point, true);
        indexBook.drawScribbleUV(pageHits[0].uv.x, pageHits[0].uv.y, true);
        if (pencilClearBtn) pencilClearBtn.hidden = false;
      }
      return;
    }

    const hits = raycaster.intersectObjects(allClickable, false);
    if (hits.length === 0) return;
    const data = hits[0].object.userData;

    if (data.isPencilToggle) {
      togglePencil(true);
    } else if (data.miniAction) {
      onMiniAction?.(data);
    } else if (data.indexJumpSimId) {
      const targetSim = SIMS.find((s) => s.id === data.indexJumpSimId);
      if (targetSim) onJumpToSim?.(targetSim);
    } else if (data.simId) {
      openStation(data.simId);
    }
  };

  const onWindowPointerUp = () => {
    if (isScribbling) {
      isScribbling = false;
      indexBook?.endScribbleStroke();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (indexBook?.isPencilActive?.()) togglePencil(false);
      else if (submitModal?.classList.contains('is-open')) closeSubmitModal();
      else if (activeSim) closeStation();
    }
  };

  const onPopState = () => {
    const hashId = window.location.hash.replace('#', '');
    if (!hashId && activeSim) closeStation({ fromPopState: true });
    else if (hashId && !activeSim) openStation(hashId, { fromHash: true });
  };

  svIframe?.addEventListener('load', onIframeLoad);
  svBackBtn?.addEventListener('click', onBackClick);
  submitBackdrop?.addEventListener('click', closeSubmitModal);
  submitClose?.addEventListener('click', closeSubmitModal);
  submitForm?.addEventListener('submit', onSubmitForm);
  pencilToggleBtn?.addEventListener('click', onPencilBtnClick);
  pencilClearBtn?.addEventListener('click', onPencilClearClick);
  window.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('popstate', onPopState);

  function checkInitialHash() {
    const hashId = window.location.hash.replace('#', '');
    if (hashId && SIMS.some((s) => s.id === hashId && s.status === 'live')) {
      setTimeout(() => openStation(hashId, { fromHash: true }), 420);
    }
  }

  function dispose() {
    clearTimeout(fallbackTimer);
    clearTimeout(toastTimer);
    svIframe?.removeEventListener('load', onIframeLoad);
    svBackBtn?.removeEventListener('click', onBackClick);
    submitBackdrop?.removeEventListener('click', closeSubmitModal);
    submitClose?.removeEventListener('click', closeSubmitModal);
    submitForm?.removeEventListener('submit', onSubmitForm);
    pencilToggleBtn?.removeEventListener('click', onPencilBtnClick);
    pencilClearBtn?.removeEventListener('click', onPencilClearClick);
    window.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('popstate', onPopState);
  }

  syncPencilUI();

  return {
    update: runRaycast,
    openStation,
    closeStation,
    togglePencil,
    checkInitialHash,
    showToast,
    dispose,
    isActive: () => Boolean(activeSim || submitModal?.classList.contains('is-open')),
  };
}
