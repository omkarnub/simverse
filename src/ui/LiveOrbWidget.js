/**
 * Expressive White LiveOrb (vanilla WebGL port with 5 facial expressions).
 *
 * Expressions:
 * - 'idle'      (0): Classic friendly capsule eyes, pointer-following + idle glances + blinking
 * - 'happy'     (1): Cheerful upward-curved smiling crescent eyes (^ ^)
 * - 'listening' (2): Wide, alert curious eyes looking slightly up/forward
 * - 'thinking'  (3): Thoughtful asymmetric squint glancing upward-right
 * - 'speaking'  (4): Bright lively expressive eyes with gentle cadence bounce
 */

const VERT = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_look;
uniform float u_blink;
uniform float u_happy;
uniform float u_listen;
uniform float u_think;
uniform float u_speak;
uniform vec3 u_body;
uniform vec3 u_eye;

vec3 orient(vec3 p, vec2 look) {
  float yaw = look.x * 0.92;
  float pitch = -look.y * 0.78;
  float cy = cos(yaw);
  float sy = sin(yaw);
  float cp = cos(pitch);
  float sp = sin(pitch);
  vec3 q = vec3(p.x, p.y * cp - p.z * sp, p.y * sp + p.z * cp);
  return vec3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy);
}

// Capsule eye with smooth expression morphing:
// happy -> curved smile arc (^ ^), listen -> taller/wider alert eye,
// think -> asymmetric squint, speak -> gentle lively pulse
float eyeMask(vec3 n, vec3 e, vec3 right, vec3 up, float halfH, float rad, float happyAmt, float squintAmt) {
  float facing = dot(n, e);
  float x = dot(n, right) - dot(e, right);
  float y = dot(n, up) - dot(e, up);

  // Subtle upward happy arc (^ ^) by curving y with x^2 when happyAmt > 0
  float arcLift = happyAmt * (0.048 - 2.35 * x * x);
  float yMorphed = y - arcLift;

  // Compress height on happy crescent or thoughtful squint
  float hh = mix(halfH, 0.012, clamp(happyAmt * 0.85 + squintAmt * 0.65, 0.0, 1.0));
  float rr = mix(rad, rad * 0.78, happyAmt * 0.7);

  // Widen horizontally slightly for happy crescent smile
  float xScaled = mix(x, x * 0.76, happyAmt);
  float yClamped = yMorphed - clamp(yMorphed, -hh, hh);
  float d = length(vec2(xScaled, yClamped)) - rr;

  float fill = 1.0 - smoothstep(-0.010, 0.010, d);
  return fill * smoothstep(0.12, 0.32, facing);
}

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution.xy) * 2.0 - 1.0;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  uv.x *= aspect;

  float radius = 0.92;
  vec2 p = uv / radius;
  float r2 = dot(p, p);
  float dist = sqrt(max(r2, 0.0));
  float edge = 1.0 - smoothstep(0.982, 1.012, dist);
  if (edge <= 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float z = sqrt(max(1.0 - r2, 0.0));
  vec3 n = normalize(vec3(p, z));

  vec2 look = u_look;
  float lm = length(look);
  if (lm > 1.0) look /= lm;

  vec3 right = orient(vec3(1.0, 0.0, 0.0), look);
  vec3 up = orient(vec3(0.0, 1.0, 0.0), look);
  vec3 eL = orient(normalize(vec3(-0.31, 0.08, 1.0)), look);
  vec3 eR = orient(normalize(vec3(0.31, 0.08, 1.0)), look);

  float speakBounce = u_speak * (0.022 * sin(u_time * 12.0));
  float baseHalfH = 0.128 + u_listen * 0.044 + speakBounce;
  float baseRad = 0.054 + u_listen * 0.012;

  float halfH = mix(baseHalfH, 0.012, u_blink);
  float rad = mix(baseRad, 0.062, u_blink);

  float leftEye = eyeMask(n, eL, right, up, halfH, rad, u_happy, u_think * 0.72);
  float rightEye = eyeMask(n, eR, right, up, halfH, rad, u_happy, u_think * 0.12);
  float eyes = max(leftEye, rightEye);

  // Subtle soft 3D ceramic/pearlescent shading so the white orb reads tactile & alive
  float ndl = clamp(dot(n, normalize(vec3(-0.32, 0.55, 0.78))), 0.0, 1.0);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.4);
  vec3 body = u_body * (0.91 + 0.09 * ndl) + vec3(0.04) * rim;
  vec3 col = mix(body, u_eye, clamp(eyes, 0.0, 1.0));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), edge);
}
`;

const IDLE_MS = 2800;
const REST_LOOK = { x: 0, y: 0.08 };

function compileShader(gl, type, source) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function createLiveOrbWidget(container) {
  container.innerHTML = `
    <div class="svai-orb-fallback" aria-hidden="true">
      <span class="svai-orb-eye svai-orb-eye--l"></span>
      <span class="svai-orb-eye svai-orb-eye--r"></span>
    </div>
    <canvas class="svai-orb-canvas" aria-hidden="true"></canvas>
  `;

  const fallback = container.querySelector('.svai-orb-fallback');
  const canvas = container.querySelector('.svai-orb-canvas');

  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance',
  });

  if (!gl) {
    return {
      setExpression() {},
      destroy() {},
    };
  }

  let vs = null;
  let fs = null;
  let program = null;
  let buf = null;
  let locs = {};

  const initGl = () => {
    vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
    fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);

    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    locs = {
      res: gl.getUniformLocation(program, 'u_resolution'),
      time: gl.getUniformLocation(program, 'u_time'),
      look: gl.getUniformLocation(program, 'u_look'),
      blink: gl.getUniformLocation(program, 'u_blink'),
      happy: gl.getUniformLocation(program, 'u_happy'),
      listen: gl.getUniformLocation(program, 'u_listen'),
      think: gl.getUniformLocation(program, 'u_think'),
      speak: gl.getUniformLocation(program, 'u_speak'),
      body: gl.getUniformLocation(program, 'u_body'),
      eye: gl.getUniformLocation(program, 'u_eye'),
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };

  if (!initGl()) {
    return { setExpression() {}, destroy() {} };
  }
  fallback.style.display = 'none';

  let expression = 'idle';
  const exprVals = { happy: 0, listen: 0, think: 0, speak: 0 };
  const look = { x: 0, y: 0.08 };
  const targetLook = { x: 0, y: 0.08 };
  const glance = { x: 0, y: 0.08 };

  let raf = 0;
  let destroyed = false;
  let lost = false;
  let clock = 0;
  let last = performance.now();
  let nextBlink = 1800 + Math.random() * 2400;
  let blinkAt = -10000;
  let nextGlance = 700 + Math.random() * 900;
  let pointerAt = -Infinity;

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
    const w = container.clientWidth || 56;
    const h = container.clientHeight || 56;
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      gl.viewport(0, 0, pw, ph);
    }
  };

  const onMove = (e) => {
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) / Math.max(rect.width * 2.2, 120);
    const dy = (cy - e.clientY) / Math.max(rect.height * 2.2, 120);
    targetLook.x = Math.max(-0.95, Math.min(0.95, dx));
    targetLook.y = Math.max(-0.75, Math.min(0.75, dy));
    pointerAt = performance.now();
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const mqMobile = window.matchMedia('(pointer: coarse), (max-width: 768px)');

  const tick = (now) => {
    if (destroyed) return;
    raf = requestAnimationFrame(tick);
    // Hidden behind the open chat panel: nothing to draw.
    if (canvas.closest('.svai-root.is-open')) {
      last = now;
      return;
    }
    // Phones: redraw at about 30fps to leave GPU time for the classroom.
    if (mqMobile.matches && now - last < 30) return;
    if (lost || document.visibilityState === 'hidden') {
      last = now;
      return;
    }

    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    const reduce = mqReduce.matches;
    if (!reduce) clock += dt;

    // Expression-driven gaze overrides
    const steering = now - pointerAt < IDLE_MS;
    if (!steering && !reduce && clock >= nextGlance) {
      const back = Math.random() < 0.35;
      glance.x = back ? 0 : (Math.random() * 2 - 1) * 0.72;
      glance.y = back ? 0.08 : (Math.random() * 2 - 1) * 0.42;
      nextGlance = clock + 1000 + Math.random() * 2200;
    }

    let goal = steering ? targetLook : reduce ? REST_LOOK : glance;
    if (expression === 'thinking') {
      goal = { x: 0.42 + Math.sin(clock * 0.0022) * 0.12, y: 0.34 };
    } else if (expression === 'listening') {
      goal = { x: Math.sin(clock * 0.0028) * 0.14, y: 0.22 };
    } else if (expression === 'happy') {
      goal = { x: steering ? targetLook.x * 0.4 : 0, y: 0.16 };
    }

    const gazeEase = reduce ? 1 : steering ? 0.16 : 0.10;
    look.x += (goal.x - look.x) * gazeEase;
    look.y += (goal.y - look.y) * gazeEase;

    // Smooth expression weight blending
    const expEase = reduce ? 1 : 0.14;
    exprVals.happy += ((expression === 'happy' ? 1 : 0) - exprVals.happy) * expEase;
    exprVals.listen += ((expression === 'listening' ? 1 : 0) - exprVals.listen) * expEase;
    exprVals.think += ((expression === 'thinking' ? 1 : 0) - exprVals.think) * expEase;
    exprVals.speak += ((expression === 'speaking' ? 1 : 0) - exprVals.speak) * expEase;

    // Natural occasional blink (suppressed during happy smile)
    if (!reduce && expression !== 'happy' && clock >= nextBlink) {
      blinkAt = clock;
      nextBlink = clock + 2300 + Math.random() * 3600;
    }
    const bt = (clock - blinkAt) / 1000;
    let b = 0;
    if (!reduce && expression !== 'happy') {
      if (bt < 0.055) b = bt / 0.055;
      else if (bt < 0.10) b = 1;
      else if (bt < 0.18) b = 1 - (bt - 0.10) / 0.08;
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(locs.res, canvas.width, canvas.height);
    gl.uniform1f(locs.time, clock / 1000);
    gl.uniform2f(locs.look, look.x, look.y);
    gl.uniform1f(locs.blink, b);
    gl.uniform1f(locs.happy, exprVals.happy);
    gl.uniform1f(locs.listen, exprVals.listen);
    gl.uniform1f(locs.think, exprVals.think);
    gl.uniform1f(locs.speak, exprVals.speak);
    // Pure tactile white body (#F6F6F7) + deep ink eyes (#09090B)
    gl.uniform3f(locs.body, 0.965, 0.965, 0.972);
    gl.uniform3f(locs.eye, 0.035, 0.035, 0.043);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const onLost = (e) => {
    e.preventDefault();
    lost = true;
    fallback.style.display = '';
    canvas.style.visibility = 'hidden';
  };
  const onRestored = () => {
    if (destroyed) return;
    if (!initGl()) return;
    lost = false;
    fallback.style.display = 'none';
    canvas.style.visibility = '';
    resize();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  resize();
  raf = requestAnimationFrame(tick);

  return {
    setExpression(next) {
      expression = next || 'idle';
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    },
  };
}
