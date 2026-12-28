import * as THREE from 'three';
import { ROOM, getDeskPosition } from '../config/room.js';

/**
 * Desk slot for the 3D Viva & Quiz Desk:
 * Row 2, Col 3 (unoccupied sunlit student desk directly beside Table 09).
 */
export const QUIZ_DESK_GRID = { row: 2, col: 3 };

function createQuizSheetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  // Warm cream exam paper
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal notebook rules
  ctx.strokeStyle = 'rgba(72, 102, 138, 0.16)';
  ctx.lineWidth = 1.5;
  for (let y = 136; y < 640; y += 34) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(480, y);
    ctx.stroke();
  }

  // Navy header band
  ctx.fillStyle = '#243447';
  ctx.fillRect(28, 26, 456, 74);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VIVA & QUIZ SHEET', 256, 60);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '500 15px Inter, system-ui, sans-serif';
  ctx.fillText('SIMVERSE · ENGINEERING MECHANICS LAB', 256, 86);

  // Simulated MCQ rows with neat checkboxes
  const rows = [
    { q: 'Q1. Lami / Concurrent Equilibrium', checked: 1 },
    { q: 'Q2. Beam Support Reactions (R_A, R_B)', checked: 2 },
    { q: 'Q3. Friction & Angle of Repose', checked: 0 },
    { q: 'Q4. Elastic Collision & Restitution e', checked: 1 },
    { q: 'Q5. Truss Joints & ICR Velocity', checked: 3 },
  ];

  ctx.textAlign = 'left';
  rows.forEach((row, idx) => {
    const baseY = 148 + idx * 96;
    ctx.fillStyle = '#1b222c';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(row.q, 42, baseY);

    const opts = ['A', 'B', 'C', 'D'];
    opts.forEach((label, oi) => {
      const ox = 48 + oi * 104;
      const oy = baseY + 28;
      ctx.beginPath();
      ctx.arc(ox, oy, 11, 0, Math.PI * 2);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (oi === row.checked) {
        ctx.fillStyle = '#2c5a8f';
        ctx.beginPath();
        ctx.arc(ox, oy, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#334155';
      ctx.font = '600 15px Inter, system-ui, sans-serif';
      ctx.fillText(label, ox + 18, oy + 5);
    });
  });

  // Bottom red stamp
  ctx.save();
  ctx.translate(388, 616);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(176, 52, 46, 0.78)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-78, -22, 156, 44);
  ctx.fillStyle = 'rgba(176, 52, 46, 0.82)';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ALL 9 LABS', 0, 7);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the 3D Viva & Quiz Desk assembly resting on desk (row 2, col 3):
 * wooden clipboard with exam sheet, brass clip, yellow pencil, eraser, and clickable hitMesh.
 */
export function buildQuizDesk(scene) {
  const [dx, dz] = getDeskPosition(QUIZ_DESK_GRID.row, QUIZ_DESK_GRID.col);
  const topY = ROOM.deskHeight + 0.004;

  const group = new THREE.Group();
  group.name = 'QuizDeskAssembly';
  group.position.set(dx, topY, dz);

  // 1. Stacked blank quiz sheets underneath
  const stackGeo = new THREE.BoxGeometry(0.24, 0.012, 0.31);
  const stackMat = new THREE.MeshStandardMaterial({ color: 0xefe9da, roughness: 0.9, metalness: 0.0 });
  const stack = new THREE.Mesh(stackGeo, stackMat);
  stack.position.set(-0.08, 0.006, -0.02);
  stack.rotation.y = 0.09;
  group.add(stack);

  // 2. Wooden clipboard base
  const boardGeo = new THREE.BoxGeometry(0.26, 0.01, 0.34);
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2c, roughness: 0.78, metalness: 0.05 });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(-0.04, 0.016, 0.01);
  board.rotation.y = -0.11;
  group.add(board);

  // 3. Printed Viva & Quiz paper on the clipboard
  const sheetTex = createQuizSheetTexture();
  const sheetGeo = new THREE.PlaneGeometry(0.228, 0.304);
  const sheetMat = new THREE.MeshStandardMaterial({
    map: sheetTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const sheet = new THREE.Mesh(sheetGeo, sheetMat);
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, 0.0056, 0.006);
  board.add(sheet);

  // 4. Brushed metallic clipboard clip at top edge
  const clipMat = new THREE.MeshStandardMaterial({ color: 0xc2a055, roughness: 0.32, metalness: 0.72 });
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.032), clipMat);
  clip.position.set(0, 0.011, -0.145);
  board.add(clip);

  // 5. Classic wooden pencil beside clipboard
  const pencilGroup = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.165, 6),
    new THREE.MeshStandardMaterial({ color: 0xd9a134, roughness: 0.55 })
  );
  body.rotation.z = Math.PI / 2;
  pencilGroup.add(body);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.0042, 0.022, 6),
    new THREE.MeshStandardMaterial({ color: 0xe6caa0, roughness: 0.85 })
  );
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 0.093;
  pencilGroup.add(tip);
  pencilGroup.position.set(0.15, 0.0045, 0.03);
  pencilGroup.rotation.y = 1.28;
  group.add(pencilGroup);

  // 6. Small white-and-blue rubber eraser
  const eraser = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.014, 0.024),
    new THREE.MeshStandardMaterial({ color: 0xeaecef, roughness: 0.92 })
  );
  eraser.position.set(0.16, 0.007, -0.09);
  eraser.rotation.y = -0.35;
  group.add(eraser);

  // 7. Invisible generous raycast hit box
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.16, 0.44),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0.0, 0.08, 0.0);
  hitMesh.userData = { interaction: 'quiz-desk' };
  group.add(hitMesh);

  scene.add(group);
  return { group, hitMesh, worldPos: [dx, topY, dz] };
}
