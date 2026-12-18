import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Shared geometry helpers for landmark modules. Each landmark returns
 * { group, colliders } where colliders are plain descriptors in world space:
 *   { shape: 'box', x, y, z, hx, hy, hz, rotationY? }
 *   { shape: 'cylinder', x, y, z, radius, halfHeight, quaternion? }
 *   { shape: 'ball', x, y, z, radius }
 * LandmarkManager turns descriptors into Rapier colliders, which keeps the
 * model modules free of physics imports and unit-testable.
 */

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

export function cylinder(rTop, rBottom, h, material, x = 0, y = 0, z = 0, segments = 24) {
  return mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material, x, y, z);
}

/** Cylinder spanning two points (braces, antenna stays, lattice members). */
export function cylinderBetween(a, b, radius, material, segments = 12) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const length = direction.length();
  const m = mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material);
  m.position.copy(start).add(end).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return m;
}

/**
 * Loft a closed cross-section through a stack of rings.
 * rings: [{ y, points: [[x, z], ...] }] with equal point counts, CCW seen
 * from above. Caps are added at both ends. UVs run around and up so facade
 * textures wrap the tower.
 */
export function loftGeometry(rings) {
  const count = rings[0].points.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  rings.forEach((ring, r) => {
    ring.points.forEach(([x, z], i) => {
      positions.push(x, ring.y, z);
      uvs.push(i / count, r / (rings.length - 1));
    });
  });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < count; i++) {
      const a = r * count + i;
      const b = r * count + ((i + 1) % count);
      const c = a + count;
      const d = b + count;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Caps via triangle fans around each ring centroid.
  const addCap = (ring, flip) => {
    const cx = ring.points.reduce((s, p) => s + p[0], 0) / count;
    const cz = ring.points.reduce((s, p) => s + p[1], 0) / count;
    const centre = positions.length / 3;
    positions.push(cx, ring.y, cz);
    uvs.push(0.5, flip ? 1 : 0);
    const base = rings.indexOf(ring) * count;
    for (let i = 0; i < count; i++) {
      const a = base + i;
      const b = base + ((i + 1) % count);
      if (flip) indices.push(centre, b, a);
      else indices.push(centre, a, b);
    }
  };
  addCap(rings[0], false);
  addCap(rings[rings.length - 1], true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Regular polygon points in XZ, CCW from above, first vertex at angle0. */
export function polygonPoints(sides, radius, angle0 = 0) {
  const points = [];
  for (let i = 0; i < sides; i++) {
    const a = angle0 + (i / sides) * Math.PI * 2;
    points.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return points;
}

/** Rotate a placement-local (x, z) offset into world space. */
export function toWorld(placement, x, z) {
  const cos = Math.cos(placement.rotationY);
  const sin = Math.sin(placement.rotationY);
  return [placement.x + x * cos + z * sin, placement.z - x * sin + z * cos];
}

export function boxCollider(placement, x, y, z, hx, hy, hz) {
  const [wx, wz] = toWorld(placement, x, z);
  return { shape: 'box', x: wx, y, z: wz, hx, hy, hz, rotationY: placement.rotationY };
}

export function cylinderCollider(placement, x, y, z, radius, halfHeight) {
  const [wx, wz] = toWorld(placement, x, z);
  return { shape: 'cylinder', x: wx, y, z: wz, radius, halfHeight };
}

export function ballCollider(placement, x, y, z, radius) {
  const [wx, wz] = toWorld(placement, x, z);
  return { shape: 'ball', x: wx, y, z: wz, radius };
}

/** Tilted cylinder collider between two placement-local points. */
export function braceCollider(placement, a, b, radius) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  const direction = end.clone().sub(start);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.clone().normalize(),
  );
  // Apply placement yaw on top of the local tilt.
  const yaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    placement.rotationY,
  );
  quaternion.premultiply(yaw);
  const [wx, wz] = toWorld(placement, mid.x, mid.z);
  return {
    shape: 'cylinder', x: wx, y: mid.y, z: wz, radius,
    halfHeight: direction.length() / 2,
    quaternion: { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
  };
}

/** Position a landmark group at its placement; local origin = ground centre. */
export function placeGroup(group, placement, baseY) {
  group.position.set(placement.x, baseY, placement.z);
  group.rotation.y = placement.rotationY;
  group.name = placement.name;
  return group;
}

/**
 * Merge a landmark group's static meshes by material into a handful of
 * draw calls (mobile performance). Instanced meshes pass through untouched.
 * Call before placeGroup: child transforms are baked in local space.
 */
export function mergeStaticGroup(group) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map();
  const passthrough = [];
  for (const child of [...group.children]) {
    if (!child.isMesh || child.isInstancedMesh) {
      passthrough.push(child);
      continue;
    }
    const geometry = child.geometry.index
      ? child.geometry.toNonIndexed()
      : child.geometry.clone();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    }
    geometry.applyMatrix4(child.matrixWorld);
    const key = child.material.uuid;
    if (!byMaterial.has(key)) byMaterial.set(key, { material: child.material, geometries: [] });
    byMaterial.get(key).geometries.push(geometry);
  }
  group.clear();
  for (const { material, geometries } of byMaterial.values()) {
    const merged = mergeGeometries(geometries, false);
    const m = new THREE.Mesh(merged, material);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  for (const child of passthrough) group.add(child);
  return group;
}
