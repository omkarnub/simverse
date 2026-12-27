import * as THREE from 'three';
import { mergeStaticMeshes } from '../core/MeshMerge.js';
import { ROOM } from '../config/room.js';
import { LIGHTING_MODES, DEFAULT_LIGHTING_MODE } from '../config/lighting.js';
import {
  createSkyTexture,
  createCurtainTexture,
} from '../core/Textures.js';

/**
 * Left window wall glazing, aluminum mullions (casting crisp diagonal sunlight bars),
 * pleated translucent sheer linen curtains driven by real multi-frequency wind-gust cloth physics,
 * exterior concrete balcony + metal railing, and sunlit maple_tree.glb foliage.
 * Zero fake floating dust orbs or polygon sunbeam cards — pure real-life optical lighting.
 */
export async function buildWindowsAndSky(scene, loader, qualityConfig) {
  const group = new THREE.Group();
  group.name = 'WindowsAndSky';

  const { halfW, windowSillY, windowTopY } = ROOM;
  const winH = windowTopY - windowSillY;
  const winMidY = (windowSillY + windowTopY) / 2;

  // 1. Overexposed Luminous Sky Dome (photographic sunlit window glow)
  const skyGeo = new THREE.SphereGeometry(42, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: createSkyTexture(LIGHTING_MODES[DEFAULT_LIGHTING_MODE]),
    side: THREE.BackSide,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.rotation.y = 0.08;
  skyDome.userData.noMerge = true;
  group.add(skyDome);

  // 2. Multi-pane Japanese Aluminum Sliding Window Frames (cast crisp diagonal shadows)
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x626972,
    metalness: 0.48,
    roughness: 0.34,
  });
  // Darker anodized recessed sliding track channels along sill, head, and transom
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x3b414a,
    metalness: 0.54,
    roughness: 0.38,
  });

  // Subtle diagonal reflection & lower-sill dust gradient on window panes
  const winGlassCanvas = document.createElement('canvas');
  winGlassCanvas.width = 256;
  winGlassCanvas.height = 256;
  const wgCtx = winGlassCanvas.getContext('2d');
  wgCtx.clearRect(0, 0, 256, 256);
  // Faint diagonal specular sheen band
  const diagGrad = wgCtx.createLinearGradient(0, 0, 256, 256);
  diagGrad.addColorStop(0.0, 'rgba(255, 253, 248, 0.10)');
  diagGrad.addColorStop(0.28, 'rgba(255, 252, 244, 0.28)');
  diagGrad.addColorStop(0.42, 'rgba(255, 252, 244, 0.04)');
  diagGrad.addColorStop(0.68, 'rgba(248, 250, 255, 0.14)');
  diagGrad.addColorStop(0.82, 'rgba(255, 255, 255, 0.02)');
  diagGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.08)');
  wgCtx.fillStyle = diagGrad;
  wgCtx.fillRect(0, 0, 256, 256);
  // Ultra-faint lower-sill dust haze
  const dustGrad = wgCtx.createLinearGradient(0, 175, 0, 256);
  dustGrad.addColorStop(0.0, 'rgba(232, 226, 214, 0.0)');
  dustGrad.addColorStop(1.0, 'rgba(232, 226, 214, 0.22)');
  wgCtx.fillStyle = dustGrad;
  wgCtx.fillRect(0, 175, 256, 81);
  const windowGlassTex = new THREE.CanvasTexture(winGlassCanvas);
  windowGlassTex.colorSpace = THREE.SRGBColorSpace;

  const glassMat = qualityConfig.id === 'lite'
    ? new THREE.MeshStandardMaterial({
        map: windowGlassTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        roughness: 0.07,
        metalness: 0.06,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        map: windowGlassTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.46,
        roughness: 0.06,
        metalness: 0.05,
        clearcoat: 0.65,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

  const bays = [
    { z0: -3.88, z1: -2.16 },
    { z0: -1.88, z1: -0.14 },
    { z0: 0.14, z1: 1.88 },
    { z0: 2.16, z1: 3.88 },
  ];

  const winX = -halfW - 0.12;
  const addFrameBar = (w, h, d, x, y, z, mat = frameMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };

  bays.forEach(({ z0, z1 }) => {
    const bw = z1 - z0;
    const zc = (z0 + z1) / 2;
    addFrameBar(0.07, 0.05, bw, winX, windowSillY + 0.025, zc);
    addFrameBar(0.07, 0.05, bw, winX, windowTopY - 0.025, zc);
    addFrameBar(0.07, winH, 0.05, winX, winMidY, z0 + 0.025);
    addFrameBar(0.07, winH, 0.05, winX, winMidY, z1 - 0.025);
    const transomY = windowSillY + winH * 0.66;
    addFrameBar(0.075, 0.055, bw, winX, transomY, zc);
    addFrameBar(0.06, winH, 0.048, winX, winMidY, zc);

    // Darker recessed inner sliding track channels (sill, head, and transom rail)
    addFrameBar(0.042, 0.020, bw - 0.06, winX + 0.022, windowSillY + 0.056, zc, trackMat);
    addFrameBar(0.042, 0.018, bw - 0.06, winX + 0.022, windowTopY - 0.055, zc, trackMat);
    addFrameBar(0.045, 0.016, bw - 0.06, winX + 0.024, transomY - 0.032, zc, trackMat);

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.08, winH - 0.08), glassMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(winX, winMidY, zc);
    pane.castShadow = false;
    group.add(pane);
  });

  // 3. Exterior Concrete Balcony + Metal Safety Railing
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc8c2b8, roughness: 0.88 });
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 12.0), concreteMat);
  balcony.position.set(-halfW - 1.05, -0.08, 0);
  balcony.receiveShadow = true;
  group.add(balcony);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, metalness: 0.52, roughness: 0.42 });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 11.6), railMat);
  topRail.position.set(-halfW - 1.72, 1.12, 0);
  topRail.castShadow = true;
  group.add(topRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 11.6), railMat);
  midRail.position.set(-halfW - 1.72, 0.62, 0);
  midRail.castShadow = true;
  group.add(midRail);

  for (let rz = -5.2; rz <= 5.21; rz += 1.04) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.04), railMat);
    post.position.set(-halfW - 1.72, 0.57, rz);
    post.castShadow = true;
    group.add(post);
  }

  // 4. Exterior Courtyard Ground + Distant Soft Sunlit City / School Wing Silhouette
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x62774e, roughness: 0.92 });
  const extGround = new THREE.Mesh(new THREE.PlaneGeometry(40, 48), groundMat);
  extGround.rotation.x = -Math.PI / 2;
  extGround.position.set(-halfW - 18, -3.2, 0);
  group.add(extGround);

  const distantMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2b0,
    roughness: 0.95,
    metalness: 0.0,
  });
  const silhouettes = [
    [-34, -2.2, -14, 5.0, 4.2, 7.0],
    [-36, -2.5, -2, 5.5, 3.6, 8.5],
    [-34, -2.1, 11, 4.8, 4.4, 6.5],
  ];
  silhouettes.forEach(([x, y, z, w, h, d]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), distantMat);
    b.position.set(x, y, z);
    group.add(b);
  });

  // 5. Real Sunlit Maple Trees (maple_tree.glb) positioned cleanly outside the balcony
  const swayTrees = [];
  const treeSpots = [
    { x: -10.8, y: -3.1, z: -4.2, h: 6.4, ry: 0.6 },
    { x: -11.4, y: -3.2, z: 0.8, h: 6.8, ry: 2.3 },
    { x: -10.4, y: -3.1, z: 5.0, h: 6.2, ry: 4.2 },
  ];

  if (qualityConfig.id === 'lite') {
    try {
      const treeInstGroup = await loader.createInstancedGroup(
        'maple_tree.glb',
        treeSpots.map((spot) => ({
          position: [spot.x, spot.y, spot.z],
          rotation: [0, spot.ry, 0],
          scale: spot.h / 6.5,
        })),
        { height: 6.5, castShadow: false, receiveShadow: false }
      );
      treeInstGroup.userData.noMerge = true;
      group.add(treeInstGroup);
    } catch {
      // ignore if missing
    }
  } else {
    for (const spot of treeSpots) {
      try {
        const tree = await loader.createInstance('maple_tree.glb', {
          height: spot.h,
          position: [spot.x, spot.y, spot.z],
          rotation: [0, spot.ry, 0],
          castShadow: false,
          receiveShadow: false,
        });
        tree.userData.noMerge = true;
        group.add(tree);
        swayTrees.push({ obj: tree, phase: spot.z * 0.7 });
      } catch {
        // ignore if missing
      }
    }
  }

  // 6. Softly Pleated Translucent Sheer Linen Curtains with Real Wind-Gust Cloth Physics
  // Slim anodized aluminum top curtain track + wall brackets + subtle glider rings
  const curtainRailMat = new THREE.MeshStandardMaterial({ color: 0x8e959e, metalness: 0.62, roughness: 0.30 });
  const curtainBracketMat = new THREE.MeshStandardMaterial({ color: 0x454b54, metalness: 0.58, roughness: 0.38 });
  const trackY = windowTopY + 0.022;
  const trackX = -halfW + 0.21;
  const curtainTrack = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 8.24), curtainRailMat);
  curtainTrack.position.set(trackX, trackY, 0);
  group.add(curtainTrack);
  // Subtle underside track slot line
  const trackSlot = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.008, 8.22), curtainBracketMat);
  trackSlot.position.set(trackX, trackY - 0.012, 0);
  group.add(trackSlot);
  // Wall-mount brackets along the window wall
  [-3.95, -2.02, 0.0, 2.02, 3.95].forEach((bz) => {
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.026), curtainBracketMat);
    brk.position.set(-halfW + 0.11, trackY + 0.004, bz);
    group.add(brk);
  });

  const curtainTex = createCurtainTexture();
  const curtainMat = new THREE.MeshStandardMaterial({
    map: curtainTex,
    emissiveMap: curtainTex,
    color: 0xfbf8f2,
    emissive: new THREE.Color(LIGHTING_MODES[DEFAULT_LIGHTING_MODE].curtainGlowColor),
    emissiveIntensity: LIGHTING_MODES[DEFAULT_LIGHTING_MODE].curtainGlowIntensity,
    roughness: 0.90,
    metalness: 0.0,
    transparent: true,
    opacity: 0.77,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const curtainZs = [-3.78, -2.02, 0.0, 2.02, 3.78];
  const curtains = [];
  curtainZs.forEach((cz, idx) => {
    const cw = idx === 0 || idx === 4 ? 0.46 : 0.56;
    const ch = winH - 0.04;
    const geo = new THREE.PlaneGeometry(cw, ch, 20, 24);
    const posArr = geo.attributes.position.array;

    const isTied = idx === 0 || idx === 4;
    for (let i = 0; i < posArr.length; i += 3) {
      const bx = posArr[i];
      const by = posArr[i + 1];
      const yNorm = Math.max(0, (ch / 2 - by) / ch);
      const pinch = isTied ? 1.0 - 0.22 * Math.exp(-Math.pow((yNorm - 0.62) / 0.2, 2)) : 1.0;
      posArr[i] = bx * pinch;
      const pleatZ = Math.sin((bx / cw) * Math.PI * 10.0) * 0.052 * (0.38 + 0.62 * yNorm);
      posArr[i + 2] = pleatZ;
    }

    // Small curtain glider hooks connecting top of panel to the track
    const hookCount = isTied ? 4 : 5;
    for (let h = 0; h < hookCount; h++) {
      const hz = cz - cw * 0.42 + (cw * 0.84) * (h / (hookCount - 1));
      const glider = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.010), curtainBracketMat);
      glider.position.set(trackX, trackY - 0.018, hz);
      group.add(glider);
    }
    geo.computeVertexNormals();

    const basePos = new Float32Array(posArr);
    const mesh = new THREE.Mesh(geo, curtainMat);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(-halfW + 0.22, windowTopY - ch / 2 - 0.01, cz);
    mesh.castShadow = false;
    mesh.userData.noMerge = true;
    group.add(mesh);
    curtains.push({ mesh, geo, basePos, phase: idx * 1.15, cz, cw, ch, isTied });

    if (isTied) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.042, cw * 0.84),
        new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.88 })
      );
      band.position.set(-halfW + 0.22, windowTopY - ch * 0.62, cz);
      group.add(band);
    }
  });

  // Losslessly merge static window frames, glass panes, balcony rails & distant silhouettes
  mergeStaticMeshes(group);
  scene.add(group);

  let currentQuality = qualityConfig;
  let currentGust = 0.15;
  let curtainFrame = 0;

  function sampleWindGust(t) {
    const slowCycle = 0.5 + 0.5 * Math.sin(t * 0.42 + Math.sin(t * 0.17) * 1.6);
    const surge = Math.pow(slowCycle, 3.2);
    const secondary = Math.pow(0.5 + 0.5 * Math.sin(t * 0.89 + 1.4), 4.0) * 0.45;
    const micro = 0.08 * Math.sin(t * 2.35) * Math.cos(t * 1.47);
    return THREE.MathUtils.clamp(0.11 + surge * 0.78 + secondary + micro, 0.06, 1.0);
  }

  // Lightweight 2K WebP sky maps (~343 KB total) for Standard mode — exact HDRI sunset/morning view at 0 FPS cost
  const stdSkyTex = { golden: null, morning: null };
  const stdSkyLoading = { golden: null, morning: null };
  let currentModeId = DEFAULT_LIGHTING_MODE;
  const stdSkyRotY = {
    golden: THREE.MathUtils.degToRad(-118),
    morning: THREE.MathUtils.degToRad(148),
  };

  function ensureStdSkyLoaded(modeId = currentModeId) {
    const key = modeId === 'morning' ? 'morning' : 'golden';
    if (stdSkyTex[key]) return Promise.resolve(true);
    if (stdSkyLoading[key]) return stdSkyLoading[key];
    const tl = new THREE.TextureLoader();
    const url = key === 'morning' ? './textures/sky_morning_std.webp' : './textures/sky_golden_std.webp';
    stdSkyLoading[key] = new Promise((resolve) => {
      tl.load(
        url,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          stdSkyTex[key] = tex;
          resolve(true);
        },
        undefined,
        () => resolve(false)
      );
    });
    return stdSkyLoading[key];
  }

  function applyStdSkyIfActive() {
    if (currentQuality.id !== 'standard' && currentQuality.id !== 'lite') return;
    const tex = currentModeId === 'morning' ? stdSkyTex.morning : stdSkyTex.golden;
    if (!tex) {
      ensureStdSkyLoaded(currentModeId).then((ok) => {
        if (ok) applyStdSkyIfActive();
      });
      return;
    }
    const rotY = currentModeId === 'morning' ? stdSkyRotY.morning : stdSkyRotY.golden;
    scene.background = tex;
    scene.backgroundIntensity = 1.0;
    scene.backgroundRotation.set(0, rotY, 0);
    skyDome.visible = false;
  }

  if (currentQuality.id === 'standard' || currentQuality.id === 'lite') {
    ensureStdSkyLoaded(currentModeId).then((ok) => {
      if (ok) applyStdSkyIfActive();
    });
  }

  return {
    group,
    getGustStrength() {
      return currentGust;
    },
    applyLighting(modeId) {
      currentModeId = modeId === 'morning' ? 'morning' : 'golden';
      const preset = LIGHTING_MODES[modeId] || LIGHTING_MODES[DEFAULT_LIGHTING_MODE];
      const isHigh = currentQuality?.id === 'high';
      if (skyMat.map) skyMat.map.dispose();
      if (isHigh && modeId === 'golden') {
        skyMat.map = createSkyTexture({
          ...preset,
          skyTop: '#4e5d7a',
          skyMid: '#d99058',
          skyHorizon: '#ffd296',
          sunGlowColor: '#ffe0a8',
          cloudTint: '#ffcaa0',
          cloudShadow: '#8d6558',
        });
        curtainMat.emissive.setHex(0xffb466);
        curtainMat.emissiveIntensity = 0.46;
      } else {
        skyMat.map = createSkyTexture(preset);
        if (modeId === 'golden') {
          curtainMat.emissive.setHex(0xffb466);
          curtainMat.emissiveIntensity = 0.48;
        } else {
          curtainMat.emissive.setHex(preset.curtainGlowColor);
          curtainMat.emissiveIntensity = isHigh ? 0.30 : preset.curtainGlowIntensity;
        }
      }
      skyMat.needsUpdate = true;
      if (currentQuality.id === 'standard' || currentQuality.id === 'lite') {
        applyStdSkyIfActive();
      }
    },
    setHdrSkyActive(active) {
      if (active) {
        skyDome.visible = false;
      } else if ((currentQuality.id === 'standard' || currentQuality.id === 'lite') && stdSkyTex.golden && stdSkyTex.morning) {
        applyStdSkyIfActive();
      } else {
        skyDome.visible = true;
      }
    },
    applyQuality(q) {
      currentQuality = q;
      if (q.id === 'standard' || q.id === 'lite') {
        ensureStdSkyLoaded().then((ok) => {
          if (ok) applyStdSkyIfActive();
        });
      }
    },
    update(elapsed) {
      // Smoothly modulate wind amplitude without ever varying frequency inside sin(elapsed * freq)
      currentGust = sampleWindGust(elapsed);
      curtainFrame = (curtainFrame + 1) & 1;

      if (currentQuality.curtainWave) {
        curtains.forEach(({ geo, basePos, phase, cz, ch, isTied }) => {
          const localGust = sampleWindGust(elapsed - cz * 0.22);
          const mobility = isTied ? 0.35 : 1.0;
          const pos = geo.attributes.position.array;

          for (let i = 0; i < pos.length; i += 3) {
            const bx = basePos[i];
            const by = basePos[i + 1];
            const bz = basePos[i + 2];
            const yNorm = Math.max(0, (ch / 2 - by) / ch);
            const drapeWeight = Math.pow(yNorm, 1.5) * mobility;

            // Smooth, calm, natural inward breeze billow (zero high-frequency folding or pier clipping)
            const swell = (0.025 + localGust * 0.145) * drapeWeight;
            const gentleWave =
              Math.sin(elapsed * 1.35 - yNorm * 2.4 + phase) *
              (0.012 + localGust * 0.026) *
              drapeWeight;
            const softRipple =
              Math.sin(elapsed * 2.1 + bx * 3.2 - yNorm * 1.8 + phase) *
              0.009 *
              localGust *
              Math.pow(yNorm, 2.0) *
              mobility;

            pos[i] = bx;
            pos[i + 1] = by;
            pos[i + 2] = bz + Math.max(0.0, swell + gentleWave + softRipple);
          }
          geo.attributes.position.needsUpdate = true;
          // Recompute normals at half-rate (~30Hz) for crisp shading with half the CPU cost
          if (curtainFrame === 0) {
            geo.computeVertexNormals();
          }
        });
      }

      // Calm, organic multi-axis tree breeze (constant base frequency -> zero phase-whipping glitches!)
      swayTrees.forEach(({ obj, phase }) => {
        const amp = 0.004 + currentGust * 0.011;
        obj.rotation.z =
          (Math.sin(elapsed * 0.62 + phase) * 0.7 + Math.sin(elapsed * 1.13 + phase * 1.4) * 0.3) * amp;
        obj.rotation.x = Math.cos(elapsed * 0.48 + phase * 0.8) * amp * 0.45;
      });
    },
  };
}
