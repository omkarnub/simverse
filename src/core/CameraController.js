import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_VIEWS, ROOM, getDeskPosition } from '../config/room.js';
import { SIMS } from '../config/sims.js';

/**
 * Top-of-classroom overhead hero crane pose (safely below 3.15m ceiling & 2.97m beams)
 * used during the preloader reveal before gliding smoothly down to eye level.
 */
const CAMERA_INTRO_TOP = {
  position: [0.0, 2.82, 4.12],
  target: [0.0, 0.92, -2.65],
  fov: 48,
};

const CAMERA_HERO_CENTER = {
  id: 'heroCenter',
  position: [0.0, 1.50, 3.75],
  target: [0.0, 1.24, -3.35],
  fov: 45,
};

// Straight top-down framing over the open 3D Lab Register (centered at x=0.02, y=1.148, z=-3.72).
// +0.045m Z offset (~3.9 deg) reads flat/straight-on while staying safely clear of lookAt gimbal flip.
const REGISTER_TOP_POS = [0.02, 1.76, -3.675];
const REGISTER_TOP_TARGET = [0.02, 1.148, -3.72];
const REGISTER_TOP_FOV = 38.0;

export const REGISTER_HOLD_CENTER_T = 0.37;

/**
 * Cinematic wider 3/4 diagonal framing for all 9 classroom tables (Table 01 -> Table 09).
 * Camera sits slightly right & further back looking diagonally left-forward across each
 * project desk so the sunlit left windows, curtains, and classroom depth frame every shot
 * while keeping the active apparatus clearly readable beside the right-side caption.
 */
const TABLE_START_T = 0.485;
const TABLE_STEP_T = 0.05;
const DESK_TOP_Y = ROOM.deskHeight + 0.008;

export const TABLE_TOUR_STOPS = SIMS.map((sim, idx) => {
  const [dx, dz] = getDeskPosition(sim.deskRow, sim.deskCol);
  const t = Number((TABLE_START_T + idx * TABLE_STEP_T).toFixed(3));
  // Clamp safely inside right corridor wall (+4.1) and back wall (+4.8)
  const camX = Math.min(dx + 0.42, 3.68);
  const camZ = Math.min(dz + 0.70, 4.22);
  const camY = DESK_TOP_Y + 0.28;
  return {
    t,
    sim,
    pos: [camX, camY, camZ],
    target: [dx - 0.08, DESK_TOP_Y + 0.11, dz - 0.04],
    fov: 41.5,
  };
});

/**
 * Discrete Cinema Stops along the 4-Act Classroom Journey.
 * One scroll gesture (gentle OR strong flick) advances EXACTLY ONE STOP at a slow,
 * steady, eye-soothing pace and pauses cleanly on every component (Board, Register, each Table, Finale).
 */
export const CINEMA_STOPS = [
  { id: 'hero',       t: 0.00,  pos: [0.00, 1.50,  3.75], target: [0.00, 1.24, -3.35], fov: 45.0, duration: 1.15 },
  { id: 'aisle',      t: 0.10,  pos: [0.00, 1.54,  1.45], target: [0.00, 1.44, -4.15], fov: 42.5, duration: 1.15 },
  { id: 'board',      t: 0.20,  pos: [0.00, 1.66, -1.22], target: [0.00, 1.70, -4.74], fov: 40.0, duration: 1.20 },
  { id: 'register',   t: 0.37,  pos: REGISTER_TOP_POS,    target: REGISTER_TOP_TARGET, fov: REGISTER_TOP_FOV, duration: 1.30 },
  ...TABLE_TOUR_STOPS.map(({ t, sim, pos, target, fov }) => ({
    id: sim.id,
    t,
    pos,
    target,
    fov,
    duration: 1.12,
  })),
  { id: 'quiz',       t: 0.935, pos: [2.64, 1.008, 1.52], target: [2.14, 0.838,  0.78], fov: 41.5, duration: 1.15 },
  { id: 'finale',     t: 1.00,  pos: [0.00, 1.50,  3.75], target: [0.00, 1.24, -3.35], fov: 45.0, duration: 1.35 },
];

const STOP_POS_VECS = CINEMA_STOPS.map((s) => new THREE.Vector3(...s.pos));
const STOP_TARGET_VECS = CINEMA_STOPS.map((s) => new THREE.Vector3(...s.target));

function smootherstep(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const MAX_STOP_U = CINEMA_STOPS.length - 1;

/**
 * Desk-to-desk "steadicam": the gaze turns to the next desk first, the camera
 * walks after it in one unbroken move, and both come to rest together.
 */
const STEADICAM = {
  delay: 0.14,     // fraction of the move the body waits behind the gaze
  gazeDone: 0.74,  // fraction of the move by which the gaze has arrived
  pullPerM: 0.14,  // gentle step back per metre travelled
  pullMax: 0.38,
  rise: 0.07,      // metres
};

const isTableIndex = (i) => i >= 4 && i <= 12;

/** Pose at linear time p (0..1) between two desk poses. One continuous move, no cuts. */
function sampleSteadicam(posA, posB, tgtA, tgtB, p, outPos, outTarget) {
  const body = smootherstep((p - STEADICAM.delay) / (1 - STEADICAM.delay));
  const bell = Math.sin(Math.PI * body) ** 2;
  const dist = Math.hypot(tgtB.x - tgtA.x, tgtB.z - tgtA.z);

  outTarget.lerpVectors(tgtA, tgtB, smootherstep(p / STEADICAM.gazeDone));
  outPos.lerpVectors(posA, posB, body);
  outPos.y += STEADICAM.rise * bell;
  outPos.z = Math.min(4.45, outPos.z + Math.min(STEADICAM.pullMax, STEADICAM.pullPerM * dist) * bell);
}

function chapterUToRailT(u) {
  const clamped = THREE.MathUtils.clamp(u, 0, MAX_STOP_U);
  const i0 = Math.floor(clamped);
  const i1 = Math.min(MAX_STOP_U, i0 + 1);
  const frac = clamped - i0;
  return THREE.MathUtils.lerp(CINEMA_STOPS[i0].t, CINEMA_STOPS[i1].t, frac);
}

function railTToChapterU(t) {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < MAX_STOP_U; i++) {
    const t0 = CINEMA_STOPS[i].t;
    const t1 = CINEMA_STOPS[i + 1].t;
    if (clamped <= t1 || i === MAX_STOP_U - 1) {
      const span = Math.max(0.0001, t1 - t0);
      return i + THREE.MathUtils.clamp((clamped - t0) / span, 0, 1);
    }
  }
  return MAX_STOP_U;
}

/**
 * Ultra-controlled, slow & steady cinema camera controller:
 * - Overhead-to-eye-level intro crane descent
 * - Discrete chapter-stop navigation: a strong scroll flick NEVER skips multiple tables;
 *   each gesture glides calmly to the next stop with minimum-jerk quintic easing + brief arrival settle
 * - Direct click on any experiment in the 3D Register jumps calmly to that table's stop,
 *   and scrolling / WASD / Arrow keys immediately step smoothly to the next or previous table
 */
export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxDistance = 8.2;
    this.controls.minDistance = 0.7;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.enabled = false;

    this.activeView = 'entrance';
    this.isAnimating = false;
    this.isIntroHold = false;
    this.animMode = 'smoother';
    this.animElapsed = 0;
    this.animDuration = 1.20;
    this._onAnimComplete = null;

    this.startPos = new THREE.Vector3();
    this.endPos = new THREE.Vector3();
    this._respPos = new THREE.Vector3();
    this._respTarget = new THREE.Vector3();
    this.startTarget = new THREE.Vector3();
    this.endTarget = new THREE.Vector3();
    this.startFov = 45;
    this.endFov = 45;
    this.startRailT = 0;
    this.endRailT = 0;
    this.syncRailDuringAnim = false;

    this.currentTarget = new THREE.Vector3(...CAMERA_HERO_CENTER.target);
    this.pointer = { x: 0, y: 0 };
    this.smoothPointer = { x: 0, y: 0 };
    this.breathTime = 0;

    // Smooth continuous Lenis/GSAP-style rail scroll state
    this.railEnabled = false;
    this.railLocked = false;
    this.currentStopIndex = 0;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this._preBoardStopIndex = null;
    this.isViewingQR = false;
    this._preQRPos = null;
    this._preQRTarget = null;
    this._preQRFov = null;
    this.pausedPos = new THREE.Vector3();
    this.pausedTarget = new THREE.Vector3();
    this.pausedFov = 45;
    this.onKeyIntercept = null;
    this.targetProgress = 0;
    this.smoothProgress = 0;
    this.targetU = 0;
    this.smoothU = 0;
    this._scrollTween = null;
    this._wheelSettleTimer = null;
    this._lastWheelTs = 0;
    this._wheelStartU = 0;
    this._wheelDir = 0;
    this.cooldownUntil = 0;
    this._wheelAccum = 0;
    this._wheelResetTs = 0;
    this._touchStartY = null;
    this._lastTouchY = null;
    this._lastTouchTime = 0;
    this._touchVelocity = 0;
    this._respPosB = new THREE.Vector3();
    this._respTargetB = new THREE.Vector3();
    this._isDeskArc = false;
    // Leftover offset when the user takes over mid-flight (eased away, never snapped)
    this._needsHandoff = false;
    this._handoffPos = new THREE.Vector3();
    this._handoffTarget = new THREE.Vector3();
    this._handoffFov = 0;

    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._bindEvents();
    this.snapToView('entrance');
  }

  _canStepNow() {
    if (!this.railEnabled || this.railLocked || this.isAnimating) return false;
    return performance.now() >= this.cooldownUntil;
  }

  _isRestingOnDesk() {
    return !this.prefersReducedMotion && isTableIndex(this.currentStopIndex)
      && Math.abs(this.smoothU - this.currentStopIndex) < 0.02;
  }

  stepBy(delta) {
    if (!this._canStepNow()) return;
    const nextIdx = THREE.MathUtils.clamp(this.currentStopIndex + delta, 0, CINEMA_STOPS.length - 1);
    if (nextIdx === this.currentStopIndex) return;
    this.goToStopIndex(nextIdx);
  }


  /**
   * Computes aspect-compensated position, target, and FOV for any viewport
   * (16:9 desktop stays 100% untouched; tablets & portrait phones smoothly widen FOV
   * and frame the two-page Register & Table apparatus without horizontal clipping).
   */
  _computeResponsivePose(stopIndex, outPos, outTarget) {
    const stop = CINEMA_STOPS[stopIndex];
    outPos.copy(STOP_POS_VECS[stopIndex]);
    outTarget.copy(STOP_TARGET_VECS[stopIndex]);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect >= 1.50) {
      return stop.fov;
    }

    const refAspect = 1.62;
    const baseRad = THREE.MathUtils.degToRad(stop.fov);
    const fullHorizFov = THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(baseRad * 0.5) * (refAspect / Math.max(0.42, aspect)))
    );

    if (stop.id === 'register') {
      // Keep portrait register camera CLOSE & crisp so text stays large and readable edge-to-edge on phones
      const portraitT = THREE.MathUtils.clamp((1.45 - aspect) / 0.98, 0, 1);
      outPos.y = Math.min(2.14, outPos.y + portraitT * 0.36);
      outPos.z += portraitT * 0.014;
      return THREE.MathUtils.clamp(THREE.MathUtils.lerp(stop.fov, fullHorizFov, 0.56), stop.fov, 54);
    }

    if (stop.id === 'board') {
      // Pull back moderately & widen FOV on portrait phones while staying in front of row 0 desks
      const portraitT = THREE.MathUtils.clamp((1.45 - aspect) / 0.98, 0, 1);
      outPos.z = Math.min(-0.07, outPos.z + portraitT * 1.15);
      return THREE.MathUtils.clamp(THREE.MathUtils.lerp(stop.fov, fullHorizFov, 0.78), stop.fov, 68);
    }

    const isTable = stopIndex >= 4 && stopIndex <= 12;
    if (isTable) {
      const portraitT = THREE.MathUtils.clamp((1.25 - aspect) / 0.78, 0, 1);
      // Pull slightly back & lift slightly so the 3D apparatus sits cleanly above bottom mobile caption
      outPos.z = Math.min(4.28, outPos.z + portraitT * 0.28);
      outPos.y += portraitT * 0.10;
      outTarget.y -= portraitT * 0.02;
      return THREE.MathUtils.clamp(THREE.MathUtils.lerp(stop.fov, fullHorizFov, 0.62), stop.fov, 60);
    }

    // Hero, Aisle, Finale: pull back gently on narrow phones so the entire classroom & board title show
    const portraitT = THREE.MathUtils.clamp((1.35 - aspect) / 0.88, 0, 1);
    outPos.z = Math.min(4.32, outPos.z + portraitT * 0.42);
    return THREE.MathUtils.clamp(THREE.MathUtils.lerp(stop.fov, fullHorizFov, 0.74), stop.fov, 72);
  }

  _clearHandoff() {
    this._needsHandoff = false;
    this._handoffPos.set(0, 0, 0);
    this._handoffTarget.set(0, 0, 0);
    this._handoffFov = 0;
  }

  goToStopIndex(stopIndex, customDuration = null, onComplete = null) {
    this._clearHandoff();
    const idx = THREE.MathUtils.clamp(stopIndex, 0, CINEMA_STOPS.length - 1);
    const stop = CINEMA_STOPS[idx];
    const deskMove = !this.prefersReducedMotion && idx !== this.currentStopIndex
      && isTableIndex(this.currentStopIndex) && isTableIndex(idx);
    this.currentStopIndex = idx;

    this.isIntroHold = false;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this.isViewingQR = false;
    this._preBoardStopIndex = null;
    this.controls.enabled = false;

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;
    this.endFov = this._computeResponsivePose(idx, this.endPos, this.endTarget);

    this._cancelScrollSettle();
    this.startRailT = this.smoothProgress;
    this.endRailT = stop.t;
    this.targetProgress = stop.t;
    this.targetU = idx;
    this.syncRailDuringAnim = true;

    this.animMode = 'smoother';
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : (customDuration ?? stop.duration ?? 1.20);
    this._isDeskArc = deskMove;
    if (deskMove) {
      const dist = this.startPos.distanceTo(this.endPos);
      this.animDuration = THREE.MathUtils.clamp(1.45 + 0.22 * dist, 1.7, 2.2);
    }
    this.isAnimating = true;
    this._onAnimComplete = () => {
      this.smoothProgress = stop.t;
      this.targetProgress = stop.t;
      this.smoothU = idx;
      this.targetU = idx;
      this.railEnabled = true;
      this.cooldownUntil = 0;
      this._wheelAccum = 0;
      onComplete?.();
    };
  }

  /**
   * Calm, minimum-jerk flight directly to any stop by its rail progress `t`
   * (used when clicking an experiment row in the 3D Register or returning to the Register).
   */

  /**
   * Immediately halts any active scroll/camera glide right where it is (triggered by Esc).
   * The next scroll or arrow key resumes smoothly from this exact parked pose.
   */
  stopMidway() {
    if (!this.isAnimating) return false;
    this.isAnimating = false;
    this.syncRailDuringAnim = false;
    this._onAnimComplete = null;
    this.isPausedMidway = true;

    this.pausedPos.copy(this.camera.position);
    this.pausedTarget.copy(this.currentTarget);
    this.pausedFov = this.camera.fov;

    // Snap logical stop index to whichever stop is closest to our current rail progress
    let bestIdx = this.currentStopIndex;
    let bestDist = Infinity;
    CINEMA_STOPS.forEach((s, idx) => {
      const d = Math.abs(s.t - this.smoothProgress);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    this._cancelScrollSettle();
    this.currentStopIndex = bestIdx;
    this.targetProgress = this.smoothProgress;
    this.smoothU = railTToChapterU(this.smoothProgress);
    this.targetU = this.smoothU;
    this.railEnabled = true;
    this.cooldownUntil = 0;
    this._wheelAccum = 0;
    this.controls.target.copy(this.currentTarget);
    return true;
  }

  /**
   * Smooth cinematic dolly-dive directly into the active physical apparatus
   * (paired with the simulation overlay fade-in so entering a lab feels seamless).
   */
  flyToDivePose(targetCoords, duration = 0.56, onComplete = null) {
    const [tx, ty, tz] = targetCoords;
    this.isIntroHold = false;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this.isViewingQR = false;
    this._preBoardStopIndex = null;
    this.controls.enabled = false;

    this._preDivePos = this.camera.position.clone();
    this._preDiveTarget = this.currentTarget.clone();
    this._preDiveFov = this.camera.fov;

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;

    // Step smoothly forward along the camera -> apparatus vector & narrow FOV slightly (cinematic dolly)
    const dir = new THREE.Vector3(tx, ty, tz).sub(this.camera.position);
    const dist = dir.length();
    if (dist > 0.01) dir.divideScalar(dist);
    const moveDist = Math.max(0.1, dist - 0.22);
    this.endPos.copy(this.camera.position).addScaledVector(dir, moveDist);
    this.endTarget.set(tx, ty, tz);
    this.endFov = Math.max(30, this.camera.fov - 8);
    this._divePos = this.endPos.clone();
    this._diveTarget = this.endTarget.clone();
    this._diveFov = this.endFov;
    this.syncRailDuringAnim = false;

    this.animMode = 'smoother';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : duration;
    this.isAnimating = true;
    this._onAnimComplete = () => {
      // Pin camera exactly at dive close-up while the simulation overlay is open
      this.camera.position.copy(this._divePos);
      this.currentTarget.copy(this._diveTarget);
      this.camera.fov = this._diveFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentTarget);
      onComplete?.();
    };
  }

  /**
   * Exact reverse dolly zoom-out from the zoomed-in apparatus position back to the normal table view.
   */
  returnFromDive(duration = 0.72, onComplete = null) {
    if (!this._divePos || !this._preDivePos) {
      const stopIdx = THREE.MathUtils.clamp(this.currentStopIndex, 0, CINEMA_STOPS.length - 1);
      this.goToStopIndex(stopIdx, this.prefersReducedMotion ? 0.01 : duration, onComplete);
      return;
    }

    this.isIntroHold = false;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this.controls.enabled = false;

    // Guarantee frame 0 starts at the exact zoomed-in dive position
    this.startPos.copy(this._divePos);
    this.startTarget.copy(this._diveTarget);
    this.startFov = this._diveFov;
    this.camera.position.copy(this._divePos);
    this.currentTarget.copy(this._diveTarget);
    this.camera.fov = this._diveFov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.currentTarget);

    this.endPos.copy(this._preDivePos);
    this.endTarget.copy(this._preDiveTarget);
    this.endFov = this._preDiveFov;
    this.syncRailDuringAnim = false;

    this.animMode = 'smoother';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : duration;
    this.isAnimating = true;
    this._onAnimComplete = () => {
      onComplete?.();
    };
  }

  flyToRailStop(targetT, duration = 1.50, onComplete = null) {
    let bestIdx = 0;
    let bestDist = Infinity;
    CINEMA_STOPS.forEach((s, idx) => {
      const d = Math.abs(s.t - targetT);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    this.goToStopIndex(bestIdx, duration, onComplete);
  }

  /**
   * Smoothly flies the camera straight in front of the right Contributors Notice Board
   * (x = 2.74, y = 1.72, z = -4.74) with aspect-aware distance so all 8 posters stay crisp and unclipped.
   */
  flyToNoticeBoard(duration = 1.22, onComplete = null) {
    const boardX = 2.74;
    const boardY = 1.72;
    const boardZ = -4.74;

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const baseFov = aspect < 0.85 ? 52.0 : 39.0;
    // Exact trigonometric distance so the FULL 1.26m framed board always fits inside narrow phone screens
    const halfBoardSpan = 0.68; // 0.59m board + 0.04m frame + clean breathing margin
    const vHalfRad = THREE.MathUtils.degToRad(baseFov * 0.5);
    const distForHeight = halfBoardSpan / Math.tan(vHalfRad);
    const distForWidth = halfBoardSpan / (Math.tan(vHalfRad) * Math.max(0.35, aspect));
    const finalDist = THREE.MathUtils.clamp(Math.max(1.56, distForHeight, distForWidth), 1.56, 3.95);
    const targetPos = new THREE.Vector3(boardX, boardY, boardZ + finalDist);
    const targetLook = new THREE.Vector3(boardX, boardY, boardZ);

    this.isIntroHold = false;
    this.isPausedMidway = false;
    if (!this.isViewingNoticeBoard && this._preBoardStopIndex === null) {
      this._preBoardStopIndex = THREE.MathUtils.clamp(Math.round(this.smoothU), 0, MAX_STOP_U);
    }
    this.isViewingNoticeBoard = true;
    this.isViewingQR = false;
    this.controls.enabled = false;

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;
    this.endPos.copy(targetPos);
    this.endTarget.copy(targetLook);
    this.endFov = baseFov;
    this.syncRailDuringAnim = false;

    this.animMode = 'smoother';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : duration;
    this.isAnimating = true;
    this._onAnimComplete = () => {
      this.isPausedMidway = true;
      this.isViewingNoticeBoard = true;
      this.pausedPos.copy(targetPos);
      this.pausedTarget.copy(targetLook);
      this.pausedFov = baseFov;
      this.railEnabled = true;
      this.cooldownUntil = performance.now() + 180;
      this._wheelAccum = 0;
      this.controls.target.copy(targetLook);
      onComplete?.();
    };
  }


  /**
   * Smoothly swings and zooms the camera directly overhead of a table's Voxel Sakura QR tree,
   * framing the flattened QR tile + quiet zone cleanly for both desktop and mobile screens.
   */
  flyToQRTree(worldCenter, traySize = 0.118, duration = 0.85, onComplete = null) {
    this._clearHandoff();
    this._cancelScrollSettle();

    if (!this.isViewingQR) {
      this._preQRPos = this.camera.position.clone();
      this._preQRTarget = this.currentTarget.clone();
      this._preQRFov = this.camera.fov;
    }

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const qrFov = 34.0;
    const vHalfRad = THREE.MathUtils.degToRad(qrFov * 0.5);
    const halfSpan = traySize * 0.54;
    // Frame QR comfortably in upper-middle ~54% of shorter viewport edge so bottom Share/Save buttons never overlap
    const fillRatio = aspect < 0.85 ? 0.64 : 0.52;
    const distH = halfSpan / (Math.tan(vHalfRad) * fillRatio);
    const distW = halfSpan / (Math.tan(vHalfRad) * Math.max(0.42, aspect) * fillRatio);
    const camHeight = THREE.MathUtils.clamp(Math.max(distH, distW), 0.24, 0.72);

    // Slight +Z offset on target shifts the QR slightly upward in viewport, leaving generous room for bottom action pills
    const zVisualOffset = aspect < 0.85 ? 0.014 : 0.010;
    const targetLook = new THREE.Vector3(worldCenter.x, worldCenter.y, worldCenter.z + zVisualOffset);
    // Tiny +0.002m Z offset prevents lookAt gimbal flip while staying ~89.6° dead-flat overhead
    const targetPos = new THREE.Vector3(worldCenter.x, worldCenter.y + camHeight, worldCenter.z + zVisualOffset + 0.002);

    this.isIntroHold = false;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this.isViewingQR = true;
    this.controls.enabled = false;

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;
    this.endPos.copy(targetPos);
    this.endTarget.copy(targetLook);
    this.endFov = qrFov;
    this.syncRailDuringAnim = false;

    this.animMode = 'smoother';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : duration;
    this.isAnimating = true;
    this._onAnimComplete = () => {
      this.isPausedMidway = true;
      this.isViewingQR = true;
      this.pausedPos.copy(targetPos);
      this.pausedTarget.copy(targetLook);
      this.pausedFov = qrFov;
      this.railEnabled = true;
      this.cooldownUntil = performance.now() + 140;
      this._wheelAccum = 0;
      this.controls.target.copy(targetLook);
      onComplete?.();
    };
  }

  /**
   * Smoothly returns from the overhead QR view back to the exact pre-click table pose.
   */
  returnFromQR(duration = 0.72, onComplete = null) {
    if (!this._preQRPos || !this._preQRTarget) {
      this.isViewingQR = false;
      this.goToStopIndex(this.currentStopIndex, duration, onComplete);
      return;
    }

    this.isIntroHold = false;
    this.isPausedMidway = false;
    this.isViewingNoticeBoard = false;
    this.isViewingQR = false;
    this.controls.enabled = false;

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;
    this.endPos.copy(this._preQRPos);
    this.endTarget.copy(this._preQRTarget);
    this.endFov = this._preQRFov ?? 41.5;
    this.syncRailDuringAnim = false;

    this.animMode = 'smoother';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = this.prefersReducedMotion ? 0.01 : duration;
    this.isAnimating = true;
    this._onAnimComplete = () => {
      this._preQRPos = null;
      this._preQRTarget = null;
      this._preQRFov = null;
      this.railEnabled = true;
      this.cooldownUntil = 0;
      this._wheelAccum = 0;
      onComplete?.();
    };
  }

  _bindEvents() {
    this.onPointerMove = (e) => {
      if (e.pointerType === 'touch') return; // prevent parallax micro-jitter during touch scroll
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };

    this._cancelScrollSettle = () => {
      if (this._scrollTween) {
        this._scrollTween.kill();
        this._scrollTween = null;
      }
      if (this._wheelSettleTimer) {
        window.clearTimeout(this._wheelSettleTimer);
        this._wheelSettleTimer = null;
      }
    };

    this._glideToChapter = (destStop, duration = 0.88) => {
      this._cancelScrollSettle();
      const targetStop = THREE.MathUtils.clamp(Math.round(destStop), 0, MAX_STOP_U);
      const dist = Math.abs(targetStop - this.smoothU);
      if (this.prefersReducedMotion || dist < 0.002) {
        this.targetU = targetStop;
        this.smoothU = targetStop;
        this.targetProgress = chapterUToRailT(targetStop);
        this.smoothProgress = this.targetProgress;
        return;
      }
      const dur = THREE.MathUtils.clamp(duration * (0.55 + 0.55 * dist), 0.45, 1.05);
      if (window.gsap) {
        this._scrollTween = window.gsap.to(this, {
          targetU: targetStop,
          duration: dur,
          ease: 'power3.out',
          overwrite: 'auto',
          onComplete: () => {
            this._scrollTween = null;
          },
        });
      } else {
        this.targetU = targetStop;
      }
    };

    this.onWheel = (e) => {
      if (!this.railEnabled || this.railLocked) return;
      e.preventDefault();
      if (e.deltaY === 0) return;

      const now = performance.now();

      // Leaving an off-rail pose (Contributors notice board, paused midway, or dive flight):
      // smoothly fly from the exact live camera pose back to the rail instead of snapping!
      if (this.isViewingNoticeBoard || this.isPausedMidway || (this.isAnimating && !this.syncRailDuringAnim)) {
        if (now < this.cooldownUntil) return;
        this._cancelScrollSettle();
        const dir = Math.sign(e.deltaY);
        const anchor = this._preBoardStopIndex !== null ? this._preBoardStopIndex : this.currentStopIndex;
        const destStop = THREE.MathUtils.clamp(anchor + dir, 0, MAX_STOP_U);
        this._preBoardStopIndex = null;
        this.isViewingNoticeBoard = false;
        this.isPausedMidway = false;
        this.cooldownUntil = now + 420;
        this.goToStopIndex(destStop, 0.96);
        return;
      }

      // Desk to desk: one gesture plays the whole orbit flight, never a half-scrubbed one
      if (this.isAnimating && this._isDeskArc) {
        this._lastWheelTs = now;
        return;
      }
      const next = this.currentStopIndex + Math.sign(e.deltaY);
      if (!this.isAnimating && this._isRestingOnDesk() && isTableIndex(next)) {
        const freshGesture = now - this._lastWheelTs > 240;
        this._lastWheelTs = now;
        if (freshGesture) {
          this._cancelScrollSettle();
          this.goToStopIndex(next);
        }
        return;
      }

      // Interrupt any on-rail programmatic flight cleanly without snapping
      if (this.isAnimating) {
        this.isAnimating = false;
        this.syncRailDuringAnim = false;
        this._onAnimComplete = null;
        this.smoothU = railTToChapterU(this.smoothProgress);
        this.targetU = this.smoothU;
        this._needsHandoff = true;
      }
      this._cancelScrollSettle();
      this.isPausedMidway = false;
      this.isViewingNoticeBoard = false;

      let deltaY = e.deltaY;
      if (e.deltaMode === 1) deltaY *= 32;
      else if (e.deltaMode === 2) deltaY *= 400;

      const dir = Math.sign(deltaY);
      // Start a fresh 1-section gesture window after 240ms idle or direction change
      if (now - this._lastWheelTs > 240 || (this._wheelDir !== 0 && dir !== this._wheelDir)) {
        this._wheelStartU = this.smoothU;
        this._wheelDir = dir;
      }
      this._lastWheelTs = now;

      // Uniform chapter-space step: effortless (~500px = 1 section), hard-capped to +/-1 section per gesture
      const du = deltaY * 0.0020;
      const minU = Math.max(0, Math.round(this._wheelStartU) - 1);
      const maxU = Math.min(MAX_STOP_U, Math.round(this._wheelStartU) + 1);
      this.targetU = THREE.MathUtils.clamp(this.targetU + du, minU, maxU);
      this.targetProgress = chapterUToRailT(this.targetU);

      // Softly GSAP-settle onto the intended section once wheel input pauses
      this._wheelSettleTimer = window.setTimeout(() => {
        this._wheelSettleTimer = null;
        const moved = this.targetU - this._wheelStartU;
        const baseStop = Math.round(this._wheelStartU);
        let destStop = baseStop;
        if (Math.abs(moved) >= 0.14) {
          destStop = THREE.MathUtils.clamp(baseStop + Math.sign(moved), 0, MAX_STOP_U);
        }
        this._glideToChapter(destStop, 0.82);
      }, 130);
    };

    this.onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (this.onKeyIntercept?.(e)) return;

      if (!this.railEnabled || this.railLocked) return;

      const code = e.code;
      if (code === 'KeyW' || code === 'KeyD' || code === 'ArrowDown' || code === 'ArrowRight' || code === 'PageDown') {
        e.preventDefault();
        this.stepBy(1);
      } else if (code === 'KeyS' || code === 'KeyA' || code === 'ArrowUp' || code === 'ArrowLeft' || code === 'PageUp') {
        e.preventDefault();
        this.stepBy(-1);
      } else if (code === 'Home') {
        e.preventDefault();
        if (this._canStepNow()) this.goToStopIndex(0, 1.4);
      } else if (code === 'End') {
        e.preventDefault();
        if (this._canStepNow()) this.goToStopIndex(CINEMA_STOPS.length - 1, 1.4);
      }
    };

    this._isTouching = false;
    this._touchStartU = 0;
    this._touchVelocityU = 0;

    this.onTouchStart = (e) => {
      if (!this.railEnabled || this.railLocked || e.touches.length !== 1) {
        this._isTouching = false;
        this._touchStartY = null;
        this._lastTouchY = null;
        this._touchVelocityU = 0;
        return;
      }
      if (this.isAnimating && this._isDeskArc) {
        this._isTouching = false;
        this._lastTouchY = null;
        return;
      }
      this._cancelScrollSettle();
      if (this.isAnimating) {
        this.isAnimating = false;
        this.syncRailDuringAnim = false;
        this._onAnimComplete = null;
        this.smoothU = railTToChapterU(this.smoothProgress);
        this._needsHandoff = true;
      }
      this._isTouching = true;
      this._touchStartY = e.touches[0].clientY;
      this._lastTouchY = e.touches[0].clientY;
      this._lastTouchTime = performance.now();
      this._touchStartU = this.smoothU;
      this.targetU = this.smoothU;
      this._touchVelocityU = 0;
    };

    this.onTouchMove = (e) => {
      if (!this.railEnabled || this.railLocked || e.touches.length !== 1 || this._lastTouchY === null) {
        if (e.touches.length !== 1) {
          this._isTouching = false;
          this._lastTouchY = null;
        }
        return;
      }
      const currY = e.touches[0].clientY;
      const swipe = this._touchStartY - currY;
      const next = this.currentStopIndex + Math.sign(swipe);
      if (!this.isAnimating && this._isRestingOnDesk() && isTableIndex(next)) {
        if (Math.abs(swipe) >= 40) {
          this._isTouching = false;
          this._lastTouchY = null;
          this.goToStopIndex(next);
        }
        return;
      }
      const dy = this._lastTouchY - currY;
      this._lastTouchY = currY;
      if (Math.abs(dy) < 0.35) return;

      // Smoothly return from off-rail pose (Contributors notice board / dive / paused) on swipe
      if (this.isViewingNoticeBoard || this.isPausedMidway || (this.isAnimating && !this.syncRailDuringAnim)) {
        if (Math.abs(dy) < 4) return;
        this._isTouching = false;
        this._lastTouchY = null;
        this._cancelScrollSettle();
        const dir = Math.sign(dy);
        const anchor = this._preBoardStopIndex !== null ? this._preBoardStopIndex : this.currentStopIndex;
        const destStop = THREE.MathUtils.clamp(anchor + dir, 0, MAX_STOP_U);
        this._preBoardStopIndex = null;
        this.isViewingNoticeBoard = false;
        this.isPausedMidway = false;
        this.cooldownUntil = performance.now() + 420;
        this.goToStopIndex(destStop, 0.92);
        return;
      }

      this.isPausedMidway = false;
      this.isViewingNoticeBoard = false;

      // Normalized chapter drag: ~40% screen height = 1 full section, hard-capped to +/-1 section per swipe
      const now = performance.now();
      const dtSec = Math.max(0.008, Math.min(0.08, (now - this._lastTouchTime) * 0.001));
      this._lastTouchTime = now;
      const du = dy / Math.max(220, window.innerHeight * 0.40);
      const baseStop = Math.round(this._touchStartU);
      const minU = Math.max(0, baseStop - 1);
      const maxU = Math.min(MAX_STOP_U, baseStop + 1);
      this.targetU = THREE.MathUtils.clamp(this.targetU + du, minU, maxU);
      this.targetProgress = chapterUToRailT(this.targetU);

      const instVelU = THREE.MathUtils.clamp(du / dtSec, -4.5, 4.5);
      this._touchVelocityU = THREE.MathUtils.lerp(this._touchVelocityU, instVelU, 0.45);
    };

    this.onTouchEnd = () => {
      if (!this._isTouching) return;
      this._isTouching = false;
      const now = performance.now();
      const stale = this._lastTouchTime > 0 && now - this._lastTouchTime > 120;
      const moved = this.targetU - this._touchStartU;
      const velU = stale ? 0 : this._touchVelocityU;
      const baseStop = Math.round(this._touchStartU);

      let destStop = baseStop;
      // Effortless threshold: >=16% drag OR a gentle flick smoothly glides to the exact next/prev section (never skips 2!)
      if (Math.abs(moved) >= 0.16 || Math.abs(velU) >= 0.45) {
        const dir = Math.sign(Math.abs(moved) >= 0.06 ? moved : velU);
        destStop = THREE.MathUtils.clamp(baseStop + dir, 0, MAX_STOP_U);
      }

      if (this.railEnabled && !this.railLocked) {
        this._glideToChapter(destStop, 0.88);
      }
      this._touchStartY = null;
      this._lastTouchY = null;
      this._touchVelocityU = 0;
    };

    this.onTouchCancel = () => {
      this._isTouching = false;
      this._touchStartY = null;
      this._lastTouchY = null;
      this._touchVelocityU = 0;
      if (this.railEnabled && !this.railLocked) {
        this._glideToChapter(Math.round(this.smoothU), 0.65);
      }
    };

    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    this.domElement.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.domElement.addEventListener('touchmove', this.onTouchMove, { passive: true });
    this.domElement.addEventListener('touchend', this.onTouchEnd, { passive: true });
    this.domElement.addEventListener('touchcancel', this.onTouchCancel, { passive: true });
  }

  snapToIntroTop() {
    this.activeView = CAMERA_HERO_CENTER.id;
    this.isAnimating = false;
    this.isIntroHold = true;
    this.railEnabled = false;
    this.controls.enabled = false;
    this.currentStopIndex = 0;
    this.smoothProgress = 0;
    this.targetProgress = 0;

    this.camera.up.set(0, 1, 0);
    this.camera.position.set(...CAMERA_INTRO_TOP.position);
    this.currentTarget.set(...CAMERA_INTRO_TOP.target);
    this.camera.fov = CAMERA_INTRO_TOP.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.currentTarget);
    this.controls.target.copy(this.currentTarget);
  }

  playIntroDescent(duration = 2.65, onComplete = null) {
    const view = CAMERA_HERO_CENTER;
    this.activeView = view.id;
    this.isIntroHold = false;
    this.controls.enabled = false;
    this.syncRailDuringAnim = false;
    this.currentStopIndex = 0;
    this.smoothProgress = 0;
    this.targetProgress = 0;
    this._onAnimComplete = () => {
      this.railEnabled = true;
      this.cooldownUntil = 0;
      this._wheelAccum = 0;
      onComplete?.();
    };

    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.currentTarget);
    this.startFov = this.camera.fov;
    this.endFov = this._computeResponsivePose(0, this.endPos, this.endTarget);

    this.animMode = 'cinematicCrane';
    this._isDeskArc = false;
    this.animElapsed = 0;
    this.animDuration = duration;
    this.isAnimating = true;
  }

  setRailLocked(locked) {
    this.railLocked = Boolean(locked);
  }

  getRailProgress() {
    return this.smoothProgress;
  }

  getCurrentStop() {
    return CINEMA_STOPS[this.currentStopIndex];
  }

  snapToView(viewId) {
    const view = CAMERA_VIEWS[viewId] || CAMERA_VIEWS.entrance;
    this.activeView = view.id;
    this.isIntroHold = false;
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(...view.position);
    this.currentTarget.set(...view.target);
    this.camera.fov = view.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.currentTarget);
    this.controls.target.copy(this.currentTarget);
    this.controls.enabled = view.id === 'explore';
    this.isAnimating = false;
  }

  update(dt) {
    if (this.isIntroHold) {
      this.camera.lookAt(this.currentTarget);
      return;
    }

    if (this.isAnimating) {
      this.animElapsed += dt;
      const t = Math.min(1, this.animElapsed / this.animDuration);

      let ease;
      if (this.animMode === 'cinematicCrane') {
        ease = Math.pow(1 - Math.pow(1 - t, 3), 1.35);
      } else if (this._isDeskArc) {
        ease = t; // the steadicam eases gaze and body separately
      } else {
        ease = smootherstep(t);
      }

      if (this._isDeskArc) {
        sampleSteadicam(
          this.startPos, this.endPos, this.startTarget, this.endTarget,
          ease, this.camera.position, this.currentTarget
        );
      } else {
        this.camera.position.lerpVectors(this.startPos, this.endPos, ease);
        this.currentTarget.lerpVectors(this.startTarget, this.endTarget, ease);
      }
      this.camera.fov = THREE.MathUtils.lerp(this.startFov, this.endFov, ease);
      this.camera.updateProjectionMatrix();
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.currentTarget);

      if (this.syncRailDuringAnim) {
        this.smoothProgress = THREE.MathUtils.lerp(this.startRailT, this.endRailT, ease);
        this.smoothU = railTToChapterU(this.smoothProgress);
        this.targetU = this.smoothU;
      }

      if (t >= 1) {
        this.isAnimating = false;
        this.syncRailDuringAnim = false;
        this.controls.target.copy(this.currentTarget);
        this.smoothPointer.x = 0;
        this.smoothPointer.y = 0;
        this.breathTime = 0;
        const cb = this._onAnimComplete;
        this._onAnimComplete = null;
        cb?.();
      }
      return;
    }

    // Continuous GSAP/Lenis-style exponential inertia damping across all stops
    let basePos;
    let baseTarget;
    let targetFov;
    if (this.isPausedMidway) {
      basePos = this.pausedPos;
      baseTarget = this.pausedTarget;
      targetFov = this.pausedFov;
    } else {
      // Soft, creamy GSAP-grade chapter damping: responsive under finger, velvety settle on release
      const dampRate = this._isTouching ? 8.5 : 5.4;
      const damping = this.prefersReducedMotion ? 1.0 : 1 - Math.exp(-dampRate * dt);
      this.smoothU += (this.targetU - this.smoothU) * damping;
      if (Math.abs(this.targetU - this.smoothU) < 0.0005) {
        this.smoothU = this.targetU;
      }
      this.smoothProgress = chapterUToRailT(this.smoothU);
      this.targetProgress = chapterUToRailT(this.targetU);

      // Locate surrounding cinema stops and interpolate smoothly with quintic smootherstep
      let iA = 0;
      for (let i = 0; i < CINEMA_STOPS.length - 1; i++) {
        if (this.smoothProgress >= CINEMA_STOPS[i].t) iA = i;
      }
      const iB = Math.min(CINEMA_STOPS.length - 1, iA + 1);
      const sA = CINEMA_STOPS[iA];
      const sB = CINEMA_STOPS[iB];
      const span = Math.max(0.0001, sB.t - sA.t);
      const localT = smootherstep((this.smoothProgress - sA.t) / span);

      const fovA = this._computeResponsivePose(iA, this._respPos, this._respTarget);
      const fovB = this._computeResponsivePose(iB, this._respPosB, this._respTargetB);

      targetFov = THREE.MathUtils.lerp(fovA, fovB, localT);
      this._respPos.lerp(this._respPosB, localT);
      this._respTarget.lerp(this._respTargetB, localT);
      basePos = this._respPos;
      baseTarget = this._respTarget;

      if (this._needsHandoff) {
        this._needsHandoff = false;
        this._handoffPos.copy(this.camera.position).sub(basePos);
        this._handoffTarget.copy(this.currentTarget).sub(baseTarget);
        this._handoffFov = this.camera.fov - targetFov;
      }
      const keep = Math.exp(-5 * dt);
      basePos.add(this._handoffPos.multiplyScalar(keep));
      baseTarget.add(this._handoffTarget.multiplyScalar(keep));
      this._handoffFov *= keep;
      targetFov += this._handoffFov;

      // Sync nearest logical stop index for UI captions & keyboard arrows
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < CINEMA_STOPS.length; i++) {
        const d = Math.abs(CINEMA_STOPS[i].t - this.smoothProgress);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      this.currentStopIndex = bestIdx;
    }
    const stop = CINEMA_STOPS[this.currentStopIndex];

    const isRegister = stop.id === 'register';
    const isTable = this.currentStopIndex >= 4 && this.currentStopIndex <= 12;

    const pointerDamp = 1 - Math.exp(-2.6 * dt);
    this.smoothPointer.x += (this.pointer.x - this.smoothPointer.x) * pointerDamp;
    this.smoothPointer.y += (this.pointer.y - this.smoothPointer.y) * pointerDamp;

    const parallaxScale = this.prefersReducedMotion || isRegister || this.isViewingQR ? 0 : (this.isViewingNoticeBoard ? 0.14 : (isTable ? 0.18 : 0.55));
    this.breathTime += dt;
    const breathAmp = this.prefersReducedMotion || isRegister || this.isViewingNoticeBoard || this.isViewingQR ? 0 : (isTable ? 0.20 : 0.50);
    const breathY = Math.sin(this.breathTime * 0.45) * 0.005 * breathAmp;
    const breathX = Math.cos(this.breathTime * 0.30) * 0.003 * breathAmp;

    this.camera.position.set(
      basePos.x + this.smoothPointer.x * 0.07 * parallaxScale + breathX,
      basePos.y - this.smoothPointer.y * 0.035 * parallaxScale + breathY,
      basePos.z
    );

    this.currentTarget.set(
      baseTarget.x + this.smoothPointer.x * 0.035 * parallaxScale,
      baseTarget.y - this.smoothPointer.y * 0.018 * parallaxScale,
      baseTarget.z
    );

    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.currentTarget);
  }

  dispose() {
    this._cancelScrollSettle?.();
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    this.domElement.removeEventListener('touchstart', this.onTouchStart);
    this.domElement.removeEventListener('touchmove', this.onTouchMove);
    this.domElement.removeEventListener('touchend', this.onTouchEnd);
    this.domElement.removeEventListener('touchcancel', this.onTouchCancel);
    this.controls.dispose();
  }
}
