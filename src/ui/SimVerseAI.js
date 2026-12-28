import '../styles/simverse-ai.css';
import { getClientId } from './clientId.js';
import { createLiveOrbWidget } from './LiveOrbWidget.js';
import { createGlyphMoundCanvas, animateWordFromGlyphs, GLYPH_FLIGHT_MS } from './GlyphMoundCanvas.js';

const DEFAULT_WORKER_URL = 'https://simverse-ai.126omkar4024.workers.dev';
const HISTORY_STORAGE_KEY = 'simverse_ai_history_v1';
const MIN_SEND_INTERVAL_MS = 1000;
const CLIENT_TIMEOUT_MS = 25000;
const HOLD_VOICE_MS = 320;
const ACTION_REGEX = /\[\[ACTION:([a-z_]+)(?::([^\]]+))?\]\]/gi;

const THINKING_WORDS = [
  'Thinking...',
  'Analyzing...',
  'Checking lab notes...',
  'Computing...',
  'Almost there...',
];

const SVG_MIC = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`;
const SVG_SEND = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`;
const SVG_STOP = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>`;
const SVG_VOL_ON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_VOL_OFF = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>`;
const SVG_TRASH = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;
const SVG_EXPAND = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
const SVG_MINIMIZE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
const SVG_CLOSE = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInlineMarkdown(rawLine) {
  const codeTokens = [];
  let line = escapeHtml(rawLine).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  line = line
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=$|[\s).,!?:;])/g, '$1<em>$2</em>')
    // Engineering superscripts: m/s^2, u^2, sin^2, 10^-3
    .replace(/\b([A-Za-z0-9/]+)\^(-?[0-9A-Za-z]+)\b/g, '$1<sup>$2</sup>')
    // Engineering subscripts: R_A, v_B, u_A, m_A, h_0, h_1, F_x, L_1, H_max, omega_rod
    .replace(/\b([A-Za-z])_([A-Za-z0-9]{1,4})\b/g, '$1<sub>$2</sub>')
    .replace(/\b(omega|theta|alpha|beta|gamma|mu)_([A-Za-z0-9]{1,5})\b/gi, '$1<sub>$2</sub>');

  return line.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || '');
}

function renderSimpleMarkdown(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  let listType = null; // 'ul' | 'ol' | null

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const ulMatch = raw.match(/^\s*[-*•]\s+(.+)$/);
    const olMatch = raw.match(/^\s*\d+[.)]\s+(.+)$/);

    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        out.push('<ul class="svai-list">');
        listType = 'ul';
      }
      out.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
    } else if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        out.push('<ol class="svai-list svai-ol">');
        listType = 'ol';
      }
      out.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
    } else {
      closeList();
      if (out.length > 0 && !out[out.length - 1].endsWith('</ul>') && !out[out.length - 1].endsWith('</ol>')) {
        out.push('\n');
      }
      out.push(formatInlineMarkdown(raw));
    }
  }
  closeList();
  return out.join('');
}

function sanitizeForSpeech(text) {
  return text
    .replace(ACTION_REGEX, '')
    .replace(/[*`#_~]/g, '')
    .replace(/Σ/g, 'sum of ')
    .replace(/μ/g, 'mu')
    .replace(/θ/g, 'theta')
    .replace(/α/g, 'alpha')
    .replace(/β/g, 'beta')
    .replace(/γ/g, 'gamma')
    .replace(/ω/g, 'omega')
    .replace(/→|->/g, ' to ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Picks the most natural English TTS voice available in the browser
 * (prefers Microsoft Online Natural / Google US English / Samantha over David/Zira).
 */
function pickNaturalVoice(synth) {
  if (!synth || typeof synth.getVoices !== 'function') return null;
  const voices = synth.getVoices() || [];
  if (!voices.length) return null;

  const enVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang || ''));
  if (!enVoices.length) return null;

  const scoreVoice = (v) => {
    const name = `${v.name || ''} ${v.voiceURI || ''}`;
    let s = 0;
    if (/Microsoft\s+(Aria|Jenny|Guy|Ana|Steffan|Sonia|Libby|Neerja)\s+Online.*Natural/i.test(name)) s += 120;
    else if (/Microsoft.*Online.*Natural/i.test(name)) s += 110;
    else if (/Google US English/i.test(name)) s += 105;
    else if (/Google UK English/i.test(name)) s += 98;
    else if (/\b(Samantha|Karen|Daniel|Moira|Tessa|Serena|Allison|Ava)\b/i.test(name)) s += 92;
    else if (/\b(Natural|Neural|Online|Enhanced|Premium)\b/i.test(name)) s += 85;

    if (/en[-_]US/i.test(v.lang)) s += 10;
    else if (/en[-_](GB|IN)/i.test(v.lang)) s += 7;

    if (/\b(David|Zira|Mark|George|Hazel|Susan)\b/i.test(name) && !/Natural|Online/i.test(name)) s -= 40;
    return s;
  };

  let best = enVoices[0];
  let bestScore = scoreVoice(best);
  for (let i = 1; i < enVoices.length; i++) {
    const sc = scoreVoice(enVoices[i]);
    if (sc > bestScore) {
      bestScore = sc;
      best = enVoices[i];
    }
  }
  return best;
}

/**
 * KokonutUI AITextLoading (vanilla JS port):
 * Cycles words every 1500ms with per-letter blur-up stagger + continuous brightness wave.
 */
function mountThinkingLoader(container, words = THINKING_WORDS, intervalMs = 1500) {
  let idx = 0;
  let timer = null;
  let disposed = false;

  const renderWord = (text) => {
    const wordEl = document.createElement('span');
    wordEl.className = 'svai-thinking-word';
    Array.from(text).forEach((ch, i) => {
      const outer = document.createElement('span');
      outer.className = 'svai-thinking-char';
      outer.style.animationDelay = `${(i * 0.018).toFixed(3)}s`;
      const inner = document.createElement('span');
      inner.className = 'kokonut-ai-wave';
      inner.style.animationDelay = `${(i * 0.07).toFixed(3)}s`;
      inner.textContent = ch;
      outer.appendChild(inner);
      wordEl.appendChild(outer);
    });
    return wordEl;
  };

  container.innerHTML = '';
  const wrap = document.createElement('span');
  wrap.className = 'svai-thinking-wrap';
  wrap.appendChild(renderWord(words[0]));
  container.appendChild(wrap);

  timer = window.setInterval(() => {
    if (disposed) return;
    const prev = wrap.firstElementChild;
    idx = (idx + 1) % words.length;
    if (prev) {
      prev.classList.add('is-exiting');
      window.setTimeout(() => {
        if (disposed) return;
        wrap.innerHTML = '';
        wrap.appendChild(renderWord(words[idx]));
      }, 150);
    } else {
      wrap.appendChild(renderWord(words[idx]));
    }
  }, intervalMs);

  return () => {
    disposed = true;
    if (timer) window.clearInterval(timer);
  };
}

/**
 * Originkit Typewriter controller (vanilla JS port):
 * Smoothly types streamed AI text character-by-character with a crisp blinking `_` cursor.
 */
function createStreamTypewriter(targetEl, scrollContainer) {
  let targetText = '';
  let shownLen = 0;
  let streamFinished = false;
  let timer = null;
  let stopped = false;

  const render = (showCursor) => {
    const slice = targetText.slice(0, shownLen);
    const html = renderSimpleMarkdown(slice);
    targetEl.innerHTML = showCursor ? `${html}<span class="svai-tw-cursor">_</span>` : html;
    if (scrollContainer) scrollContainer.scrollTop = scrollContainer.scrollHeight;
  };

  const step = () => {
    if (stopped) return;
    if (shownLen < targetText.length) {
      const backlog = targetText.length - shownLen;
      const charsPerTick = backlog > 90 ? 4 : backlog > 36 ? 2 : 1;
      shownLen = Math.min(targetText.length, shownLen + charsPerTick);
      render(true);
      const delay = backlog > 50 ? 12 : 20;
      timer = window.setTimeout(step, delay);
    } else if (streamFinished) {
      render(false);
      timer = null;
    } else {
      render(true);
      timer = window.setTimeout(step, 35);
    }
  };

  return {
    push(fullVisibleText) {
      targetText = fullVisibleText;
      if (!timer && !stopped) step();
    },
    finish(finalVisibleText) {
      targetText = finalVisibleText;
      streamFinished = true;
      if (!timer && !stopped) step();
    },
    stop() {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      render(false);
    },
    getVisibleText() {
      return targetText.slice(0, shownLen).trim();
    },
  };
}

/**
 * Local 0ms fast-path router for direct navigation, lab launch, and lighting switches.
 */
function matchLocalNavIntent(text) {
  const q = text.toLowerCase();
  const isNav = /\b(go to|go back|back to|take me|bring me|move to|fly to|show|open|launch|jump|navigate|switch|close|exit)\b/.test(q);
  if (!isNav) return null;

  if (/\b(close|exit)\b/.test(q) && /\b(sim|lab|experiment|project)\b/.test(q)) {
    return { action: 'close_sim', arg: '', reply: 'Closing the simulator and bringing you back to the classroom!' };
  }
  if (/\b(back to|go to)\b/.test(q) && /\b(classroom|start|home|intro|hero)\b/.test(q)) {
    return { action: 'navigate', arg: 'hero', reply: 'Taking you back to the classroom overview.' };
  }
  if (/\bmorning\b/.test(q)) {
    return { action: 'lighting', arg: 'morning', reply: 'Switching classroom lighting to Clear Morning.' };
  }
  if (/\b(golden|afternoon|sunset)\b/.test(q)) {
    return { action: 'lighting', arg: 'golden', reply: 'Switching classroom lighting to Golden Afternoon.' };
  }
  if (/\b(register|index|book)\b/.test(q)) {
    return { action: 'navigate', arg: 'register', reply: 'Heading over to the 3D Lab Register on the podium.' };
  }
  if (/\b(board|chalkboard|greenboard)\b/.test(q)) {
    return { action: 'navigate', arg: 'board', reply: 'Gliding over to the front chalkboard.' };
  }
  if (/\b(contributor|team|credit)\b/.test(q)) {
    return { action: 'navigate', arg: 'contributors', reply: 'Flying over to the Contributors board!' };
  }
  if (/\b(quiz|viva|test)\b/.test(q)) {
    return { action: 'navigate', arg: 'quiz', reply: 'Heading over to the Viva & Quiz desk!' };
  }

  const simAliases = [
    ['lami-theorem', /\blami|table\s*0?1\b/, "Lami's Theorem"],
    ['polygon-forces', /\bpolygon|table\s*0?2\b/, 'Polygon Law of Forces'],
    ['bell-crank-lever', /\bbell|crank|lever|moment|table\s*0?3\b/, 'Bell Crank Lever'],
    ['simply-supported-beam', /\bbeam|table\s*0?4\b/, 'Simply Supported Beam'],
    ['friction', /\bfriction|incline|table\s*0?5\b/, 'Coefficient of Friction'],
    ['projectile-motion', /\bcollision|elastic|direct\s+central\s+impact|projectile|table\s*0?6\b/, 'Collision of Elastic Bodies'],
    ['restitution', /\brestitution|impulse|momentum|table\s*0?7\b/, 'Impulse Momentum Principle'],
    ['truss-reactions', /\btruss|table\s*0?8\b/, 'Support Reactions for Trusses'],
    ['icr-slider-crank', /\bicr|slider|table\s*0?9\b/, 'ICR Slider Crank Mechanism'],
  ];

  const deskOnly = /\b(just look|only look|desk only|don't open|do not open)\b/.test(q);
  for (const [id, re, label] of simAliases) {
    if (re.test(q)) {
      if (!deskOnly) {
        return { action: 'launch', arg: id, reply: `Taking you smoothly over to ${label} and opening the lab!` };
      }
      return { action: 'navigate', arg: id, reply: `Flying over to ${label}.` };
    }
  }
  return null;
}

function loadSavedHistory() {
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
      .slice(-12);
  } catch {
    return [];
  }
}

function saveHistory(history) {
  try {
    window.sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(-12)));
  } catch {
    // ignore
  }
}

/**
 * Mounts the expressive White LiveOrb + pure frosted-glass SimVerse AI assistant.
 */
export function initSimVerseAI({
  workerUrl = import.meta.env.VITE_SIMVERSE_AI_URL || DEFAULT_WORKER_URL,
  getContext,
  requestLiveReadings,
  onNavigate,
  onLaunchSim,
  onCloseSim,
  onSetLighting,
  onSetSimParam,
  onSimAction,
} = {}) {
  // Bottom-edge Gemini Aurora Bar + Floating Hands-Free Voice Pill (outside root so they sit cleanly at bottom edge)
  const auroraBar = document.createElement('div');
  auroraBar.className = 'svai-aurora-bar';
  auroraBar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(auroraBar);

  const voicePill = document.createElement('div');
  voicePill.className = 'svai-voice-pill';
  voicePill.setAttribute('aria-live', 'polite');
  document.body.appendChild(voicePill);

  const root = document.createElement('div');
  root.className = 'svai-root';
  root.innerHTML = `
    <div class="svai-orb-wrap" data-orb-wrap>
      <span class="svai-orb-hint" data-orb-hint>Tap to chat · Hold for voice</span>
      <button type="button" class="svai-orb-btn" data-orb-btn aria-label="SimVerse AI — Tap to chat or hold for voice">
        <span class="svai-orb-host" data-orb-host></span>
      </button>
    </div>

    <section class="svai-panel" role="dialog" aria-label="SimVerse AI Assistant" aria-hidden="true">
      <header class="svai-header">
        <div class="svai-title-wrap">
          <span class="svai-header-orb" aria-hidden="true"></span>
          <div class="svai-title-meta">
            <div class="svai-title-row">SimVerse AI</div>
            <div class="svai-context-badge" data-context-badge>Classroom Overview</div>
          </div>
        </div>
        <div class="svai-header-actions">
          <button type="button" class="svai-icon-btn is-active" data-voice-toggle title="Toggle voice replies" aria-label="Toggle voice replies">${SVG_VOL_ON}</button>
          <button type="button" class="svai-icon-btn" data-expand title="Expand to full screen" aria-label="Expand to full screen">${SVG_EXPAND}</button>
          <button type="button" class="svai-icon-btn" data-clear title="Clear chat" aria-label="Clear chat">${SVG_TRASH}</button>
          <button type="button" class="svai-icon-btn" data-close title="Close (Esc)" aria-label="Close SimVerse AI">${SVG_CLOSE}</button>
        </div>
      </header>

      <div class="svai-messages" data-messages></div>
      <div class="svai-chips" data-chips></div>

      <div class="svai-composer-wrap">
        <div class="svai-voice-notice" data-voice-notice role="status" aria-live="polite"></div>
        <div class="svai-composer" data-composer>
          <form class="svai-composer-text-layer" data-form>
            <input class="svai-input" data-input type="text" placeholder="Ask about any experiment, reading, or say 'go to friction'..." autocomplete="off" />
            <button type="button" class="svai-mic-btn" data-mic title="Voice input" aria-label="Voice input">${SVG_MIC}</button>
            <button type="submit" class="svai-send-btn" data-send title="Send" aria-label="Send message">${SVG_SEND}</button>
          </form>
          <div class="svai-composer-voice-layer" data-voice-layer aria-hidden="true">
            <div class="svai-voice-top">
              <span class="svai-voice-transcript" data-voice-transcript></span>
              <span class="svai-voice-status">
                <span class="svai-voice-dot"></span>
                <span data-voice-timer>0:00</span>
              </span>
            </div>
            <div class="svai-voice-stage" data-voice-stage>
              <canvas class="svai-gmv-canvas" data-gmv-canvas aria-hidden="true"></canvas>
            </div>
            <div class="svai-voice-actions">
              <button type="button" class="svai-voice-stop" data-voice-stop title="Stop listening" aria-label="Stop listening">
                <span class="svai-voice-stop-sq"></span>
              </button>
              <button type="button" class="svai-voice-send" data-voice-send title="Send" aria-label="Send message">${SVG_SEND}</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
  document.body.appendChild(root);

  const orbWrap = root.querySelector('[data-orb-wrap]');
  const orbHint = root.querySelector('[data-orb-hint]');
  const orbBtn = root.querySelector('[data-orb-btn]');
  const orbHost = root.querySelector('[data-orb-host]');
  const panel = root.querySelector('.svai-panel');
  const badge = root.querySelector('[data-context-badge]');
  const voiceToggleBtn = root.querySelector('[data-voice-toggle]');
  const clearBtn = root.querySelector('[data-clear]');
  const expandBtn = root.querySelector('[data-expand]');
  let isFullscreen = false;
  const setFullscreen = (next) => {
    isFullscreen = Boolean(next);
    panel.classList.toggle('is-fullscreen', isFullscreen);
    if (expandBtn) {
      expandBtn.classList.toggle('is-active', isFullscreen);
      expandBtn.innerHTML = isFullscreen ? SVG_MINIMIZE : SVG_EXPAND;
      expandBtn.title = isFullscreen ? 'Exit full screen' : 'Expand to full screen';
      expandBtn.setAttribute('aria-label', expandBtn.title);
    }
  };
  expandBtn?.addEventListener('click', () => setFullscreen(!isFullscreen));

  const closeBtn = root.querySelector('[data-close]');
  const messagesEl = root.querySelector('[data-messages]');
  const chipsEl = root.querySelector('[data-chips]');
  const voiceNoticeEl = root.querySelector('[data-voice-notice]');
  const composerEl = root.querySelector('[data-composer]');
  const voiceLayerEl = root.querySelector('[data-voice-layer]');
  const voiceTranscriptEl = root.querySelector('[data-voice-transcript]');
  const voiceTimerEl = root.querySelector('[data-voice-timer]');
  const voiceStageEl = root.querySelector('[data-voice-stage]');
  const gmvCanvasEl = root.querySelector('[data-gmv-canvas]');
  const voiceStopBtn = root.querySelector('[data-voice-stop]');
  const voiceSendBtn = root.querySelector('[data-voice-send]');
  const formEl = root.querySelector('[data-form]');
  const inputEl = root.querySelector('[data-input]');
  const micBtn = root.querySelector('[data-mic]');
  const sendBtn = root.querySelector('[data-send]');

  const orbWidget = createLiveOrbWidget(orbHost);

  ['wheel', 'touchmove'].forEach((evt) => {
    panel.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  });

  let isOpen = false;
  let isStreaming = false;
  let userStoppedStream = false;
  let voiceRepliesEnabled = true;
  let isListening = false;
  let handsFreeMode = false;
  let lastSendTs = 0;
  let activeAbort = null;
  let voicePillHideTimer = null;
  const history = loadSavedHistory();

  // Speech Synthesis (TTS) with automatic natural voice selection
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  let preferredVoice = pickNaturalVoice(synth);
  if (synth) {
    const refreshVoice = () => {
      preferredVoice = pickNaturalVoice(synth);
    };
    try {
      synth.addEventListener?.('voiceschanged', refreshVoice);
    } catch {
      // ignore
    }
  }
  let spokenCursor = 0;

  function setStreamingUI(streaming) {
    isStreaming = streaming;
    sendBtn.disabled = false;
    sendBtn.classList.toggle('is-stop', streaming);
    sendBtn.type = streaming ? 'button' : 'submit';
    sendBtn.innerHTML = streaming ? SVG_STOP : SVG_SEND;
    sendBtn.title = streaming ? 'Stop generating' : 'Send';
    sendBtn.setAttribute('aria-label', streaming ? 'Stop generating' : 'Send message');
  }

  function showVoicePill(text, autoHideMs = 0) {
    if (voicePillHideTimer) {
      window.clearTimeout(voicePillHideTimer);
      voicePillHideTimer = null;
    }
    voicePill.dataset.lastRendered = '';
    voicePill.textContent = text;
    voicePill.classList.add('is-active');
    if (autoHideMs > 0) {
      voicePillHideTimer = window.setTimeout(() => {
        voicePill.classList.remove('is-active');
        if (!isListening && !isStreaming) {
          auroraBar.classList.remove('is-active');
          orbWrap.classList.remove('is-voice-active');
          orbWidget.setExpression('idle');
        }
      }, autoHideMs);
    }
  }

  function hideVoiceBar() {
    if (voicePillHideTimer) {
      window.clearTimeout(voicePillHideTimer);
      voicePillHideTimer = null;
    }
    auroraBar.classList.remove('is-active');
    voicePill.classList.remove('is-active');
    orbWrap.classList.remove('is-voice-active');
    handsFreeMode = false;
    orbWidget.setExpression('idle');
  }

  function stopSpeaking() {
    try {
      synth?.cancel();
    } catch {
      // ignore
    }
  }

  function speakChunk(text) {
    if (!voiceRepliesEnabled || !synth) return;
    const clean = sanitizeForSpeech(text);
    if (!clean) return;
    try {
      const utter = new SpeechSynthesisUtterance(clean);
      if (!preferredVoice) preferredVoice = pickNaturalVoice(synth);
      if (preferredVoice) {
        utter.voice = preferredVoice;
        utter.lang = preferredVoice.lang || 'en-US';
      }
      utter.rate = 1.03;
      utter.pitch = 1.0;
      utter.onstart = () => orbWidget.setExpression('speaking');
      utter.onend = () => {
        if (!synth.speaking && !isListening && !isStreaming) {
          orbWidget.setExpression('happy');
          window.setTimeout(() => {
            if (!isListening && !isStreaming) orbWidget.setExpression('idle');
          }, 900);
        }
      };
      synth.speak(utter);
    } catch {
      // ignore
    }
  }

  function flushSpeakableSentences(fullText, forceAll = false) {
    if (!voiceRepliesEnabled || !synth) return;
    const cleanedFull = fullText.replace(ACTION_REGEX, '');
    const remaining = cleanedFull.slice(spokenCursor);
    if (!remaining) return;

    if (forceAll) {
      speakChunk(remaining);
      spokenCursor = cleanedFull.length;
      return;
    }

    const match = remaining.match(/^([\s\S]*?[.!?])(?:\s+|$)/);
    if (match && match[1].trim().length >= 18) {
      speakChunk(match[1]);
      spokenCursor += match[0].length;
    }
  }

  // Hybrid Voice Input Engine:
  // - Native Web Speech API starts immediately (0ms delay before getUserMedia) and streams words directly into the glyph-to-word animation.
  // - On browsers that block Web Speech (Brave/Firefox), silently rolls real-speech audio through the Worker
  //   ONLY when genuine voice energy (RMS > threshold) is detected — zero "Transcribing…" banner, zero hallucinations.
  // - Stop button ONLY stops listening and keeps spoken words in the prompt (never auto-sends).
  // - Send button sends the spoken words (or says "Didn't catch that." if nothing was heard).
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hasMediaRec = typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const voiceSupported = Boolean(SpeechRec || hasMediaRec);

  const glyphMound = createGlyphMoundCanvas(gmvCanvasEl, voiceStageEl);

  let voiceSessionSeq = 0;
  let webSpeechBlocked = false;
  let activeRecognition = null;
  let activeStream = null;
  let activeAudioCtx = null;
  let activeMeterRaf = 0;
  let activeRecorder = null;
  let sessionChunks = [];
  let recorderMime = 'audio/webm';
  let latestTranscript = '';
  let voiceTimerInterval = 0;
  let voiceNoticeTimer = 0;
  let maxRecordTimeout = 0;
  let livePollInterval = 0;
  let livePollInFlight = false;
  let peakRmsTotal = 0;
  let peakRmsSincePoll = 0;
  let lastPolledChunkCount = 0;

  // Materializes newly spoken words directly out of the shimmering ASCII glyphs
  function renderAnimatedTranscript(container, text) {
    const clean = String(text || '').trim();
    if (!clean) {
      if (container.dataset.lastRendered !== '') {
        container.dataset.lastRendered = '';
        container.innerHTML = '';
      }
      return;
    }
    if (container.dataset.lastRendered === clean) return;
    container.dataset.lastRendered = clean;

    const words = clean.split(/\s+/);
    const existing = Array.from(container.querySelectorAll('.svai-live-word'));

    let common = 0;
    while (
      common < existing.length &&
      common < words.length &&
      existing[common].dataset.targetWord === words[common]
    ) {
      common++;
    }

    for (let i = existing.length - 1; i >= common; i--) {
      existing[i].remove();
    }

    const flies =
      container === voiceTranscriptEl &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (let i = common; i < words.length; i++) {
      const span = document.createElement('span');
      span.className = 'svai-live-word';
      const flight = flies && i >= existing.length ? GLYPH_FLIGHT_MS : 0;
      const delay = flight + Math.min(110, (i - common) * 24);
      span.style.animationDelay = `${delay}ms`;
      container.appendChild(span);
      animateWordFromGlyphs(span, words[i], delay);
    }

    container.scrollLeft = container.scrollWidth;

    if (flies) {
      const spans = container.querySelectorAll('.svai-live-word');
      for (let i = existing.length; i < spans.length; i++) {
        glyphMound.emit(spans[i], words[i].length, Math.min(110, (i - common) * 24));
      }
    }
  }

  function updateLiveTranscriptUI(text, asHandsFree) {
    if (asHandsFree) {
      if (voicePillHideTimer) {
        window.clearTimeout(voicePillHideTimer);
        voicePillHideTimer = null;
      }
      voicePill.classList.add('is-active');
      renderAnimatedTranscript(voicePill, text);
    } else {
      renderAnimatedTranscript(voiceTranscriptEl, text);
    }
  }

  function showVoiceNotice(msg, autoHideMs = 3800) {
    if (voiceNoticeTimer) {
      window.clearTimeout(voiceNoticeTimer);
      voiceNoticeTimer = 0;
    }
    if (!msg) {
      voiceNoticeEl.textContent = '';
      voiceNoticeEl.classList.remove('is-visible');
      return;
    }
    voiceNoticeEl.textContent = msg;
    voiceNoticeEl.classList.add('is-visible');
    if (autoHideMs > 0) {
      voiceNoticeTimer = window.setTimeout(() => {
        voiceNoticeEl.classList.remove('is-visible');
      }, autoHideMs);
    }
  }

  function setInlineVoiceUI(listening) {
    composerEl.classList.toggle('is-listening', listening);
    voiceLayerEl.setAttribute('aria-hidden', String(!listening));
    if (listening) {
      voiceTranscriptEl.dataset.lastRendered = '__init__';
      renderAnimatedTranscript(voiceTranscriptEl, '');
      voiceTimerEl.textContent = '0:00';
      glyphMound.start();
    } else {
      glyphMound.stop();
    }
  }

  function cleanupAudioResources() {
    if (livePollInterval) {
      window.clearInterval(livePollInterval);
      livePollInterval = 0;
    }
    livePollInFlight = false;
    peakRmsSincePoll = 0;
    if (voiceTimerInterval) {
      window.clearInterval(voiceTimerInterval);
      voiceTimerInterval = 0;
    }
    if (maxRecordTimeout) {
      window.clearTimeout(maxRecordTimeout);
      maxRecordTimeout = 0;
    }
    if (activeMeterRaf) {
      cancelAnimationFrame(activeMeterRaf);
      activeMeterRaf = 0;
    }
    if (activeAudioCtx) {
      try { activeAudioCtx.close(); } catch {}
      activeAudioCtx = null;
    }
    if (activeStream) {
      try { activeStream.getTracks().forEach((t) => t.stop()); } catch {}
      activeStream = null;
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  let lastDecodeError = '';

  async function requestSpeechDecode(chunks, mime) {
    lastDecodeError = '';
    const blob = new Blob(chunks, { type: mime || 'audio/webm' });
    if (blob.size < 800) return '';
    const base64 = await blobToBase64(blob);
    const endpoint = String(workerUrl || DEFAULT_WORKER_URL).trim();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'transcribe',
        clientId: getClientId(),
        audio: { mimeType: mime || 'audio/webm', data: base64 },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 400 && /No message provided/i.test(String(json.error || ''))) {
        lastDecodeError = 'Redeploy your Cloudflare Worker to enable voice transcription.';
      } else if (res.status === 429) {
        lastDecodeError = 'Too many voice requests — wait a few seconds.';
      } else {
        lastDecodeError = json.error || '';
      }
      return '';
    }
    return String(json.transcript || '').trim();
  }

  function startRollingLiveSpeech(sessionId, asHandsFree) {
    if (livePollInterval) return;
    livePollInterval = window.setInterval(async () => {
      if (sessionId !== voiceSessionSeq || !isListening) return;
      if (livePollInFlight) return;
      if (sessionChunks.length === 0 || sessionChunks.length === lastPolledChunkCount) return;
      if (activeAudioCtx && peakRmsSincePoll < 0.004) return;

      livePollInFlight = true;
      peakRmsSincePoll = 0;
      const snapshotCount = sessionChunks.length;
      const snapshotChunks = sessionChunks.slice();
      const mime = recorderMime || 'audio/webm';

      try {
        const text = await requestSpeechDecode(snapshotChunks, mime);
        if (sessionId !== voiceSessionSeq || !isListening) return;
        lastPolledChunkCount = snapshotCount;
        if (text) {
          latestTranscript = text;
          glyphMound.pulse();
          updateLiveTranscriptUI(text, asHandsFree);
        }
      } catch {
        // ignore transient poll error
      } finally {
        livePollInFlight = false;
      }
    }, 850);
  }

  /**
   * Ends the voice session.
   * - mode: 'stop'   -> stops listening & keeps heard words in the text input (NEVER auto-sends!)
   * - mode: 'send'   -> stops listening & sends heard words (if nothing heard, says "Didn't catch that.")
   * - mode: 'cancel' -> silently cancels without sending or showing notice
   */
  function finishVoiceSession(mode = 'stop') {
    const wasHandsFree = handsFreeMode;
    const capturedText = latestTranscript.trim();
    const rec = activeRecorder;
    const chunksRef = sessionChunks;
    const mimeRef = recorderMime;
    const hadMicActivity = !activeAudioCtx || peakRmsTotal >= 0.004;
    const needsFinalDecode =
      mode !== 'cancel' &&
      Boolean(rec) &&
      (webSpeechBlocked || !SpeechRec || !capturedText) &&
      hadMicActivity;

    voiceSessionSeq += 1;
    isListening = false;

    if (activeRecognition) {
      const r = activeRecognition;
      activeRecognition = null;
      try {
        r.onstart = null;
        r.onresult = null;
        r.onerror = null;
        r.onend = null;
        r.abort();
      } catch {}
    }

    activeRecorder = null;
    sessionChunks = [];
    latestTranscript = '';
    peakRmsTotal = 0;
    peakRmsSincePoll = 0;

    setInlineVoiceUI(false);

    const finalizeText = (finalText) => {
      const clean = String(finalText || '').trim();
      if (mode === 'cancel') {
        if (wasHandsFree) hideVoiceBar();
        else if (!isStreaming) orbWidget.setExpression('idle');
        return;
      }

      if (!clean) {
        const fallbackMsg = lastDecodeError || "Didn't catch that.";
        lastDecodeError = '';
        if (wasHandsFree) {
          showVoicePill(fallbackMsg === "Didn't catch that." ? "Didn't catch that — hold the orb to try again." : fallbackMsg, 3200);
        } else {
          showVoiceNotice(fallbackMsg);
          if (!isStreaming) orbWidget.setExpression('idle');
        }
        return;
      }

      if (mode === 'send' || wasHandsFree) {
        sendMessage(clean, { silentPopup: wasHandsFree });
      } else {
        const existing = inputEl.value.trim();
        inputEl.value = existing ? `${existing} ${clean}` : clean;
        inputEl.focus();
        if (!isStreaming) orbWidget.setExpression('idle');
      }
    };

    if (rec && rec.state !== 'inactive') {
      if (needsFinalDecode) {
        rec.onstop = async () => {
          cleanupAudioResources();
          try {
            const decoded = await requestSpeechDecode(chunksRef, mimeRef);
            finalizeText(decoded || capturedText);
          } catch {
            finalizeText(capturedText);
          }
        };
        try {
          rec.stop();
        } catch {
          cleanupAudioResources();
          finalizeText(capturedText);
        }
        return;
      }
      try {
        rec.onstop = null;
        rec.stop();
      } catch {}
      cleanupAudioResources();
    } else {
      cleanupAudioResources();
    }

    finalizeText(capturedText);
  }

  async function startListening(asHandsFree = false) {
    if (!voiceSupported) {
      showVoiceNotice('Voice input is not supported in this browser.');
      return;
    }
    if (isListening) {
      finishVoiceSession(asHandsFree ? 'send' : 'stop');
      return;
    }

    const sessionId = ++voiceSessionSeq;
    isListening = true;
    handsFreeMode = asHandsFree;
    latestTranscript = '';
    const myChunks = [];
    sessionChunks = myChunks;
    lastPolledChunkCount = 0;
    peakRmsTotal = 0;
    peakRmsSincePoll = 0;
    showVoiceNotice('');
    stopSpeaking();

    if (asHandsFree) {
      voiceRepliesEnabled = true;
      voiceToggleBtn.classList.add('is-active');
      voiceToggleBtn.innerHTML = SVG_VOL_ON;
      auroraBar.classList.add('is-active');
      orbWrap.classList.add('is-voice-active');
      voicePill.dataset.lastRendered = '';
      voicePill.innerHTML = '';
      voicePill.classList.remove('is-active');
    } else {
      setInlineVoiceUI(true);
    }
    orbWidget.setExpression('listening');

    const startedAt = Date.now();
    voiceTimerInterval = window.setInterval(() => {
      if (sessionId !== voiceSessionSeq || !isListening) return;
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      voiceTimerEl.textContent = `0:${String(Math.min(59, secs)).padStart(2, '0')}`;
    }, 250);

    maxRecordTimeout = window.setTimeout(() => {
      if (sessionId === voiceSessionSeq && isListening) {
        finishVoiceSession(asHandsFree ? 'send' : 'stop');
      }
    }, 30000);

    const isAndroid = /Android/i.test(navigator.userAgent);
    const speechOwnsMic = isAndroid && Boolean(SpeechRec) && !webSpeechBlocked;
    let pendingFallbackRoll = false;

    // 1. Start Native Web Speech IMMEDIATELY (0ms delay — never blocked waiting on getUserMedia)
    if (SpeechRec && !webSpeechBlocked) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = !asHandsFree && !isAndroid;
        activeRecognition = rec;

        let committed = '';
        let emptyRestarts = 0;
        let heardThisRun = false;

        rec.onresult = (event) => {
          if (sessionId !== voiceSessionSeq) return;
          let full = '';
          let isFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            full += event.results[i][0].transcript;
            if (event.results[i].isFinal) isFinal = true;
          }
          const spoken = full.trim();
          const clean = spoken ? `${committed} ${spoken}`.trim() : '';
          if (clean) {
            heardThisRun = true;
            latestTranscript = clean;
            glyphMound.pulse();
            updateLiveTranscriptUI(clean, handsFreeMode);
          }
          if (asHandsFree && isFinal && clean) {
            finishVoiceSession('send');
          }
        };

        rec.onsoundstart = () => glyphMound.pulse();
        rec.onspeechstart = () => glyphMound.pulse();

        rec.onerror = (event) => {
          if (sessionId !== voiceSessionSeq) return;
          const code = event?.error || '';
          if (code === 'network' || code === 'service-not-allowed') {
            webSpeechBlocked = true;
            activeRecognition = null;
            if (activeRecorder) {
              startRollingLiveSpeech(sessionId, asHandsFree);
              return;
            }
            if (!speechOwnsMic) {
              // Recorder is still initializing asynchronously; start rolling once ready
              pendingFallbackRoll = true;
              return;
            }
            finishVoiceSession('cancel');
            startListening(asHandsFree);
            return;
          }
          if (code === 'no-speech') {
            if (asHandsFree) finishVoiceSession('send');
            return;
          }
          if (code === 'not-allowed' || code === 'audio-capture') {
            finishVoiceSession('cancel');
            const msg = 'Microphone blocked — allow mic permission and try again.';
            if (asHandsFree) showVoicePill(msg, 3200);
            else showVoiceNotice(msg);
          }
        };

        rec.onend = () => {
          if (sessionId !== voiceSessionSeq) return;
          if (webSpeechBlocked && (activeRecorder || pendingFallbackRoll)) return;
          if (!asHandsFree) {
            emptyRestarts = heardThisRun ? 0 : emptyRestarts + 1;
            heardThisRun = false;
            committed = latestTranscript;
            if (emptyRestarts < 4) {
              try {
                rec.start();
                return;
              } catch {
                // fall through to recorder
              }
            }
            if (activeRecorder) {
              activeRecognition = null;
              startRollingLiveSpeech(sessionId, asHandsFree);
              return;
            }
            if (!speechOwnsMic && hasMediaRec) {
              activeRecognition = null;
              pendingFallbackRoll = true;
              return;
            }
            if (speechOwnsMic && !latestTranscript && Date.now() - startedAt < 4000) {
              webSpeechBlocked = true;
              finishVoiceSession('cancel');
              startListening(false);
              return;
            }
          }
          if (asHandsFree && activeRecorder && !latestTranscript.trim() && Date.now() - startedAt < 1500) {
            webSpeechBlocked = true;
            activeRecognition = null;
            startRollingLiveSpeech(sessionId, asHandsFree);
            return;
          }
          if (asHandsFree) {
            finishVoiceSession('send');
          } else {
            finishVoiceSession('stop');
          }
        };

        rec.start();
      } catch {
        activeRecognition = null;
        pendingFallbackRoll = true;
      }
    } else {
      pendingFallbackRoll = true;
    }

    // 2. Parallel mic stream for real-time GlyphMound RMS + silent fallback recorder
    // Android gives the mic to only one consumer: skip getUserMedia while Web Speech owns it.
    let micStream = null;
    if (!speechOwnsMic && navigator.mediaDevices?.getUserMedia) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (sessionId !== voiceSessionSeq) return;
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          finishVoiceSession('cancel');
          const msg = 'Microphone blocked — allow mic access in your browser address bar.';
          if (asHandsFree) showVoicePill(msg, 3400);
          else showVoiceNotice(msg);
          return;
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          finishVoiceSession('cancel');
          const msg = 'No microphone detected on this device.';
          if (asHandsFree) showVoicePill(msg, 3000);
          else showVoiceNotice(msg);
          return;
        }
      }
    }

    if (sessionId !== voiceSessionSeq) {
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      return;
    }

    if (micStream) {
      activeStream = micStream;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => {});
          }
          const srcNode = audioCtx.createMediaStreamSource(micStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          srcNode.connect(analyser);
          activeAudioCtx = audioCtx;
          const buf = new Uint8Array(analyser.fftSize);
          const pumpMeter = () => {
            if (sessionId !== voiceSessionSeq || !isListening) return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > peakRmsTotal) peakRmsTotal = rms;
            if (rms > peakRmsSincePoll) peakRmsSincePoll = rms;
            glyphMound.setEnergy(Math.min(1, rms * 9.0));
            activeMeterRaf = requestAnimationFrame(pumpMeter);
          };
          activeMeterRaf = requestAnimationFrame(pumpMeter);
        }
      } catch {
        // fallback to organic GlyphMound animation
      }

      if (typeof window.MediaRecorder !== 'undefined') {
        try {
          const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
          const chosen = preferred.find((m) => window.MediaRecorder.isTypeSupported?.(m)) || '';
          recorderMime = chosen || 'audio/webm';
          const rec = chosen ? new MediaRecorder(micStream, { mimeType: chosen }) : new MediaRecorder(micStream);
          rec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) myChunks.push(e.data);
          };
          rec.start(160);
          activeRecorder = rec;
        } catch {
          activeRecorder = null;
        }
      }
    }

    if ((pendingFallbackRoll || webSpeechBlocked || !activeRecognition) && activeRecorder) {
      startRollingLiveSpeech(sessionId, asHandsFree);
    } else if (!activeRecognition && !activeRecorder) {
      finishVoiceSession('cancel');
      showVoiceNotice('Voice input unavailable in this browser.');
    }
  }

  // Stop button: ONLY stops listening & leaves spoken words in the prompt (NEVER auto-sends)
  voiceStopBtn.addEventListener('click', () => {
    if (!isListening) return;
    finishVoiceSession('stop');
  });

  // Send button: stops listening & sends what was heard (or shows "Didn't catch that.")
  voiceSendBtn.addEventListener('click', () => {
    if (!isListening) return;
    finishVoiceSession('send');
  });

  if (!voiceSupported) {
    micBtn.style.display = 'none';
    orbHint.textContent = 'Tap to chat';
  }

  // Expressive Orb Hover + Tap vs. Hold-for-Voice Gesture
  let holdTimer = null;
  let holdTriggered = false;

  orbBtn.addEventListener('pointerenter', () => {
    if (!isListening && !isStreaming) orbWidget.setExpression('happy');
  });
  orbBtn.addEventListener('pointerleave', () => {
    if (!isListening && !isStreaming) orbWidget.setExpression('idle');
  });

  orbBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    try { orbBtn.setPointerCapture?.(e.pointerId); } catch {}
    holdTriggered = false;
    orbWrap.classList.add('is-holding');
    if (voiceSupported) {
      holdTimer = window.setTimeout(() => {
        holdTriggered = true;
        orbWrap.classList.remove('is-holding');
        startListening(true);
      }, HOLD_VOICE_MS);
    }
  });

  const endOrbPress = (fromCancel = false) => {
    orbWrap.classList.remove('is-holding');
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (fromCancel) return;
    if (holdTriggered) {
      holdTriggered = false;
      return;
    }
    if (isListening && handsFreeMode) {
      finishVoiceSession('send');
    } else {
      setOpen(true);
    }
  };

  orbBtn.addEventListener('pointerup', () => endOrbPress(false));
  orbBtn.addEventListener('pointercancel', () => endOrbPress(true));

  function appendMessage(role, text) {
    const el = document.createElement('div');
    el.className = `svai-msg ${role === 'user' ? 'is-user' : 'is-ai'}`;
    el.innerHTML = role === 'user' ? escapeHtml(text) : renderSimpleMarkdown(text);
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return el;
  }

  function renderInitialMessages() {
    messagesEl.innerHTML = '';
    appendMessage(
      'ai',
      "Hey! I'm **SimVerse AI** — ask me anything about the 9 Engineering Mechanics experiments, formulas, live readings, or say **\"take me to friction lab\"**!"
    );
    history.forEach((m) => appendMessage(m.role === 'user' ? 'user' : 'ai', m.text));
  }

  function updateContextUI() {
    const ctx = getContext?.() || {};
    if (ctx.isSimOpen && ctx.activeSim) {
      badge.textContent = `Live Lab · ${ctx.activeSim.title}`;
    } else if (ctx.activeSim) {
      badge.textContent = `${ctx.activeSim.tableLabel} · ${ctx.activeSim.title}`;
    } else {
      badge.textContent = ctx.currentStopLabel || 'SimVerse Classroom';
    }

    const suggestions = ctx.activeSim
      ? [
          `Explain ${ctx.activeSim.title}`,
          'Check my readings',
          'Viva questions',
          'Formula & units',
        ]
      : [
          'What can I explore here?',
          'Take me to Friction lab',
          "Explain Lami's Theorem",
          'Who are the contributors?',
        ];

    chipsEl.innerHTML = '';
    suggestions.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'svai-chip';
      btn.textContent = label;
      btn.addEventListener('click', () => sendMessage(label));
      chipsEl.appendChild(btn);
    });
  }

  function executeActions(text) {
    ACTION_REGEX.lastIndex = 0;
    const actions = [];
    let match;
    while ((match = ACTION_REGEX.exec(text)) !== null) {
      actions.push({
        cmd: (match[1] || '').toLowerCase(),
        arg: (match[2] || '').trim(),
      });
    }
    if (!actions.length) return;

    let didNavigate = false;
    let didSetParam = false;
    const deferredSimActions = [];

    for (const { cmd, arg } of actions) {
      const argLower = arg.toLowerCase();
      if (cmd === 'navigate' && argLower) {
        onNavigate?.(argLower);
        didNavigate = true;
      } else if (cmd === 'launch' && argLower) {
        onLaunchSim?.(argLower);
        didNavigate = true;
      } else if (cmd === 'close_sim') {
        onCloseSim?.();
        didNavigate = true;
      } else if (cmd === 'lighting' && argLower) {
        onSetLighting?.(argLower);
        didNavigate = true;
      } else if (cmd === 'set_param' && arg) {
        const eqIdx = arg.indexOf('=');
        if (eqIdx > 0) {
          const key = arg.slice(0, eqIdx).trim();
          const val = arg.slice(eqIdx + 1).trim();
          onSetSimParam?.(key, val);
          didSetParam = true;
        }
      } else if (cmd === 'sim_action' && arg) {
        deferredSimActions.push(arg);
      }
    }

    if (deferredSimActions.length) {
      const runActions = () => {
        deferredSimActions.forEach((act) => onSimAction?.(act));
      };
      if (didSetParam) window.setTimeout(runActions, 120);
      else runActions();
    }

    // Smoothly close the chat popup whenever a navigation-related action runs so the 3D glide is unobstructed
    if (didNavigate && isOpen) {
      window.setTimeout(() => setOpen(false), 380);
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    root.classList.toggle('is-open', isOpen);
    panel.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) {
      hideVoiceBar();
      updateContextUI();
      if (messagesEl.children.length === 0) {
        renderInitialMessages();
      }
      window.setTimeout(() => inputEl.focus(), 180);
    } else {
      if (isListening && !handsFreeMode) finishVoiceSession('cancel');
      else setInlineVoiceUI(false);
    }
  }

  async function sendMessage(rawText, { silentPopup = false } = {}) {
    const text = String(rawText || '').trim();
    if (!text) return;
    if (isStreaming) {
      inputEl.value = text; // keep it so nothing is silently lost
      return;
    }

    const now = Date.now();
    if (now - lastSendTs < MIN_SEND_INTERVAL_MS) return;
    lastSendTs = now;

    stopSpeaking();
    inputEl.value = '';
    if (!silentPopup) {
      appendMessage('user', text);
    }
    history.push({ role: 'user', text });
    saveHistory(history);

    // 0ms instant fast-path for direct navigation / open-lab / lighting commands
    const isShortDirectCmd =
      text.length <= 72 &&
      !/[?]|\b(explain|why|how|what|formula|viva|check|reading|calculate|help|who|set|change|make|drop|release|run|reset)\b/i.test(text);
    const instantNav = isShortDirectCmd ? matchLocalNavIntent(text) : null;
    if (instantNav) {
      if (silentPopup) {
        showVoicePill(instantNav.reply, 3600);
      } else {
        const el = appendMessage('ai', '');
        const tw = createStreamTypewriter(el, messagesEl);
        tw.finish(instantNav.reply);
      }
      history.push({ role: 'model', text: instantNav.reply });
      saveHistory(history);
      speakChunk(instantNav.reply);
      executeActions(`[[ACTION:${instantNav.action}${instantNav.arg ? ':' + instantNav.arg : ''}]]`);
      window.setTimeout(updateContextUI, 350);
      return;
    }

    const endpoint = String(workerUrl || DEFAULT_WORKER_URL).trim();

    userStoppedStream = false;
    setStreamingUI(true);
    spokenCursor = 0;
    orbWidget.setExpression('thinking');

    const ctx = getContext?.() || {};
    if (ctx.isSimOpen && typeof requestLiveReadings === 'function') {
      try {
        ctx.liveReadings = await requestLiveReadings();
      } catch {
        // ignore
      }
    }

    let aiEl = null;
    let stopThinking = null;
    let typewriter = null;

    if (silentPopup) {
      auroraBar.classList.add('is-active');
      showVoicePill('Thinking…');
    } else {
      aiEl = appendMessage('ai', '');
      stopThinking = mountThinkingLoader(aiEl);
    }

    let fullReply = '';
    let firstTokenSeen = false;
    const controller = new AbortController();
    activeAbort = controller;
    // Idle timeout: restarted on every chunk so long answers are not cut off.
    let timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS + 10000);
    const userTurn = history[history.length - 1];

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-10).map((m) => ({ role: m.role, text: m.text.slice(0, 4000) })),
          context: ctx,
          clientId: getClientId(),
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 429) {
          const wait = errJson.retryAfter || res.headers.get('Retry-After') || 5;
          throw new Error(errJson.error || `Too many requests — please wait ${wait}s.`);
        }
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        window.clearTimeout(timeoutId);
        timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              fullReply += parsed.text;
              const visibleText = fullReply.replace(ACTION_REGEX, '').replace(/\[\[[^\]]*\]?$/, '').trim();
              if (!firstTokenSeen && visibleText) {
                firstTokenSeen = true;
                stopThinking?.();
                stopThinking = null;
                orbWidget.setExpression('speaking');
                if (!silentPopup && aiEl) {
                  typewriter = createStreamTypewriter(aiEl, messagesEl);
                }
              }
              if (visibleText) {
                if (silentPopup) {
                  showVoicePill(visibleText.length > 220 ? `${visibleText.slice(0, 217)}…` : visibleText);
                } else {
                  typewriter?.push(visibleText);
                }
              }
              flushSpeakableSentences(fullReply, false);
            }
          } catch (e) {
            if (e?.message && !e.message.includes('JSON')) throw e;
          }
        }
      }

      stopThinking?.();
      const finalVisible = fullReply.replace(ACTION_REGEX, '').trim() || 'Done!';
      if (silentPopup) {
        showVoicePill(finalVisible.length > 240 ? `${finalVisible.slice(0, 237)}…` : finalVisible, 6500);
      } else if (typewriter) {
        typewriter.finish(finalVisible);
      } else if (aiEl) {
        const tw = createStreamTypewriter(aiEl, messagesEl);
        tw.finish(finalVisible);
      }
      flushSpeakableSentences(fullReply, true);
      executeActions(fullReply);
      history.push({ role: 'model', text: finalVisible });
      saveHistory(history);
      window.setTimeout(updateContextUI, 350);
    } catch (err) {
      stopThinking?.();
      typewriter?.stop();
      if (userStoppedStream) {
        const partial = typewriter?.getVisibleText() || fullReply.replace(ACTION_REGEX, '').trim();
        if (partial) {
          history.push({ role: 'model', text: partial });
          saveHistory(history);
        } else if (aiEl) {
          aiEl.innerHTML = renderSimpleMarkdown('*Stopped.*');
        }
      } else {
        // A failed question must not leave an unanswered turn in history.
        if (history[history.length - 1] === userTurn) {
          history.pop();
          saveHistory(history);
          if (!silentPopup && !inputEl.value) inputEl.value = text;
        }
        const local = isShortDirectCmd ? matchLocalNavIntent(text) : null;
        if (local) {
          if (silentPopup) showVoicePill(local.reply, 3600);
          else if (aiEl) aiEl.innerHTML = renderSimpleMarkdown(local.reply);
          speakChunk(local.reply);
          executeActions(`[[ACTION:${local.action}${local.arg ? ':' + local.arg : ''}]]`);
        } else {
          const msg =
            err?.name === 'AbortError'
              ? 'That took a bit too long—try asking again!'
              : err?.message || "Couldn't reach SimVerse AI right now. Try again in a moment.";
          if (silentPopup) showVoicePill(msg, 3600);
          else if (aiEl) aiEl.innerHTML = renderSimpleMarkdown(msg);
        }
      }
    } finally {
      window.clearTimeout(timeoutId);
      activeAbort = null;
      userStoppedStream = false;
      setStreamingUI(false);
      handsFreeMode = false;
      if (!synth?.speaking && !isListening) {
        orbWidget.setExpression('idle');
      }
    }
  }

  // Event bindings
  closeBtn.addEventListener('click', () => setOpen(false));

  clearBtn.addEventListener('click', () => {
    if (activeAbort) {
      userStoppedStream = true;
      activeAbort.abort();
    }
    stopSpeaking();
    history.length = 0;
    saveHistory(history);
    renderInitialMessages();
  });

  voiceToggleBtn.addEventListener('click', () => {
    voiceRepliesEnabled = !voiceRepliesEnabled;
    voiceToggleBtn.classList.toggle('is-active', voiceRepliesEnabled);
    voiceToggleBtn.innerHTML = voiceRepliesEnabled ? SVG_VOL_ON : SVG_VOL_OFF;
    if (!voiceRepliesEnabled) stopSpeaking();
  });

  micBtn.addEventListener('click', () => startListening(false));

  sendBtn.addEventListener('click', (e) => {
    if (isStreaming) {
      e.preventDefault();
      userStoppedStream = true;
      activeAbort?.abort();
      stopSpeaking();
    }
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isStreaming) return;
    sendMessage(inputEl.value, { silentPopup: false });
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Escape') {
        if (isOpen && isListening) {
          e.stopPropagation();
          finishVoiceSession('cancel');
        } else if (isOpen) {
          e.stopPropagation();
          setOpen(false);
        } else if (isListening || handsFreeMode) {
          e.stopPropagation();
          finishVoiceSession('cancel');
        }
      }
    },
    true
  );

  return {
    show: () => root.classList.add('is-ready'),
    hide: () => {
      setOpen(false);
      hideVoiceBar();
      root.classList.remove('is-ready');
    },
    open: () => setOpen(true),
    close: () => setOpen(false),
    askQuestion: (prompt, { fullscreen = false } = {}) => {
      setOpen(true);
      if (fullscreen) setFullscreen(true);
      window.setTimeout(() => sendMessage(prompt, { silentPopup: false }), 220);
    },
    refreshContext: updateContextUI,
  };
}
