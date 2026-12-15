import * as THREE from 'three';

/**
 * STATION 03 — Law of Polygon of Forces (Pushkar · law-of-polygon-forces.vercel.app)
 * Classic 360° graduated brass & cast-iron Engineering Mechanics Force Table:
 * - Heavy tripod pedestal + graduated 360° circular degree dial
 * - 4 radial clamp pulleys at equilibrium angles (0°, 78°, 175°, 262°)
 * - Taut cords converging on a central brass equilibrium ring around the center pin
 * - 4 hanging slotted brass weight hangers gently settling into static equilibrium
 * Zero dark sprite boxes — pure tactile physical lab apparatus.
 */

export const TUNING = {
  tableRadius: 0.21,
  tableHeight: 0.26,
  pulleyAnglesDeg: [12, 92, 188, 274],
  weightCounts: [3, 4, 3, 2],
};

function createForceDialTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Brushed aluminum/brass graduated disc
  const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.5);
  g.addColorStop(0, '#e2d7be');
  g.addColorStop(0.75, '#cbb992');
  g.addColorStop(1, '#a99367');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#4e3e22';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Concentric calibration rings
  for (const r of [120, 186, 224]) {
    ctx.strokeStyle = 'rgba(54, 42, 22, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree ticks every 5°, labels every 30°
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const rOuter = 244;
    const rInner = isMajor ? 214 : isMid ? 224 : 232;

    ctx.strokeStyle = '#2c2210';
    ctx.lineWidth = isMajor ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      const lx = cx + Math.cos(rad) * 194;
      const ly = cy + Math.sin(rad) * 194;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = '#241a0b';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createPolygonForcesModel(sim) {
  const root = new THREE.Group();
  const [sx, sy, sz] = sim.stationPosition;
  // Sits directly on top of the continuous sunlit oak lab counter (y = 0.84)
  root.position.set(sx, sy, sz);
  // Rotate so the apparatus faces smoothly into the classroom (+X)
  root.rotation.y = Math.PI * 0.5;

  const { tableRadius, tableHeight, pulleyAnglesDeg, weightCounts } = TUNING;

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.46, metalness: 0.76 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8ad56,
    roughness: 0.26,
    metalness: 0.86,
    emissive: sim.accentHex,
    emissiveIntensity: 0.04,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb6c0cb, roughness: 0.25, metalness: 0.88 });
  const dialTex = createForceDialTexture();

  // Cast-iron tripod base with 3 leveling feet
  const hubBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.036, 20), ironMat);
  hubBase.position.y = 0.018;
  hubBase.castShadow = true;
  hubBase.receiveShadow = true;
  root.add(hubBase);

  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + 0.35;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.032), ironMat);
    leg.position.set(Math.cos(ang) * 0.095, 0.018, Math.sin(ang) * 0.095);
    leg.rotation.y = -ang;
    leg.castShadow = true;
    root.add(leg);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 12), brassMat);
    foot.position.set(Math.cos(ang) * 0.175, 0.009, Math.sin(ang) * 0.175);
    root.add(foot);
  }

  // Central vertical steel column
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, tableHeight - 0.02, 18), steelMat);
  column.position.y = tableHeight * 0.5;
  column.castShadow = true;
  root.add(column);

  // 360° Graduated Circular Force Table Disc
  const tableDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(tableRadius, tableRadius, 0.018, 40),
    [
      brassMat,
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.38, metalness: 0.45 }),
      ironMat,
    ]
  );
  tableDisc.position.y = tableHeight;
  tableDisc.castShadow = true;
  tableDisc.receiveShadow = true;
  root.add(tableDisc);

  // Central vertical alignment pin
  const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.068, 12), steelMat);
  centerPin.position.y = tableHeight + 0.042;
  root.add(centerPin);

  // Central equilibrium brass ring (gently oscillates around center pin)
  const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 12, 24), brassMat);
  eqRing.rotation.x = Math.PI / 2;
  eqRing.position.y = tableHeight + 0.028;
  root.add(eqRing);

  // 4 Radial Pulley Clamps + Cords + Hanging Slotted Weights
  const cordMat = new THREE.LineBasicMaterial({ color: 0xf4eee0 });
  const pulleyEntries = [];

  for (let i = 0; i < pulleyAnglesDeg.length; i++) {
    const rad = (pulleyAnglesDeg[i] * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // Clamp bracket on outer rim
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.034, 0.024), ironMat);
    clamp.position.set(cos * (tableRadius + 0.016), tableHeight + 0.006, sin * (tableRadius + 0.016));
    clamp.rotation.y = -rad;
    clamp.castShadow = true;
    root.add(clamp);

    // Brass pulley wheel
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.010, 18), brassMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.rotation.z = rad;
    const px = cos * (tableRadius + 0.042);
    const pz = sin * (tableRadius + 0.042);
    wheel.position.set(px, tableHeight + 0.026, pz);
    root.add(wheel);

    // Hanging slotted weight stack below pulley
    const hangerGroup = new THREE.Group();
    const dropY = tableHeight - 0.13 - (i % 2) * 0.028;
    hangerGroup.position.set(px + cos * 0.012, dropY, pz + sin * 0.012);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 16), brassMat);
    hangerGroup.add(pan);
    const wCount = weightCounts[i];
    for (let w = 0; w < wCount; w++) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.009, 14), w % 2 === 0 ? steelMat : brassMat);
      disc.position.y = 0.008 + w * 0.010;
      hangerGroup.add(disc);
    }
    root.add(hangerGroup);

    // Cord line from equilibrium ring -> pulley -> hanger
    const cordGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, tableHeight + 0.028, 0),
      new THREE.Vector3(px, tableHeight + 0.038, pz),
      new THREE.Vector3(px + cos * 0.012, dropY + 0.032, pz + sin * 0.012),
    ]);
    const cordLine = new THREE.Line(cordGeo, cordMat);
    root.add(cordLine);

    pulleyEntries.push({ wheel, hangerGroup, cordGeo, px, pz, cos, sin, baseDropY: dropY, phase: i * 1.4 });
  }

  // Generous invisible raycast hit box
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.56, 0.68),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.26, 0);
  hitMesh.userData.simId = sim.id;
  root.add(hitMesh);

  let hovered = false;
  let glowCurrent = 0.04;

  function setHovered(v) {
    hovered = v;
  }

  function update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.05);

    // Subtle damped harmonic micro-oscillation settling into equilibrium
    const rx = Math.sin(elapsed * 1.7) * 0.008 * (0.5 + 0.5 * Math.cos(elapsed * 0.45));
    const rz = Math.cos(elapsed * 1.35) * 0.008 * (0.5 + 0.5 * Math.sin(elapsed * 0.45));
    eqRing.position.set(rx, tableHeight + 0.028, rz);

    for (let i = 0; i < pulleyEntries.length; i++) {
      const p = pulleyEntries[i];
      const bob = Math.sin(elapsed * 1.6 + p.phase) * 0.005;
      p.hangerGroup.position.y = p.baseDropY + bob;
      const arr = p.cordGeo.attributes.position.array;
      arr[0] = rx + p.cos * 0.022;
      arr[1] = tableHeight + 0.028;
      arr[2] = rz + p.sin * 0.022;
      arr[6] = p.px + p.cos * 0.012;
      arr[7] = p.baseDropY + bob + 0.032;
      arr[8] = p.pz + p.sin * 0.012;
      p.cordGeo.attributes.position.needsUpdate = true;
    }

    const targetGlow = hovered ? 0.34 : 0.04;
    glowCurrent += (targetGlow - glowCurrent) * Math.min(1, safeDt * 10);
    brassMat.emissiveIntensity = glowCurrent;
  }

  return { group: root, hitMesh, update, setHovered, sim };
}
