import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/config/WorldConfig.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { RigidBodyFactory } from '../src/physics/RigidBodyFactory.js';
import { GroundDetection } from '../src/physics/GroundDetection.js';
import { createIslandCollider } from '../src/world/island/IslandColliders.js';
import { createRoadColliders } from '../src/world/roads/RoadColliders.js';
import { heightAt } from '../src/world/island/TerrainHeight.js';

let physics;
let factory;

before(async () => {
  physics = await PhysicsWorld.create();
  createIslandCollider(physics);
  createRoadColliders(physics);
  physics.stepFixed(2);
  factory = new RigidBodyFactory(physics);
});

function settle(seconds = 6) {
  physics.stepFixed(Math.round(seconds * 60));
}

test('sphere dropped on the central junction rests on the asphalt', () => {
  const radius = 0.55;
  const { body } = factory.createSphere({ position: { x: 0, y: 16, z: 0 }, radius });
  settle();
  const p = body.translation();
  assert.ok(Math.abs(p.y - (WORLD.roads.surfaceY + radius)) < 0.06, `rest y ${p.y}`);
  assert.ok(Math.hypot(p.x, p.z) < 3, 'stays near the drop point');
});

test('crate dropped on grass rests on the plateau', () => {
  const { body } = factory.createBox({
    position: { x: 70, y: 14, z: 70 },
    halfExtents: { x: 0.55, y: 0.55, z: 0.55 },
  });
  settle();
  const p = body.translation();
  assert.ok(Math.abs(p.y - (WORLD.island.plateauHeight + 0.55)) < 0.06, `rest y ${p.y}`);
});

test('fast sphere from 80 m does not tunnel through the road (CCD)', () => {
  const radius = 0.4;
  const { body } = factory.createSphere({
    position: { x: 140, y: 80, z: 0 }, // over East Road / Main Avenue junction
    radius,
    velocity: { x: 0, y: -35, z: 0 },
  });
  let minY = Infinity;
  for (let i = 0; i < 60 * 8; i++) {
    physics.stepFixed(1);
    minY = Math.min(minY, body.translation().y);
  }
  assert.ok(minY > WORLD.roads.surfaceY, `never below asphalt, min y ${minY}`);
  assert.ok(Math.abs(body.translation().y - (WORLD.roads.surfaceY + radius)) < 0.08);
});

test('sphere on a hill slope rolls downhill and stays on the terrain', () => {
  const { body } = factory.createSphere({ position: { x: -225, y: 30, z: -205 }, radius: 0.55 });
  settle(10);
  const p = body.translation();
  const terrain = heightAt(p.x, p.z);
  assert.ok(p.y > terrain, `above terrain: body ${p.y}, terrain ${terrain}`);
  assert.ok(p.y < terrain + 1.2, `resting on terrain, not floating: body ${p.y}, terrain ${terrain}`);
});

test('simulation stays stable and finite over 30 simulated seconds', () => {
  for (let i = 0; i < 12; i++) {
    factory.createSphere({
      position: { x: -60 + i * 11, y: 18 + (i % 4) * 3, z: 30 - (i % 3) * 17 },
      radius: 0.5,
    });
  }
  settle(30);
  let checked = 0;
  physics.world.bodies.forEach((body) => {
    const p = body.translation();
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), 'finite position');
    assert.ok(p.y > -2, `body did not fall through the world (y=${p.y})`);
    checked++;
  });
  assert.ok(checked >= 12);
});

test('fixed-timestep accumulator: same simulated time, same result', async () => {
  const run = async (frameDelta, frames) => {
    const local = await PhysicsWorld.create();
    createIslandCollider(local);
    const localFactory = new RigidBodyFactory(local);
    const { body } = localFactory.createSphere({ position: { x: 30, y: 25, z: 30 }, radius: 0.5 });
    for (let i = 0; i < frames; i++) local.step(frameDelta);
    const p = body.translation();
    local.dispose();
    return p;
  };
  // 2 seconds at 30 fps vs 2 seconds at 120 fps must land identically,
  // because both run exactly 120 fixed 60 Hz steps.
  const at30 = await run(1 / 30, 60);
  const at120 = await run(1 / 120, 240);
  assert.ok(Math.abs(at30.y - at120.y) < 1e-4, `30fps y=${at30.y} vs 120fps y=${at120.y}`);
});

test('ground probe ignores dynamic bodies and reports the road below', () => {
  factory.createSphere({ position: { x: -70, y: 20, z: 0 }, radius: 1 });
  const probe = new GroundDetection(physics).probe(-70, 0);
  assert.ok(Math.abs(probe.height - WORLD.roads.surfaceY) < 0.02, `probe ${probe.height}`);
});

test('grass surface is looser than road but keeps AWD assist', async () => {
  const { SURFACES } = await import('../src/vehicles/CarPhysics.js');
  const { surfaceAt } = await import('../src/vehicles/DynamicCar.js');
  assert.equal(surfaceAt(0, 3.06, -128), SURFACES.road); // main street
  assert.equal(surfaceAt(-180, 3.0, 180), SURFACES.road); // marble plateau
  assert.equal(surfaceAt(0, -14, 900), SURFACES.underwater); // seabed
  assert.equal(surfaceAt(700, 9.0, 0), SURFACES.road); // bridge deck
  assert.ok(SURFACES.grass.mu < SURFACES.road.mu);
  assert.ok(SURFACES.grass.frontDriveShare > 0, 'front wheels pull off-road');
  assert.ok(SURFACES.grass.rollingScale > 1);
});

test('car drives perfectly straight with zero steering (no veer)', async () => {
  const THREE = await import('three');
  const { PhysicsWorld, RAPIER } = await import('../src/physics/PhysicsWorld.js');
  const { DynamicCar } = await import('../src/vehicles/DynamicCar.js');
  const { Groups } = await import('../src/physics/CollisionManager.js');
  const physics = await PhysicsWorld.create();
  const scene = new THREE.Scene();
  physics.world.createCollider(RAPIER.ColliderDesc.cuboid(500, 0.5, 500)
    .setTranslation(0, 2.56, 0).setCollisionGroups(Groups.world));
  const car = new DynamicCar(scene, physics, 0, 0, Math.PI, 'sports');
  for (let i = 0; i < 60 * 6; i++) {
    car.update({ accelerator: true, moveX: 0 }, 1 / 60, 1);
    physics.world.step();
  }
  const p = car.position;
  assert.ok(p.z > 70, `car travelled ${p.z.toFixed(0)} m`);
  assert.ok(Math.abs(p.x) < 0.05, `lateral drift ${p.x.toFixed(3)} m must be ~0`);
});
