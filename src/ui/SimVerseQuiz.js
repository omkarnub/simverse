import '../styles/simverse-quiz.css';
import { SIMS } from '../config/sims.js';
import { QUIZ_BANK } from '../data/quizBank.js';

const DEFAULT_WORKER_URL = 'https://simverse-ai.126omkar4024.workers.dev';
const PROGRESS_KEY = 'simverse_quiz_progress_v1';
const SEEN_STEMS_KEY = 'simverse_quiz_seen_v1';
const QUIZ_FETCH_TIMEOUT_MS = 14000;

const SVG_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const SVG_BACK = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatMathText(str) {
  return escapeHtml(str)
    .replace(/\b([A-Za-z0-9/]+)\^(-?[0-9A-Za-z]+)\b/g, '$1<sup>$2</sup>')
    .replace(/\b([A-Za-z])_([A-Za-z0-9]{1,4})\b/g, '$1<sub>$2</sub>')
    .replace(/\b(omega|theta|alpha|beta|gamma|mu)_([A-Za-z0-9]{1,5})\b/gi, '$1<sub>$2</sub>');
}

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadProgress() {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProgress(data) {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function loadSeenStems() {
  try {
    const raw = window.localStorage.getItem(SEEN_STEMS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch {
    return [];
  }
}

function recordSeenStems(questions) {
  try {
    const prev = loadSeenStems();
    const next = [...prev, ...questions.map((q) => String(q.question || '').slice(0, 80))].slice(-40);
    window.localStorage.setItem(SEEN_STEMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function getMasteryBadge(pct) {
  if (pct >= 90) return { label: 'Mastered', isMaster: true };
  if (pct >= 70) return { label: `${pct}% Best`, isMaster: false };
  if (pct > 0) return { label: `${pct}%`, isMaster: false };
  return null;
}

function randomizeOptionOrder(q) {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
  const mixed = shuffle(indexed);
  return {
    ...q,
    options: mixed.map((o) => o.text),
    correctIndex: mixed.findIndex((o) => o.isCorrect),
  };
}

function sanitizeQuestion(raw, fallbackTopic) {
  if (!raw || typeof raw !== 'object') return null;
  const question = String(raw.question || '').trim();
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => String(o || '').trim()).filter(Boolean)
    : [];
  const correctIndex = Number(raw.correctIndex);
  const explanation = String(raw.explanation || '').trim();
  if (!question || options.length !== 4) return null;
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) return null;
  const uniq = new Set(options.map((o) => o.toLowerCase()));
  if (uniq.size < 4) return null;
  return {
    question,
    options,
    correctIndex,
    explanation: explanation || 'Check the equilibrium/kinematic governing equation for this experiment.',
    topic: String(raw.topic || fallbackTopic || 'Engineering Mechanics').trim(),
    simId: raw.simId || null,
  };
}

function pickLocalFallbackQuestions(simId, difficulty, count, excludeQuestions = []) {
  const excludeSet = new Set(excludeQuestions.map((q) => String(q.question || '').toLowerCase().slice(0, 60)));
  let pool = [];

  if (simId === 'mixed') {
    for (const sim of SIMS) {
      const items = (QUIZ_BANK[sim.id] || []).map((q) => ({ ...q, simId: sim.id }));
      pool.push(...items);
    }
  } else {
    pool = (QUIZ_BANK[simId] || []).map((q) => ({ ...q, simId }));
  }

  // Filter out any already included in this round
  pool = pool.filter((q) => !excludeSet.has(String(q.question || '').toLowerCase().slice(0, 60)));

  // Prioritize matching difficulty first, then adjacent difficulties so we always hit `count`
  const exactDiff = shuffle(pool.filter((q) => q.difficulty === difficulty));
  const otherDiff = shuffle(pool.filter((q) => q.difficulty !== difficulty));
  const combined = [...exactDiff, ...otherDiff];

  // For mixed mode, spread across distinct labs first
  if (simId === 'mixed') {
    const picked = [];
    const usedLabs = new Set();
    for (const q of combined) {
      if (picked.length >= count) break;
      if (!usedLabs.has(q.simId)) {
        picked.push(randomizeOptionOrder(q));
        usedLabs.add(q.simId);
      }
    }
    for (const q of combined) {
      if (picked.length >= count) break;
      if (!picked.some((p) => p.id === q.id)) {
        picked.push(randomizeOptionOrder(q));
      }
    }
    return picked;
  }

  return combined.slice(0, count).map(randomizeOptionOrder);
}

/**
 * Mounts the frosted-glass SimVerse Viva & Quiz modal.
 */
export function initSimVerseQuiz({
  workerUrl = import.meta.env.VITE_SIMVERSE_AI_URL || DEFAULT_WORKER_URL,
  onJumpToLab,
  onAskAI,
  onOpenChange,
} = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'svq-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'SimVerse Viva & Quiz');
  backdrop.setAttribute('aria-hidden', 'true');

  backdrop.innerHTML = `
    <div class="svq-modal">
      <header class="svq-header">
        <div class="svq-header-left">
          <span class="svq-kicker" data-kicker>SIMVERSE · VIVA & QUIZ</span>
          <h2 class="svq-title" data-title>Choose an Experiment</h2>
        </div>
        <div class="svq-header-right">
          <button type="button" class="svq-icon-btn" data-back title="Back to lab picker" aria-label="Back to lab picker" style="display:none">${SVG_BACK}</button>
          <button type="button" class="svq-icon-btn" data-close title="Close (Esc)" aria-label="Close Quiz">${SVG_CLOSE}</button>
        </div>
      </header>
      <div class="svq-body" data-body></div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const kickerEl = backdrop.querySelector('[data-kicker]');
  const titleEl = backdrop.querySelector('[data-title]');
  const backBtn = backdrop.querySelector('[data-back]');
  const closeBtn = backdrop.querySelector('[data-close]');
  const bodyEl = backdrop.querySelector('[data-body]');

  ['wheel', 'touchmove'].forEach((evt) => {
    backdrop.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  });

  let isOpen = false;
  let view = 'picker'; // 'picker' | 'loading' | 'active' | 'scorecard'
  let selectedDifficulty = 'medium'; // 'easy' | 'medium' | 'hard'
  let selectedCount = 5; // 5 | 10
  let timerEnabled = false;

  let activeSimId = 'mixed';
  let activeLabTitle = 'Mixed All-9 Mega Quiz';
  let questions = [];
  let currentIdx = 0;
  let answers = []; // { selectedIndex, correct, timedOut }
  let timerInterval = 0;
  let secondsLeft = 0;
  let activeFetchAbort = null;

  function clearQuestionTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = 0;
    }
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    backdrop.classList.toggle('is-open', isOpen);
    backdrop.setAttribute('aria-hidden', String(!isOpen));
    onOpenChange?.(isOpen);
    if (!isOpen) {
      clearQuestionTimer();
      activeFetchAbort?.abort();
      activeFetchAbort = null;
    }
  }

  function getSecondsForDifficulty(diff) {
    if (diff === 'easy') return 30;
    if (diff === 'hard') return 60;
    return 45;
  }

  async function fetchFreshQuestions(simId, difficulty, count) {
    activeFetchAbort?.abort();
    const controller = new AbortController();
    activeFetchAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), QUIZ_FETCH_TIMEOUT_MS);

    const sim = SIMS.find((s) => s.id === simId);
    const avoidStems = loadSeenStems().slice(-18);
    const seed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    let validQuestions = [];
    try {
      const endpoint = String(workerUrl || DEFAULT_WORKER_URL).trim();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'quiz',
          simId,
          difficulty,
          count,
          avoidStems,
          seed,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const rawList = Array.isArray(data?.questions) ? data.questions : [];
        for (const item of rawList) {
          const clean = sanitizeQuestion(item, sim?.title || 'Engineering Mechanics');
          if (clean) validQuestions.push(randomizeOptionOrder(clean));
          if (validQuestions.length >= count) break;
        }
      }
    } catch {
      // Silently fall through to local bank — zero visible error or offline badge
    } finally {
      window.clearTimeout(timeoutId);
      if (activeFetchAbort === controller) activeFetchAbort = null;
    }

    // Seamlessly top up any missing slots (or full round) from the 90-question curated bank
    if (validQuestions.length < count) {
      const needed = count - validQuestions.length;
      const fallback = pickLocalFallbackQuestions(simId, difficulty, needed, validQuestions);
      validQuestions = [...validQuestions, ...fallback];
    }

    recordSeenStems(validQuestions);
    return validQuestions.slice(0, count);
  }

  function renderPicker() {
    clearQuestionTimer();
    view = 'picker';
    kickerEl.textContent = 'SIMVERSE · VIVA & QUIZ';
    titleEl.textContent = 'Engineering Mechanics Quiz';
    backBtn.style.display = 'none';

    const progress = loadProgress();
    const mixedBest = progress.mixed?.bestPct || 0;
    const mixedBadge = getMasteryBadge(mixedBest);

    bodyEl.innerHTML = `
      <div class="svq-controls-bar">
        <div class="svq-ctrl-group">
          <span class="svq-ctrl-label">Difficulty</span>
          <div class="svq-seg" data-diff-group>
            <button type="button" class="svq-seg-btn ${selectedDifficulty === 'easy' ? 'is-active' : ''}" data-diff="easy">Easy</button>
            <button type="button" class="svq-seg-btn ${selectedDifficulty === 'medium' ? 'is-active' : ''}" data-diff="medium">Medium</button>
            <button type="button" class="svq-seg-btn ${selectedDifficulty === 'hard' ? 'is-active' : ''}" data-diff="hard">Hard</button>
          </div>
        </div>
        <div class="svq-ctrl-group">
          <span class="svq-ctrl-label">Questions</span>
          <div class="svq-seg" data-count-group>
            <button type="button" class="svq-seg-btn ${selectedCount === 5 ? 'is-active' : ''}" data-count="5">5</button>
            <button type="button" class="svq-seg-btn ${selectedCount === 10 ? 'is-active' : ''}" data-count="10">10</button>
          </div>
        </div>
        <div class="svq-ctrl-group">
          <span class="svq-ctrl-label">Timer</span>
          <div class="svq-seg" data-timer-group>
            <button type="button" class="svq-seg-btn ${!timerEnabled ? 'is-active' : ''}" data-timer="off">Off</button>
            <button type="button" class="svq-seg-btn ${timerEnabled ? 'is-active' : ''}" data-timer="on">On</button>
          </div>
        </div>
      </div>

      <button type="button" class="svq-mega-card" data-start-sim="mixed">
        <div>
          <div class="svq-mega-title">Mixed All-9 Mega Quiz</div>
          <div class="svq-mega-sub">Rapid-fire mix across Statics, Beams, Friction, Collisions, Trusses & ICR</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          ${mixedBadge ? `<span class="svq-badge ${mixedBadge.isMaster ? 'is-master' : ''}">${mixedBadge.label}</span>` : ''}
          <span class="svq-btn svq-btn--primary" style="pointer-events:none;padding:7px 14px;">Start ↗</span>
        </div>
      </button>

      <div class="svq-lab-grid">
        ${SIMS.map((sim) => {
          const bestPct = progress[sim.id]?.bestPct || 0;
          const badge = getMasteryBadge(bestPct);
          return `
            <button type="button" class="svq-lab-card" data-start-sim="${sim.id}">
              <div class="svq-lab-top">
                <span class="svq-lab-num">${sim.tableLabel}</span>
                ${badge ? `<span class="svq-badge ${badge.isMaster ? 'is-master' : ''}">${badge.label}</span>` : ''}
              </div>
              <div class="svq-lab-name">${escapeHtml(sim.title)}</div>
              <div class="svq-lab-unit">${escapeHtml(sim.unit)}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    bodyEl.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDifficulty = btn.dataset.diff;
        renderPicker();
      });
    });
    bodyEl.querySelectorAll('[data-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCount = Number(btn.dataset.count) === 10 ? 10 : 5;
        renderPicker();
      });
    });
    bodyEl.querySelectorAll('[data-timer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timerEnabled = btn.dataset.timer === 'on';
        renderPicker();
      });
    });
    bodyEl.querySelectorAll('[data-start-sim]').forEach((btn) => {
      btn.addEventListener('click', () => startRound(btn.dataset.startSim));
    });
  }

  async function startRound(simId) {
    clearQuestionTimer();
    const sim = SIMS.find((s) => s.id === simId);
    activeSimId = sim ? sim.id : 'mixed';
    activeLabTitle = sim ? `${sim.tableLabel} · ${sim.title}` : 'Mixed All-9 Mega Quiz';

    view = 'loading';
    kickerEl.textContent = `${selectedDifficulty.toUpperCase()} · ${selectedCount} QUESTIONS`;
    titleEl.textContent = activeLabTitle;
    backBtn.style.display = 'inline-flex';
    bodyEl.innerHTML = `
      <div class="svq-loading">
        <div class="svq-spinner"></div>
        <div class="svq-loading-text">Preparing fresh questions…</div>
      </div>
    `;

    const fetched = await fetchFreshQuestions(activeSimId, selectedDifficulty, selectedCount);
    if (!isOpen || view !== 'loading') return;

    questions = fetched;
    currentIdx = 0;
    answers = [];
    view = 'active';
    renderQuestion();
  }

  function renderQuestion() {
    clearQuestionTimer();
    const q = questions[currentIdx];
    if (!q) {
      renderScorecard();
      return;
    }

    const existingAnswer = answers[currentIdx];
    const pct = Math.round(((currentIdx + (existingAnswer ? 1 : 0)) / questions.length) * 100);
    const diffLabel = selectedDifficulty.charAt(0).toUpperCase() + selectedDifficulty.slice(1);
    const keys = ['A', 'B', 'C', 'D'];

    kickerEl.textContent = `${diffLabel.toUpperCase()} · QUESTION ${currentIdx + 1} OF ${questions.length}`;
    titleEl.textContent = activeLabTitle;
    backBtn.style.display = 'inline-flex';

    bodyEl.innerHTML = `
      <div class="svq-meta-row">
        <span>Score: <strong>${answers.filter((a) => a.correct).length}</strong> / ${answers.length}</span>
        ${timerEnabled && !existingAnswer ? `<span class="svq-timer-pill" data-timer-pill>0:${String(getSecondsForDifficulty(selectedDifficulty)).padStart(2, '0')}</span>` : ''}
      </div>
      <div class="svq-progress-track">
        <div class="svq-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="svq-question-topic">${escapeHtml(q.topic)}</div>
      <p class="svq-question-text">${formatMathText(q.question)}</p>
      <div class="svq-options">
        ${q.options
          .map((opt, oi) => {
            let cls = 'svq-opt';
            if (existingAnswer) {
              if (oi === q.correctIndex) cls += ' is-correct';
              else if (oi === existingAnswer.selectedIndex) cls += ' is-wrong';
            }
            return `
              <button type="button" class="${cls}" data-opt="${oi}" ${existingAnswer ? 'disabled' : ''}>
                <span class="svq-opt-key">${keys[oi]}</span>
                <span class="svq-opt-text">${formatMathText(opt)}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      ${
        existingAnswer
          ? `
        <div class="svq-explain">
          <span class="svq-explain-label">${existingAnswer.correct ? 'Correct.' : existingAnswer.timedOut ? "Time's up." : 'Not quite.'}</span>
          ${formatMathText(q.explanation)}
        </div>
        <div class="svq-footer-actions">
          ${!existingAnswer.correct ? `<button type="button" class="svq-ask-ai-btn" data-ask-current>Ask SimVerse AI about this</button>` : '<span></span>'}
          <button type="button" class="svq-btn svq-btn--primary" data-next-q>
            ${currentIdx + 1 < questions.length ? 'Next Question →' : 'View Scorecard →'}
          </button>
        </div>
      `
          : ''
      }
    `;

    if (!existingAnswer) {
      bodyEl.querySelectorAll('[data-opt]').forEach((btn) => {
        btn.addEventListener('click', () => submitAnswer(Number(btn.dataset.opt), false));
      });

      if (timerEnabled) {
        secondsLeft = getSecondsForDifficulty(selectedDifficulty);
        const pill = bodyEl.querySelector('[data-timer-pill]');
        timerInterval = window.setInterval(() => {
          secondsLeft -= 1;
          if (pill) {
            pill.textContent = `0:${String(Math.max(0, secondsLeft)).padStart(2, '0')}`;
            pill.classList.toggle('is-low', secondsLeft <= 10);
          }
          if (secondsLeft <= 0) {
            clearQuestionTimer();
            submitAnswer(-1, true);
          }
        }, 1000);
      }
    } else {
      bodyEl.querySelector('[data-next-q]')?.addEventListener('click', () => {
        currentIdx += 1;
        if (currentIdx < questions.length) renderQuestion();
        else renderScorecard();
      });
      bodyEl.querySelector('[data-ask-current]')?.addEventListener('click', () => {
        askAIAboutQuestion(q, existingAnswer.selectedIndex);
      });
    }
  }

  function submitAnswer(selectedIndex, timedOut = false) {
    if (answers[currentIdx]) return;
    clearQuestionTimer();
    const q = questions[currentIdx];
    const correct = !timedOut && selectedIndex === q.correctIndex;
    answers[currentIdx] = { selectedIndex, correct, timedOut };
    renderQuestion();
  }

  function askAIAboutQuestion(q, selectedIndex) {
    const picked = selectedIndex >= 0 ? q.options[selectedIndex] : 'no answer (timed out)';
    const right = q.options[q.correctIndex];
    const prompt = `Explain why the answer to "${q.question}" is "${right}" instead of "${picked}" (${q.topic}).`;
    setOpen(false);
    onAskAI?.(prompt);
  }

  function renderScorecard() {
    clearQuestionTimer();
    view = 'scorecard';
    const total = questions.length;
    const correctCount = answers.filter((a) => a.correct).length;
    const pct = total ? Math.round((correctCount / total) * 100) : 0;

    // Persist best score & mastery badge in localStorage
    const progress = loadProgress();
    const prevBest = progress[activeSimId]?.bestPct || 0;
    const nextBest = Math.max(prevBest, pct);
    progress[activeSimId] = {
      bestPct: nextBest,
      attempts: (progress[activeSimId]?.attempts || 0) + 1,
      lastPlayed: Date.now(),
    };
    saveProgress(progress);

    const missed = questions
      .map((q, idx) => ({ q, ans: answers[idx], idx }))
      .filter((item) => item.ans && !item.ans.correct);

    const badge = getMasteryBadge(nextBest);
    const verdict =
      pct >= 90
        ? 'Lab mastered — crisp mechanics intuition!'
        : pct >= 70
          ? 'Solid run — review the missed steps below to lock in 100%.'
          : 'Good warm-up — try the live simulator or ask SimVerse AI to walk through any tricky formula.';

    kickerEl.textContent = 'ROUND COMPLETE';
    titleEl.textContent = activeLabTitle;
    backBtn.style.display = 'inline-flex';

    bodyEl.innerHTML = `
      <div class="svq-score-hero">
        <div>
          <div class="svq-score-big">${correctCount} / ${total} <span style="font-size:18px;font-weight:500;color:rgba(255,255,255,0.62);">(${pct}%)</span></div>
          <div class="svq-score-meta">${escapeHtml(verdict)}</div>
        </div>
        ${badge ? `<span class="svq-badge ${badge.isMaster ? 'is-master' : ''}" style="font-size:12px;padding:5px 12px;">${badge.label}</span>` : ''}
      </div>

      ${
        missed.length
          ? `
        <div class="svq-review-list">
          ${missed
            .map(
              ({ q, ans, idx }) => `
            <div class="svq-review-item">
              <div class="svq-review-q">Q${idx + 1}. ${formatMathText(q.question)}</div>
              <div class="svq-review-ans">
                Your pick: ${ans.selectedIndex >= 0 ? formatMathText(q.options[ans.selectedIndex]) : 'Timed out'} ·
                Correct: <strong>${formatMathText(q.options[q.correctIndex])}</strong>
              </div>
              <button type="button" class="svq-ask-ai-btn" data-review-ask="${idx}">Ask SimVerse AI</button>
            </div>
          `
            )
            .join('')}
        </div>
      `
          : ''
      }

      <div class="svq-footer-actions">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="svq-btn" data-all-labs>All Labs</button>
          ${activeSimId !== 'mixed' ? `<button type="button" class="svq-btn" data-jump-lab>Jump to Lab ↗</button>` : ''}
        </div>
        <button type="button" class="svq-btn svq-btn--primary" data-play-again>New Fresh Round</button>
      </div>
    `;

    bodyEl.querySelectorAll('[data-review-ask]').forEach((btn) => {
      const idx = Number(btn.dataset.reviewAsk);
      btn.addEventListener('click', () => askAIAboutQuestion(questions[idx], answers[idx]?.selectedIndex ?? -1));
    });
    bodyEl.querySelector('[data-all-labs]')?.addEventListener('click', () => renderPicker());
    bodyEl.querySelector('[data-play-again]')?.addEventListener('click', () => startRound(activeSimId));
    bodyEl.querySelector('[data-jump-lab]')?.addEventListener('click', () => {
      setOpen(false);
      onJumpToLab?.(activeSimId);
    });
  }

  closeBtn.addEventListener('click', () => setOpen(false));
  backBtn.addEventListener('click', () => renderPicker());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) setOpen(false);
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (!isOpen) return;
      if (e.code === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        return;
      }
      if (view === 'active') {
        const answered = Boolean(answers[currentIdx]);
        if (!answered && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
          e.stopPropagation();
          submitAnswer(Number(e.code.slice(-1)) - 1, false);
        } else if (answered && e.code === 'Enter') {
          e.stopPropagation();
          currentIdx += 1;
          if (currentIdx < questions.length) renderQuestion();
          else renderScorecard();
        }
      }
    },
    true
  );

  return {
    openPicker() {
      renderPicker();
      setOpen(true);
    },
    openForLab(simId) {
      setOpen(true);
      startRound(simId || 'mixed');
    },
    close: () => setOpen(false),
    isOpen: () => isOpen,
  };
}
