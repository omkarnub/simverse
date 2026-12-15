import * as THREE from 'three';
import gsap from 'gsap';

/**
 * SIMVERSE — Director's Camera Rig v3 (Zero-Glitch Exact-Keyframe Choreography)
 * 1. Back-of-Classroom Up-to-Down Entrance:
 *    Starts dead-center at the very back entrance of the classroom high near the ceiling
 *    and glides smoothly forward & down to normal human eye level facing the greenboard.
 * 2. Zero-Glitch Index -> Projects Transition:
 *    Uses an explicit timestamped keyframe table (never mismatched Catmull-Rom indices!)
 *    with a comfortable 56° reading pitch on the Index File (zero gimbal-lock roll!)
 *    and a dedicated lift-and-pivot bridge waypoint into Station 01.
 * 3. GSAP Magnetic Project Focus & Subtle Dolly Breathing:
 *    Dwell plateaus around the Index File and each of the 4 projects + GSAP focus
 *    telephoto zoom-in and gentle product-film dolly drift while a project is in focus.
 */

export const TUNING = {
  mobileFovBoost: 8,
  pointerYaw: 0.024,     // Ultra-subtle ~1.4 deg micro-parallax
  pointerPitch: 0.012,
  lerpRate: 7.2,
  entranceDuration: 2.5,
  flyInDuration: 0.88,
  flyOutDuration: 0.76,
  focusZoomDelta: -2.6,  // GSAP telephoto tighten when a station locks into focus
};

// Back-of-Classroom Entrance: Straight from the very back (z = +4.48) high ceiling -> eye level
const ENTRANCE_POS_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.0, 2.74, 4.48),    // Very back classroom entrance, high up
  new THREE.Vector3(0.02, 2.38, 4.18),   // Gliding forward down the center aisle
  new THREE.Vector3(0.04, 1.88, 3.84),   // Descending smoothly toward eye height
  new THREE.Vector3(0.04, 1.54, 3.50),   // Normal human eye level
]);

const ENTRANCE_TARGET_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.0, 1.52, -4.74),   // Sweeping view down the entire classroom to the board
  new THREE.Vector3(0.0, 1.62, -4.74),
  new THREE.Vector3(0.0, 1.70, -4.74),
  new THREE.Vector3(0.0, 1.72, -4.74),   // Locked squarely on the 5.0m greenboard
]);

// Explicit timestamped Director Keyframes (with smooth dwell plateaus on Index & all 4 Projects!)
const KEYFRAMES = [
  // 0.00 — Human eye-level entrance facing the greenboard
  { t: 0.00, pos: [0.04, 1.54, 3.50], target: [0.0, 1.72, -4.74], fov: 44 },

  // 0.11 — Smooth walk forward down center aisle toward teacher's desk
  { t: 0.11, pos: [0.03, 1.64, -0.85], target: [0.01, 1.40, -4.10], fov: 40 },

  // 0.18..0.24 — DWELL PLATEAU: Open Index File (56° reading pitch -> crisp & zero gimbal glitch!)
  { t: 0.18, pos: [0.02, 1.74, -3.12], target: [0.02, 1.07, -3.60], fov: 33 },
  { t: 0.24, pos: [0.02, 1.74, -3.12], target: [0.02, 1.07, -3.60], fov: 33 },

  // 0.31 — SILKY LIFT-AND-PIVOT BRIDGE (clears teacher's desk & turns smoothly to window counter!)
  { t: 0.31, pos: [-1.12, 1.46, -2.52], target: [-2.95, 1.12, -2.06], fov: 37 },

  // 0.37..0.43 — DWELL PLATEAU: Station 01 Friction (Hero Centerpiece Focus)
  { t: 0.37, pos: [-2.12, 1.22, -1.78], target: [-3.26, 0.99, -1.98], fov: 31 },
  { t: 0.43, pos: [-2.12, 1.22, -1.78], target: [-3.26, 0.99, -1.98], fov: 31 },

  // 0.52..0.58 — DWELL PLATEAU: Station 02 Restitution (Hero Centerpiece Focus)
  { t: 0.52, pos: [-2.00, 1.32, -0.14], target: [-3.26, 1.20, -0.36], fov: 33 },
  { t: 0.58, pos: [-2.00, 1.32, -0.14], target: [-3.26, 1.20, -0.36], fov: 33 },

  // 0.67..0.73 — DWELL PLATEAU: Station 03 Law of Polygon of Forces (Hero Centerpiece Focus)
  { t: 0.67, pos: [-2.12, 1.26, 1.42], target: [-3.26, 1.03, 1.22], fov: 31 },
  { t: 0.73, pos: [-2.12, 1.26, 1.42], target: [-3.26, 1.03, 1.22], fov: 31 },

  // 0.82..0.88 — DWELL PLATEAU: Station 04 Your Project Here (Hero Centerpiece Focus)
  { t: 0.82, pos: [-2.14, 1.24, 2.92], target: [-3.26, 1.04, 2.72], fov: 31 },
  { t: 0.88, pos: [-2.14, 1.24, 2.92], target: [-3.26, 1.04, 2.72], fov: 31 },

  // 1.00 — Wide Chalkboard & Classroom Finale
  { t: 1.00, pos: [0.04, 1.66, -0.65], target: [0.0, 1.72, -4.74], fov: 42 },
];

// Smooth quintic S-curve (zero velocity & zero acceleration at endpoints -> ultra-silky transitions!)
function smootherStep(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export function createCameraRig(camera) {
  let scrollProgress = 0;
  let isMobile = window.innerWidth <= 768;
  let isFlying = false;
  let isEntering = true;
  let activeTween = null;

  // GSAP Project Focus micro-zoom & subtle dolly state
  const focusState = { fovOffset: 0, dollyZ: 0, dollyY: 0 };
  let focusTween = null;
  let focusedStationId = null;

  const pointer = { x: 0, y: 0 };
  const currentPos = ENTRANCE_POS_CURVE.getPoint(0);
  const currentTarget = ENTRANCE_TARGET_CURVE.getPoint(0);
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  const eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');

  const savedPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();
  let savedFov = 42;

  function sampleKeyframes(p, outPos, outTarget) {
    const clamped = Math.max(0, Math.min(1, p));
    let i = 0;
    while (i < KEYFRAMES.length - 2 && clamped > KEYFRAMES[i + 1].t) {
      i++;
    }
    const k0 = KEYFRAMES[i];
    const k1 = KEYFRAMES[i + 1];
    const span = Math.max(0.0001, k1.t - k0.t);
    const u = smootherStep((clamped - k0.t) / span);

    outPos.set(
      k0.pos[0] + (k1.pos[0] - k0.pos[0]) * u,
      k0.pos[1] + (k1.pos[1] - k0.pos[1]) * u,
      k0.pos[2] + (k1.pos[2] - k0.pos[2]) * u
    );
    outTarget.set(
      k0.target[0] + (k1.target[0] - k0.target[0]) * u,
      k0.target[1] + (k1.target[1] - k0.target[1]) * u,
      k0.target[2] + (k1.target[2] - k0.target[2]) * u
    );
    return k0.fov + (k1.fov - k0.fov) * u + (isMobile ? TUNING.mobileFovBoost : 0);
  }

  /**
   * GSAP Project Focus Lock: smoothly tightens telephoto FOV and adds a gentle
   * push-in micro-dolly whenever the user scrolls onto a lab project!
   */
  function setProjectFocus(stationId) {
    if (stationId === focusedStationId) return;
    focusedStationId = stationId;
    if (focusTween) focusTween.kill();

    if (stationId) {
      focusTween = gsap.to(focusState, {
        fovOffset: TUNING.focusZoomDelta,
        dollyZ: -0.06,
        dollyY: -0.015,
        duration: 0.72,
        ease: 'power3.out',
      });
    } else {
      focusTween = gsap.to(focusState, {
        fovOffset: 0,
        dollyZ: 0,
        dollyY: 0,
        duration: 0.55,
        ease: 'power2.out',
      });
    }
  }

  function setPointer(nx, ny) {
    pointer.x = Math.max(-1, Math.min(1, nx));
    pointer.y = Math.max(-1, Math.min(1, ny));
  }

  function setScrollProgress(p) {
    scrollProgress = Math.max(0, Math.min(1, p));
  }

  function setMobile(mobile) {
    isMobile = mobile;
  }

  function setDoorwayStartPose() {
    isEntering = true;
    ENTRANCE_POS_CURVE.getPoint(0, currentPos);
    ENTRANCE_TARGET_CURVE.getPoint(0, currentTarget);
    camera.position.copy(currentPos);
    camera.fov = 50 + (isMobile ? TUNING.mobileFovBoost : 0);
    camera.updateProjectionMatrix();
    camera.lookAt(currentTarget);
  }

  function playEntranceShot(onComplete) {
    if (activeTween) activeTween.kill();
    isEntering = true;

    const startFov = 50 + (isMobile ? TUNING.mobileFovBoost : 0);
    const endFov = KEYFRAMES[0].fov + (isMobile ? TUNING.mobileFovBoost : 0);
    const anim = { t: 0 };

    activeTween = gsap.to(anim, {
      t: 1,
      duration: TUNING.entranceDuration,
      ease: 'power3.inOut',
      onUpdate: () => {
        ENTRANCE_POS_CURVE.getPoint(anim.t, currentPos);
        ENTRANCE_TARGET_CURVE.getPoint(anim.t, currentTarget);
        camera.position.copy(currentPos);
        camera.fov = startFov + (endFov - startFov) * anim.t;
        camera.updateProjectionMatrix();
        camera.lookAt(currentTarget);
      },
      onComplete: () => {
        activeTween = null;
        isEntering = false;
        if (onComplete) onComplete();
      },
    });
  }

  /**
   * Direct GSAP Camera Glide (used when clicking a project inside the Index File!)
   * Smoothly arcs straight from the current pose to the target progress pose with
   * ZERO chaotic intermediate spline scrubbing or jitter!
   */
  function glideToProgress(targetProgress, duration = 1.35, onComplete) {
    if (activeTween) activeTween.kill();
    isFlying = true;
    isEntering = false;

    const destPos = new THREE.Vector3();
    const destTarget = new THREE.Vector3();
    const destFov = sampleKeyframes(targetProgress, destPos, destTarget);

    const startPos = camera.position.clone();
    const startTarget = currentTarget.clone();
    const startFov = camera.fov;

    // Gentle elevated mid-arc so jumping from Index File to any station clears all desks gracefully
    const midPos = startPos.clone().lerp(destPos, 0.5);
    midPos.y = Math.max(startPos.y, destPos.y) + 0.14;
    if (startPos.z < -2.6 && destPos.x < -1.5) {
      midPos.x = Math.min(midPos.x, -1.05);
    }

    const arcCurve = new THREE.QuadraticBezierCurve3(startPos, midPos, destPos);
    const anim = { t: 0 };

    activeTween = gsap.to(anim, {
      t: 1,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => {
        const u = anim.t;
        arcCurve.getPoint(u, currentPos);
        currentTarget.lerpVectors(startTarget, destTarget, u);
        camera.position.copy(currentPos);
        camera.fov = startFov + (destFov - startFov) * u;
        camera.updateProjectionMatrix();
        camera.lookAt(currentTarget);
      },
      onComplete: () => {
        activeTween = null;
        scrollProgress = targetProgress;
        isFlying = false;
        if (onComplete) onComplete();
      },
    });
  }

  function flyToPose(pose, onComplete) {
    if (activeTween) activeTween.kill();
    isFlying = true;
    isEntering = false;

    savedPos.copy(camera.position);
    savedTarget.copy(currentTarget);
    savedFov = camera.fov;

    const state = {
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      tx: currentTarget.x,
      ty: currentTarget.y,
      tz: currentTarget.z,
      fov: camera.fov,
    };

    activeTween = gsap.to(state, {
      px: pose.pos[0],
      py: pose.pos[1],
      pz: pose.pos[2],
      tx: pose.target[0],
      ty: pose.target[1],
      tz: pose.target[2],
      fov: pose.fov + (isMobile ? 5 : 0),
      duration: TUNING.flyInDuration,
      ease: 'power3.inOut',
      onUpdate: () => {
        camera.position.set(state.px, state.py, state.pz);
        currentTarget.set(state.tx, state.ty, state.tz);
        camera.fov = state.fov;
        camera.updateProjectionMatrix();
        camera.lookAt(currentTarget);
      },
      onComplete: () => {
        activeTween = null;
        if (onComplete) onComplete();
      },
    });
  }

  function flyBack(onComplete) {
    if (activeTween) activeTween.kill();
    const state = {
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      tx: currentTarget.x,
      ty: currentTarget.y,
      tz: currentTarget.z,
      fov: camera.fov,
    };

    activeTween = gsap.to(state, {
      px: savedPos.x,
      py: savedPos.y,
      pz: savedPos.z,
      tx: savedTarget.x,
      ty: savedTarget.y,
      tz: savedTarget.z,
      fov: savedFov,
      duration: TUNING.flyOutDuration,
      ease: 'power3.out',
      onUpdate: () => {
        camera.position.set(state.px, state.py, state.pz);
        currentTarget.set(state.tx, state.ty, state.tz);
        camera.fov = state.fov;
        camera.updateProjectionMatrix();
        camera.lookAt(currentTarget);
      },
      onComplete: () => {
        activeTween = null;
        currentPos.copy(camera.position);
        isFlying = false;
        if (onComplete) onComplete();
      },
    });
  }

  function update(dt) {
    if (isFlying || isEntering) return;

    const baseFov = sampleKeyframes(scrollProgress, desiredPos, desiredTarget);
    desiredPos.z += focusState.dollyZ;
    desiredPos.y += focusState.dollyY;

    const alpha = 1 - Math.exp(-TUNING.lerpRate * Math.min(dt, 0.05));
    currentPos.lerp(desiredPos, alpha);
    currentTarget.lerp(desiredTarget, alpha);

    const targetFov = baseFov + focusState.fovOffset;
    if (Math.abs(camera.fov - targetFov) > 0.015) {
      camera.fov += (targetFov - camera.fov) * alpha;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(currentPos);

    // Zero parallax on the Index File (0.16..0.26) so reading & scribbling stay rock-steady
    const onIndexBook = scrollProgress >= 0.16 && scrollProgress <= 0.26;
    const parallaxScale = onIndexBook ? 0 : 1;

    lookDir.subVectors(currentTarget, currentPos);
    eulerTmp.set(
      pointer.y * TUNING.pointerPitch * parallaxScale,
      -pointer.x * TUNING.pointerYaw * parallaxScale,
      0,
      'YXZ'
    );
    lookDir.applyEuler(eulerTmp);
    camera.lookAt(currentPos.x + lookDir.x, currentPos.y + lookDir.y, currentPos.z + lookDir.z);
  }

  function dispose() {
    if (activeTween) activeTween.kill();
    if (focusTween) focusTween.kill();
  }

  setDoorwayStartPose();

  return {
    setPointer,
    setScrollProgress,
    setMobile,
    setProjectFocus,
    playEntranceShot,
    glideToProgress,
    flyToPose,
    flyBack,
    update,
    dispose,
    isFlying: () => isFlying,
  };
}
