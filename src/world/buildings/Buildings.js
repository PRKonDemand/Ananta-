import * as THREE from 'three';
import { WORLD } from '../../config/WorldConfig.js';
import { LANDMARK_PLACEMENTS } from '../landmarks/LandmarkPlacement.js';
import { distanceToRoadNetwork } from '../roads/RoadSegments.js';

const PALETTE = [0x8798a8, 0xb4b0a5, 0x718895, 0xc2b7a4, 0x89918d, 0x9babb5];
function hash(a, b) {
  const n = Math.sin(a * 127.1 + b * 311.7 + 41.7) * 43758.5453;
  return n - Math.floor(n);
}
function overlapsLandmark(x, z, radius) {
  return LANDMARK_PLACEMENTS.some((p) => {
    if (p.segments) return p.segments.some((s) =>
      x + radius > s.xMin && x - radius < s.xMax && z + radius > s.zMin && z - radius < s.zMax);
    return Math.hypot(x - p.x, z - p.z) < (p.footprintRadius || 0) + radius + 24;
  });
}

/** Deterministic lot layout, exported so placement can be regression-tested. */
export function getBuildingLots() {
  const lots = [];
  const limit = WORLD.island.plateauRadius - 28;
  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -9; gz <= 9; gz++) {
      const x = gx * 54 + (hash(gx, gz) - 0.5) * 16;
      const z = gz * 54 + (hash(gz + 19, gx - 7) - 0.5) * 16;
      const radial = Math.hypot(x, z);
      if (radial > limit || radial < 145) continue;
      if (distanceToRoadNetwork(x, z) < 34) continue;
      const width = 22 + hash(gx + 3, gz + 5) * 12;
      const depth = 22 + hash(gx - 9, gz + 2) * 12;
      if (overlapsLandmark(x, z, Math.max(width, depth) * 0.58)) continue;
      const minSeparation = Math.max(width, depth) / 2 + 2;
      if (lots.some((other) => Math.hypot(x - other.x, z - other.z)
        < minSeparation + Math.max(other.width, other.depth) / 2 + 2)) continue;
      const districtHeight = radial < 300 ? 42 : radial < 410 ? 30 : 19;
      const height = districtHeight + hash(gx * 3 + 1, gz * 5 - 2) * (radial < 300 ? 52 : 34);
      const paletteIndex = Math.floor(hash(gx + 27, gz - 31) * PALETTE.length);
      lots.push({ x, z, width, depth, height, color: PALETTE[paletteIndex], yaw: (hash(gx - 4, gz + 8) - 0.5) * 0.16 });
    }
  }
  return lots;
}

function addInstances(group, geometry, material, items, transform, useColors = false) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = 'CityBuildingInstances';
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  items.forEach((item, i) => {
    transform(item, position, quaternion, scale);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
    if (useColors) mesh.setColorAt(i, new THREE.Color(item.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (useColors) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function createBuildings() {
  const lots = getBuildingLots();
  const group = new THREE.Group();
  group.name = 'ProceduralCity';

  addInstances(group, new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.08 }),
    lots, (lot, p, q, s) => {
      p.set(lot.x, WORLD.island.plateauHeight + lot.height / 2, lot.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lot.yaw);
      s.set(lot.width, lot.height, lot.depth);
    }, true);

  addInstances(group, new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x566574, roughness: 0.9 }),
    lots, (lot, p, q, s) => {
      p.set(lot.x, WORLD.island.plateauHeight + lot.height + 0.55, lot.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lot.yaw);
      s.set(lot.width + 1.2, 1.1, lot.depth + 1.2);
    });

  const glazing = [];
  for (const lot of lots) {
    for (let floor = 1; floor <= 3; floor++) {
      const y = WORLD.island.plateauHeight + lot.height * floor / 4;
      for (let side = 0; side < 4; side++) glazing.push({ ...lot, y, side });
    }
  }
  addInstances(group, new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x9fc5d7, roughness: 0.3, metalness: 0.28,
      emissive: 0x183344, emissiveIntensity: 0.22 }),
    glazing, (item, p, q, s) => {
      const { width, depth, yaw, y, side } = item;
      const local = [[0, 0, depth / 2 + 0.035], [0, 0, -depth / 2 - 0.035],
        [width / 2 + 0.035, 0, 0], [-width / 2 - 0.035, 0, 0]][side];
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      p.set(item.x + local[0] * c + local[2] * sn, y, item.z - local[0] * sn + local[2] * c);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      s.set(side < 2 ? width * 0.72 : 0.55, 0.62, side < 2 ? 0.55 : depth * 0.72);
    });

  group.userData.buildingCount = lots.length;
  return group;
}
