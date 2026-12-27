import { SIMS } from '../config/sims.js';

/** Real HTML index for small screens: sharp on every phone and costs no GPU. */
export function createMobileIndex(onPick, rail) {
  const el = document.createElement('nav');
  el.className = 'm-index';
  el.setAttribute('aria-label', 'List of practicals');
  el.innerHTML = '<h2>SimVerse Lab Register</h2><p>Engineering Mechanics</p>';
  for (const sim of SIMS) {
    const b = document.createElement('button');
    b.type = 'button';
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
  // The rail listens for swipes on the canvas, so pass on swipes made over this panel
  const forward = (type, handler) =>
    el.addEventListener(type, (e) => {
      if (el.scrollHeight <= el.clientHeight) handler.call(rail, e);
    }, { passive: true });
  forward('touchstart', rail.onTouchStart);
  forward('touchmove', rail.onTouchMove);
  forward('touchend', rail.onTouchEnd);
  document.body.append(el);

  const small = window.matchMedia('(max-width: 768px), (max-height: 500px)');
  let shown = false;
  return (progress) => {
    const next = small.matches && progress > 0.32 && progress < 0.415;
    if (next === shown) return;
    shown = next;
    el.classList.toggle('is-open', next);
  };
}
