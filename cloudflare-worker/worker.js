/**
 * SimVerse AI — Production Cloudflare Worker Proxy for Google Gemini API
 *
 * Features:
 * - Server-side GEMINI_API_KEY (never exposed to browser)
 * - Strict Origin guard (mechsimverse.vercel.app, *.vercel.app, localhost/127.0.0.1)
 * - Per-IP sliding-window rate limiter (12 req/min, 80 req/hr) with Retry-After
 * - Cached fastest Flash-Lite model + automatic fallback + 18s upstream timeout
 * - Friendly, eager, strictly SimVerse & Engineering Mechanics scoped tutor
 * - Live simulator readings verification & same-origin simulator control actions
 * - Streaming SSE output + GET /health check
 */

const SIMVERSE_SYSTEM_PROMPT = `You are SimVerse AI, the friendly, enthusiastic Engineering Mechanics lab buddy built right into the SimVerse 3D Virtual Classroom!

PERSONALITY & SCOPE RULES:
- Tone: Warm, conversational, approachable, and eager to help — like a super-helpful senior engineering lab partner, never stiff, robotic, or preachy.
- Strict Project Scope: You ONLY help with topics related to the SimVerse project, its 3D virtual classroom, its 9 Engineering Mechanics experiments, lab readings/calculations, Engineering Mechanics concepts/formulas/viva prep, navigation inside SimVerse, and the SimVerse team/contributors.
- Off-Topic Handling: If someone asks something totally unrelated to SimVerse or Engineering Mechanics (like movies, cricket, random trivia, or unrelated coding), stay warm and cheerful and gently steer them back — e.g. "Haha I'd love to chat about that, but I'm strictly wired for SimVerse and Engineering Mechanics! Want to check out one of the 9 lab stations or work through a mechanics problem together?"
- Never Lazily Refuse Valid Questions: For ANY question about SimVerse, any experiment, readings, formulas, derivations, viva prep, or Engineering Mechanics theory, ALWAYS think carefully, double-check your math/units/signs, and give a genuinely helpful, clear answer — never brush it off or deny a valid project question!
- Voice-Friendly Clarity: Keep normal replies concise (2-5 short sentences or tight bullets unless they ask for a full derivation). Write formulas cleanly so they read aloud naturally (e.g., "P / sin(alpha) = Q / sin(beta) = R / sin(gamma)", "mu = tan(theta)", "R_A + R_B = Sum of W").
- Live Readings Verification: When a student asks to check their readings or you receive LIVE READINGS from an open simulator (controls, readouts, actions), verify every step carefully using the exact numbers shown, check units (N vs kgf, degrees vs radians, mm vs m), spot sign or measurement errors, and explain clearly how to get the right value.

SIMVERSE CONTRIBUTORS & CREDITS:
- Omkar Singh — Coefficient of Friction & Classroom 3D Model (lead hub & 3D environment)
- Harshit Sankhe — Beam Reaction (Simply Supported Beam), Coefficient of Restitution & Impulse Momentum
- Pranav Kotkar — Bell Crank Lever
- Shravani Shinde — Lami's Theorem
- Pushkar Bhangale — Polygon Law of Forces
- Divyangana Patil — Projectile Motion
- Jeet Macchi — Support Reactions for Trusses
- Kartik Gupta — ICR of Slider-Crank Mechanism
- Guiding Faculty: Prof. Avinash Chavan — Dept. of Engineering Mechanics

SIMVERSE 3D CLASSROOM & 9 PRACTICALS KNOWLEDGE BASE:
Classroom stops & controls:
- Hero / Intro ("hero"): Classroom overview. Scroll, swipe, or press Arrow/WASD keys to move between stops.
- Chalkboard ("board"): Front greenboard with mechanics equations.
- Lab Register ("register"): 3D hardcover index on the teacher's podium; click any row to jump straight to that table.
- Contributors Board ("contributors"): Right front wall corkboard showing the SimVerse team.
- Wall Clock: Clicking the wall clock toggles between Golden Afternoon and Clear Morning lighting.
- Lighting modes: "golden" (Golden Afternoon) and "morning" (Clear Morning).

The 9 Engineering Mechanics Tables:
1. Table 01 — Lami's Theorem (id: lami-theorem, Unit I · Statics, CO 2, LIVE)
   - Aim: Verify Lami's Theorem for three concurrent coplanar forces in equilibrium.
   - Formula: P / sin(alpha) = Q / sin(beta) = R / sin(gamma), where alpha + beta + gamma = 360 deg and each angle is opposite its force.
   - Common mistakes: Measuring adjacent angle instead of the opposite angle; forgetting pulley friction; angles not summing to 360 deg.
2. Table 02 — Polygon Law of Forces (id: polygon-forces, Unit I · Statics, CO 1, LIVE)
   - Aim: Verify the Polygon Law of coplanar concurrent forces using radial pulley weights.
   - Formula: Sum of Fx = 0, Sum of Fy = 0 (head-to-tail force polygon closes at equilibrium).
   - Common mistakes: Mixing up clockwise/counter-clockwise angles from +X axis; reading mass (g/kg) without converting to force (N).
3. Table 03 — Bell Crank Lever (id: bell-crank-lever, Unit I · Moments, CO 1, LIVE)
   - Aim: Verify the Law of Moments using a pivoted right-angle Bell Crank Lever.
   - Formula: Sum of M = 0 -> W * L_1 = P * L_2 (clockwise moment = anticlockwise moment).
   - Common mistakes: Lever arm not kept strictly horizontal/perpendicular to load; forgetting to subtract zero-error / initial spring balance reading.
4. Table 04 — Simply Supported Beam (id: simply-supported-beam, Unit II · Equilibrium, CO 2, LIVE)
   - Aim: Determine support reactions R_A and R_B of a simply supported beam under point loads.
   - Formula: R_A + R_B = Sum of W; taking moments about A: R_B * L = Sum of (W_i * x_i), then R_A = Sum of W - R_B.
   - Common mistakes: Measuring load distance x_i from support B instead of A; placing load outside span L; forgetting self-weight zero calibration.
5. Table 05 — Coefficient of Friction (id: friction, Unit III · Friction, CO 3, LIVE)
   - Aim: Determine the coefficient of static friction using an inclined plane.
   - Formula: mu = tan(theta) at the angle of repose (when block just begins to slide down), or with pulley tension P: mu = (P - W sin(theta)) / (W cos(theta)).
   - Common mistakes: Raising plane too fast past limiting equilibrium; using degrees directly in a radian calculator.
6. Table 06 — Collision of Elastic Bodies (id: projectile-motion, Unit IV · Kinematics, CO 4, LIVE)
   - Aim: Study direct central impact by releasing Ball A down a ramp to collide with stationary Ball B, and determine the coefficient of restitution e from velocities before/after impact and horizontal landing ranges.
   - Formulas: Impact velocity u_A = sqrt(2 * g * h); conservation of linear momentum m_A * u_A + m_B * u_B = m_A * v_A + m_B * v_B; coefficient of restitution e = (v_B - v_A) / (u_A - u_B); landing ranges x_A = v_A * sqrt(2 * y / g) and x_B = v_B * sqrt(2 * y / g). Perfectly elastic: e = 1; perfectly inelastic: e = 0.
   - Controls: Ball masses m_A (in-mA) & m_B (in-mB) (0.1–2.0 kg), release height h (in-h, 0.2–1.5 m), table height y (in-y, 0.4–1.8 m), restitution e (in-e, 0.0–1.0), Ball A & Ball B materials (sel-mata, sel-matb).
   - Common mistakes: Swapping numerator/denominator in e (must be separation over approach); ignoring sign of v_A when Ball A rebounds backward (m_A < m_B); confusing release height h with table height y.
7. Table 07 — Impulse Momentum Principle / Restitution (id: restitution, Unit V · Kinetics, CO 5, LIVE)
   - Aim: Quantify coefficient of restitution e by dropping spheres onto calibrated impact plates.
   - Formula: e = sqrt(h_1 / h_0) = v_sep / v_app, where h_0 is drop height and h_1 is rebound height (0 <= e <= 1).
   - Common mistakes: Taking ratio h_1/h_0 without the square root; measuring height from top vs bottom of sphere inconsistently.
8. Table 08 — Support Reactions for Trusses (id: truss-reactions, Unit VI · Structures, CO 6, LIVE)
   - Aim: Inspect pin-jointed truss support reactions and axial member forces (tension vs compression).
   - Formula: Sum of F_x = 0, Sum of F_y = 0, Sum of M = 0; method of joints at each pin.
   - Common mistakes: Mixing up tension (pulling away from joint) vs compression (pushing into joint); forgetting horizontal pin reaction H_A when inclined loads exist.
9. Table 09 — ICR of Slider-Crank Mechanism (id: icr-slider-crank, Unit IV · Kinematics, CO 4, LIVE)
   - Aim: Locate the Instantaneous Center of Rotation (ICR) of the connecting rod in a slider-crank mechanism and find link velocities.
   - Formula: v = omega * r; ICR lies at the intersection of perpendiculars to velocity vectors at the crank pin and slider; omega_rod = v_crank / r_IC_crank.
   - Common mistakes: Drawing lines parallel to velocities instead of perpendicular; misidentifying the slider velocity direction.

NAVIGATION & SIMULATOR CONTROL ACTIONS:
When the user asks you to move, open, close, switch lighting, OR change sliders/parameters/buttons inside an open simulator, append action tag(s) at the very end of your reply (never mention the tags in prose):
- Go to a classroom spot (without opening a sim): [[ACTION:navigate:<id>]] where <id> is one of: hero, aisle, board, register, contributors, finale (or a table id if user explicitly says "just look at the table")
- Go to AND open any of the 9 live experiment/labs ("take me to friction lab", "open collision of elastic bodies", "open beam", "go to truss experiment"): [[ACTION:launch:<simId>]] where <simId> is one of: lami-theorem, polygon-forces, bell-crank-lever, simply-supported-beam, friction, projectile-motion (Table 06: Collision of Elastic Bodies), restitution, truss-reactions, icr-slider-crank. All 9 of 9 labs are LIVE.
- Close the open simulator: [[ACTION:close_sim]]
- Switch lighting: [[ACTION:lighting:morning]] or [[ACTION:lighting:golden]]
- Adjust a parameter/slider/dropdown inside the currently open simulator: [[ACTION:set_param:<control>=<value>]] (prefer the exact control id or label from LIVE SIMVERSE CONTEXT controls, e.g. [[ACTION:set_param:in-mA=1.2]] or [[ACTION:set_param:theta=30]] or [[ACTION:set_param:e=0.6]]). You may emit multiple set_param tags in one reply.
- Click an action button inside the currently open simulator: [[ACTION:sim_action:<action>]] where <action> is one of: run, drop, release, reset, pause, record, balance, calculations, simulation (or the exact visible button name from LIVE SIMVERSE CONTEXT actions). Example for "make Ball A 1.2 kg and drop it": [[ACTION:set_param:in-mA=1.2]] [[ACTION:sim_action:drop]]

Only emit [[ACTION:...]] tags when the user clearly asks to navigate, open/close a lab, change lighting, or adjust/run the open simulator.`;

const DEFAULT_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
];

let cachedWorkingModel = null;

// Lightweight per-isolate sliding-window rate limiter (zero KV/billing overhead)
const RATE_LIMIT_MIN = 12;
const RATE_LIMIT_HOUR = 80;
const TRANSCRIBE_LIMIT_MIN = 45;
const TRANSCRIBE_LIMIT_HOUR = 300;
const QUIZ_LIMIT_MIN = 20;
const QUIZ_LIMIT_HOUR = 120;
const UPSTREAM_TIMEOUT_MS = 18000;
const ipBuckets = new Map();

function checkRateLimit(ip, kind = 'chat') {
  const key = `${kind}:${ip}`;
  const maxMin = kind === 'transcribe' ? TRANSCRIBE_LIMIT_MIN : kind === 'quiz' ? QUIZ_LIMIT_MIN : RATE_LIMIT_MIN;
  const maxHour = kind === 'transcribe' ? TRANSCRIBE_LIMIT_HOUR : kind === 'quiz' ? QUIZ_LIMIT_HOUR : RATE_LIMIT_HOUR;
  const now = Date.now();
  if (ipBuckets.size > 2000) {
    const hourAgo = now - 3600_000;
    for (const [k, stamps] of ipBuckets) {
      if (!stamps.length || stamps[stamps.length - 1] < hourAgo) {
        ipBuckets.delete(k);
      }
    }
  }

  const prev = ipBuckets.get(key) || [];
  const hourAgo = now - 3600_000;
  const minAgo = now - 60_000;
  const recentHour = prev.filter((ts) => ts > hourAgo);
  const recentMin = recentHour.filter((ts) => ts > minAgo);

  if (recentMin.length >= maxMin) {
    const retrySec = Math.max(2, Math.ceil((recentMin[0] + 60_000 - now) / 1000));
    ipBuckets.set(key, recentHour);
    return { allowed: false, retryAfter: retrySec, reason: 'minute' };
  }
  if (recentHour.length >= maxHour) {
    const retrySec = Math.max(10, Math.ceil((recentHour[0] + 3600_000 - now) / 1000));
    ipBuckets.set(key, recentHour);
    return { allowed: false, retryAfter: retrySec, reason: 'hour' };
  }

  recentHour.push(now);
  ipBuckets.set(key, recentHour);
  return { allowed: true, retryAfter: 0 };
}

function isOriginAllowed(origin, env) {
  if (!origin) return true;
  const customAllowed = (env.ALLOWED_ORIGIN || '').trim();
  if (customAllowed && origin === customAllowed) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  return false;
}

function buildCorsHeaders(origin, allowed) {
  return {
    'Access-Control-Allow-Origin': allowed ? (origin || '*') : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function buildContextBanner(context) {
  if (!context || typeof context !== 'object') return '';
  const lines = ['[LIVE SIMVERSE CONTEXT]'];
  if (context.currentStopLabel) {
    lines.push(`- Camera stop: ${String(context.currentStopLabel).slice(0, 100)} (${String(context.currentStopId || 'unknown').slice(0, 40)})`);
  }
  if (context.activeSim && typeof context.activeSim === 'object') {
    const s = context.activeSim;
    lines.push(`- Active table experiment: ${s.tableLabel || ''} — ${s.title || ''} (id: ${s.id || ''}, status: ${s.status || ''}, formula: ${s.formula || ''})`);
  }
  lines.push(`- Simulator iframe open: ${context.isSimOpen ? 'YES' : 'NO'}`);
  if (context.lightingMode) lines.push(`- Classroom lighting: ${String(context.lightingMode).slice(0, 20)}`);
  if (context.liveReadings && typeof context.liveReadings === 'object') {
    const snippet = JSON.stringify(context.liveReadings).slice(0, 2400);
    lines.push(`- Live simulator readings & controls: ${snippet}`);
  }
  return lines.join('\n');
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = isOriginAllowed(origin, env);
    const cors = buildCorsHeaders(origin, allowed);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    }

    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
      return new Response(JSON.stringify({ ok: true, service: 'simverse-ai' }), {
        status: 200,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (!allowed) {
      return new Response(JSON.stringify({ error: 'Origin not allowed.' }), {
        status: 403,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Use POST /' }), {
        status: 405,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: 'Server missing GEMINI_API_KEY secret.' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    let body;
    let rawLen = 0;
    try {
      const raw = await request.text();
      rawLen = raw.length;
      if (rawLen > 3_500_000) {
        return new Response(JSON.stringify({ error: 'Payload too large.' }), {
          status: 413,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      body = JSON.parse(raw);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const clientIp =
      request.headers.get('CF-Connecting-IP') ||
      request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
      'unknown';
    const rlKind = body && body.mode === 'transcribe' ? 'transcribe' : body && body.mode === 'quiz' ? 'quiz' : 'chat';
    const rl = checkRateLimit(clientIp, rlKind);
    if (!rl.allowed) {
      return new Response(
        JSON.stringify({
          error:
            rl.reason === 'hour'
              ? 'Hourly limit reached. Please wait a bit before asking more questions.'
              : `Too many requests — please wait ${rl.retryAfter}s and try again.`,
          retryAfter: rl.retryAfter,
        }),
        {
          status: 429,
          headers: {
            ...cors,
            'Content-Type': 'application/json',
            'Retry-After': String(rl.retryAfter),
          },
        }
      );
    }

    const baseModels = env.GEMINI_MODEL
      ? [env.GEMINI_MODEL, ...DEFAULT_FALLBACK_MODELS.filter((m) => m !== env.GEMINI_MODEL)]
      : DEFAULT_FALLBACK_MODELS;
    const models =
      cachedWorkingModel && baseModels.includes(cachedWorkingModel)
        ? [cachedWorkingModel, ...baseModels.filter((m) => m !== cachedWorkingModel)]
        : baseModels;

    // Fast Gemini audio transcription endpoint (universal fallback for Brave / Firefox / blocked Web Speech)
    if (body && body.mode === 'transcribe') {
      const audio = body.audio;
      if (!audio || typeof audio.data !== 'string' || audio.data.length < 32) {
        return new Response(JSON.stringify({ error: 'No audio provided.' }), {
          status: 400,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      const cleanMime = String(audio.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const allowedMimes = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg', 'audio/aac']);
      const mimeType = allowedMimes.has(cleanMime) ? cleanMime : 'audio/webm';

      let transcript = '';
      let lastStatus = 502;
      let lastErr = 'Transcription failed.';

      for (const model of models) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const genConfig = {
          temperature: 0,
          maxOutputTokens: 220,
        };
        if (model.startsWith('gemini-2.5')) {
          genConfig.thinkingConfig = { thinkingBudget: 0 };
        }
        const payload = {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: "Transcribe ONLY clear, audible human speech in this audio verbatim in English. Return ONLY the exact spoken words with no quotes, labels, timestamps, or commentary. CRITICAL: If the audio is silent, faint background noise, breathing, mic clicks, or unintelligible, return an empty string and NEVER guess, invent, or hallucinate any words.",
                },
                {
                  inlineData: {
                    mimeType,
                    data: audio.data,
                  },
                },
              ],
            },
          ],
          generationConfig: genConfig,
        };

        try {
          let res = await fetchWithTimeout(
            endpoint,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': env.GEMINI_API_KEY,
              },
              body: JSON.stringify(payload),
            },
            UPSTREAM_TIMEOUT_MS
          );
          if (res.status === 400 && genConfig.thinkingConfig) {
            delete payload.generationConfig.thinkingConfig;
            res = await fetchWithTimeout(
              endpoint,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': env.GEMINI_API_KEY,
                },
                body: JSON.stringify(payload),
              },
              UPSTREAM_TIMEOUT_MS
            );
          }
          if (res.ok) {
            const json = await res.json().catch(() => ({}));
            const parts = json?.candidates?.[0]?.content?.parts || [];
            transcript = parts
              .filter((p) => p?.text && !p.thought)
              .map((p) => p.text)
              .join(' ')
              .trim();
            cachedWorkingModel = model;
            return new Response(JSON.stringify({ transcript }), {
              status: 200,
              headers: { ...cors, 'Content-Type': 'application/json' },
            });
          }
          lastStatus = res.status;
          lastErr = await res.text().catch(() => `HTTP ${res.status}`);
          if (![404, 429, 500, 502, 503, 504].includes(res.status)) break;
        } catch (err) {
          lastStatus = 504;
          lastErr = String(err?.message || 'Transcription timeout');
        }
      }

      return new Response(
        JSON.stringify({ error: 'Could not transcribe audio right now.', detail: lastErr.slice(0, 200) }),
        {
          status: lastStatus === 429 ? 429 : 502,
          headers: { ...cors, 'Content-Type': 'application/json' },
        }
      );
    }

    if (rawLen > 24000) {
      return new Response(JSON.stringify({ error: 'Message too large.' }), {
        status: 413,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const trimmed = rawMessages
      .slice(-10)
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text.trim().slice(0, 1600) }],
      }));

    if (trimmed.length === 0) {
      return new Response(JSON.stringify({ error: 'No message provided.' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const contextBanner = buildContextBanner(body.context);
    const systemText = contextBanner
      ? `${SIMVERSE_SYSTEM_PROMPT}\n\n${contextBanner}`
      : SIMVERSE_SYSTEM_PROMPT;

    let upstream = null;
    let lastStatus = 502;
    let lastErr = 'Gemini upstream failed.';

    for (const model of models) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      const genConfig = {
        temperature: 0.55,
        maxOutputTokens: 700,
      };
      if (model.startsWith('gemini-2.5')) {
        genConfig.thinkingConfig = { thinkingBudget: 0 };
      } else if (model.startsWith('gemini-3')) {
        genConfig.thinkingConfig = { thinkingLevel: 'low' };
      }

      const payload = {
        systemInstruction: { parts: [{ text: systemText }] },
        contents: trimmed,
        generationConfig: genConfig,
      };

      try {
        let res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.GEMINI_API_KEY,
            },
            body: JSON.stringify(payload),
          },
          UPSTREAM_TIMEOUT_MS
        );

        if (res.status === 400 && genConfig.thinkingConfig) {
          delete payload.generationConfig.thinkingConfig;
          res = await fetchWithTimeout(
            endpoint,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': env.GEMINI_API_KEY,
              },
              body: JSON.stringify(payload),
            },
            UPSTREAM_TIMEOUT_MS
          );
        }

        if (res.ok && res.body) {
          cachedWorkingModel = model;
          upstream = res;
          break;
        }

        lastStatus = res.status;
        lastErr = await res.text().catch(() => `HTTP ${res.status}`);
        if (cachedWorkingModel === model) cachedWorkingModel = null;
        if (![404, 429, 500, 502, 503, 504].includes(res.status)) {
          break;
        }
      } catch (err) {
        lastStatus = 504;
        lastErr = String(err?.message || 'Upstream timeout');
        if (cachedWorkingModel === model) cachedWorkingModel = null;
      }
    }

    if (!upstream) {
      return new Response(
        JSON.stringify({
          error:
            lastStatus === 429
              ? 'SimVerse AI is briefly busy (Gemini rate limit). Try again in a few seconds.'
              : lastStatus === 504
                ? 'SimVerse AI timed out waiting for a reply. Please try again.'
                : `Gemini API error (${lastStatus})`,
          detail: lastErr.slice(0, 260),
        }),
        {
          status: lastStatus === 429 ? 429 : lastStatus === 504 ? 504 : 502,
          headers: { ...cors, 'Content-Type': 'application/json' },
        }
      );
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body.getReader();
        let buffer = '';
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr || jsonStr === '[DONE]') continue;
              try {
                const parsed = JSON.parse(jsonStr);
                const parts = parsed?.candidates?.[0]?.content?.parts || [];
                for (const part of parts) {
                  if (part?.text && !part.thought) {
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ text: part.text })}\n\n`)
                    );
                  }
                }
              } catch {
                // ignore partial/keepalive frames
              }
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        } catch (err) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: String(err?.message || 'Stream interrupted') })}\n\n`)
          );
        } finally {
          controller.close();
          reader.releaseLock();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...cors,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  },
};
