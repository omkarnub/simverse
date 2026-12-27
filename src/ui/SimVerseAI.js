import '../styles/simverse-ai.css';
import { createLiveOrbWidget } from './LiveOrbWidget.js';
import { createGlyphMoundCanvas } from './GlyphMoundCanvas.js';

const DEFAULT_WORKER_URL = 'https://simverse-ai.126omkar4024.workers.dev';
const HISTORY_STORAGE_KEY = 'simverse_ai_history_v1';
const MIN_SEND_INTERVAL_MS = 1000;
const CLIENT_TIMEOUT_MS = 25000;
const HOLD_VOICE_MS = 320;
const ACTION_REGEX = /\[\[ACTION:([a-z_]+)(?::([a-z0-9_-]+))?\]\]/gi;

const THINKING_WORDS = [
  'Thinking...',
  'Analyzing...',
  'Checking lab notes...',
  'Computing...',
  'Almost there...',
];

const SVG_MIC = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`;
const SVG_SEND = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`;
const SVG_VOL_ON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SVG_VOL_OFF = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>`;
const SVG_TRASH = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;
const SVG_CLOSE = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderSimpleMarkdown(text) {
  const safe = escapeHtml(text);
  return safe
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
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
      // Keep crisp typewriter feel while gracefully catching up on fast chunks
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
  };
}

/**
 * Local 0ms fast-path router for direct navigation, lab launch, and lighting switches.
 */
function matchLocalNavIntent(text) {
  const q = text.toLowerCase();
  const isNav = /\b(go to|take me|show|open|launch|jump|navigate|switch|close|exit)\b/.test(q);
  if (!isNav) return null;

  if (/\b(close|exit)\b/.test(q) && /\b(sim|lab|experiment|project)\b/.test(q)) {
    return { action: 'close_sim', arg: '', reply: 'Closing the simulator and bringing you back to the classroom!' };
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
              <span class="svai-voice-transcript" data-voice-transcript>Listening…</span>
              <span class="svai-voice-status">
                <span class="svai-voice-dot"></span>
                <span data-voice-timer>0:00</span>
              </span>
            </div>
            <div class="svai-voice-stage" data-voice-stage>
              <canvas class="svai-gmv-canvas" data-gmv-canvas aria-hidden="true"></canvas>
            </div>
            <button type="button" class="svai-voice-stop" data-voice-stop title="Stop &amp; send" aria-label="Stop listening">
              <span class="svai-voice-stop-sq"></span>
            </button>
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
  let voiceRepliesEnabled = true;
  let isListening = false;
  let handsFreeMode = false;
  let lastSendTs = 0;
  let activeAbort = null;
  let voicePillHideTimer = null;
  const history = loadSavedHistory();

  // Speech Synthesis (TTS)
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  let spokenCursor = 0;

  function showVoicePill(text, autoHideMs = 0) {
    if (voicePillHideTimer) {
      window.clearTimeout(voicePillHideTimer);
      voicePillHideTimer = null;
    }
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
      utter.rate = 1.04;
      utter.pitch = 1.02;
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
  // 1) Native Web Speech API (Chrome/Edge/Safari) with fresh session-guarded instance
  // 2) Live AudioContext RMS meter driving the inline GlyphMound sand-pile at 60fps
  // 3) Seamless MediaRecorder -> Worker Gemini transcription fallback (fixes Brave/Firefox network blocks)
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
  let recordedChunks = [];
  let recorderMime = 'audio/webm';
  let latestTranscript = '';
  let transcriptCommitted = false;
  let voiceTimerInterval = 0;
  let voiceNoticeTimer = 0;
  let maxRecordTimeout = 0;
  let livePollInterval = 0;
  let livePollInFlight = false;
  let speechDetectedSincePoll = false;
  let lastPolledChunkCount = 0;

  // Claude-style word-by-word animated transcript renderer (keeps already-spoken words steady, animates only new words)
  function renderAnimatedTranscript(container, text, placeholder = 'Listening…') {
    const clean = String(text || '').trim();
    if (!clean) {
      if (container.dataset.lastRendered !== '') {
        container.dataset.lastRendered = '';
        container.innerHTML = `<span class="svai-live-placeholder">${escapeHtml(placeholder)}</span>`;
      }
      return;
    }
    if (container.dataset.lastRendered === clean) return;
    container.dataset.lastRendered = clean;

    const words = clean.split(/\s+/);
    const existing = Array.from(container.querySelectorAll('.svai-live-word'));

    // Remove placeholder if present
    const ph = container.querySelector('.svai-live-placeholder');
    if (ph) ph.remove();

    let common = 0;
    while (common < existing.length && common < words.length && existing[common].textContent === words[common]) {
      common++;
    }

    // Remove diverged trailing words
    for (let i = existing.length - 1; i >= common; i--) {
      existing[i].remove();
    }

    // Append newly spoken words with staggered blur-up entrance
    for (let i = common; i < words.length; i++) {
      const span = document.createElement('span');
      span.className = 'svai-live-word';
      span.style.animationDelay = `${Math.min(180, (i - common) * 32)}ms`;
      span.textContent = words[i];
      container.appendChild(span);
    }

    // Smoothly keep newest words visible
    container.scrollLeft = container.scrollWidth;
  }

  function updateLiveTranscriptUI(text, asHandsFree, placeholder = 'Listening…') {
    if (asHandsFree) {
      if (voicePillHideTimer) {
        window.clearTimeout(voicePillHideTimer);
        voicePillHideTimer = null;
      }
      voicePill.classList.add('is-active');
      renderAnimatedTranscript(voicePill, text, placeholder);
    } else {
      renderAnimatedTranscript(voiceTranscriptEl, text, placeholder);
    }
  }

  function showVoiceNotice(msg, autoHideMs = 4500) {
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

  function setInlineVoiceUI(listening, label = 'Listening…') {
    composerEl.classList.toggle('is-listening', listening);
    voiceLayerEl.setAttribute('aria-hidden', String(!listening));
    if (listening) {
      voiceTranscriptEl.dataset.lastRendered = '__init__';
      renderAnimatedTranscript(voiceTranscriptEl, '', label);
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
    speechDetectedSincePoll = false;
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

  async function transcribeRecordedAudio(chunks, mime, asHandsFree) {
    const blob = new Blob(chunks, { type: mime || 'audio/webm' });
    if (blob.size < 600) {
      if (asHandsFree) showVoicePill("Didn't catch anything — hold the orb and speak clearly.", 2600);
      else showVoiceNotice("Didn't catch anything — tap the mic and try again.");
      return;
    }

    if (asHandsFree) {
      auroraBar.classList.add('is-active');
      showVoicePill('Transcribing…');
    } else {
      showVoiceNotice('Transcribing voice…', 0);
    }
    orbWidget.setExpression('thinking');

    try {
      const base64 = await blobToBase64(blob);
      const endpoint = String(workerUrl || DEFAULT_WORKER_URL).trim();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'transcribe',
          audio: { mimeType: mime || 'audio/webm', data: base64 },
        }),
      });
      const json = await res.json().catch(() => ({}));
      showVoiceNotice('');
      if (!res.ok) {
        throw new Error(json.error || `Transcription failed (${res.status})`);
      }
      const text = String(json.transcript || '').trim();
      if (!text) {
        if (asHandsFree) showVoicePill("Didn't catch any speech — hold the orb to try again.", 2600);
        else showVoiceNotice("Didn't catch any speech — tap mic and try again.");
        orbWidget.setExpression('idle');
        return;
      }
      sendMessage(text, { silentPopup: asHandsFree });
    } catch (err) {
      const msg = err?.message || 'Could not transcribe voice right now.';
      if (asHandsFree) showVoicePill(msg, 3000);
      else showVoiceNotice(msg);
      orbWidget.setExpression('idle');
    }
  }

  function startRollingLiveTranscription(sessionId, asHandsFree) {
    if (livePollInterval) return;
    livePollInterval = window.setInterval(async () => {
      if (sessionId !== voiceSessionSeq || !isListening) return;
      if (livePollInFlight || !speechDetectedSincePoll) return;
      if (recordedChunks.length === 0 || recordedChunks.length === lastPolledChunkCount) return;

      livePollInFlight = true;
      speechDetectedSincePoll = false;
      const snapshotCount = recordedChunks.length;
      const snapshotBlob = new Blob(recordedChunks, { type: recorderMime || 'audio/webm' });

      try {
        if (snapshotBlob.size < 1200) return;
        const base64 = await blobToBase64(snapshotBlob);
        if (sessionId !== voiceSessionSeq || !isListening) return;
        const endpoint = String(workerUrl || DEFAULT_WORKER_URL).trim();
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'transcribe',
            audio: { mimeType: recorderMime || 'audio/webm', data: base64 },
          }),
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        if (sessionId !== voiceSessionSeq || !isListening) return;
        const text = String(json.transcript || '').trim();
        lastPolledChunkCount = snapshotCount;
        if (text) {
          latestTranscript = text;
          glyphMound.pulse();
          updateLiveTranscriptUI(text, asHandsFree);
        }
      } catch {
        // ignore transient poll error; next poll or final pass will catch it
      } finally {
        livePollInFlight = false;
      }
    }, 1450);
  }

  function finishVoiceSession({ cancel = false, useRecorder = false } = {}) {
    const wasHandsFree = handsFreeMode;
    const capturedText = latestTranscript.trim();
    const rec = activeRecorder;
    const chunksRef = recordedChunks;
    const mimeRef = recorderMime;

    // Invalidate current session so late callbacks are ignored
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
        if (cancel) r.abort();
        else r.stop();
      } catch {
        // ignore
      }
    }

    activeRecorder = null;
    recordedChunks = [];
    lastPolledChunkCount = 0;
    speechDetectedSincePoll = false;
    latestTranscript = '';

    setInlineVoiceUI(false);
    if (wasHandsFree && (cancel || (!capturedText && !useRecorder))) {
      hideVoiceBar();
    } else if (!isStreaming && !wasHandsFree) {
      orbWidget.setExpression('idle');
    }

    if (rec && rec.state !== 'inactive') {
      if (cancel || !useRecorder) {
        try {
          rec.onstop = null;
          rec.stop();
        } catch {}
        cleanupAudioResources();
      } else {
        rec.onstop = () => {
          cleanupAudioResources();
          transcribeRecordedAudio(chunksRef, mimeRef, wasHandsFree);
        };
        try {
          rec.stop();
        } catch {
          cleanupAudioResources();
        }
        return;
      }
    } else {
      cleanupAudioResources();
    }

    if (!cancel && capturedText && !transcriptCommitted) {
      transcriptCommitted = true;
      sendMessage(capturedText, { silentPopup: wasHandsFree });
    }
  }

  async function startListening(asHandsFree = false) {
    if (!voiceSupported) {
      showVoiceNotice('Voice input is not supported in this browser.');
      return;
    }
    if (isListening) {
      // Clicking Stop or tapping mic again finishes & sends cleanly
      const hasText = latestTranscript.trim().length > 0;
      finishVoiceSession({ cancel: false, useRecorder: !hasText && Boolean(activeRecorder) });
      return;
    }

    const sessionId = ++voiceSessionSeq;
    isListening = true;
    handsFreeMode = asHandsFree;
    latestTranscript = '';
    transcriptCommitted = false;
    recordedChunks = [];
    showVoiceNotice('');
    stopSpeaking();

    if (asHandsFree) {
      voiceRepliesEnabled = true;
      voiceToggleBtn.classList.add('is-active');
      voiceToggleBtn.innerHTML = SVG_VOL_ON;
      auroraBar.classList.add('is-active');
      orbWrap.classList.add('is-voice-active');
      showVoicePill('Listening…');
    } else {
      setInlineVoiceUI(true, 'Listening…');
    }
    orbWidget.setExpression('listening');

    const startedAt = Date.now();
    voiceTimerInterval = window.setInterval(() => {
      if (sessionId !== voiceSessionSeq || !isListening) return;
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      voiceTimerEl.textContent = `0:${String(Math.min(59, secs)).padStart(2, '0')}`;
    }, 250);

    // Auto-stop at 25s so audio stays lightweight
    maxRecordTimeout = window.setTimeout(() => {
      if (sessionId === voiceSessionSeq && isListening) {
        const hasText = latestTranscript.trim().length > 0;
        finishVoiceSession({ cancel: false, useRecorder: !hasText && Boolean(activeRecorder) });
      }
    }, 25000);

    // 1. Acquire live mic stream for real-time GlyphMound RMS + MediaRecorder fallback
    let micStream = null;
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (sessionId !== voiceSessionSeq) return;
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          finishVoiceSession({ cancel: true });
          const msg = 'Microphone blocked — allow mic access in your browser address bar.';
          if (asHandsFree) showVoicePill(msg, 3400);
          else showVoiceNotice(msg);
          return;
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          finishVoiceSession({ cancel: true });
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
      // Live RMS audio analyser -> drives GlyphMound smoothly at 60fps
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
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
            if (rms > 0.018) speechDetectedSincePoll = true;
            glyphMound.setEnergy(Math.min(1, rms * 4.2));
            activeMeterRaf = requestAnimationFrame(pumpMeter);
          };
          activeMeterRaf = requestAnimationFrame(pumpMeter);
        }
      } catch {
        // fallback to organic GlyphMound animation
      }

      // Start MediaRecorder in parallel so if Web Speech fails (Brave/Firefox), we lose zero audio!
      if (typeof window.MediaRecorder !== 'undefined') {
        try {
          const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
          const chosen = preferred.find((m) => window.MediaRecorder.isTypeSupported?.(m)) || '';
          recorderMime = chosen || 'audio/webm';
          const rec = chosen ? new MediaRecorder(micStream, { mimeType: chosen }) : new MediaRecorder(micStream);
          rec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) recordedChunks.push(e.data);
          };
          rec.start(250);
          activeRecorder = rec;
        } catch {
          activeRecorder = null;
        }
      }
    }

    // 2. Start fresh Web Speech Recognition if available and not known-blocked
    if (SpeechRec && !webSpeechBlocked) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = false;
        activeRecognition = rec;

        rec.onresult = (event) => {
          if (sessionId !== voiceSessionSeq) return;
          let full = '';
          let isFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            full += event.results[i][0].transcript;
            if (event.results[i].isFinal) isFinal = true;
          }
          const clean = full.trim();
          if (clean) {
            latestTranscript = clean;
            glyphMound.pulse();
            updateLiveTranscriptUI(clean, handsFreeMode);
          }
          if (isFinal && clean) {
            finishVoiceSession({ cancel: false, useRecorder: false });
          }
        };

        rec.onerror = (event) => {
          if (sessionId !== voiceSessionSeq) return;
          const code = event?.error || '';
          if (code === 'network' || code === 'service-not-allowed') {
            // Brave or blocked speech service: seamlessly continue recording via MediaRecorder!
            webSpeechBlocked = true;
            activeRecognition = null;
            if (activeRecorder) {
              startRollingLiveTranscription(sessionId, asHandsFree);
              return;
            }
          }
          if (code === 'no-speech' && activeRecorder && Date.now() - startedAt < 1800) {
            // Ignore premature no-speech fire right after opening; keep recording cleanly
            return;
          }
          if (code === 'not-allowed' || code === 'audio-capture') {
            finishVoiceSession({ cancel: true });
            const msg = 'Microphone access blocked — allow mic permission and try again.';
            if (asHandsFree) showVoicePill(msg, 3200);
            else showVoiceNotice(msg);
            return;
          }
          // For other errors, fall back to recorded audio if we have it
          if (activeRecorder && recordedChunks.length > 0 && Date.now() - startedAt > 900) {
            finishVoiceSession({ cancel: false, useRecorder: true });
          } else if (!activeRecorder) {
            finishVoiceSession({ cancel: true });
            const msg = "Didn't catch that — tap mic to try again.";
            if (asHandsFree) showVoicePill(msg, 2400);
            else showVoiceNotice(msg);
          }
        };

        rec.onend = () => {
          if (sessionId !== voiceSessionSeq) return;
          // If Web Speech ended cleanly while we switched to MediaRecorder fallback, stay open!
          if (webSpeechBlocked && activeRecorder) return;
          if (latestTranscript.trim()) {
            finishVoiceSession({ cancel: false, useRecorder: false });
          } else if (activeRecorder && Date.now() - startedAt < 900) {
            // Browser ended recognition almost instantly (classic Brave/Chromium quirk) — stay open with MediaRecorder!
            webSpeechBlocked = true;
            activeRecognition = null;
            startRollingLiveTranscription(sessionId, asHandsFree);
          } else if (activeRecorder && recordedChunks.length > 0) {
            finishVoiceSession({ cancel: false, useRecorder: true });
          } else {
            finishVoiceSession({ cancel: true });
          }
        };

        rec.start();
      } catch {
        // Fallback smoothly to MediaRecorder if rec.start() throws
        activeRecognition = null;
        if (activeRecorder) {
          startRollingLiveTranscription(sessionId, asHandsFree);
        } else {
          finishVoiceSession({ cancel: true });
        }
      }
    } else if (activeRecorder) {
      startRollingLiveTranscription(sessionId, asHandsFree);
    } else {
      finishVoiceSession({ cancel: true });
      showVoiceNotice('Voice input unavailable in this browser.');
    }
  }

  voiceStopBtn.addEventListener('click', () => {
    if (!isListening) return;
    const hasUnpolledAudio = Boolean(activeRecorder) && (webSpeechBlocked || !SpeechRec) && recordedChunks.length > lastPolledChunkCount;
    const hasText = latestTranscript.trim().length > 0;
    finishVoiceSession({ cancel: false, useRecorder: hasUnpolledAudio || (!hasText && Boolean(activeRecorder)) });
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
      // User held to activate voice: keep listening until they finish speaking
      holdTriggered = false;
      return;
    }
    // Quick tap: if currently in hands-free voice, stop it; otherwise open chat popup
    if (isListening && handsFreeMode) {
      const hasText = latestTranscript.trim().length > 0;
      finishVoiceSession({ cancel: false, useRecorder: !hasText && Boolean(activeRecorder) });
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
      "Hey! I'm **SimVerse AI** — ask me anything about the 9 Engineering Mechanics experiments, formulas, readings, or say **\"take me to friction lab\"**!"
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
    let match;
    while ((match = ACTION_REGEX.exec(text)) !== null) {
      const cmd = (match[1] || '').toLowerCase();
      const arg = (match[2] || '').toLowerCase();
      if (cmd === 'navigate' && arg) onNavigate?.(arg);
      else if (cmd === 'launch' && arg) {
        onLaunchSim?.(arg);
        if (isOpen) window.setTimeout(() => setOpen(false), 650);
      } else if (cmd === 'close_sim') onCloseSim?.();
      else if (cmd === 'lighting' && arg) onSetLighting?.(arg);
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
      window.setTimeout(() => inputEl.focus(), 140);
    } else {
      if (isListening && !handsFreeMode) finishVoiceSession({ cancel: true });
      else setInlineVoiceUI(false);
    }
  }

  async function sendMessage(rawText, { silentPopup = false } = {}) {
    const text = String(rawText || '').trim();
    if (!text || isStreaming) return;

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
      !/[?]|\b(explain|why|how|what|formula|viva|check|reading|calculate|help|who)\b/i.test(text);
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

    isStreaming = true;
    sendBtn.disabled = true;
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
    const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-10),
          context: ctx,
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
              const visibleText = fullReply.replace(ACTION_REGEX, '').trim();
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
      const local = matchLocalNavIntent(text);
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
    } finally {
      window.clearTimeout(timeoutId);
      activeAbort = null;
      isStreaming = false;
      sendBtn.disabled = false;
      handsFreeMode = false;
      if (!synth?.speaking && !isListening) {
        orbWidget.setExpression('idle');
      }
    }
  }

  // Event bindings
  closeBtn.addEventListener('click', () => setOpen(false));

  clearBtn.addEventListener('click', () => {
    if (activeAbort) activeAbort.abort();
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

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(inputEl.value, { silentPopup: false });
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Escape') {
        if (isOpen && isListening) {
          e.stopPropagation();
          finishVoiceSession({ cancel: true });
        } else if (isOpen) {
          e.stopPropagation();
          setOpen(false);
        } else if (isListening || handsFreeMode) {
          e.stopPropagation();
          finishVoiceSession({ cancel: true });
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
    refreshContext: updateContextUI,
  };
}
