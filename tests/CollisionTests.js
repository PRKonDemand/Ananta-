import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/config/WorldConfig.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { GroundDetection } from '../src/physics/GroundDetection.js';
import { createIslandCollider } from '../src/world/island/IslandColliders.js';
import { createRoadColliders } from '../src/world/roads/RoadColliders.js';
import { heightAt } from '../src/world/island/TerrainHeight.js';
import { getRoadSegments } from '../src/world/roads/RoadSegments.js';
import { getIntersections } from '../src/world/roads/Intersections.js';

let physics;
let ground;

before(async () => {
  physics = await PhysicsWorld.create();
  createIslandCollider(physics);
  createRoadColliders(physics);
  physics.stepFixed(2);
  ground = new GroundDetection(physics);
});

test('terrain collider matches the terrain height function', () => {
  // Offset points (not on the 4 m grid lines) across plateau, beach and hills.
  const points = [
    [61.3, 87.7],
    [-203.1, 44.9],
    [301.7, 58.3], // beach slope
    [-231.3, -211.7], // near hill summit
    [241.9, 201.3], // near second hill
    [-320.3, -120.7], // coastal slope
    [120.7, -301.3],
  ];
  for (const [x, z] of points) {
    const probe = ground.probe(x, z);
    assert.ok(probe, `ground at ${x},${z}`);
    // Heightfield interpolates linearly between 4 m samples; the analytic
    // function can differ by a few centimetres on curved slopes.
    assert.ok(
      Math.abs(probe.height - heightAt(x, z)) < 0.12,
      `at ${x},${z}: collider ${probe.height} vs function ${heightAt(x, z)}`,
    );
  }
});

test('every road segment centre has asphalt collider at surface height', () => {
  for (const segment of getRoadSegments()) {
    const probe = ground.probe(segment.mid.x, segment.mid.z);
    assert.ok(probe, `road ground ${segment.roadId}`);
    assert.ok(
      Math.abs(probe.height - WORLD.roads.surfaceY) < 0.02,
      `${segment.roadId} at ${segment.mid.x},${segment.mid.z}: ${probe.height}`,
    );
  }
});

test('every intersection centre is solid road (no holes at junctions)', () => {
  for (const junction of getIntersections()) {
    const probe = ground.probe(junction.x, junction.z);
    assert.ok(probe, `junction ${junction.roadIds.join('+')}`);
    assert.ok(Math.abs(probe.height - WORLD.roads.surfaceY) < 0.02, `${junction.roadIds.join('+')}: ${probe.height}`);
  }
});

test('road edges and shoulders: asphalt, then shoulder, then grass', () => {
  // Main Avenue runs along z=0 with half-width 6 m, shoulder to 7.6 m.
  assert.ok(Math.abs(ground.probe(100.3, 5.7).height - WORLD.roads.surfaceY) < 0.02);
  assert.ok(Math.abs(ground.probe(100.3, 6.9).height - WORLD.roads.shoulderY) < 0.02);
  assert.ok(Math.abs(ground.probe(100.3, 9.3).height - WORLD.island.plateauHeight) < 0.02);
});

test('road ends are capped and ground continues past them (no void)', () => {
  const end = ground.probe(459.3, 0.7);
  assert.ok(Math.abs(end.height - WORLD.roads.surfaceY) < 0.02);
  const past = ground.probe(468.3, 0.7);
  assert.ok(Math.abs(past.height - WORLD.island.plateauHeight) < 0.02);
});

test('seabed collider exists under water (nothing falls through the world)', () => {
  const probe = ground.probe(800.3, 200.7);
  assert.ok(probe);
  assert.ok(probe.height < WORLD.water.level, `seabed ${probe.height}`);
});
