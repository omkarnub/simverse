import * as THREE from 'three';
import { ROOM } from '../config/room.js';

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float vLen = length(vViewPos);
    float nLen = length(vNormalView);
    vec3 viewDir = vLen > 0.0001 ? (vViewPos / vLen) : vec3(0.0, 0.0, 1.0);
    vec3 normDir = nLen > 0.0001 ? (vNormalView / nLen) : vec3(0.0, 1.0, 0.0);
    // Soft Fresnel fade (clamped > 0.0001 to prevent pow(0.0, x) NaN on NVIDIA D3D11/ANGLE)
    float fresnel = pow(max(abs(dot(normDir, viewDir)), 0.0001), 2.2);

    // Longitudinal fade: strongest near window, fades gently into the room
    float along = smoothstep(0.0, 0.14, vUv.y) * pow(max(1.0 - vUv.y, 0.0001), 1.45);
    // Lateral soft edges
    float across = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);

    // Subtle slow atmospheric shimmer
    float shimmer = 0.88 + 0.12 * sin(vWorldPos.z * 1.4 + vWorldPos.x * 0.9 + uTime * 0.25);

    float alpha = fresnel * along * across * shimmer * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    // Slow natural Brownian-like thermal drift inside the sunlit window air
    pos.x += sin(uTime * aSpeed * 0.45 + aPhase) * 0.14;
    pos.y += mod(aPhase + uTime * aSpeed * 0.035, 1.8) - 0.9;
    pos.z += cos(uTime * aSpeed * 0.38 + aPhase * 1.7) * 0.14;

    // Mask strictly inside the sunlit left-to-center diagonal window beam volume
    float xMask = smoothstep(-4.0, -3.5, pos.x) * smoothstep(2.4, 0.2, pos.x);
    float yMask = smoothstep(0.35, 0.85, pos.y) * smoothstep(2.75, 2.2, pos.y);
    float zMask = smoothstep(-3.8, -3.1, pos.z) * smoothstep(3.8, 3.1, pos.z);
    // Gentle twinkling as motes rotate in the sunbeam
    float twinkle = 0.45 + 0.55 * sin(uTime * 1.1 + aPhase * 3.1);

    vAlpha = xMask * yMask * zMask * twinkle;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp((aSize * uPixelRatio * 180.0) / max(-mvPos.z, 0.5), 1.0, 4.5);
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = dot(c, c);
    if (d > 0.25) discard;
    float soft = exp(-d * 14.0);
    gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
  }
`;

/**
 * High-mode-only physically subtle volumetric sunbeams + sunlit drifting dust motes (Gate 2).
 * Completely hidden and zero GPU cost in Lite and Standard modes.
 */
export class VolumetricSunAndDust {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'HighVolumetricSunAndDust';
    this.group.visible = false;
    this.scene.add(this.group);

    this.beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffdfa8) },
        uOpacity: { value: 0.026 },
        uTime: { value: 0 },
      },
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const { halfW, windowSillY, windowTopY } = ROOM;
    const winMidY = (windowSillY + windowTopY) * 0.52;
    const beamLen = 6.2;

    // 3 soft volumetric shafts aligned with the 3 main left window bays
    this.beams = [-2.9, -0.95, 1.05].map((wz) => {
      const geo = new THREE.CylinderGeometry(0.72, 1.05, beamLen, 16, 1, true);
      // Shift cylinder so origin sits at the window opening and extends along +Y
      geo.translate(0, beamLen * 0.5, 0);
      const mesh = new THREE.Mesh(geo, this.beamMat);
      mesh.position.set(-halfW + 0.08, winMidY + 0.15, wz);
      mesh.renderOrder = 3;
      this.group.add(mesh);
      return mesh;
    });

    // ~240 sparse, tiny slow-drifting dust motes visible ONLY inside the sunbeams
    const count = 240;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    // Deterministic PRNG for consistent clean framing
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = -3.8 + rand() * 5.6; // left window side -> center aisle
      positions[i * 3 + 1] = 0.55 + rand() * 2.05;
      positions[i * 3 + 2] = -3.5 + rand() * 7.0;
      phases[i] = rand() * Math.PI * 2;
      speeds[i] = 0.4 + rand() * 0.8;
      sizes[i] = 0.012 + rand() * 0.014;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xffe6bc) },
        uOpacity: { value: 0.34 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.renderOrder = 4;
    this.group.add(this.dustPoints);

    this._up = new THREE.Vector3(0, 1, 0);
    this._dir = new THREE.Vector3();
  }

  setActive(active) {
    this.group.visible = !!active;
  }

  applyLighting(modeId, sunPosition, sunTarget) {
    const isMorning = modeId === 'morning';
    this.beamMat.uniforms.uColor.value.setHex(isMorning ? 0xeaf4ff : 0xffd99c);
    this.beamMat.uniforms.uOpacity.value = isMorning ? 0.019 : 0.030;

    this.dustMat.uniforms.uColor.value.setHex(isMorning ? 0xf2f8ff : 0xffe4b5);
    this.dustMat.uniforms.uOpacity.value = isMorning ? 0.26 : 0.40;

    if (sunPosition && sunTarget) {
      // Direction light travels INTO the room (from sun toward target)
      this._dir.copy(sunTarget).sub(sunPosition).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(this._up, this._dir);
      this.beams.forEach((b) => b.quaternion.copy(quat));
    }
  }

  update(elapsed) {
    if (!this.group.visible) return;
    this.beamMat.uniforms.uTime.value = elapsed;
    this.dustMat.uniforms.uTime.value = elapsed;
  }

  dispose() {
    this.beams.forEach((b) => b.geometry.dispose());
    this.beamMat.dispose();
    this.dustPoints.geometry.dispose();
    this.dustMat.dispose();
    this.scene.remove(this.group);
  }
}
