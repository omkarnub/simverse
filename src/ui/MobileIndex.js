import { SIMS } from '../config/sims.js';

/** Real HTML index for small screens: sharp on every phone and costs no GPU. */
export function createMobileIndex(onPick, rail) {
  const el = document.createElement('nav');
  el.className = 'm-index';
  el.setAttribute('aria-label', 'List of practicals');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<header class="m-index-head"><h2>SimVerse Lab Register</h2><p>Engineering Mechanics</p></header>';
  for (const sim of SIMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'm-index-row';
    const num = document.createElement('b');
    num.textContent = sim.index;
    const name = document.createElement('span');
    name.textContent = sim.title;
    const meta = document.createElement('small');
    meta.textContent = sim.status === 'live' ? `${sim.co} · Live` : sim.co;
    b.append(num, name, meta);
    b.addEventListener('click', () => onPick(sim.id));
    el.append(b);
  }

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'm-index-continue';
  nextBtn.textContent = 'Continue ↓';
  nextBtn.addEventListener('click', () => {
    if (SIMS[0]) onPick(SIMS[0].id);
  });
  el.append(nextBtn);

  // Pass swipes over this panel to the rail when non-scrollable or swiping past scroll bounds
  let lastY = null;
  el.addEventListener(
    'touchstart',
    (e) => {
      lastY = e.touches.length === 1 ? e.touches[0].clientY : null;
      rail.onTouchStart(e);
    },
    { passive: true }
  );
  el.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length !== 1) {
        lastY = null;
        rail.onTouchMove(e);
        return;
      }
      const currY = e.touches[0].clientY;
      const dy = lastY === null ? 0 : lastY - currY;
      lastY = currY;
      const nonScrollable = el.scrollHeight <= el.clientHeight + 1;
      const atTop = el.scrollTop <= 0 && dy < 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && dy > 0;
      if (nonScrollable || atTop || atBottom) {
        rail.onTouchMove(e);
      } else {
        rail._lastTouchY = currY;
      }
    },
    { passive: true }
  );
  el.addEventListener(
    'touchend',
    (e) => {
      lastY = null;
      rail.onTouchEnd(e);
    },
    { passive: true }
  );
  el.addEventListener(
    'touchcancel',
    (e) => {
      lastY = null;
      rail.onTouchCancel?.(e);
    },
    { passive: true }
  );
  document.body.append(el);

  const small = window.matchMedia('(max-width: 768px), (max-height: 500px)');
  let shown = false;
  return (progress) => {
    const next = small.matches && progress > 0.32 && progress < 0.415;
    if (next === shown) return;
    shown = next;
    el.classList.toggle('is-open', next);
    el.setAttribute('aria-hidden', String(!next));
  };
}
