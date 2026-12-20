import { CAMERA_VIEWS } from '../config/room.js';
import { QUALITY_PRESETS } from '../config/quality.js';
import { SIMS } from '../config/sims.js';

/**
 * Minimal, calm UI controller:
 * - Quality Mode switcher (Lite | Standard | High)
 * - Lighting switcher (Morning | Golden Hour)
 * - Camera view switcher (Entrance | Teacher Desk | Lab Counter | Chalkboard | Explore)
 * - All Labs Drawer + Individual Lab Preview Card (redirect-first)
 * - Lightweight FPS indicator so performance modes are easy to verify
 */
export function createHud({
  initialQuality,
  initialLighting,
  onQualityChange,
  onLightingToggle,
  onSoundToggle,
  onViewSelect,
}) {
  const qualityBtns = Array.from(document.querySelectorAll('[data-quality]'));
  const lightingBtn = document.getElementById('lighting-btn');
  const soundBtn = document.getElementById('sound-btn');
  const labsToggleBtn = document.getElementById('labs-toggle-btn');
  const viewBar = document.getElementById('view-bar');
  const fpsEl = document.getElementById('fps-readout');

  const labsDrawer = document.getElementById('labs-drawer');
  const labsDrawerClose = document.getElementById('labs-drawer-close');
  const labsList = document.getElementById('labs-list');

  const simCard = document.getElementById('sim-card');
  const simCardClose = document.getElementById('sim-card-close');
  const simCardUnit = document.getElementById('sim-card-unit');
  const simCardTitle = document.getElementById('sim-card-title');
  const simCardFormula = document.getElementById('sim-card-formula');
  const simCardAim = document.getElementById('sim-card-aim');
  const simCardLaunch = document.getElementById('sim-card-launch');

  const loaderOverlay = document.getElementById('loader-overlay');
  const loaderBar = document.getElementById('loader-bar');
  const loaderStatus = document.getElementById('loader-status');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
  }

  function setQualityActive(mode) {
    qualityBtns.forEach((btn) => {
      const isMatch = btn.dataset.quality === mode;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.quality;
      setQualityActive(mode);
      onQualityChange(mode);
      showToast(`Graphics: ${QUALITY_PRESETS[mode].label}`);
    });
  });

  function setLightingLabel(label) {
    if (lightingBtn) lightingBtn.textContent = label;
  }

  soundBtn?.addEventListener('click', () => {
    const enabled = onSoundToggle?.();
    if (soundBtn) {
      soundBtn.textContent = enabled ? 'Sound: On' : 'Sound: Off';
      soundBtn.setAttribute('aria-pressed', String(!!enabled));
    }
    showToast(enabled ? 'Ambient classroom sound on' : 'Ambient sound muted');
  });

  lightingBtn?.addEventListener('click', () => {
    const nextLabel = onLightingToggle();
    if (nextLabel) {
      setLightingLabel(nextLabel);
      showToast(`Lighting: ${nextLabel}`);
    }
  });

  // Build bottom camera view pills
  const viewBtns = new Map();
  Object.values(CAMERA_VIEWS).forEach((view) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-pill';
    btn.textContent = view.label;
    btn.addEventListener('click', () => {
      setActiveView(view.id);
      onViewSelect(view.id);
    });
    viewBar?.appendChild(btn);
    viewBtns.set(view.id, btn);
  });

  function setActiveView(viewId) {
    viewBtns.forEach((btn, id) => {
      btn.classList.toggle('is-active', id === viewId);
    });
  }

  // Populate All Labs Drawer (scales cleanly to 20+ sims)
  if (labsList) {
    SIMS.forEach((sim) => {
      const item = document.createElement('article');
      item.className = 'lab-item';
      item.innerHTML = `
        <div class="lab-item__meta">
          <span>${sim.index}</span>
          <span>${sim.unit}</span>
        </div>
        <h3 class="lab-item__title">${sim.title}</h3>
        <div class="lab-item__formula">${sim.formula}</div>
        <p class="lab-item__aim">${sim.aim}</p>
        <div class="lab-item__actions">
          ${
            sim.url
              ? `<a class="btn-primary" href="${sim.url}" target="_blank" rel="noopener noreferrer">Launch Lab ↗</a>`
              : `<span class="lab-item__soon">Coming Soon</span>`
          }
        </div>
      `;
      labsList.appendChild(item);
    });
  }

  function toggleDrawer(force) {
    const open = typeof force === 'boolean' ? force : !labsDrawer?.classList.contains('is-open');
    labsDrawer?.classList.toggle('is-open', open);
    labsDrawer?.setAttribute('aria-hidden', String(!open));
  }

  labsToggleBtn?.addEventListener('click', () => toggleDrawer());
  labsDrawerClose?.addEventListener('click', () => toggleDrawer(false));

  function openSimCard(simId) {
    const sim = SIMS.find((s) => s.id === simId);
    if (!sim || !simCard) return;
    if (simCardUnit) simCardUnit.textContent = `${sim.index} · ${sim.unit}`;
    if (simCardTitle) simCardTitle.textContent = sim.title;
    if (simCardFormula) simCardFormula.textContent = sim.formula;
    if (simCardAim) simCardAim.textContent = sim.aim;
    if (simCardLaunch) {
      if (sim.url) {
        simCardLaunch.href = sim.url;
        simCardLaunch.hidden = false;
      } else {
        simCardLaunch.hidden = true;
      }
    }
    simCard.classList.add('is-open');
    simCard.setAttribute('aria-hidden', 'false');
  }

  function closeSimCard() {
    simCard?.classList.remove('is-open');
    simCard?.setAttribute('aria-hidden', 'true');
  }

  simCardClose?.addEventListener('click', closeSimCard);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      toggleDrawer(false);
      closeSimCard();
    }
  });

  setQualityActive(initialQuality);
  setLightingLabel(initialLighting);
  setActiveView('entrance');

  return {
    setLightingLabel,
    setActiveView,
    openSimCard,
    closeSimCard,
    showToast,
    setLoadProgress(pct, label) {
      if (loaderBar) loaderBar.style.width = `${pct}%`;
      if (loaderStatus && label) loaderStatus.textContent = label;
    },
    hideLoader() {
      loaderOverlay?.classList.add('is-hidden');
    },
    setFps(fps) {
      if (fpsEl) fpsEl.textContent = fps > 0 ? `${fps} FPS` : '— FPS';
    },
  };
}
