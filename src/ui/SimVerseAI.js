import '../styles/simverse-ai.css';

const DEFAULT_WORKER_URL = 'https://simverse-ai.126omkar4024.workers.dev';
const HISTORY_STORAGE_KEY = 'simverse_ai_history_v1';
const MIN_SEND_INTERVAL_MS = 1200;
const CLIENT_TIMEOUT_MS = 25000;
const ACTION_REGEX = /\[\[ACTION:([a-z_]+)(?::([a-z0-9_-]+))?\]\]/gi;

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
 * Local fallback router so voice/text navigation works even when completely offline.
 */
function matchLocalNavIntent(text) {
  const q = text.toLowerCase();
  const isNav = /\b(go to|take me|show|open|launch|jump|navigate|switch|close|exit)\b/.test(q);
  if (!isNav) return null;

  if (/\b(close|exit)\b/.test(q) && /\b(sim|lab|experiment|project)\b/.test(q)) {
    return { action: 'close_sim', arg: '', reply: 'Closing the active simulator and returning to the classroom.' };
  }
  if (/\bmorning\b/.test(q)) {
    return { action: 'lighting', arg: 'morning', reply: 'Switching classroom lighting to Clear Morning.' };
  }
  if (/\b(golden|afternoon|sunset)\b/.test(q)) {
    return { action: 'lighting', arg: 'golden', reply: 'Switching classroom lighting to Golden Afternoon.' };
  }
  if (/\b(register|index|book)\b/.test(q)) {
    return { action: 'navigate', arg: 'register', reply: 'Taking you to the Lab Register on the podium.' };
  }
  if (/\b(board|chalkboard|greenboard)\b/.test(q)) {
    return { action: 'navigate', arg: 'board', reply: 'Moving to the front chalkboard.' };
  }
  if (/\b(contributor|team|credit)\b/.test(q)) {
    return { action: 'navigate', arg: 'contributors', reply: 'Flying to the Contributors board.' };
  }

  const simAliases = [
    ['lami-theorem', /\blami|table\s*0?1\b/],
    ['polygon-forces', /\bpolygon|table\s*0?2\b/],
    ['bell-crank-lever', /\bbell|crank|lever|moment|table\s*0?3\b/],
    ['simply-supported-beam', /\bbeam|table\s*0?4\b/],
    ['friction', /\bfriction|incline|table\s*0?5\b/],
    ['projectile-motion', /\bprojectile|table\s*0?6\b/],
    ['restitution', /\brestitution|impulse|momentum|table\s*0?7\b/],
    ['truss-reactions', /\btruss|table\s*0?8\b/],
    ['icr-slider-crank', /\bicr|slider|table\s*0?9\b/],
  ];

  // Pure "just look at the desk" stays on desk; otherwise "take me to / go to / open X lab" flies smoothly AND opens it!
  const deskOnly = /\b(just look|only look|desk only|don't open|do not open)\b/.test(q);
  for (const [id, re] of simAliases) {
    if (re.test(q)) {
      const pretty = id.replace(/-/g, ' ');
      if (!deskOnly && id !== 'projectile-motion') {
        return { action: 'launch', arg: id, reply: `Taking you over to ${pretty} and opening the experiment.` };
      }
      return { action: 'navigate', arg: id, reply: `Flying over to ${pretty}.` };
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
    // ignore quota/private-mode errors
  }
}

/**
 * Mounts the voice-enabled SimVerse AI floating assistant.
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
  const root = document.createElement('div');
  root.className = 'svai-root';
  root.innerHTML = `
    <button type="button" class="svai-launcher" aria-label="Open SimVerse AI">
      <span class="svai-launcher-dot"></span>
      <span>SimVerse AI</span>
      <span class="svai-launcher-mic" data-quick-mic="1" title="Ask with voice">${SVG_MIC}</span>
    </button>

    <section class="svai-panel" role="dialog" aria-label="SimVerse AI Assistant" aria-hidden="true">
      <header class="svai-header">
        <div class="svai-title-wrap">
          <div class="svai-title-row">
            <span class="svai-launcher-dot"></span>
            <span>SimVerse AI</span>
          </div>
          <div class="svai-context-badge" data-context-badge>Classroom Overview</div>
        </div>
        <div class="svai-header-actions">
          <button type="button" class="svai-icon-btn is-active" data-voice-toggle title="Toggle voice replies" aria-label="Toggle voice replies">${SVG_VOL_ON}</button>
          <button type="button" class="svai-icon-btn" data-clear title="Clear chat" aria-label="Clear chat">${SVG_TRASH}</button>
          <button type="button" class="svai-icon-btn" data-close title="Close (Esc)" aria-label="Close SimVerse AI">${SVG_CLOSE}</button>
        </div>
      </header>

      <div class="svai-messages" data-messages></div>
      <div class="svai-chips" data-chips></div>

      <form class="svai-input-bar" data-form>
        <input class="svai-input" data-input type="text" placeholder="Ask about any experiment, reading, or say 'go to friction'..." autocomplete="off" />
        <button type="button" class="svai-mic-btn" data-mic title="Speak" aria-label="Voice input">${SVG_MIC}</button>
        <button type="submit" class="svai-send-btn" data-send title="Send" aria-label="Send message">${SVG_SEND}</button>
      </form>
    </section>
  `;
  document.body.appendChild(root);

  const launcher = root.querySelector('.svai-launcher');
  const quickMic = root.querySelector('[data-quick-mic]');
  const panel = root.querySelector('.svai-panel');
  const badge = root.querySelector('[data-context-badge]');
  const voiceToggleBtn = root.querySelector('[data-voice-toggle]');
  const clearBtn = root.querySelector('[data-clear]');
  const closeBtn = root.querySelector('[data-close]');
  const messagesEl = root.querySelector('[data-messages]');
  const chipsEl = root.querySelector('[data-chips]');
  const formEl = root.querySelector('[data-form]');
  const inputEl = root.querySelector('[data-input]');
  const micBtn = root.querySelector('[data-mic]');
  const sendBtn = root.querySelector('[data-send]');

  // Prevent scroll/touch inside popup from scrolling the 3D classroom
  ['wheel', 'touchmove'].forEach((evt) => {
    panel.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  });

  let isOpen = false;
  let isStreaming = false;
  let voiceRepliesEnabled = true;
  let isListening = false;
  let lastSendTs = 0;
  let activeAbort = null;
  const history = loadSavedHistory();

  // Speech Synthesis (TTS) sentence queue
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  let spokenCursor = 0;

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
      utter.rate = 1.03;
      utter.pitch = 1.0;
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

  // Speech Recognition (STT)
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  if (!SpeechRec) {
    micBtn.style.display = 'none';
    quickMic.style.display = 'none';
  } else {
    recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => {
      isListening = true;
      micBtn.classList.add('is-listening');
      inputEl.placeholder = 'Listening...';
      stopSpeaking();
    };

    recognition.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }
      inputEl.value = transcript.trim();
      if (isFinal && inputEl.value) {
        sendMessage(inputEl.value);
      }
    };

    recognition.onerror = () => {
      isListening = false;
      micBtn.classList.remove('is-listening');
      inputEl.placeholder = "Ask about any experiment, reading, or say 'go to friction'...";
    };

    recognition.onend = () => {
      isListening = false;
      micBtn.classList.remove('is-listening');
      inputEl.placeholder = "Ask about any experiment, reading, or say 'go to friction'...";
    };
  }

  function toggleListening() {
    if (!recognition) return;
    if (isListening) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch {
        // ignore double-start
      }
    }
  }

  function appendMessage(role, text) {
    const el = document.createElement('div');
    el.className = `svai-msg ${role === 'user' ? 'is-user' : role === 'system' ? 'is-system' : 'is-ai'}`;
    el.innerHTML = role === 'user' ? escapeHtml(text) : renderSimpleMarkdown(text);
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return el;
  }

  function renderInitialMessages() {
    messagesEl.innerHTML = '';
    appendMessage(
      'ai',
      "Hi! I'm **SimVerse AI**. Ask me to explain any experiment, check your readings, quiz you for viva, or navigate around the classroom—by typing or voice."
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
        // Fold open chat drawer back to the persistent corner pill so the simulator opens unobstructed
        window.setTimeout(() => setOpen(false), 650);
      }
      else if (cmd === 'close_sim') onCloseSim?.();
      else if (cmd === 'lighting' && arg) onSetLighting?.(arg);
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    root.classList.toggle('is-open', isOpen);
    panel.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) {
      updateContextUI();
      if (messagesEl.children.length === 0) {
        renderInitialMessages();
      }
      window.setTimeout(() => inputEl.focus(), 140);
    } else {
      if (isListening) recognition?.stop();
    }
  }

  async function sendMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || isStreaming) return;

    const now = Date.now();
    if (now - lastSendTs < MIN_SEND_INTERVAL_MS) return;
    lastSendTs = now;

    stopSpeaking();
    inputEl.value = '';
    appendMessage('user', text);
    history.push({ role: 'user', text });
    saveHistory(history);

    // 0ms instant fast-path for direct navigation / open-lab / lighting commands (no network wait!)
    const isShortDirectCmd = text.length <= 72 && !/[?]|\b(explain|why|how|what|formula|viva|check|reading|calculate|help)\b/i.test(text);
    const instantNav = isShortDirectCmd ? matchLocalNavIntent(text) : null;
    if (instantNav) {
      appendMessage('ai', instantNav.reply);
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

    const ctx = getContext?.() || {};
    if (ctx.isSimOpen && typeof requestLiveReadings === 'function') {
      try {
        ctx.liveReadings = await requestLiveReadings();
      } catch {
        // ignore if sim doesn't expose readings yet
      }
    }

    const aiEl = appendMessage('ai', '…');
    let fullReply = '';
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
              aiEl.innerHTML = renderSimpleMarkdown(visibleText || '…');
              messagesEl.scrollTop = messagesEl.scrollHeight;
              flushSpeakableSentences(fullReply, false);
            }
          } catch (e) {
            if (e?.message && !e.message.includes('JSON')) throw e;
          }
        }
      }

      const finalVisible = fullReply.replace(ACTION_REGEX, '').trim();
      aiEl.innerHTML = renderSimpleMarkdown(finalVisible || 'Done!');
      flushSpeakableSentences(fullReply, true);
      executeActions(fullReply);
      history.push({ role: 'model', text: finalVisible });
      saveHistory(history);
      window.setTimeout(updateContextUI, 350);
    } catch (err) {
      // Offline / error fallback for navigation commands
      const local = matchLocalNavIntent(text);
      if (local) {
        aiEl.innerHTML = renderSimpleMarkdown(local.reply);
        speakChunk(local.reply);
        executeActions(`[[ACTION:${local.action}${local.arg ? ':' + local.arg : ''}]]`);
      } else if (err?.name === 'AbortError') {
        aiEl.innerHTML = renderSimpleMarkdown('Request timed out—please try asking again.');
      } else {
        aiEl.innerHTML = renderSimpleMarkdown(
          `${err?.message || "Couldn't reach SimVerse AI right now. Try again in a moment."}`
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      activeAbort = null;
      isStreaming = false;
      sendBtn.disabled = false;
    }
  }

  // Event bindings
  launcher.addEventListener('click', (e) => {
    const clickedMic = e.target.closest('[data-quick-mic]');
    setOpen(true);
    if (clickedMic) {
      window.setTimeout(() => toggleListening(), 220);
    }
  });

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

  micBtn.addEventListener('click', toggleListening);

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(inputEl.value);
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen) {
      e.stopPropagation();
      setOpen(false);
    }
  }, true);

  return {
    show: () => root.classList.add('is-ready'),
    hide: () => {
      setOpen(false);
      root.classList.remove('is-ready');
    },
    open: () => setOpen(true),
    close: () => setOpen(false),
    refreshContext: updateContextUI,
  };
}
