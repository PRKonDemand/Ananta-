import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from '../../physics/PhysicsMaterials.js';

/**
 * Second island: a peaceful, empty green island east of the main island,
 * reached by the Tower Bridge. Same terrain style, palette and
 * visual/physics heightfield sharing as the main island. No buildings,
 * roads or structures — just grass, gentle undulation and coastline.
 */
export const SECOND_ISLAND = Object.freeze({
  centerX: 1180,
  centerZ: 0,
  size: 900,
  segments: 180,
  plateauHeight: 6,
  plateauRadius: 215,
  coastBaseRadius: 330,
});

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function smootherstep(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }

function coastRadiusAt(theta) {
  return SECOND_ISLAND.coastBaseRadius
    + 22 * Math.sin(3 * theta + 0.6)
    + 13 * Math.sin(5 * theta - 1.9)
    + 7 * Math.sin(8 * theta + 2.2);
}

/** Terrain height (m) at world x/z on the second island. */
export function secondIslandHeightAt(x, z) {
  const dx = x - SECOND_ISLAND.centerX;
  const dz = z - SECOND_ISLAND.centerZ;
  const r = Math.hypot(dx, dz);
  const coast = coastRadiusAt(Math.atan2(dz, dx));
  const { plateauHeight, plateauRadius } = SECOND_ISLAND;
  let height;
  if (r <= plateauRadius) {
    // Gentle natural undulation, calmer near the bridge landing.
    const undulation = 1.5 * Math.sin(dx * 0.016 + 1.2) * Math.cos(dz * 0.013 - 0.4)
      + 0.9 * Math.sin(dx * 0.007 - dz * 0.009);
    const landingMask = smootherstep((Math.abs(dz) - 18) / 55)
      * smootherstep((dx + 320) / 140);
    height = plateauHeight + undulation * (0.25 + 0.75 * landingMask);
  } else if (r <= coast) {
    const t = smootherstep((r - plateauRadius) / (coast - plateauRadius));
    height = plateauHeight + (0.35 - plateauHeight) * t;
  } else {
    const t = smootherstep((r - coast) / 130);
    height = 0.35 + (-14 - 0.35) * t;
  }
  // Flatten the bridge landing corridor so the deck ramp meets the grass
  // smoothly (deck descends to ~6.2 m around x=980).
  if (x > 840 && x < 1080 && Math.abs(z) < 60) {
    const corridor = (1 - smootherstep((Math.abs(z) - 14) / 40))
      * smootherstep((x - 840) / 60) * (1 - smootherstep((x - 1020) / 60));
    const landingY = 6.2 + 0.8 * Math.max(0, 1 - (x - 900) / 160);
    height = height * (1 - corridor) + Math.max(height, landingY) * corridor;
    if (x >= 960 && x <= 1040) height = height * (1 - corridor) + landingY * corridor;
  }
  // Airport flattening: runway + apron + terminal area sits level at 6 m.
  const airportMask = smootherstep((x - 1125) / 45)
    * (1 - smootherstep((x - 1285) / 45))
    * (1 - smootherstep((Math.abs(z) - 235) / 55));
  if (airportMask > 0) height = height * (1 - airportMask) + 6.0 * airportMask;
  return height;
}

function sampleSecondIslandGrid() {
  const { size, segments, centerX, centerZ } = SECOND_ISLAND;
  const heights = new Float32Array((segments + 1) * (segments + 1));
  for (let ix = 0; ix <= segments; ix++) {
    const x = centerX - size / 2 + (ix / segments) * size;
    for (let iz = 0; iz <= segments; iz++) {
      const z = centerZ - size / 2 + (iz / segments) * size;
      heights[ix * (segments + 1) + iz] = secondIslandHeightAt(x, z);
    }
  }
  return heights;
}

const COLORS = {
  seabed: new THREE.Color(0x2e5f6e),
  sand: new THREE.Color(0xe3d29b),
  grass: new THREE.Color(0x5da24a),
  dryGrass: new THREE.Color(0x86b45a),
  rock: new THREE.Color(0x7d7a72),
};

function vertexColor(x, z, height, target) {
  const e = 2;
  const slope = Math.hypot(
    secondIslandHeightAt(x + e, z) - secondIslandHeightAt(x - e, z),
    secondIslandHeightAt(x, z + e) - secondIslandHeightAt(x, z - e)) / (2 * e);
  if (height < 0.25) {
    target.copy(COLORS.seabed).lerp(COLORS.sand, THREE.MathUtils.clamp((height + 1.6) / 1.85, 0, 1));
  } else if (height < 1.05) {
    target.copy(COLORS.sand).lerp(COLORS.grass, THREE.MathUtils.clamp((height - 0.65) / 0.4, 0, 1));
  } else {
    const variation = 0.5 + 0.5 * Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.017 - 0.6);
    target.copy(COLORS.grass).lerp(COLORS.dryGrass, variation * 0.55);
  }
  if (slope > 0.32) {
    target.lerp(COLORS.rock, THREE.MathUtils.clamp((slope - 0.32) / 0.35, 0, 1));
  }
  return target;
}

export function createSecondIslandMesh() {
  const { size, segments, centerX, centerZ } = SECOND_ISLAND;
  const heights = sampleSecondIslandGrid();
  const vertsPerSide = segments + 1;
  const positions = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const colors = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const color = new THREE.Color();
  for (let ix = 0; ix <= segments; ix++) {
    const x = centerX - size / 2 + (ix / segments) * size;
    for (let iz = 0; iz <= segments; iz++) {
      const z = centerZ - size / 2 + (iz / segments) * size;
      const i = ix * vertsPerSide + iz;
      positions[i * 3] = x;
      positions[i * 3 + 1] = heights[i];
      positions[i * 3 + 2] = z;
      vertexColor(x, z, heights[i], color);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
  }
  const indices = new Uint32Array(segments * segments * 6);
  let k = 0;
  for (let ix = 0; ix < segments; ix++) {
    for (let iz = 0; iz < segments; iz++) {
      const a = ix * vertsPerSide + iz;
      const b = (ix + 1) * vertsPerSide + iz;
      const c = ix * vertsPerSide + (iz + 1);
      const d = (ix + 1) * vertsPerSide + (iz + 1);
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = c; indices[k++] = d; indices[k++] = b;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  mesh.name = 'SecondIslandTerrain';
  mesh.receiveShadow = true;
  return mesh;
}

export function createSecondIslandCollider(physics) {
  const { size, segments, centerX, centerZ } = SECOND_ISLAND;
  const heights = sampleSecondIslandGrid();
  const desc = applyMaterial(
    RAPIER.ColliderDesc.heightfield(segments, segments, heights, { x: size, y: 1, z: size }),
    PhysicsMaterials.terrain,
  ).setCollisionGroups(Groups.world)
    .setTranslation(centerX, 0, centerZ);
  return physics.world.createCollider(desc);
}
