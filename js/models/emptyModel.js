import * as THREE from 'three';

/**
 * STATION 04 — Open Student Slot ("Your project here")
 * Rests cleanly on the sunlit window-side oak lab counter (y = 0.84).
 * Subtle cyan blueprint drafting mat + rotating translucent wireframe cube.
 * Zero dark sprite boxes.
 */

export const TUNING = {
  cubeSize: 0.22,
  floatHeight: 0.25,
};

function createBlueprintPadTexture(accentCss) {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(76, 201, 255, 0.08)';
  ctx.fillRect(14, 14, w - 28, h - 28);

  ctx.strokeStyle = 'rgba(76, 201, 255, 0.18)';
  ctx.lineWidth = 1;
  for (let x = 28; x < w - 20; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, h - 18);
    ctx.stroke();
  }
  for (let y = 28; y < h - 20; y += 28) {
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(w - 18, y);
    ctx.stroke();
  }

  ctx.strokeStyle = accentCss;
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.setLineDash([]);

  ctx.fillStyle = accentCss;
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('BAY 04 · OPEN SLOT', 30, 46);
  ctx.textAlign = 'right';
  ctx.fillText('CLICK TO SUBMIT +', w - 30, h - 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createEmptyModel(sim) {
  const root = new THREE.Group();
  const [sx, sy, sz] = sim.stationPosition;
  root.position.set(sx, sy, sz);
  root.rotation.y = Math.PI * 0.5;

  const { cubeSize, floatHeight } = TUNING;

  const padTex = createBlueprintPadTexture(sim.accent);
  const padMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.46),
    new THREE.MeshBasicMaterial({
      map: padTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  padMesh.rotation.x = -Math.PI / 2;
  padMesh.position.set(0, 0.003, 0);
  root.add(padMesh);

  const holoGroup = new THREE.Group();
  holoGroup.position.set(0, floatHeight, 0);
  root.add(holoGroup);

  const outerEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize));
  const outerWire = new THREE.LineSegments(
    outerEdges,
    new THREE.LineBasicMaterial({
      color: sim.accentHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    })
  );
  holoGroup.add(outerWire);

  const innerFillMat = new THREE.MeshBasicMaterial({
    color: sim.accentHex,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  holoGroup.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(cubeSize * 0.95, cubeSize * 0.95, cubeSize * 0.95),
      innerFillMat
    )
  );

  const coreOct = new THREE.Mesh(
    new THREE.OctahedronGeometry(cubeSize * 0.34, 0),
    new THREE.MeshBasicMaterial({
      color: 0xa8e6ff,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    })
  );
  holoGroup.add(coreOct);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.56, 0.56),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.26, 0);
  hitMesh.userData.simId = sim.id;
  root.add(hitMesh);

  let hovered = false;

  function setHovered(v) {
    hovered = v;
  }

  function update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.05);
    const spinSpeed = hovered ? 1.4 : 0.48;
    holoGroup.rotation.y += safeDt * spinSpeed;
    holoGroup.rotation.x = Math.sin(elapsed * 0.7) * 0.22;
    holoGroup.position.y = floatHeight + Math.sin(elapsed * 2.1) * 0.02;
    coreOct.rotation.y -= safeDt * spinSpeed * 1.5;
    innerFillMat.opacity = hovered ? 0.22 : 0.1;
  }

  return { group: root, hitMesh, update, setHovered, sim };
}
