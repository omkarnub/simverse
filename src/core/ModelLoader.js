import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * Reusable GLB loader with local Draco decoder (./draco/), Meshopt decoder,
 * Gate 5B KTX2 Basis Universal transcoder (./basis/), High-only fallback ladder
 * (./models_high/manifest.json -> ./models/), prototype caching, automatic
 * real-world scaling + floor snapping (Y = 0), and material harmonization.
 */
export class ModelLoader {
  constructor(renderer = null) {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./draco/');
    this.dracoLoader.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' });

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    this.ktx2Loader = null;
    this.ktx2Ready = false;
    if (renderer) {
      this.enableKtx2(renderer);
    }

    this.cache = new Map();
    this.highCache = new Map();
    this.loadedCount = 0;

    this._highManifest = null;
    this._highManifestPromise = null;
    this.highLoaded = new Set();
    this.highFallbacks = new Set();
  }

  /**
   * Initializes local KTX2 / Basis Universal texture transcoding (./basis/).
   * Verified against Three.js 0.169.0 KTX2Loader (setTranscoderPath + detectSupport).
   */
  enableKtx2(renderer) {
    if (this.ktx2Ready || !renderer) return;
    try {
      this.ktx2Loader = new KTX2Loader();
      this.ktx2Loader.setTranscoderPath('./basis/');
      this.ktx2Loader.detectSupport(renderer);
      this.gltfLoader.setKTX2Loader(this.ktx2Loader);
      this.ktx2Ready = true;
    } catch (err) {
      console.warn('[SimVerse High] KTX2Loader init skipped:', err?.message || err);
    }
  }

  /**
   * Lazy-loads `./models_high/manifest.json` once for High-mode PBR asset overrides.
   * Returns `{ models: {} }` cleanly if no manifest or no overrides exist yet.
   */
  async loadHighManifest() {
    if (this._highManifest) return this._highManifest;
    if (this._highManifestPromise) return this._highManifestPromise;

    this._highManifestPromise = fetch('./models_high/manifest.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : { models: {} }))
      .catch(() => ({ models: {} }))
      .then((json) => {
        this._highManifest = {
          version: json?.version ?? 1,
          models: json?.models && typeof json.models === 'object' ? json.models : {},
        };
        return this._highManifest;
      });

    return this._highManifestPromise;
  }

  async hasHighModel(filename) {
    const manifest = await this.loadHighManifest();
    return Boolean(manifest.models[filename]);
  }

  async loadPrototype(filename) {
    if (this.cache.has(filename)) {
      return this.cache.get(filename);
    }

    const url = `./models/${filename}`;
    const promise = new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          this.loadedCount += 1;
          this.harmonizeMaterials(gltf.scene, filename);
          resolve(gltf.scene);
        },
        undefined,
        (err) => reject(new Error(`Failed to load ${url}: ${err?.message || err}`))
      );
    });

    this.cache.set(filename, promise);
    return promise;
  }

  /**
   * High-mode fallback ladder:
   * 1) If `filename` is registered in `./models_high/manifest.json`, loads `./models_high/<entry>`
   *    (2K KTX2/WebP PBR asset, no destructive material override).
   * 2) Otherwise (or on load error), falls back cleanly to `./models/<filename>`.
   */
  async loadHighPrototype(filename) {
    const manifest = await this.loadHighManifest();
    const mapped = manifest.models[filename];
    if (!mapped) {
      this.highFallbacks.add(filename);
      return this.loadPrototype(filename);
    }

    if (this.highCache.has(filename)) {
      return this.highCache.get(filename);
    }

    const url = mapped.startsWith('./') || mapped.startsWith('/') ? mapped : `./models_high/${mapped}`;
    const promise = new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          this.loadedCount += 1;
          this.highLoaded.add(filename);
          gltf.scene.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => {
              if (!m || !m.isMeshStandardMaterial) return;
              // Ensure linear maps stay linear & albedo/emissive stay sRGB (Rule A5)
              if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
              if (m.emissiveMap) m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
              if (m.normalMap) m.normalMap.colorSpace = THREE.NoColorSpace;
              if (m.roughnessMap) m.roughnessMap.colorSpace = THREE.NoColorSpace;
              if (m.metalnessMap) m.metalnessMap.colorSpace = THREE.NoColorSpace;
              if (m.aoMap) m.aoMap.colorSpace = THREE.NoColorSpace;
            });
          });
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          console.warn(`[SimVerse High] High asset fallback (${url} -> ./models/${filename}):`, err?.message || err);
          this.highFallbacks.add(filename);
          this.loadPrototype(filename).then(resolve);
        }
      );
    });

    this.highCache.set(filename, promise);
    return promise;
  }

  keyOutWhiteLeafBackground(tex) {
    const img = tex?.image;
    if (!img || !img.width || !img.height) return tex;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx - mn;
      const lum = r + g + b;
      // Strip white / pale grey quad background around maple leaves
      if ((mn > 150 && sat < 42) || lum > 535 || (r > 185 && b > 175 && g < r + 25)) {
        d[i + 3] = 0;
      } else if (mn > 120 && sat < 55) {
        // Despill pale fringe pixels into natural leaf green
        d[i] = Math.round(r * 0.58);
        d[i + 1] = Math.round(g * 0.72);
        d[i + 2] = Math.round(b * 0.50);
        d[i + 3] = 180;
      } else {
        // Deepen & warm leaf green slightly for sunlit semi-realistic foliage
        d[i] = Math.min(255, Math.round(r * 0.92));
        d[i + 1] = Math.min(255, Math.round(g * 1.02));
        d[i + 2] = Math.min(255, Math.round(b * 0.80));
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    const out = new THREE.CanvasTexture(c);
    out.colorSpace = THREE.SRGBColorSpace;
    out.flipY = tex.flipY;
    out.wrapS = tex.wrapS;
    out.wrapT = tex.wrapT;
    out.anisotropy = 4;
    out.needsUpdate = true;
    return out;
  }

  harmonizeMaterials(root, filename) {
    root.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];

      mats.forEach((mat) => {
        if (filename === 'student-chair.glb') {
          const isUntexturedWhite =
            !mat.map && mat.color && mat.color.r > 0.72 && mat.color.g > 0.72 && mat.color.b > 0.72;
          const isMetalName = /metal|frame|leg|steel|pipe|chrome|tube/i.test(mat.name || child.name || '');
          if (isUntexturedWhite || isMetalName) {
            mat.color.setHex(0x464a52);
            mat.metalness = 0.45;
            mat.roughness = 0.42;
          } else {
            mat.color.multiply(new THREE.Color(1.06, 0.94, 0.80));
            mat.roughness = Math.min(mat.roughness ?? 0.55, 0.44);
          }
        }

        if (filename === 'school-desk.glb') {
          const isWood = /wood|top|desk|ply/i.test(mat.name || child.name || '') || !!mat.map;
          if (isWood) {
            mat.roughness = Math.min(mat.roughness ?? 0.6, 0.40);
            mat.envMapIntensity = 0.85;
          } else {
            mat.metalness = Math.max(mat.metalness ?? 0.3, 0.4);
            mat.roughness = 0.45;
          }
        }

        if (filename === 'open_book.glb') {
          if (!mat.map) {
            mat.color.setHex(0xf4ecd8);
            mat.roughness = 0.88;
            mat.metalness = 0.0;
          }
        }

        if (filename === 'basic_shoulder_bag.glb') {
          if (/Tekstuuri/i.test(mat.name)) {
            mat.color.setHex(0x28364d);
            mat.roughness = 0.82;
          } else if (/Musta/i.test(mat.name)) {
            mat.color.setHex(0x1f232b);
            mat.roughness = 0.75;
          } else if (/Metalli/i.test(mat.name)) {
            mat.color.setHex(0xb8a88a);
            mat.metalness = 0.7;
            mat.roughness = 0.35;
          }
        }

        if (filename === 'maple_tree.glb') {
          if (/groundcover|grass/i.test(mat.name || '')) {
            child.visible = false;
          } else if (/leaf/i.test(mat.name || '')) {
            if (mat.map) {
              mat.map = this.keyOutWhiteLeafBackground(mat.map);
            }
            mat.side = THREE.DoubleSide;
            mat.transparent = false;
            mat.alphaTest = 0.48;
            mat.roughness = 0.72;
            mat.metalness = 0.0;
            mat.emissive = new THREE.Color(0x283b12);
            mat.emissiveIntensity = 0.22;
            mat.needsUpdate = true;
          }
        }

        const aniso = this.maxAnisotropy ?? 8;
        if (mat.map) mat.map.anisotropy = aniso;
        if (mat.roughnessMap) mat.roughnessMap.anisotropy = aniso;
        if (mat.bumpMap) mat.bumpMap.anisotropy = aniso;
        if (mat.normalMap) mat.normalMap.anisotropy = aniso;
      });
    });
  }

  async createInstance(filename, opts = {}) {
    const {
      height = null,
      width = null,
      depth = null,
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      castShadow = true,
      receiveShadow = true,
      userData = null,
    } = opts;

    const proto = await this.loadPrototype(filename);
    const clone = proto.clone(true);

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);

    let scale = 1;
    if (height && size.y > 0.0001) {
      scale = height / size.y;
    } else if (width && size.x > 0.0001) {
      scale = width / size.x;
    } else if (depth && size.z > 0.0001) {
      scale = depth / size.z;
    }

    clone.scale.multiplyScalar(scale);
    clone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(clone);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    clone.position.x -= scaledCenter.x;
    clone.position.z -= scaledCenter.z;
    clone.position.y -= scaledBox.min.y;

    clone.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
        if (userData) {
          child.userData = { ...child.userData, ...userData };
        }
      }
    });

    const wrapper = new THREE.Group();
    wrapper.name = filename;
    wrapper.add(clone);
    wrapper.position.set(position[0], position[1], position[2]);
    wrapper.rotation.set(rotation[0], rotation[1], rotation[2]);
    if (userData) wrapper.userData = { ...userData };

    return wrapper;
  }

  /**
   * Builds a GPU-instanced Group for repeated GLB assets (desks, chairs, books, backpacks),
   * collapsing N clones into 1 InstancedMesh per sub-mesh (~90% fewer WebGL draw calls).
   */
  async createInstancedGroup(filename, transforms, opts = {}) {
    const {
      height = null,
      width = null,
      depth = null,
      castShadow = true,
      receiveShadow = true,
      useHighFallback = false,
    } = opts;

    const proto = useHighFallback ? await this.loadHighPrototype(filename) : await this.loadPrototype(filename);
    const clone = proto.clone(true);
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);

    let scale = 1;
    if (height && size.y > 0.0001) scale = height / size.y;
    else if (width && size.x > 0.0001) scale = width / size.x;
    else if (depth && size.z > 0.0001) scale = depth / size.z;

    clone.scale.multiplyScalar(scale);
    clone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(clone);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    clone.position.x -= scaledCenter.x;
    clone.position.z -= scaledCenter.z;
    clone.position.y -= scaledBox.min.y;
    clone.updateMatrixWorld(true);

    const subMeshes = [];
    clone.traverse((child) => {
      if (child.isMesh && child.visible && child.geometry) {
        subMeshes.push({
          geometry: child.geometry,
          material: child.material,
          localMatrix: child.matrixWorld.clone(),
        });
      }
    });

    const outGroup = new THREE.Group();
    outGroup.name = `${filename}_${useHighFallback ? 'high_' : ''}instanced`;
    const count = transforms.length;
    const dummy = new THREE.Object3D();
    const finalMatrix = new THREE.Matrix4();

    subMeshes.forEach(({ geometry, material, localMatrix }) => {
      const inst = new THREE.InstancedMesh(geometry, material, count);
      inst.castShadow = castShadow;
      inst.receiveShadow = receiveShadow;
      for (let i = 0; i < count; i++) {
        const t = transforms[i];
        dummy.position.set(...(t.position || [0, 0, 0]));
        dummy.rotation.set(...(t.rotation || [0, 0, 0]));
        dummy.scale.set(...(t.scale || [1, 1, 1]));
        dummy.updateMatrix();
        finalMatrix.multiplyMatrices(dummy.matrix, localMatrix);
        inst.setMatrixAt(i, finalMatrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      outGroup.add(inst);
    });

    return outGroup;
  }

  getAssetStats() {
    return {
      ktx2Ready: this.ktx2Ready,
      loadedCount: this.loadedCount,
      highOverridesLoaded: Array.from(this.highLoaded),
      highFallbacksUsed: Array.from(this.highFallbacks),
    };
  }

  dispose() {
    this.dracoLoader.dispose();
    this.ktx2Loader?.dispose();
    this.cache.clear();
    this.highCache.clear();
  }
}
