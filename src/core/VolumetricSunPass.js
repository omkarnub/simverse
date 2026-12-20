import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Real-time 3D Shadow-Map Raymarched Volumetric Sunlight Pass (High mode only).
 * Captures scene hardware depth into a dedicated half-resolution DepthTexture
 * (zero EffectComposer feedback loops), reconstructs exact 3D world position,
 * and raymarches through the sun's live 2048x2048 PCFSoft shadow map inside the
 * classroom interior volume to produce real 3D volumetric light shafts sliced
 * dynamically by window mullions, curtains, and desks.
 */
const VolumetricSunShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tShadowMap: { value: null },
    uInvProjection: { value: new THREE.Matrix4() },
    uCameraWorld: { value: new THREE.Matrix4() },
    uCameraPos: { value: new THREE.Vector3() },
    uSunShadowMatrix: { value: new THREE.Matrix4() },
    uSunDir: { value: new THREE.Vector3(-0.92, 0.30, 0.24) },
    uSunColor: { value: new THREE.Color(0xffdfa8) },
    uDensity: { value: 0.48 },
    uScatteringG: { value: 0.68 },
    uShadowBias: { value: 0.0025 },
    uResolution: { value: new THREE.Vector2(1080, 540) },
    uTime: { value: 0.0 },
    uHasShadowMap: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tShadowMap;
    uniform mat4 uInvProjection;
    uniform mat4 uCameraWorld;
    uniform vec3 uCameraPos;
    uniform mat4 uSunShadowMatrix;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform float uDensity;
    uniform float uScatteringG;
    uniform float uShadowBias;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uHasShadowMap;

    varying vec2 vUv;

    // Interleaved Gradient Noise (eliminates volumetric slice banding)
    float ign(vec2 screenPos) {
      vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(magic.z * fract(dot(screenPos, magic.xy)));
    }

    // Henyey-Greenstein Mie forward-scattering phase function
    float hgPhase(float cosTheta, float g) {
      float g2 = g * g;
      float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.001);
      return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));
    }

    vec3 reconstructWorldPos(vec2 uv, float depth) {
      vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec4 viewPos = uInvProjection * clip;
      viewPos /= max(abs(viewPos.w), 0.00001) * sign(viewPos.w + 0.0000001);
      return (uCameraWorld * viewPos).xyz;
    }

    float sampleSunVisibility(vec3 worldPos) {
      vec4 sc = uSunShadowMatrix * vec4(worldPos, 1.0);
      vec3 proj = sc.xyz / max(sc.w, 0.00001);
      if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z > 1.0 || proj.z < 0.0) {
        return 0.0;
      }
      // Three.js DirectionalLight PCFSoftShadowMap packs depth into RGBA
      float shadowDepth = unpackRGBAToDepth(texture2D(tShadowMap, proj.xy));
      return (proj.z - uShadowBias) <= shadowDepth ? 1.0 : 0.0;
    }

    void main() {
      vec4 baseColor = texture2D(tDiffuse, vUv);
      if (uHasShadowMap < 0.5 || uDensity <= 0.001) {
        gl_FragColor = baseColor;
        return;
      }

      float rawDepth = texture2D(tDepth, vUv).r;
      vec3 worldPos = reconstructWorldPos(vUv, rawDepth);

      vec3 rayVec = worldPos - uCameraPos;
      float totalDist = length(rayVec);
      vec3 rayDir = rayVec / max(totalDist, 0.0001);

      float marchDist = min(totalDist, 12.5);
      const int STEPS = 32;
      float stepSize = marchDist / float(STEPS);

      float jitter = ign(vUv * uResolution + fract(uTime * 1.7) * 19.0);

      // Mie forward-scattering phase (strongest looking toward the sunlit left windows)
      float cosTheta = dot(rayDir, normalize(uSunDir));
      float phase = mix(0.32, hgPhase(cosTheta, uScatteringG), 0.70);

      float accum = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + jitter) * stepSize;
        vec3 p = uCameraPos + rayDir * t;

        // Restrict scattering strictly inside the classroom air volume
        if (p.x > -4.08 && p.x < 4.08 && p.y > 0.08 && p.y < 3.08 && p.z > -4.78 && p.z < 4.78) {
          float lit = sampleSunVisibility(p);
          if (lit > 0.5) {
            float windowProximity = smoothstep(3.6, -3.9, p.x);
            float heightWeight = smoothstep(0.08, 0.85, p.y) * smoothstep(3.10, 2.45, p.y);
            accum += stepSize * (0.42 + 0.90 * windowProximity) * (0.60 + 0.40 * heightWeight);
          }
        }
      }

      float scatter = (1.0 - exp(-accum * uDensity * 0.22)) * phase * 1.65;
      vec3 godRays = uSunColor * clamp(scatter, 0.0, 0.60);

      gl_FragColor = vec4(baseColor.rgb + godRays, baseColor.a);
    }
  `,
};

export class VolumetricSunPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.sunLight = null;
    this.enabled = false;
    this.needsSwap = true;

    const dw = Math.max(1, Math.floor(window.innerWidth * 0.5));
    const dh = Math.max(1, Math.floor(window.innerHeight * 0.5));
    this.depthTarget = new THREE.WebGLRenderTarget(dw, dh, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(dw, dh, THREE.UnsignedIntType),
    });
    this.depthOverrideMat = new THREE.MeshBasicMaterial({ colorWrite: false });

    this.uniforms = THREE.UniformsUtils.clone(VolumetricSunShader.uniforms);
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VolumetricSunShader.vertexShader,
      fragmentShader: VolumetricSunShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
    this._sunDir = new THREE.Vector3();
  }

  setSunLight(light) {
    this.sunLight = light;
  }

  setParams(colorHex, density, scatteringG = 0.68) {
    this.uniforms.uSunColor.value.setHex(colorHex);
    this.uniforms.uDensity.value = density;
    this.uniforms.uScatteringG.value = scatteringG;
  }

  setTime(elapsed) {
    this.uniforms.uTime.value = elapsed;
  }

  setSize(width, height) {
    const dw = Math.max(1, Math.floor(width * 0.5));
    const dh = Math.max(1, Math.floor(height * 0.5));
    this.depthTarget.setSize(dw, dh);
    this.uniforms.uResolution.value.set(width, height);
  }

  render(renderer, writeBuffer, readBuffer) {
    const sun = this.sunLight;
    const hasShadow = !!(sun && sun.castShadow && sun.shadow && sun.shadow.map);

    if (hasShadow) {
      // Fast half-res hardware depth prepass (colorWrite=false, zero EffectComposer feedback loop)
      const prevTarget = renderer.getRenderTarget();
      const prevOverride = this.scene.overrideMaterial;
      const prevBg = this.scene.background;
      const prevAutoClear = renderer.autoClear;

      this.scene.overrideMaterial = this.depthOverrideMat;
      this.scene.background = null;
      renderer.autoClear = true;
      renderer.setRenderTarget(this.depthTarget);
      renderer.clear();
      renderer.render(this.scene, this.camera);

      this.scene.overrideMaterial = prevOverride;
      this.scene.background = prevBg;
      renderer.autoClear = prevAutoClear;
      renderer.setRenderTarget(prevTarget);

      this.uniforms.tDepth.value = this.depthTarget.depthTexture;
      this.uniforms.tShadowMap.value = sun.shadow.map.texture;
      this.uniforms.uSunShadowMatrix.value.copy(sun.shadow.matrix);
      this.uniforms.uInvProjection.value.copy(this.camera.projectionMatrixInverse);
      this.uniforms.uCameraWorld.value.copy(this.camera.matrixWorld);
      this.uniforms.uCameraPos.value.copy(this.camera.position);
      this._sunDir.copy(sun.position).sub(sun.target.position).normalize();
      this.uniforms.uSunDir.value.copy(this._sunDir);
    }

    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.uHasShadowMap.value = hasShadow ? 1.0 : 0.0;

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
    }
  }

  dispose() {
    this.depthTarget.dispose();
    this.depthOverrideMat.dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}
