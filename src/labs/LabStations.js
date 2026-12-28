import * as THREE from 'three';
import { mergeStaticMeshes, compactMaterialGroups } from '../core/MeshMerge.js';
import { SIMS } from '../config/sims.js';
import { ROOM, getDeskPosition } from '../config/room.js';

function createPlaqueTexture(index, title, isLive) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);

  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = isLive ? '#d4a156' : '#7b8491';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = isLive ? '#f0c274' : '#b8c0cc';
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText(`T-${index}`, 18, 42);

  ctx.fillStyle = '#f4f0e8';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(title.slice(0, 18), 18, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDegreeDialTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#d4b472';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concentric brushed brass rings
  const cx = 256;
  const cy = 256;
  for (let r = 24; r < 248; r += 8) {
    ctx.strokeStyle = 'rgba(90, 62, 24, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree tick marks every 5 deg, major every 30 deg
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const rOuter = 244;
    const rInner = isMajor ? 208 : isMid ? 220 : 230;
    ctx.strokeStyle = isMajor ? '#241a0d' : 'rgba(36, 26, 13, 0.55)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * 184, cy + Math.sin(rad) * 184);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = '#241a0d';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Center crosshair
  ctx.strokeStyle = 'rgba(36, 26, 13, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy);
  ctx.lineTo(cx + 48, cy);
  ctx.moveTo(cx, cy - 48);
  ctx.lineTo(cx, cy + 48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGaugeFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  ctx.strokeStyle = '#22262c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5;
    const major = i % 5 === 0;
    ctx.strokeStyle = '#1e2228';
    ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 84 : 94), cy + Math.sin(a) * (major ? 84 : 94));
    ctx.lineTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
    ctx.stroke();
  }

  // Needle
  ctx.strokeStyle = '#a82c28';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 52, cy - 48);
  ctx.stroke();

  ctx.fillStyle = '#22262c';
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRulerScaleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d6bc82';
  ctx.fillRect(0, 0, 512, 96);

  for (let i = 0; i <= 50; i++) {
    const x = 16 + (i / 50) * 480;
    const major = i % 5 === 0;
    ctx.strokeStyle = '#241c12';
    ctx.lineWidth = major ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, major ? 42 : 24);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#241c12';
      ctx.font = 'bold 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(i), x, 70);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addSlottedWeight(parent, x, y, z, discs, brassMat, steelMat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.042, 8), steelMat);
  rod.position.y = 0.02;
  g.add(rod);

  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.004, 14), brassMat);
  basePlate.position.y = 0.002;
  basePlate.castShadow = true;
  g.add(basePlate);

  for (let i = 0; i < discs; i++) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.0055, 14), brassMat);
    d.position.y = 0.0075 + i * 0.0062;
    d.castShadow = true;
    g.add(d);
  }
  parent.add(g);
  return g;
}

function addPulley(parent, x, y, z, brassMat, steelMat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.009, 18), brassMat);
  wheel.rotation.x = Math.PI / 2;
  wheel.castShadow = true;
  g.add(wheel);

  const groove = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0025, 8, 20), steelMat);
  g.add(groove);

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.018, 10), steelMat);
  axle.rotation.x = Math.PI / 2;
  g.add(axle);

  parent.add(g);
  return g;
}

function addRodBetween(parent, p1, p2, radius, mat) {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Detailed, realistic Engineering Mechanics lab apparatus mounted across all 9 hero desks
 * (machined brass, brushed steel, cast iron, engraved scales & dial gauges — zero desk rings).
 */
export function buildLabStations(scene) {
  const group = new THREE.Group();
  group.name = 'LabStations';

  const interactables = [];
  const animated = [];

  const degreeTex = createDegreeDialTexture();
  const gaugeTex = createGaugeFaceTexture();
  const rulerTex = createRulerScaleTexture();

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xcfa04f, metalness: 0.82, roughness: 0.24 });
  const darkBrassMat = new THREE.MeshStandardMaterial({ color: 0x997232, metalness: 0.78, roughness: 0.34 });
  const brushedSteelMat = new THREE.MeshStandardMaterial({ color: 0x9ca4ae, metalness: 0.84, roughness: 0.28 });
  const castIronMat = new THREE.MeshStandardMaterial({ color: 0x262b32, metalness: 0.45, roughness: 0.62 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xedf2f8, metalness: 0.94, roughness: 0.08 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1b, roughness: 0.48, metalness: 0.04 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xded6c5, roughness: 0.88 });
  const degreeMat = new THREE.MeshStandardMaterial({ map: degreeTex, metalness: 0.42, roughness: 0.38 });
  const gaugeMat = new THREE.MeshStandardMaterial({ map: gaugeTex, roughness: 0.35 });
  const rulerMat = new THREE.MeshStandardMaterial({ map: rulerTex, metalness: 0.38, roughness: 0.42 });

  SIMS.forEach((sim) => {
    const [dx, dz] = getDeskPosition(sim.deskRow, sim.deskCol);
    const deskTopY = ROOM.deskHeight + 0.008;
    const isLive = sim.status === 'live';

    const station = new THREE.Group();
    station.position.set(dx, deskTopY, dz);
    station.userData = { simId: sim.id, isInteractive: true };

    // Slim brass-trimmed nameplate tucked cleanly at front-right corner of desk
    const plaqueTex = createPlaqueTexture(sim.index, sim.title, isLive);
    const plaqueFace = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.42 });
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.034, 0.006),
      [castIronMat, castIronMat, castIronMat, castIronMat, plaqueFace, plaqueFace]
    );
    plaque.position.set(0.21, 0.017, 0.145);
    plaque.rotation.x = -0.32;
    plaque.castShadow = true;
    station.add(plaque);

    if (sim.id === 'lami-theorem') {
      // 01: Lami's Theorem Vertical Board & 3-Weight Concurrent Pulley Rig
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.14), walnutMat);
      base.position.y = 0.01;
      base.castShadow = true;
      station.add(base);

      // Vertical slotted wood/metal frame posts + calibrated protractor backing disc
      [-0.145, 0.145].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 10), brushedSteelMat);
        post.position.set(px, 0.14, -0.025);
        post.castShadow = true;
        station.add(post);
      });
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.018), castIronMat);
      topBar.position.set(0, 0.26, -0.025);
      topBar.castShadow = true;
      station.add(topBar);

      const boardDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.006, 28), degreeMat);
      boardDisc.rotation.x = Math.PI / 2;
      boardDisc.position.set(0, 0.155, -0.022);
      station.add(boardDisc);

      addPulley(station, -0.11, 0.235, 0.002, brassMat, castIronMat);
      addPulley(station, 0.11, 0.235, 0.002, brassMat, castIronMat);

      const knot = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0028, 8, 18), brassMat);
      knot.position.set(0, 0.155, 0.004);
      station.add(knot);

      // Concurrent strings + 3 hanging slotted brass weight sets
      addRodBetween(station, [0, 0.155, 0.004], [-0.11, 0.235, 0.004], 0.0014, cordMat);
      addRodBetween(station, [0, 0.155, 0.004], [0.11, 0.235, 0.004], 0.0014, cordMat);
      addRodBetween(station, [-0.11, 0.235, 0.004], [-0.125, 0.09, 0.004], 0.0014, cordMat);
      addRodBetween(station, [0.11, 0.235, 0.004], [0.125, 0.10, 0.004], 0.0014, cordMat);
      addRodBetween(station, [0, 0.145, 0.004], [0, 0.075, 0.004], 0.0014, cordMat);

      const wL = addSlottedWeight(station, -0.125, 0.055, 0.004, 3, brassMat, brushedSteelMat);
      const wC = addSlottedWeight(station, 0, 0.04, 0.004, 4, brassMat, brushedSteelMat);
      const wR = addSlottedWeight(station, 0.125, 0.062, 0.004, 3, brassMat, brushedSteelMat);

      [knot, wC, wL, wR].forEach((o) => (o.userData.noMerge = true));
      animated.push((t) => {
        const sway = Math.sin(t * 1.6) * 0.004;
        knot.position.y = 0.155 + sway * 0.5;
        wC.position.y = 0.04 + sway * 0.6;
        wL.position.y = 0.055 - sway * 0.4;
        wR.position.y = 0.062 - sway * 0.4;
      });
    } else if (sim.id === 'polygon-forces') {
      // 02: Precision Circular Brass Degree Force Table + 4 Edge Pulleys & Hanging Weights
      const tripodHub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 0.095, 18), castIronMat);
      tripodHub.position.y = 0.05;
      tripodHub.castShadow = true;
      station.add(tripodHub);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.35;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.02), castIronMat);
        leg.position.set(Math.cos(a) * 0.058, 0.012, Math.sin(a) * 0.058);
        leg.rotation.y = -a;
        leg.castShadow = true;
        station.add(leg);

        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), brassMat);
        foot.position.set(Math.cos(a) * 0.105, 0.007, Math.sin(a) * 0.105);
        station.add(foot);
      }

      const tableDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.148, 0.016, 36),
        [darkBrassMat, degreeMat, castIronMat]
      );
      tableDisc.position.y = 0.104;
      tableDisc.castShadow = true;
      station.add(tableDisc);

      const bevelRim = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.006, 10, 36), brassMat);
      bevelRim.rotation.x = Math.PI / 2;
      bevelRim.position.y = 0.112;
      station.add(bevelRim);

      const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.032, 12), brushedSteelMat);
      centerPin.position.y = 0.124;
      station.add(centerPin);

      const centerRing = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 10, 24), brassMat);
      centerRing.rotation.x = Math.PI / 2;
      centerRing.position.y = 0.122;
      station.add(centerRing);

      const angles = [0.22, 1.72, 3.25, 4.92];
      angles.forEach((ang, idx) => {
        const px = Math.cos(ang) * 0.15;
        const pz = Math.sin(ang) * 0.15;
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.022), castIronMat);
        clamp.position.set(px, 0.112, pz);
        clamp.rotation.y = -ang;
        station.add(clamp);

        const pulley = addPulley(station, Math.cos(ang) * 0.165, 0.122, Math.sin(ang) * 0.165, brassMat, castIronMat);
        pulley.rotation.y = -ang + Math.PI / 2;

        addRodBetween(station, [Math.cos(ang) * 0.02, 0.122, Math.sin(ang) * 0.02], [Math.cos(ang) * 0.165, 0.122, Math.sin(ang) * 0.165], 0.0014, cordMat);
        addRodBetween(station, [Math.cos(ang) * 0.168, 0.122, Math.sin(ang) * 0.168], [Math.cos(ang) * 0.168, 0.055, Math.sin(ang) * 0.168], 0.0014, cordMat);
        addSlottedWeight(station, Math.cos(ang) * 0.168, 0.024, Math.sin(ang) * 0.168, 2 + (idx % 3), brassMat, brushedSteelMat);
      });

      centerRing.userData.noMerge = true;
      animated.push((t) => {
        centerRing.position.x = Math.sin(t * 1.5) * 0.003;
        centerRing.position.z = Math.cos(t * 1.2) * 0.003;
      });
    } else if (sim.id === 'bell-crank-lever') {
      // 03: Bell Crank Lever Apparatus with Fulcrum Bracket, Spring Balance & Sliding Weight
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.15), castIronMat);
      base.position.y = 0.01;
      base.castShadow = true;
      station.add(base);

      const fulcrumPost = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.14, 0.026), castIronMat);
      fulcrumPost.position.set(-0.08, 0.085, 0);
      fulcrumPost.castShadow = true;
      station.add(fulcrumPost);

      const springTower = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.15, 14), brushedSteelMat);
      springTower.position.set(-0.08, 0.195, -0.055);
      station.add(springTower);

      const leverGroup = new THREE.Group();
      leverGroup.position.set(-0.08, 0.145, 0);
      station.add(leverGroup);

      // Horizontal graduated arm + vertical 90-degree arm
      const hArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.016), brassMat);
      hArm.position.set(0.115, 0, 0);
      hArm.castShadow = true;
      leverGroup.add(hArm);

      const vArm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.11, 0.016), brassMat);
      vArm.position.set(0, 0.052, 0);
      vArm.castShadow = true;
      leverGroup.add(vArm);

      const pivotPin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 14), chromeMat);
      pivotPin.rotation.x = Math.PI / 2;
      leverGroup.add(pivotPin);

      // Spring balance cylinder connected horizontally to top of vertical arm
      const springBody = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 14), brushedSteelMat);
      springBody.rotation.z = Math.PI / 2;
      springBody.position.set(-0.055, 0.10, 0);
      leverGroup.add(springBody);

      const hanger = addSlottedWeight(leverGroup, 0.17, -0.095, 0, 4, brassMat, brushedSteelMat);
      addRodBetween(leverGroup, [0.17, 0, 0], [0.17, -0.055, 0], 0.0018, brushedSteelMat);

      leverGroup.userData.noMerge = true;
      hanger.userData.noMerge = true;
      animated.push((t) => {
        leverGroup.rotation.z = Math.sin(t * 1.4) * 0.045;
        hanger.rotation.z = -leverGroup.rotation.z;
      });
    } else if (sim.id === 'simply-supported-beam') {
      // 04: Simply Supported Beam with Dual Dial-Gauge Support Towers & Hanging Loads
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.14), walnutMat);
      base.position.y = 0.009;
      base.castShadow = true;
      station.add(base);

      [-0.16, 0.16].forEach((sx) => {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.13, 14), castIronMat);
        tower.position.set(sx, 0.08, 0);
        tower.castShadow = true;
        station.add(tower);

        const dialBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 20), brassMat);
        dialBody.rotation.x = Math.PI / 2;
        dialBody.position.set(sx, 0.085, 0.022);
        station.add(dialBody);

        const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.024, 20), gaugeMat);
        dialFace.position.set(sx, 0.085, 0.03);
        station.add(dialFace);

        const knifeEdge = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.018, 4), brushedSteelMat);
        knifeEdge.position.set(sx, 0.152, 0);
        knifeEdge.rotation.y = Math.PI / 4;
        station.add(knifeEdge);
      });

      // Graduated steel beam resting on both supports
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.014, 0.026),
        [brushedSteelMat, brushedSteelMat, rulerMat, brushedSteelMat, brushedSteelMat, brushedSteelMat]
      );
      beam.position.set(0, 0.168, 0);
      beam.castShadow = true;
      station.add(beam);

      const load1 = addSlottedWeight(station, -0.055, 0.055, 0, 3, brassMat, brushedSteelMat);
      const load2 = addSlottedWeight(station, 0.065, 0.045, 0, 5, brassMat, brushedSteelMat);
      addRodBetween(station, [-0.055, 0.164, 0], [-0.055, 0.095, 0], 0.0018, brushedSteelMat);
      addRodBetween(station, [0.065, 0.164, 0], [0.065, 0.085, 0], 0.0018, brushedSteelMat);

      [beam, load1, load2].forEach((o) => (o.userData.noMerge = true));
      animated.push((t) => {
        const flex = Math.sin(t * 1.5) * 0.0025;
        beam.position.y = 0.168 + flex;
        load1.position.y = 0.055 + flex;
        load2.position.y = 0.045 + flex;
      });
    } else if (sim.id === 'friction') {
      // 05: Precision Brass & Hardwood Inclined Plane + Protractor Arc + Pulley + Sliding Block
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.17), walnutMat);
      base.position.y = 0.009;
      base.castShadow = true;
      station.add(base);

      // Brass hinge at left end
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.125, 12), brassMat);
      hinge.rotation.x = Math.PI / 2;
      hinge.position.set(-0.155, 0.026, 0);
      station.add(hinge);

      // Curved brass protractor quadrant + vertical lock post
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.005, 8, 24, Math.PI * 0.34), brassMat);
      arc.position.set(-0.155, 0.026, -0.064);
      station.add(arc);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 12), brushedSteelMat);
      post.position.set(0.135, 0.095, -0.062);
      station.add(post);

      const thumbScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14), brassMat);
      thumbScrew.rotation.x = Math.PI / 2;
      thumbScrew.position.set(0.135, 0.132, -0.052);
      station.add(thumbScrew);

      // Inclined ramp group pivoted cleanly at the hinge
      const rampGroup = new THREE.Group();
      rampGroup.position.set(-0.155, 0.026, 0);
      rampGroup.rotation.z = 0.36;
      station.add(rampGroup);

      const rampDeck = new THREE.Mesh(
        new THREE.BoxGeometry(0.33, 0.014, 0.115),
        [walnutMat, walnutMat, brushedSteelMat, walnutMat, rulerMat, walnutMat]
      );
      rampDeck.position.set(0.165, 0.007, 0);
      rampDeck.castShadow = true;
      rampGroup.add(rampDeck);

      // Top-mounted guide pulley
      addPulley(rampGroup, 0.336, 0.026, 0, brassMat, castIronMat);

      // Machined brass friction block with hook + cord
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.04, 0.062), brassMat);
      block.position.set(0.15, 0.034, 0);
      block.castShadow = true;
      rampGroup.add(block);

      const blockCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 14), darkBrassMat);
      blockCap.position.set(0, 0.026, 0);
      block.add(blockCap);

      // Hanging weight pan off right end of inclined plane
      const pan = addSlottedWeight(station, 0.168, 0.042, 0, 2, brassMat, brushedSteelMat);
      addRodBetween(station, [0.168, 0.152, 0], [0.168, 0.082, 0], 0.0014, cordMat);

      [block, pan].forEach((o) => (o.userData.noMerge = true));
      animated.push((t) => {
        const slide = Math.sin(t * 1.15) * 0.055;
        block.position.x = 0.15 + slide;
        pan.position.y = 0.042 - slide * 0.65;
      });
    } else if (sim.id === 'projectile-motion') {
      // 06: Spring-Loaded Brass Projectile Launcher + Elevation Quadrant + Graduated Landing Track
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.14), walnutMat);
      base.position.y = 0.008;
      base.castShadow = true;
      station.add(base);

      // Graduated landing strip along right half of base
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.005, 0.055), rulerMat);
      strip.position.set(0.075, 0.019, 0);
      station.add(strip);

      // Heavy launcher yoke on left
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.075, 0.062), castIronMat);
      yoke.position.set(-0.135, 0.052, 0);
      yoke.castShadow = true;
      station.add(yoke);

      const quadrant = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.005, 24, 1, false, 0, Math.PI / 2), brassMat);
      quadrant.rotation.x = Math.PI / 2;
      quadrant.position.set(-0.135, 0.085, 0.033);
      station.add(quadrant);

      // Machined brass cannon barrel tilted at 42 deg
      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(-0.135, 0.085, 0);
      barrelGroup.rotation.z = 0.72;
      station.add(barrelGroup);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.125, 18), brassMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.x = 0.045;
      barrel.castShadow = true;
      barrelGroup.add(barrel);

      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 12), chromeMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.x = -0.025;
      barrelGroup.add(knob);

      // Animated gleaming chrome projectile tracing a calm parabola
      const proj = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 16), chromeMat);
      proj.castShadow = true;
      station.add(proj);

      proj.userData.noMerge = true;
      animated.push((t) => {
        const u = (t * 0.55) % 1.0;
        const x = -0.06 + u * 0.24;
        const y = 0.145 + Math.sin(u * Math.PI) * 0.11 - u * 0.12;
        proj.position.set(x, Math.max(0.032, y), 0);
      });
    } else if (sim.id === 'restitution') {
      // 07: Precision Restitution Drop Tower + Graduated Column + Hardened Anvil + Bouncing Sphere
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, 0.022, 32), walnutMat);
      base.position.y = 0.011;
      base.castShadow = true;
      station.add(base);

      // 3 brass leveling feet
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.008, 12), brassMat);
        foot.position.set(Math.cos(a) * 0.118, 0.004, Math.sin(a) * 0.118);
        station.add(foot);
      }

      // Polished hardened steel impact anvil plate
      const anvil = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.014, 28), brushedSteelMat);
      anvil.position.y = 0.029;
      anvil.castShadow = true;
      station.add(anvil);

      const anvilRing = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.004, 8, 28), brassMat);
      anvilRing.rotation.x = Math.PI / 2;
      anvilRing.position.y = 0.036;
      station.add(anvilRing);

      // Twin vertical graduated brass guide column + scale bar
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.30, 14), brassMat);
      col.position.set(-0.082, 0.168, 0);
      col.castShadow = true;
      station.add(col);

      const scaleBar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.27, 0.004), rulerMat);
      scaleBar.position.set(-0.062, 0.165, -0.012);
      station.add(scaleBar);

      // Sliding electromagnetic release arm + knurled collar
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.026, 14), castIronMat);
      collar.position.set(-0.082, 0.295, 0);
      station.add(collar);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.012, 0.02), brassMat);
      arm.position.set(-0.032, 0.298, 0);
      arm.castShadow = true;
      station.add(arm);

      const magnet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.018, 16), castIronMat);
      magnet.position.set(0, 0.284, 0);
      station.add(magnet);

      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.021, 24, 24), chromeMat);
      sphere.castShadow = true;
      station.add(sphere);

      // Spare brass test sphere resting beside the anvil
      const spareSphere = new THREE.Mesh(new THREE.SphereGeometry(0.016, 18, 18), brassMat);
      spareSphere.position.set(0.086, 0.038, 0.045);
      spareSphere.castShadow = true;
      station.add(spareSphere);

      sphere.userData.noMerge = true;
      animated.push((t) => {
        const phase = (t * 0.72) % 1.0;
        const bounce = Math.abs(Math.sin(phase * Math.PI * 2.5)) * Math.exp(-phase * 1.9);
        sphere.position.set(0, 0.057 + bounce * 0.20, 0);
      });
    } else if (sim.id === 'truss-reactions') {
      // 08: Pin-Jointed 2-Bay Brass & Steel Warren Truss + Load Cell Supports + Hanging Load
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.14), walnutMat);
      base.position.y = 0.008;
      base.castShadow = true;
      station.add(base);

      const nodes = [
        [-0.16, 0.082, 0], // 0: Left pin support
        [0.0,   0.082, 0], // 1: Center bottom
        [0.16,  0.082, 0], // 2: Right roller support
        [-0.08, 0.205, 0], // 3: Top left
        [0.08,  0.205, 0], // 4: Top right
      ];

      // Support abutments
      [-0.16, 0.16].forEach((sx) => {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.062, 0.046), castIronMat);
        ped.position.set(sx, 0.046, 0);
        ped.castShadow = true;
        station.add(ped);
      });

      // Truss members
      const edges = [
        [0, 1], [1, 2], [3, 4],
        [0, 3], [3, 1], [1, 4], [4, 2],
      ];
      edges.forEach(([a, b]) => {
        addRodBetween(station, nodes[a], nodes[b], 0.0055, brushedSteelMat);
      });

      // Machined brass gusset joint discs + pins
      nodes.forEach(([nx, ny, nz]) => {
        const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 16), brassMat);
        joint.rotation.x = Math.PI / 2;
        joint.position.set(nx, ny, nz);
        joint.castShadow = true;
        station.add(joint);
      });

      const load = addSlottedWeight(station, 0, 0.02, 0, 3, brassMat, brushedSteelMat);
      addRodBetween(station, [0, 0.082, 0], [0, 0.052, 0], 0.0018, brushedSteelMat);

      load.userData.noMerge = true;
      animated.push((t) => {
        load.rotation.y = Math.sin(t * 0.9) * 0.12;
      });
    } else if (sim.id === 'icr-slider-crank') {
      // 09: Precision ICR Slider-Crank Mechanism on Machined Baseplate with Twin Guide Rails
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.018, 0.16), castIronMat);
      base.position.y = 0.009;
      base.castShadow = true;
      station.add(base);

      // Engraved degree disc behind crank wheel
      const crankX = -0.105;
      const crankY = 0.095;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.006, 28), degreeMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(crankX, crankY, -0.02);
      station.add(disc);

      const bearingPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.09, 14), brushedSteelMat);
      bearingPost.position.set(crankX, 0.055, -0.022);
      station.add(bearingPost);

      // Twin machined slider guide rails on the right
      [-0.02, 0.02].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.18, 10), chromeMat);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(0.085, crankY, rz);
        station.add(rail);
      });
      const endBlock = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.09, 0.065), castIronMat);
      endBlock.position.set(0.175, 0.062, 0);
      station.add(endBlock);

      // Rotating brass crank arm
      const crankPivot = new THREE.Group();
      crankPivot.position.set(crankX, crankY, 0);
      station.add(crankPivot);

      const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 0.01), brassMat);
      crankArm.position.x = 0.024;
      crankArm.castShadow = true;
      crankPivot.add(crankArm);

      const crankPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 12), chromeMat);
      crankPin.rotation.x = Math.PI / 2;
      crankPin.position.x = 0.046;
      crankPivot.add(crankPin);

      // Piston slider block
      const slider = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.048), brassMat);
      slider.castShadow = true;
      station.add(slider);

      // Connecting rod (updated smoothly per frame)
      const rodLen = 0.165;
      const connRod = new THREE.Mesh(new THREE.BoxGeometry(rodLen, 0.01, 0.008), brushedSteelMat);
      connRod.castShadow = true;
      station.add(connRod);

      [crankPivot, slider, connRod].forEach((o) => (o.userData.noMerge = true));
      animated.push((t) => {
        const theta = t * 1.1;
        crankPivot.rotation.z = theta;
        const r = 0.046;
        const px = crankX + Math.cos(theta) * r;
        const py = crankY + Math.sin(theta) * r;
        const dxRod = Math.sqrt(Math.max(0.001, rodLen * rodLen - (py - crankY) * (py - crankY)));
        const sx = px + dxRod;
        slider.position.set(sx, crankY, 0);
        connRod.position.set((px + sx) * 0.5, (py + crankY) * 0.5, 0.008);
        connRod.rotation.z = Math.atan2(crankY - py, sx - px);
      });
    }

    // Generous invisible click hitbox covering the full tabletop apparatus from any classroom angle
    const hitGeo = new THREE.BoxGeometry(0.68, 0.42, 0.50);
    const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
    hitMesh.position.y = 0.20;
    hitMesh.userData = { simId: sim.id, isInteractive: true };
    station.add(hitMesh);

    interactables.push({
      sim,
      station,
      hitMesh,
      focusPos: [Math.min(dx + 0.42, 3.68), deskTopY + 0.28, Math.min(dz + 0.70, 4.22)],
      focusTarget: [dx - 0.08, deskTopY + 0.11, dz - 0.04],
    });

    group.add(station);
  });

  // Losslessly merge static apparatus parts desk by desk. Each station is flagged
  // interactive, so it has to be the merge root itself; moving parts (noMerge)
  // stay separate, and their own static children are merged within them.
  group.children.forEach((station) => {
    const movingGroups = [];
    station.traverse((o) => {
      if (o !== station && o.isGroup && o.userData.noMerge) movingGroups.push(o);
    });
    movingGroups.forEach((o) => mergeStaticMeshes(o));
    mergeStaticMeshes(station);
  });
  compactMaterialGroups(group);
  scene.add(group);

  return {
    group,
    interactables,
    setHovered() {},
    update(elapsed, activeSimIdx = -1, isLite = false) {
      for (let i = 0; i < animated.length; i++) {
        if (isLite) {
          const near = activeSimIdx < 0 ? i < 3 : Math.abs(i - activeSimIdx) <= 1;
          if (!near) continue;
        }
        animated[i](elapsed);
      }
    },
  };
}
