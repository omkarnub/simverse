import * as THREE from 'three';
import { LIGHTING_MODES } from './config.js';

/**
 * SIMVERSE — Procedural Classroom PMREM HDR Environment Map
 * Builds rich multi-band sky & interior lightboxes for Morning and GTA-6 Sunset.
 * In RTX ULTRA mode, boosts specular sun-disc, horizon magenta/gold bands, and
 * overhead strip intensity so varnished oak, clearcoat parquet, brass, and chrome gleam.
 */

export const TUNING = {
  roomSize: 10,
  windowIntensityMorning: 3.6,
  windowIntensitySunset: 5.2,
  ultraBoost: 1.55,
};

function buildEnvTexture(pmremGenerator, mode, isUltra) {
  const envScene = new THREE.Scene();
  const isMorning = mode === 'morning';
  const boost = isUltra ? TUNING.ultraBoost : 1.0;

  // Interior ambient shell
  const wallGeo = new THREE.BoxGeometry(TUNING.roomSize, TUNING.roomSize * 0.65, TUNING.roomSize);
  const wallMat = new THREE.MeshBasicMaterial({
    color: isMorning ? 0xded9cf : 0x3b234a, // Cool twilight violet interior bounce in Sunset
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(wallGeo, wallMat));

  // Warm honey-oak floor bounce
  const floorMat = new THREE.MeshBasicMaterial({
    color: isMorning ? 0xb58654 : 0x9c4824,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(TUNING.roomSize, TUNING.roomSize), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -TUNING.roomSize * 0.32;
  envScene.add(floor);

  // Ceiling bounce
  const ceilMat = new THREE.MeshBasicMaterial({
    color: isMorning ? 0xf2f4f7 : 0x5d3b72,
  });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(TUNING.roomSize, TUNING.roomSize), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = TUNING.roomSize * 0.32;
  envScene.add(ceil);

  // -X Window Wall multi-band sky emitter
  if (isMorning) {
    const winColor = new THREE.Color(0xdcf0ff).multiplyScalar(TUNING.windowIntensityMorning * boost);
    const winStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(TUNING.roomSize * 0.85, TUNING.roomSize * 0.38),
      new THREE.MeshBasicMaterial({ color: winColor })
    );
    winStrip.rotation.y = Math.PI / 2;
    winStrip.position.set(-TUNING.roomSize * 0.49, 0.4, 0);
    envScene.add(winStrip);
  } else {
    // GTA-6 Vice Sunset multi-band window emitter: violet top -> coral-magenta mid -> molten gold horizon
    const bands = [
      { y: 1.55, h: 1.4, color: 0x5b3598, mult: 2.2 * boost },
      { y: 0.45, h: 1.2, color: 0xe8486e, mult: 4.2 * boost },
      { y: -0.45, h: 1.1, color: 0xff8332, mult: 6.4 * boost },
    ];
    for (const b of bands) {
      const c = new THREE.Color(b.color).multiplyScalar(b.mult);
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(TUNING.roomSize * 0.88, b.h),
        new THREE.MeshBasicMaterial({ color: c })
      );
      plane.rotation.y = Math.PI / 2;
      plane.position.set(-TUNING.roomSize * 0.49, b.y, 0);
      envScene.add(plane);
    }
  }

  // Intense HDR Sun Disc hotspot for crisp specular glints on brass & steel
  const sunDiscColor = isMorning ? new THREE.Color(0xfff7e2) : new THREE.Color(0xffb84d);
  sunDiscColor.multiplyScalar((isMorning ? 8.0 : 12.5) * boost);
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(isMorning ? 1.1 : 1.35, 28),
    new THREE.MeshBasicMaterial({ color: sunDiscColor })
  );
  sunDisc.rotation.y = Math.PI / 2;
  sunDisc.position.set(-TUNING.roomSize * 0.48, isMorning ? 1.5 : 0.12, 0.75);
  envScene.add(sunDisc);

  // Subtle green chalkboard absorption on -Z wall
  const boardPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 1.8),
    new THREE.MeshBasicMaterial({ color: 0x1b3424 })
  );
  boardPatch.position.set(0, 0.3, -TUNING.roomSize * 0.49);
  envScene.add(boardPatch);

  // Fluorescent ceiling specular highlights
  const stripColor = new THREE.Color(isMorning ? 0xf6faff : 0xffd2a6).multiplyScalar(2.4 * boost);
  const stripMat = new THREE.MeshBasicMaterial({ color: stripColor });
  for (const sx of [-2.2, 2.2]) {
    for (const sz of [-2.0, 2.0]) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.8), stripMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(sx, TUNING.roomSize * 0.31, sz);
      envScene.add(bar);
    }
  }

  return pmremGenerator.fromScene(envScene, isUltra ? 0.022 : 0.036);
}

export function createEnvironment(renderer, scene, { isUltra = false } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const targets = {
    morning: buildEnvTexture(pmrem, 'morning', isUltra),
    sunset: buildEnvTexture(pmrem, 'sunset', isUltra),
  };

  function applyEnv(modeKey) {
    const rt = targets[modeKey] || targets.morning;
    const preset = LIGHTING_MODES[modeKey] || LIGHTING_MODES.morning;
    scene.environment = rt.texture;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = isUltra
        ? (preset.envIntensityUltra ?? 1.2)
        : (preset.envIntensity ?? 0.68);
    }
  }

  function dispose() {
    targets.morning.dispose();
    targets.sunset.dispose();
    pmrem.dispose();
  }

  applyEnv('morning');
  return { applyEnv, dispose };
}
