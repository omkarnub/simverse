/**
 * SimBridge — Same-Origin Live Readings Scraper & Simulator Control Bridge.
 *
 * Reads live slider/input values, calculated numeric readouts, and available
 * action buttons directly from any open same-origin simulator iframe
 * (`public/sims/*.html`), and allows SimVerse AI to adjust controls and
 * trigger actions (Run, Drop, Reset, Pause, Record) without modifying sim HTML.
 */

const IGNORE_CONTROL_RE =
  /\b(theme|dark|light|sound|audio|sfx|noise|hud|axes|axis|wire|wireframe|vfx|trail|vector|label|drag3d|apex|slowmo|slow|camera|view|grid)\b/i;

const PARAM_ALIASES = {
  theta: ['theta', 'angle', 'incline', 'inclination', 'slope', 'tilt', 'plane angle', 'slider-theta', 'angin'],
  angle: ['angle', 'theta', 'incline', 'inclination', 'slope', 'tilt', 'angin'],
  incline: ['incline', 'inclination', 'angle', 'theta', 'slope', 'tilt'],
  ma: ['in-ma', 'ma', 'm_a', 'mass a', 'ball a', 'ball a mass', 'mass of a', 'mass 1', 'm1'],
  mb: ['in-mb', 'mb', 'm_b', 'mass b', 'ball b', 'ball b mass', 'mass of b', 'mass 2', 'm2'],
  e: ['in-e', 'restitution', 'coeff', 'coefficient', 'elasticity', 'e'],
  restitution: ['in-e', 'restitution', 'e', 'coeff', 'coefficient', 'elasticity'],
  h: ['in-h', 'h', 'h0', 'release height', 'drop height', 'ramp height', 'height'],
  height: ['in-h', 'height', 'drop height', 'release height', 'h', 'h0'],
  y: ['in-y', 'table height', 'y', 'bench height', 'fall height'],
  r: ['slider-r', 'crank', 'crank radius', 'radius', 'r'],
  l: ['slider-l', 'rod', 'connecting rod', 'span', 'length', 'lenin', 'l'],
  w: ['slider-w', 'omega', 'angular velocity', 'angular speed', 'speed', 'rpm', 'w'],
  omega: ['slider-w', 'omega', 'angular velocity', 'angular speed', 'w'],
  material: ['material', 'materialselect', 'preseta', 'sel-mata', 'surface'],
  materiala: ['sel-mata', 'preseta', 'material a', 'ball a material', 'primary material'],
  materialb: ['sel-matb', 'presetb', 'material b', 'ball b material', 'secondary material'],
  load: ['load', 'weight', 'force', 'mass', 'w', 'p', 'q'],
  weight: ['weight', 'load', 'force', 'mass', 'w'],
  friction: ['friction', 'mu', 'material', 'materialselect'],
};

const ACTION_ALIASES = {
  run: ['drop', 'release', 'launch', 'fire', 'run', 'play', 'start', 'simulate', 'balance now', 'go'],
  drop: ['drop', 'release', 'launch', 'fire', 'run', 'play', 'start'],
  release: ['release', 'drop', 'launch', 'fire', 'run', 'play'],
  start: ['start simulation', 'simulate', 'start', 'run', 'drop', 'release', 'play'],
  play: ['play', 'run', 'resume', 'start', 'drop', 'release'],
  pause: ['pause', 'stop', 'freeze', 'hold'],
  stop: ['stop', 'pause', 'freeze'],
  reset: ['reset', 'restart', 'clear', 'default'],
  clear: ['clear', 'reset'],
  record: ['record', 'record reading', 'log', 'capture', 'add reading', 'take reading', 'save reading'],
  balance: ['auto balance', 'balance now', 'balance'],
  calculations: ['calculations', 'calc', 'observation'],
  simulation: ['simulation', 'simulate', 'start simulation'],
  theory: ['theory', 'read theory', 'home'],
};

function normText(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/^(in|slider|sel|opt|btn|tab|p)[_-]/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isVisible(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const win = el.ownerDocument?.defaultView;
  if (!win) return true;
  try {
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  } catch {
    return true;
  }
}

function findLabelForControl(doc, el) {
  // 1. Explicit <label for="...">
  if (el.id) {
    try {
      const explicit = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit) {
        const t = normText(explicit.textContent);
        if (t) return t.slice(0, 60);
      }
    } catch {
      // ignore
    }
  }

  // 2. aria-label / title / placeholder
  const aria = normText(el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder'));
  if (aria) return aria.slice(0, 60);

  // 3. Ancestor <label>
  const parentLabel = el.closest('label');
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true);
    clone.querySelectorAll('input, select, button, output').forEach((n) => n.remove());
    const t = normText(clone.textContent);
    if (t) return t.slice(0, 60);
  }

  // 4. Nearby sibling or parent container header/label span
  const row =
    el.closest('.slider-row, .ctrl-row, .control-row, .control-group, .param-row, .field, .lab-ctrl, .icr-ctrl, .slider-group, .input-group') ||
    el.parentElement;
  if (row) {
    const candidate = row.querySelector('label, .label, .ctrl-label, .slider-label, .param-label, .name, span, strong, p');
    if (candidate && candidate !== el && !candidate.contains(el)) {
      const t = normText(candidate.textContent);
      if (t && t.length <= 64) return t;
    }
  }

  // 5. Fallback to cleaned id/name
  return normText(el.id || el.name || el.type).slice(0, 40);
}

function findNearbyValueText(el) {
  const row =
    el.closest('.slider-row, .ctrl-row, .control-row, .control-group, .param-row, .field, .lab-ctrl, .icr-ctrl, .slider-group') ||
    el.parentElement;
  if (!row) return '';
  const valEl = row.querySelector('output, .val, .value, .slider-val, .ctrl-val, .readout, [id*="val"], [id*="out"]');
  if (valEl && valEl !== el) {
    const t = normText(valEl.textContent);
    if (t && t.length <= 28) return t;
  }
  return '';
}

function getAllControls(doc) {
  const nodes = Array.from(doc.querySelectorAll('input, select'));
  const results = [];
  for (const el of nodes) {
    const tag = el.tagName.toLowerCase();
    const type = tag === 'select' ? 'select' : (el.type || 'text').toLowerCase();
    if (!['range', 'number', 'select', 'checkbox'].includes(type)) continue;
    if (el.disabled) continue;

    const id = el.id || '';
    const label = findLabelForControl(doc, el);
    const combined = `${id} ${el.className || ''} ${label}`;
    // Skip theme switches and pure visual-overlay toggles
    if (type === 'checkbox' && IGNORE_CONTROL_RE.test(combined)) continue;
    if (el.classList?.contains('theme-switch') || /theme/i.test(id)) continue;

    const entry = {
      el,
      id,
      label: label || id || type,
      type,
      visible: isVisible(el) || el.classList?.contains('native-select-hidden'),
    };

    if (type === 'select') {
      const selectedOpt = el.options?.[el.selectedIndex];
      entry.value = selectedOpt ? normText(selectedOpt.textContent || selectedOpt.value) : el.value;
      entry.options = Array.from(el.options || [])
        .map((o) => normText(o.textContent || o.value))
        .filter(Boolean)
        .slice(0, 12);
    } else if (type === 'checkbox') {
      entry.value = Boolean(el.checked);
    } else {
      entry.value = el.value;
      const formatted = findNearbyValueText(el);
      if (formatted && formatted !== el.value) entry.display = formatted;
      if (el.min !== '') entry.min = el.min;
      if (el.max !== '') entry.max = el.max;
      if (el.step !== '') entry.step = el.step;
    }

    results.push(entry);
  }
  return results;
}

function scrapeReadouts(doc) {
  const readouts = {};
  const addReadout = (k, v) => {
    const key = normText(k).replace(/[:=]+$/, '').trim();
    const val = normText(v);
    if (!key || !val) return;
    if (key.length > 48 || val.length > 48) return;
    if (key === val) return;
    if (!/[0-9]/.test(val)) return; // focus on numeric measurements/results
    if (Object.keys(readouts).length >= 26) return;
    if (!(key in readouts)) readouts[key] = val;
  };

  // 1. Common readout / stat / metric / KPI cards
  const cardSelectors = [
    '.readout',
    '.metric',
    '.stat',
    '.kpi',
    '.telemetry-item',
    '.hud-row',
    '.result-row',
    '.calc-row',
    '.data-row',
    '.reading-item',
    '.info-row',
    '[data-readout]',
  ];
  doc.querySelectorAll(cardSelectors.join(',')).forEach((card) => {
    if (!isVisible(card)) return;
    const children = Array.from(card.children).filter((c) => !['INPUT', 'SELECT', 'BUTTON'].includes(c.tagName));
    if (children.length >= 2) {
      addReadout(children[0].textContent, children[children.length - 1].textContent);
    } else {
      const txt = normText(card.textContent);
      const m = txt.match(/^([^:=]{2,40})[:=]\s*(.+)$/);
      if (m) addReadout(m[1], m[2]);
    }
  });

  // 2. Named value elements by id/class (e.g. id="val-vA", id="out-mu", id="ra-val")
  doc.querySelectorAll('output, [id*="val"], [id*="out"], [id*="read"], [id*="res"], [class*="val"]').forEach((el) => {
    if (Object.keys(readouts).length >= 26) return;
    if (!isVisible(el)) return;
    if (['INPUT', 'SELECT', 'BUTTON'].includes(el.tagName)) return;
    if (el.children.length > 2) return;
    const val = normText(el.textContent);
    if (!val || !/[0-9]/.test(val) || val.length > 36) return;

    const prev = el.previousElementSibling;
    const label =
      (prev && !['INPUT', 'SELECT', 'BUTTON'].includes(prev.tagName) ? normText(prev.textContent) : '') ||
      normText(el.getAttribute('aria-label') || el.id);
    if (label && label !== val) addReadout(label, val);
  });

  // 3. Visible observation / calculation tables (last 3 rows)
  const tables = Array.from(doc.querySelectorAll('table')).filter(isVisible);
  for (const table of tables.slice(0, 2)) {
    const headers = Array.from(table.querySelectorAll('thead th, tr:first-child th')).map((th) => normText(th.textContent));
    const rows = Array.from(table.querySelectorAll('tbody tr')).filter(isVisible);
    if (headers.length >= 2 && rows.length > 0) {
      const lastRow = rows[rows.length - 1];
      const cells = Array.from(lastRow.querySelectorAll('td')).map((td) => normText(td.textContent));
      cells.forEach((cell, idx) => {
        if (headers[idx] && cell) addReadout(`Table ${headers[idx]}`, cell);
      });
    }
  }

  return readouts;
}

function scrapeActions(doc) {
  const buttons = Array.from(doc.querySelectorAll('button, [role="button"]')).filter(isVisible);
  const names = [];
  const seen = new Set();
  for (const btn of buttons) {
    const txt = normText(btn.textContent || btn.getAttribute('aria-label') || btn.title);
    if (!txt || txt.length > 36) continue;
    if (/^[−+\-×x↓↑←→]$/.test(txt)) continue;
    const lower = txt.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    names.push(txt);
    if (names.length >= 16) break;
  }
  return names;
}

/**
 * Scrapes live controls, numeric readouts, and visible action buttons
 * directly from the open same-origin simulator iframe.
 */
export function scrapeSimReadings(iframe) {
  try {
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return null;

    const activeTab = doc.querySelector(
      'button.active, [role="tab"][aria-selected="true"], .tab.active, .nav-btn.active'
    );
    const view = activeTab ? normText(activeTab.textContent) : '';

    const rawControls = getAllControls(doc);
    const controls = rawControls.slice(0, 20).map((c) => {
      const item = {
        id: c.id || undefined,
        label: c.label,
        value: c.display || c.value,
      };
      if (c.min !== undefined && c.max !== undefined) {
        item.range = `${c.min}..${c.max}`;
      }
      if (c.options && c.options.length) {
        item.options = c.options;
      }
      return item;
    });

    const readouts = scrapeReadouts(doc);
    const actions = scrapeActions(doc);

    if (controls.length === 0 && Object.keys(readouts).length === 0 && actions.length === 0) {
      return null;
    }

    return {
      view: view || undefined,
      controls,
      readouts,
      actions,
    };
  } catch {
    return null;
  }
}

function ensureSimulationViewOpen(doc) {
  const visibleSliders = Array.from(doc.querySelectorAll('input[type="range"], input[type="number"]')).filter(isVisible);
  if (visibleSliders.length > 0) return;

  const startBtn =
    doc.querySelector('#startSimBtn, #ftBtnStartSim, #tab-sim') ||
    Array.from(doc.querySelectorAll('button')).find((b) =>
      isVisible(b) && /^(start simulation|simulation|simulate)$/i.test(normText(b.textContent))
    );
  if (startBtn) {
    try {
      startBtn.click();
    } catch {
      // ignore
    }
  }
}

function setNativeValue(el, value) {
  const proto =
    el.tagName === 'SELECT'
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc && typeof desc.set === 'function') {
    desc.set.call(el, value);
  } else {
    el.value = value;
  }
}

function scoreControlMatch(control, query) {
  const qNorm = normKey(query);
  if (!qNorm) return 0;
  const idNorm = normKey(control.id);
  const labelNorm = normKey(control.label);
  const rawId = (control.id || '').toLowerCase();
  const rawQuery = String(query || '').toLowerCase().trim();

  if (rawId && rawId === rawQuery) return 120;
  if (idNorm && idNorm === qNorm) return 110;
  if (labelNorm && labelNorm === qNorm) return 105;

  let best = 0;
  // Expand aliases
  const compactQ = qNorm.replace(/\s+/g, '');
  const aliases = PARAM_ALIASES[compactQ] || PARAM_ALIASES[qNorm] || [qNorm];
  for (const alias of aliases) {
    const aNorm = normKey(alias);
    if (!aNorm) continue;
    if (rawId === alias.toLowerCase() || idNorm === aNorm) best = Math.max(best, 98);
    else if (labelNorm === aNorm) best = Math.max(best, 94);
    else if (labelNorm.includes(aNorm) || aNorm.includes(labelNorm)) best = Math.max(best, 76);
    else if (idNorm && (idNorm.includes(aNorm) || aNorm.includes(idNorm))) best = Math.max(best, 72);
  }

  // Token overlap fallback
  const qTokens = qNorm.split(' ').filter(Boolean);
  const targetTokens = `${idNorm} ${labelNorm}`.split(' ').filter(Boolean);
  if (qTokens.length && targetTokens.length) {
    let hits = 0;
    for (const qt of qTokens) {
      if (targetTokens.some((tt) => tt === qt || tt.includes(qt) || qt.includes(tt))) hits++;
    }
    if (hits > 0) {
      best = Math.max(best, 40 + (hits / qTokens.length) * 40);
    }
  }

  if (control.visible && best > 0) best += 8;
  return best;
}

/**
 * Sets a parameter (slider, number input, select, or checkbox) inside the open simulator.
 */
export function setSimParam(iframe, paramKey, rawValue) {
  try {
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return { ok: false, reason: 'no_doc' };

    ensureSimulationViewOpen(doc);
    const controls = getAllControls(doc);
    if (controls.length === 0) return { ok: false, reason: 'no_controls' };

    let bestCtrl = null;
    let bestScore = 0;
    for (const ctrl of controls) {
      const score = scoreControlMatch(ctrl, paramKey);
      if (score > bestScore) {
        bestScore = score;
        bestCtrl = ctrl;
      }
    }

    if (!bestCtrl || bestScore < 45) {
      return { ok: false, reason: 'not_found', paramKey };
    }

    const el = bestCtrl.el;
    if (bestCtrl.type === 'select') {
      const target = String(rawValue || '').trim().toLowerCase();
      const opts = Array.from(el.options || []);
      const found =
        opts.find((o) => o.value.toLowerCase() === target || normText(o.textContent).toLowerCase() === target) ||
        opts.find((o) => normText(o.textContent).toLowerCase().includes(target) || o.value.toLowerCase().includes(target));
      if (!found) return { ok: false, reason: 'option_not_found', label: bestCtrl.label };
      setNativeValue(el, found.value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, label: bestCtrl.label, value: normText(found.textContent || found.value) };
    }

    if (bestCtrl.type === 'checkbox') {
      const valStr = String(rawValue || '').trim().toLowerCase();
      const next = !['false', '0', 'off', 'no', 'disable'].includes(valStr);
      el.checked = next;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, label: bestCtrl.label, value: next };
    }

    // Numeric slider / number input
    const numMatch = String(rawValue || '').match(/-?\d+(?:\.\d+)?/);
    if (!numMatch) return { ok: false, reason: 'invalid_number', label: bestCtrl.label };
    let num = parseFloat(numMatch[0]);
    if (el.min !== '' && !Number.isNaN(parseFloat(el.min))) {
      num = Math.max(parseFloat(el.min), num);
    }
    if (el.max !== '' && !Number.isNaN(parseFloat(el.max))) {
      num = Math.min(parseFloat(el.max), num);
    }

    setNativeValue(el, String(num));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, label: bestCtrl.label, value: el.value };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * Clicks an action button (run, drop, release, reset, pause, record, etc.) inside the open simulator.
 */
export function triggerSimAction(iframe, actionName) {
  try {
    const doc = iframe?.contentDocument;
    if (!doc || !doc.body) return { ok: false, reason: 'no_doc' };

    const raw = String(actionName || '').trim().toLowerCase();
    if (!raw) return { ok: false, reason: 'empty' };

    if (!['theory', 'home'].includes(raw)) {
      ensureSimulationViewOpen(doc);
    }

    const candidates = ACTION_ALIASES[raw] || [raw];
    const buttons = Array.from(doc.querySelectorAll('button, [role="button"]')).filter(isVisible);

    let bestBtn = null;
    let bestScore = 0;

    for (const btn of buttons) {
      const txt = normText(btn.textContent || btn.getAttribute('aria-label') || btn.title).toLowerCase();
      const bid = (btn.id || '').toLowerCase();
      if (!txt && !bid) continue;
      // Avoid clicking "Read Theory" when looking for run/start/drop
      if (raw !== 'theory' && /theory/i.test(txt)) continue;

      let score = 0;
      for (let i = 0; i < candidates.length; i++) {
        const kw = candidates[i];
        const priorityBonus = Math.max(0, 12 - i);
        if (txt === kw || bid === kw) {
          score = Math.max(score, 100 + priorityBonus);
        } else if (txt.startsWith(kw) || new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(txt)) {
          score = Math.max(score, 80 + priorityBonus);
        } else if (bid.includes(kw.replace(/\s+/g, '')) || txt.includes(kw)) {
          score = Math.max(score, 60 + priorityBonus);
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestBtn = btn;
      }
    }

    if (!bestBtn || bestScore < 60) {
      return { ok: false, reason: 'button_not_found', actionName };
    }

    bestBtn.click();
    return { ok: true, clicked: normText(bestBtn.textContent || bestBtn.id) };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
