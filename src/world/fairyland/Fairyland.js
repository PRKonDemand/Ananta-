import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from '../../physics/PhysicsMaterials.js';

/** Fairyland: a colourful island 1.55 km south of the city centre, joined by
 *  a sea bridge (840 m, 5x shorter than the original 4.29 km) along x=0. Terrain visual + heightfield collider
 *  share the same samples. */
export const FAIRYLAND = Object.freeze({
  centerX: 0, centerZ: 1550, size: 1100, segments: 160,
  plateauHeight: 7, plateauRadius: 360, coastRadius: 470,
});
export const FAIRY_BRIDGE = Object.freeze({
  x: 0, zStart: 430, zEnd: 1270, deckY: 9, width: 12,
});

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function smootherstep(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }

/** Bridge deck height along z: ramps up from the city road, flat over the
 *  sea, ramps down onto Fairyland. */
export function fairyBridgeY(z) {
  const { zStart, zEnd, deckY } = FAIRY_BRIDGE;
  if (z < zStart + 220) return 3.06 + (deckY - 3.06) * smootherstep((z - zStart) / 220);
  if (z > zEnd - 220) return FAIRYLAND.plateauHeight
    + (deckY - FAIRYLAND.plateauHeight) * smootherstep((zEnd - z) / 220);
  return deckY;
}

export function fairylandHeightAt(x, z) {
  const dx = x - FAIRYLAND.centerX;
  const dz = z - FAIRYLAND.centerZ;
  const r = Math.hypot(dx, dz);
  const coast = FAIRYLAND.coastRadius + 26 * Math.sin(3 * Math.atan2(dz, dx) + 1.1);
  let height;
  if (r <= FAIRYLAND.plateauRadius) {
    height = FAIRYLAND.plateauHeight
      + 1.1 * Math.sin(dx * 0.014) * Math.cos(dz * 0.012);
  } else if (r <= coast) {
    height = FAIRYLAND.plateauHeight
      + (0.3 - FAIRYLAND.plateauHeight) * smootherstep((r - FAIRYLAND.plateauRadius) / (coast - FAIRYLAND.plateauRadius));
  } else {
    height = 0.3 - 14.3 * smootherstep((r - coast) / 120);
  }
  // Flat fairground + bridge landing corridor.
  const flat = (1 - smootherstep((r - 300) / 70));
  height = height * (1 - flat) + FAIRYLAND.plateauHeight * flat;
  if (Math.abs(x) < 40 && z > FAIRYLAND.centerZ - 400 && z < FAIRYLAND.centerZ) {
    const m = (1 - smootherstep((Math.abs(x) - 14) / 26));
    height = height * (1 - m) + FAIRYLAND.plateauHeight * m;
  }
  return height;
}

function sampleGrid() {
  const { size, segments, centerX, centerZ } = FAIRYLAND;
  const heights = new Float32Array((segments + 1) * (segments + 1));
  for (let ix = 0; ix <= segments; ix++) {
    for (let iz = 0; iz <= segments; iz++) {
      heights[ix * (segments + 1) + iz] = fairylandHeightAt(
        centerX - size / 2 + (ix / segments) * size,
        centerZ - size / 2 + (iz / segments) * size);
    }
  }
  return heights;
}

export function createFairylandMesh() {
  const { size, segments, centerX, centerZ } = FAIRYLAND;
  const heights = sampleGrid();
  const n = segments + 1;
  const positions = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const pink = new THREE.Color(0xf7b8d8);
  const mint = new THREE.Color(0x9fe8c0);
  const sand = new THREE.Color(0xffe9c9);
  const sea = new THREE.Color(0x2e7f9e);
  const c = new THREE.Color();
  for (let ix = 0; ix <= segments; ix++) {
    for (let iz = 0; iz <= segments; iz++) {
      const x = centerX - size / 2 + (ix / segments) * size;
      const z = centerZ - size / 2 + (iz / segments) * size;
      const i = ix * n + iz;
      positions.set([x, heights[i], z], i * 3);
      if (heights[i] < 0.4) c.copy(sea).lerp(sand, clamp01((heights[i] + 2) / 2.4));
      else if (heights[i] < 2) c.copy(sand).lerp(mint, (heights[i] - 0.4) / 1.6);
      else {
        const checker = ((Math.floor(x / 24) + Math.floor(z / 24)) % 2 + 2) % 2;
        c.copy(checker ? pink : mint).lerp(new THREE.Color(0xffffff), 0.18);
      }
      colors.set([c.r, c.g, c.b], i * 3);
    }
  }
  const indices = new Uint32Array(segments * segments * 6);
  let k = 0;
  for (let ix = 0; ix < segments; ix++) {
    for (let iz = 0; iz < segments; iz++) {
      const a = ix * n + iz, b = (ix + 1) * n + iz, cc = ix * n + iz + 1, d = (ix + 1) * n + iz + 1;
      indices.set([a, cc, b, cc, d, b], k); k += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.name = 'FairylandTerrain';
  mesh.receiveShadow = true;
  return mesh;
}

export function createFairylandCollider(physics) {
  const { size, segments, centerX, centerZ } = FAIRYLAND;
  const desc = applyMaterial(
    RAPIER.ColliderDesc.heightfield(segments, segments, sampleGrid(), { x: size, y: 1, z: size }),
    PhysicsMaterials.terrain,
  ).setCollisionGroups(Groups.world).setTranslation(centerX, 0, centerZ);
  return physics.world.createCollider(desc);
}

function box(w, h, d, mat, x, y, z, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Long sea bridge: segmented deck following fairyBridgeY, railings,
 *  instanced pillars and lamps. Colliders are a few long cuboids. */
export function createFairyBridge(scene, physics) {
  const group = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8a6fd6, roughness: 0.6 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.4, metalness: 0.4 });
  const { zStart, zEnd, width } = FAIRY_BRIDGE;
  const segLen = 40; // short segments: smooth ramp joints, no bump/veer
  const colliders = [];
  for (let z = zStart; z < zEnd; z += segLen) {
    const z2 = Math.min(z + segLen, zEnd);
    const y1 = fairyBridgeY(z), y2 = fairyBridgeY(z2);
    const len = Math.hypot(z2 - z, y2 - y1);
    const angle = Math.atan2(y1 - y2, z2 - z);
    const midZ = (z + z2) / 2, midY = (y1 + y2) / 2;
    group.add(box(width, 0.8, len + 1, deckMat, 0, midY - 0.4, midZ, angle));
    group.add(box(width - 2, 0.12, len + 1, roadMat, 0, midY + 0.02, midZ, angle));
    for (const side of [-1, 1]) {
      group.add(box(0.35, 1.1, len + 1, railMat, side * (width / 2 - 0.2), midY + 0.55, midZ, angle));
    }
    const desc = applyMaterial(
      RAPIER.ColliderDesc.cuboid(width / 2, 0.45, len / 2 + 0.5), PhysicsMaterials.asphalt,
    ).setCollisionGroups(Groups.world).setTranslation(0, midY - 0.4, midZ)
      .setRotation({ x: Math.sin(angle / 2), y: 0, z: 0, w: Math.cos(angle / 2) });
    colliders.push(physics.world.createCollider(desc));
    for (const side of [-1, 1]) {
      const rail = RAPIER.ColliderDesc.cuboid(0.2, 0.7, len / 2 + 0.5)
        .setCollisionGroups(Groups.world)
        .setTranslation(side * (width / 2 - 0.2), midY + 0.55, midZ)
        .setRotation({ x: Math.sin(angle / 2), y: 0, z: 0, w: Math.cos(angle / 2) });
      colliders.push(physics.world.createCollider(rail));
    }
  }
  // Pillars + lamps, instanced.
  const pillarCount = Math.floor((zEnd - zStart) / 220);
  const pillars = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(3.2, 4.2, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8e2f4, roughness: 0.8 }), pillarCount);
  const lamps = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), pillarCount * 2);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < pillarCount; i++) {
    const z = zStart + 160 + i * 220;
    m4.makeTranslation(0, fairyBridgeY(z) - 6.4, z);
    pillars.setMatrixAt(i, m4);
    m4.makeTranslation(-5.4, fairyBridgeY(z) + 3.4, z);
    lamps.setMatrixAt(i * 2, m4);
    m4.makeTranslation(5.4, fairyBridgeY(z) + 3.4, z);
    lamps.setMatrixAt(i * 2 + 1, m4);
  }
  group.add(pillars, lamps);
  scene.add(group);
  return colliders;
}

/** Fairy castle + candy trees at the island centre. */
export function createFairyCastle(scene, physics) {
  const group = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0xfff2f7, roughness: 0.7 });
  const roofMats = [0xff5d8f, 0x8a6fd6, 0x37c8e8, 0xffd166].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  const baseY = FAIRYLAND.plateauHeight;
  const towers = [[0, 0, 16, 58], [-34, 10, 10, 40], [34, 10, 10, 44], [-24, -26, 8, 32], [24, -26, 8, 36]];
  towers.forEach(([x, z, r, h], i) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, h, 18), wall);
    tower.position.set(x, baseY + h / 2, FAIRYLAND.centerZ + 150 + z);
    tower.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.35, r * 2.1, 18), roofMats[i % 4]);
    roof.position.set(x, baseY + h + r * 1.05, FAIRYLAND.centerZ + 150 + z);
    roof.castShadow = true;
    group.add(tower, roof);
    const desc = RAPIER.ColliderDesc.cylinder(h / 2, r)
      .setCollisionGroups(Groups.world)
      .setTranslation(x, baseY + h / 2, FAIRYLAND.centerZ + 150 + z);
    physics.world.createCollider(desc);
  });
  // Candy trees, instanced trunks + canopies.
  const count = 90;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.5, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 1 }), count);
  const canopies = new THREE.InstancedMesh(
    new THREE.SphereGeometry(2.6, 14, 12),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), count);
  const m4 = new THREE.Matrix4();
  const color = new THREE.Color();
  let placed = 0;
  for (let i = 0; placed < count && i < count * 4; i++) {
    const angle = i * 2.39996;
    const r = 120 + (i % 17) * 13;
    const x = Math.cos(angle) * r;
    const z = FAIRYLAND.centerZ + Math.sin(angle) * r;
    if (Math.abs(x) < 26 && z < FAIRYLAND.centerZ) continue;
    const y = fairylandHeightAt(x, z);
    m4.makeTranslation(x, y + 2, z);
    trunks.setMatrixAt(placed, m4);
    m4.makeTranslation(x, y + 6, z);
    canopies.setMatrixAt(placed, m4);
    canopies.setColorAt(placed, color.setHSL((placed % 9) / 9, 0.75, 0.68));
    placed++;
  }
  trunks.count = canopies.count = placed;
  group.add(trunks, canopies);
  scene.add(group);
}
