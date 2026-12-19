import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { mergeStaticGroup } from '../landmarks/LandmarkGeometry.js';

/**
 * London Tower Bridge-inspired crossing from the main island (east road,
 * x≈430) to the second island (landing x≈980). Two stone towers with
 * blue roofs and turrets, suspension cables with hangers, a high-level
 * walkway between the towers, an 11 m roadway, pedestrian walkways,
 * railings and streetlights. Deck, railings, tower legs and piers all
 * have Rapier colliders sharing the visual profile, so player, car and
 * bike cross on the same surface they see.
 */
export const BRIDGE = Object.freeze({
  startX: 430, // main-island approach ramp start (road surface 3.06 m)
  flatStartX: 520,
  flatEndX: 900,
  endX: 980, // second-island landing (~6.2 m)
  deckY: 9,
  roadHalfWidth: 5.5,
  deckHalfWidth: 8,
  towerXs: Object.freeze([640, 800]),
  towerTopY: 51,
});

/** Deck surface height (m) at world x along the bridge centreline. */
export function bridgeDeckYAt(x) {
  const { startX, flatStartX, flatEndX, endX, deckY } = BRIDGE;
  if (x <= startX) return 3.06;
  if (x < flatStartX) {
    const t = (x - startX) / (flatStartX - startX);
    return 3.06 + (deckY - 3.06) * t;
  }
  if (x <= flatEndX) return deckY;
  if (x < endX) {
    const t = (x - flatEndX) / (endX - flatEndX);
    return deckY + (6.2 - deckY) * t;
  }
  return 6.2;
}

const MAT = {
  stone: new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.85 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0xb8ad94, roughness: 0.9 }),
  blueSteel: new THREE.MeshStandardMaterial({ color: 0x2a6db0, metalness: 0.55, roughness: 0.35 }),
  roofBlue: new THREE.MeshStandardMaterial({ color: 0x1d4e7e, metalness: 0.3, roughness: 0.5 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.6 }),
  asphalt: new THREE.MeshStandardMaterial({
    color: 0x33383e, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2,
  }),
  walkway: new THREE.MeshStandardMaterial({
    color: 0x9aa0a4, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1,
  }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fd4e8, metalness: 0.3, roughness: 0.15 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
  marking: new THREE.MeshBasicMaterial({ color: 0xf5f5f0 }),
};

function box(group, material, sx, sy, sz, x, y, z, rotZ = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  if (rotZ) mesh.rotation.z = rotZ;
  group.add(mesh);
  return mesh;
}

function cylinder(group, material, rTop, rBottom, height, x, y, z, segments = 12) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, height, segments), material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/** Suspension cable height at x (parabola between anchor/tower points). */
function cableYAt(x) {
  const top = BRIDGE.towerTopY - 2;
  const deck = BRIDGE.deckY + 1;
  const [t1, t2] = BRIDGE.towerXs;
  if (x < t1) {
    const t = (x - BRIDGE.flatStartX) / (t1 - BRIDGE.flatStartX);
    return deck + (top - deck) * t * t;
  }
  if (x > t2) {
    const t = (BRIDGE.flatEndX - x) / (BRIDGE.flatEndX - t2);
    return deck + (top - deck) * t * t;
  }
  const t = (x - t1) / (t2 - t1);
  const sag = BRIDGE.deckY + 30;
  return sag + (top - sag) * (2 * t - 1) ** 2;
}

function buildTower(group, towerX) {
  const deck = BRIDGE.deckY;
  // Pier in the water.
  box(group, MAT.stoneDark, 16, 12, 26, towerX, -3, 0);
  // Two legs either side of the roadway — traffic passes between them.
  for (const side of [-1, 1]) {
    const z = side * 9.6;
    box(group, MAT.stone, 10, BRIDGE.towerTopY - deck + 10, 4.4,
      towerX, (BRIDGE.towerTopY + deck) / 2 - 2, z);
    // Corner turrets with blue conical roofs.
    for (const dx of [-4.4, 4.4]) {
      cylinder(group, MAT.stone, 1.5, 1.7, 46, towerX + dx, deck + 21, z + side * 2.4);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 6, 12), MAT.roofBlue);
      cone.position.set(towerX + dx, deck + 47, z + side * 2.4);
      group.add(cone);
    }
    // Windows up the leg.
    for (let i = 0; i < 5; i++) {
      box(group, MAT.glass, 2.2, 3.4, 0.2, towerX, deck + 8 + i * 7.5, z + side * 2.85);
    }
  }
  // Arch crossbeams above the roadway + top block with pitched blue roof.
  box(group, MAT.stone, 10, 6, 24, towerX, deck + 21, 0);
  box(group, MAT.blueSteel, 10.6, 1.2, 24.6, towerX, deck + 24.6, 0);
  box(group, MAT.stone, 9, 12, 21, towerX, deck + 31, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 9, 4), MAT.roofBlue);
  roof.position.set(towerX, BRIDGE.towerTopY + 2.5, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.72, 1, 1.35);
  group.add(roof);
  // Finial spire.
  cylinder(group, MAT.blueSteel, 0.12, 0.35, 7, towerX, BRIDGE.towerTopY + 9, 0, 8);
}

export function createTowerBridge() {
  const group = new THREE.Group();
  group.name = 'TowerBridge';
  const { startX, endX, deckY, roadHalfWidth, deckHalfWidth } = BRIDGE;

  // Deck in profiled segments: structure, asphalt, walkways, markings.
  const segment = 10;
  for (let x = startX; x < endX; x += segment) {
    const midX = x + segment / 2;
    const y0 = bridgeDeckYAt(x);
    const y1 = bridgeDeckYAt(x + segment);
    const midY = (y0 + y1) / 2;
    const angle = Math.atan2(y1 - y0, segment);
    const length = Math.hypot(segment, y1 - y0) + 0.15;
    box(group, MAT.blueSteel, length, 0.9, deckHalfWidth * 2, midX, midY - 0.45, 0, angle);
    box(group, MAT.asphalt, length, 0.08, roadHalfWidth * 2, midX, midY + 0.02, 0, angle);
    for (const side of [-1, 1]) {
      const walkZ = side * (roadHalfWidth + (deckHalfWidth - roadHalfWidth) / 2);
      box(group, MAT.walkway, length, 0.14, deckHalfWidth - roadHalfWidth,
        midX, midY + 0.05, walkZ, angle);
      // Railing: posts + two horizontal rails following the profile.
      box(group, MAT.blueSteel, length, 0.12, 0.12, midX, midY + 1.15, side * 7.9, angle);
      box(group, MAT.blueSteel, length, 0.09, 0.09, midX, midY + 0.62, side * 7.9, angle);
      box(group, MAT.blueSteel, 0.14, 1.15, 0.14, x, y0 + 0.58, side * 7.9);
    }
    // Centre dashes.
    if ((x / segment) % 2 === 0) {
      box(group, MAT.marking, 3.2, 0.03, 0.28, midX, midY + 0.08, 0, angle);
    }
  }

  // Approach piers under the flat span.
  for (const x of [560, 720, 860]) {
    for (const side of [-1, 1]) {
      cylinder(group, MAT.stoneDark, 2.2, 2.6, deckY + 6, x, (deckY - 6) / 2, side * 5.5);
    }
    box(group, MAT.stoneDark, 5, 1.6, 15, x, deckY - 1.6, 0);
  }

  // Towers + high-level glass walkway between them.
  for (const towerX of BRIDGE.towerXs) buildTower(group, towerX);
  const [t1, t2] = BRIDGE.towerXs;
  box(group, MAT.glass, t2 - t1, 3.6, 5.4, (t1 + t2) / 2, deckY + 30, 0);
  box(group, MAT.blueSteel, t2 - t1 + 2, 0.7, 6.4, (t1 + t2) / 2, deckY + 32.1, 0);
  box(group, MAT.blueSteel, t2 - t1 + 2, 0.7, 6.4, (t1 + t2) / 2, deckY + 27.9, 0);

  // Suspension cables + hangers on both sides.
  for (const side of [-1, 1]) {
    const points = [];
    for (let x = BRIDGE.flatStartX; x <= BRIDGE.flatEndX; x += 10) {
      points.push(new THREE.Vector3(x, cableYAt(x), side * 8.2));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.2, 6), MAT.blueSteel);
    group.add(cable);
    for (let x = BRIDGE.flatStartX + 20; x < BRIDGE.flatEndX; x += 20) {
      const topY = cableYAt(x);
      const height = topY - deckY;
      if (height > 2) {
        cylinder(group, MAT.white, 0.06, 0.06, height, x, deckY + height / 2, side * 8.2, 6);
      }
    }
  }

  // Streetlights along both walkways.
  for (let x = startX + 20; x < endX; x += 40) {
    for (const side of [-1, 1]) {
      const y = bridgeDeckYAt(x);
      cylinder(group, MAT.blueSteel, 0.09, 0.13, 5.2, x, y + 2.6, side * 7.5, 8);
      box(group, MAT.blueSteel, 0.12, 0.12, 1.6, x, y + 5.15, side * 6.8);
      const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), MAT.lamp);
      lampMesh.position.set(x, y + 5.0, side * 6.1);
      group.add(lampMesh);
    }
  }

  mergeStaticGroup(group);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

export function createTowerBridgeColliders(physics) {
  const colliders = [];
  const addCuboid = (hx, hy, hz, x, y, z, rotZ = 0) => {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(x, y, z)
      .setFriction(0.9)
      .setCollisionGroups(Groups.world);
    if (rotZ) {
      desc.setRotation({ x: 0, y: 0, z: Math.sin(rotZ / 2), w: Math.cos(rotZ / 2) });
    }
    colliders.push(physics.world.createCollider(desc));
  };
  const { startX, flatStartX, flatEndX, endX, deckY, deckHalfWidth } = BRIDGE;
  // One collider per profile section (approach ramp, flat span, landing
  // ramp) — no segment seams for wheels or character controllers to catch.
  const sections = [
    [startX, flatStartX],
    [flatStartX, flatEndX],
    [flatEndX, endX],
  ];
  for (const [x0, x1] of sections) {
    const y0 = bridgeDeckYAt(x0);
    const y1 = bridgeDeckYAt(x1);
    const midX = (x0 + x1) / 2;
    const midY = (y0 + y1) / 2;
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const halfLength = Math.hypot(x1 - x0, y1 - y0) / 2 + 0.1;
    addCuboid(halfLength, 0.5, deckHalfWidth, midX, midY - 0.5, 0, angle);
    for (const side of [-1, 1]) {
      addCuboid(halfLength, 0.65, 0.18, midX, midY + 0.65, side * 7.9, angle);
    }
  }
  // Tower legs + piers.
  for (const towerX of BRIDGE.towerXs) {
    for (const side of [-1, 1]) {
      addCuboid(5, 30, 2.2, towerX, BRIDGE.deckY + 20, side * 9.6);
    }
    addCuboid(8, 6, 13, towerX, -3, 0);
  }
  return colliders;
}
