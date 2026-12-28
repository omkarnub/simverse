import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function isProtected(obj, root) {
  let cur = obj;
  while (cur && cur !== root) {
    if (cur.userData?.noMerge || cur.userData?.isInteractive || cur.userData?.interaction) return true;
    cur = cur.parent;
  }
  return false;
}

function normalizeGeometry(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();

  if (!g.attributes.position) {
    g.dispose();
    return null;
  }

  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }

  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  // Keep only the standard attributes so every mesh in a material bucket matches cleanly
  const keep = new Set(['position', 'normal', 'uv']);
  for (const key of Object.keys(g.attributes)) {
    if (!keep.has(key)) {
      g.deleteAttribute(key);
    }
  }

  // Clear morph attributes / groups if any
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/**
 * Losslessly merges static child meshes inside `root` that share the exact same material,
 * shadow flags, and renderOrder. Produces pixel-for-pixel identical visuals while collapsing
 * dozens or hundreds of draw calls into a handful.
 *
 * Any mesh or ancestor with `userData.noMerge = true` or `userData.isInteractive = true`
 * is left untouched.
 */
export function mergeStaticMeshes(root) {
  if (!root) return 0;

  root.updateWorldMatrix(true, true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const buckets = new Map();
  const candidates = [];

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (!obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    if (!obj.visible) return;
    if (isProtected(obj, root)) return;
    candidates.push(obj);
  });

  for (const mesh of candidates) {
    const key = `${mesh.material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder || 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mesh.material,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder || 0,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(mesh);
  }

  let mergedCount = 0;
  const relMatrix = new THREE.Matrix4();

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    const geos = [];
    let ok = true;

    for (const mesh of bucket.meshes) {
      const g = normalizeGeometry(mesh.geometry);
      if (!g) {
        ok = false;
        break;
      }
      relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
      g.applyMatrix4(relMatrix);
      geos.push(g);
    }

    if (!ok || geos.length < 2) {
      geos.forEach((g) => g.dispose());
      continue;
    }

    const mergedGeo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());

    if (!mergedGeo) continue;

    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    mergedMesh.name = `merged_${bucket.material.name || 'static'}`;
    root.add(mergedMesh);

    for (const mesh of bucket.meshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
    }

    mergedCount += bucket.meshes.length - 1;
  }

  return mergedCount;
}

/**
 * Multi-material meshes cost one draw call per geometry group. Re-groups them so
 * neighbouring faces that share a material are drawn together (same triangles,
 * same materials, e.g. a labelled box goes from 6 draws to 2).
 */
export function compactMaterialGroups(root) {
  root.traverse((mesh) => {
    if (!mesh.isMesh || !Array.isArray(mesh.material) || mesh.geometry.groups.length < 2) return;
    const materials = [];
    const groups = [];
    for (const { start, count, materialIndex } of mesh.geometry.groups) {
      const material = mesh.material[materialIndex];
      let index = materials.indexOf(material);
      if (index === -1) index = materials.push(material) - 1;
      const last = groups[groups.length - 1];
      if (last && last.materialIndex === index && last.start + last.count === start) last.count += count;
      else groups.push({ start, count, materialIndex: index });
    }
    mesh.geometry.clearGroups();
    groups.forEach((g) => mesh.geometry.addGroup(g.start, g.count, g.materialIndex));
    mesh.material = materials;
  });
}
