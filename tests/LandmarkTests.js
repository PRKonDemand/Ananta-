import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { RigidBodyFactory } from '../src/physics/RigidBodyFactory.js';
import { createIslandCollider } from '../src/world/island/IslandColliders.js';
import { createRoadColliders } from '../src/world/roads/RoadColliders.js';
import { distanceToRoadNetwork } from '../src/world/roads/RoadSegments.js';
import {
  LANDMARK_BASE_Y, LANDMARK_PLACEMENTS, placementById,
} from '../src/world/landmarks/LandmarkPlacement.js';
import { LandmarkManager } from '../src/world/landmarks/LandmarkManager.js';
import { createShanghaiTower } from '../src/world/landmarks/shanghai/ShanghaiTower.js';
import { createShanghaiWorldFinancialCenter } from '../src/world/landmarks/shanghai/ShanghaiWorldFinancialCenter.js';
import { createJinMaoTower } from '../src/world/landmarks/shanghai/JinMaoTower.js';
import { createOrientalPearlTower } from '../src/world/landmarks/shanghai/OrientalPearlTower.js';
import { createTheBund } from '../src/world/landmarks/shanghai/TheBund.js';
import { createTokyoSkytree } from '../src/world/landmarks/tokyo/TokyoSkytree.js';
import { createTokyoTower } from '../src/world/landmarks/tokyo/TokyoTower.js';

const BUILDERS = {
  'shanghai-tower': createShanghaiTower,
  'shanghai-world-financial-center': createShanghaiWorldFinancialCenter,
  'jin-mao-tower': createJinMaoTower,
  'oriental-pearl-tower': createOrientalPearlTower,
  'the-bund': createTheBund,
  'tokyo-skytree': createTokyoSkytree,
  'tokyo-tower': createTokyoTower,
};
const phase1 = LANDMARK_PLACEMENTS.filter((p) => p.phase === 1);
const built = LANDMARK_PLACEMENTS.filter((p) => p.phase <= 2);
const towers = phase1.filter((p) => p.id !== 'the-bund');

test('all nine landmarks have reserved placements with real heights', () => {
  assert.equal(LANDMARK_PLACEMENTS.length, 9);
  const heights = Object.fromEntries(LANDMARK_PLACEMENTS.map((p) => [p.id, p.height]));
  assert.equal(heights['shanghai-tower'], 632);
  assert.equal(heights['tokyo-skytree'], 634);
  assert.equal(heights['tokyo-tower'], 333);
  assert.equal(heights['oriental-pearl-tower'], 468);
});

test('Phase 1 footprints clear every road and stay on the plateau', () => {
  for (const p of towers) {
    const clearance = distanceToRoadNetwork(p.x, p.z) - p.footprintRadius;
    assert.ok(clearance > 7.6, `${p.name} road clearance ${clearance.toFixed(1)} m`);
    assert.ok(Math.hypot(p.x, p.z) + p.footprintRadius < 270, `${p.name} on plateau`);
  }
  const bund = placementById('the-bund');
  for (const s of bund.segments) {
    for (let x = s.xMin; x <= s.xMax; x += 4) {
      for (let z = s.zMin; z <= s.zMax; z += 4) {
        assert.ok(distanceToRoadNetwork(x, z) > 7.6, `Bund road clearance at ${x},${z}`);
        assert.ok(Math.hypot(x, z) < 270, `Bund on plateau at ${x},${z}`);
      }
    }
  }
});

test('Phase 1 landmarks do not overlap each other', () => {
  for (let i = 0; i < towers.length; i++) {
    for (let j = i + 1; j < towers.length; j++) {
      const a = towers[i];
      const b = towers[j];
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.footprintRadius - b.footprintRadius;
      assert.ok(gap > 20, `${a.name} / ${b.name} gap ${gap.toFixed(1)} m`);
    }
  }
});

test('Phase 1-2 models reach real heights and sit on the ground', () => {
  for (const p of built) {
    const { group, colliders } = BUILDERS[p.id](p);
    group.updateMatrixWorld(true);
    let minY = Infinity;
    let maxY = -Infinity;
    let maxGroundRadius = 0;
    const v = new THREE.Vector3();
    group.traverse((object) => {
      if (!object.isMesh || object.isInstancedMesh) return;
      const position = object.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
        if (v.y < LANDMARK_BASE_Y + 12 && p.id !== 'the-bund') {
          maxGroundRadius = Math.max(maxGroundRadius, Math.hypot(v.x - p.x, v.z - p.z));
        }
      }
    });
    // Foundation slabs may embed up to 1.5 m into the plateau (retaining edge).
    assert.ok(minY >= LANDMARK_BASE_Y - 1.5, `${p.name} floats/sinks: minY ${minY.toFixed(2)}`);
    assert.ok(maxY - LANDMARK_BASE_Y >= p.height - 1, `${p.name} height ${(maxY - LANDMARK_BASE_Y).toFixed(1)} vs ${p.height}`);
    assert.ok(maxY - LANDMARK_BASE_Y <= p.height + 10, `${p.name} overshoot ${(maxY - LANDMARK_BASE_Y).toFixed(1)}`);
    if (p.id !== 'the-bund') {
      assert.ok(maxGroundRadius <= p.footprintRadius + 1,
        `${p.name} ground extent ${maxGroundRadius.toFixed(1)} > footprint ${p.footprintRadius}`);
    }
    assert.ok(colliders.length >= 10, `${p.name} collider count ${colliders.length}`);
    for (const c of colliders) {
      assert.ok([c.x, c.y, c.z].every(Number.isFinite), `${p.name} finite collider`);
    }
  }
});

let physics;
let factory;

before(async () => {
  physics = await PhysicsWorld.create();
  createIslandCollider(physics);
  createRoadColliders(physics);
  const scene = new THREE.Scene();
  new LandmarkManager(scene, physics).build([1, 2]);
  physics.stepFixed(2);
  factory = new RigidBodyFactory(physics);
});

test('a body dropped on The Bund promenade rests on it', () => {
  const { body } = factory.createSphere({ position: { x: 56, y: 14, z: 243 }, radius: 0.55 });
  physics.stepFixed(360);
  const p = body.translation();
  assert.ok(Math.abs(p.y - 4.55) < 0.05, `rest height ${p.y.toFixed(2)} (promenade top 4.0 + radius)`);
});

test('a body dropped beside Shanghai Tower rests on its plaza, not inside it', () => {
  const { body } = factory.createSphere({ position: { x: -38, y: 14, z: -38 }, radius: 0.55 });
  physics.stepFixed(360);
  const p = body.translation();
  assert.ok(p.y > 3.4 && p.y < 5.2, `rest height ${p.y.toFixed(2)}`);
  assert.ok(Math.hypot(p.x + 70, p.z + 70) > 30, 'stayed outside the tower skin');
});

test('the SWFC aperture is genuinely open: a body falls through it', () => {
  // Shoot horizontally through the opening (world y 458 is inside the
  // aperture band); it must pass through the tower, not bounce off it.
  const { body } = factory.createSphere({
    position: { x: 70, y: 458, z: -112 }, radius: 0.55, velocity: { x: 0, y: 0, z: 30 },
  });
  physics.stepFixed(150);
  const p = body.translation();
  assert.ok(p.z > -55, `passed through aperture to z=${p.z.toFixed(1)}`);
});

test('landmark colliders block horizontal movement at street level', () => {
  // Roll a sphere from Main Avenue toward Jin Mao Tower's podium.
  const { body } = factory.createSphere({
    position: { x: -70, y: 3.61, z: 18 }, radius: 0.55, velocity: { x: 0, y: 0, z: 14 },
  });
  physics.stepFixed(420);
  const p = body.translation();
  assert.ok(p.z < 46, `stopped before entering the building (z=${p.z.toFixed(1)})`);
  assert.ok(p.y > 3.2 && p.y < 4.6, `stayed on the ground (y=${p.y.toFixed(2)})`);
});

test('Tokyo platforms and legs clear every road edge', () => {
  // Platform discs: Skytree r34 at (390,-165), Tokyo Tower r41 at (390,165).
  for (const [cx, cz, r] of [[390, -165, 34], [390, 165, 41]]) {
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const d = distanceToRoadNetwork(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
      assert.ok(d > 6.1, `platform edge road distance ${d.toFixed(1)} at ${cx},${cz}`);
    }
  }
  // Skytree triangle vertices and Tokyo Tower leg feet in their relocated district.
  for (const deg of [-22, 98, 218]) {
    const a = (deg * Math.PI) / 180;
    const d = distanceToRoadNetwork(390 + Math.cos(a) * 39.25, -165 + Math.sin(a) * 39.25);
    assert.ok(d > 12, `Skytree vertex road distance ${d.toFixed(1)}`);
  }
  for (const [x, z] of [[350, 165], [430, 165], [390, 125], [390, 205]]) {
    assert.ok(distanceToRoadNetwork(x, z) > 12, `Tokyo leg road distance at ${x},${z}`);
  }
});

test('a body dropped on the Skytree platform rests on it', () => {
  const { body } = factory.createSphere({ position: { x: 415, y: 14, z: -185 }, radius: 0.55 });
  physics.stepFixed(360);
  const p = body.translation();
  assert.ok(Math.abs(p.y - 5.05) < 0.35, `rest height ${p.y.toFixed(2)} (platform top ~4.5 + radius)`);
});

test('Tokyo Tower FootTown blocks a rolling body', () => {
  const { body } = factory.createSphere({
    position: { x: 390, y: 4.75, z: 107 }, radius: 0.55, velocity: { x: 0, y: 0, z: 16 },
  });
  physics.stepFixed(420);
  const p = body.translation();
  assert.ok(p.z < 143, `stopped before entering FootTown (z=${p.z.toFixed(1)})`);
});
