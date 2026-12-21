import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR, aeroDrag, clampTyreForce, drivetrainForce, engineTorque,
  maxSteerAtSpeed, suspensionForce, wheelLoads,
} from '../src/vehicles/CarPhysics.js';

test('engine torque peaks mid-range and gears shift up with speed', () => {
  assert.ok(engineTorque(4000) > engineTorque(1000));
  assert.ok(engineTorque(4000) > engineTorque(6800));
  const slow = drivetrainForce(5, 1, 0);
  const fast = drivetrainForce(35, 1, slow.gear);
  assert.ok(fast.gear > slow.gear, `gear ${slow.gear} -> ${fast.gear}`);
  assert.ok(slow.force > 0 && fast.force > 0);
});

test('aero drag grows with speed squared and opposes motion', () => {
  assert.ok(aeroDrag(20) > aeroDrag(10) * 3.9);
  assert.ok(aeroDrag(-10) < 0);
});

test('suspension force rises with compression, never pulls down', () => {
  assert.ok(suspensionForce(0.2, 0) > suspensionForce(0.1, 0));
  assert.equal(suspensionForce(0, -5), 0);
  // Static load per wheel should roughly hold the car at rest compression.
  const restCompression = (CAR.mass * 9.81 / 4) / CAR.suspensionStiffness;
  assert.ok(restCompression > 0.05 && restCompression < CAR.suspensionRestLength);
});

test('weight transfer loads rear under acceleration, outside in corners', () => {
  const still = wheelLoads(0, 0);
  const accelerating = wheelLoads(4, 0);
  assert.ok(accelerating.rearLeft > still.rearLeft);
  assert.ok(accelerating.frontLeft < still.frontLeft);
  const cornering = wheelLoads(0, 5);
  assert.ok(cornering.frontRight > cornering.frontLeft);
  const braking = wheelLoads(-6, 0);
  assert.ok(braking.frontLeft > still.frontLeft);
});

test('friction circle clamps combined tyre force to mu*load', () => {
  const clamped = clampTyreForce(10000, 10000, 3000);
  assert.ok(Math.hypot(clamped.longitudinal, clamped.lateral) <= CAR.tyreMu * 3000 + 1e-6);
});

test('steering angle shrinks with speed', () => {
  assert.ok(maxSteerAtSpeed(0) > maxSteerAtSpeed(30));
});

test('visual tyres sit proud of the body shell (not buried inside it)', async () => {
  const { WHEEL_VISUAL } = await import('../src/vehicles/DynamicCar.js');
  const outerFace = WHEEL_VISUAL.x + WHEEL_VISUAL.tyreWidth / 2;
  const innerFace = WHEEL_VISUAL.x - WHEEL_VISUAL.tyreWidth / 2;
  // Whole outer half of the tyre must clear the body side.
  assert.ok(outerFace > WHEEL_VISUAL.bodyHalfWidth + 0.2,
    `outer tyre face ${outerFace} vs body half-width ${WHEEL_VISUAL.bodyHalfWidth}`);
  assert.ok(innerFace < WHEEL_VISUAL.bodyHalfWidth,
    'tyre should still overlap the wheel well, not float beside the car');
});

test('car visual stays merged: few meshes, four spinning wheels', async () => {
  const { createCarVisual } = await import('../src/vehicles/DynamicCar.js');
  for (const style of ['sports', 'supercar', 'sedan', 'suv']) {
    const { root, wheels } = createCarVisual(style);
    let meshes = 0;
    root.traverse((o) => { if (o.isMesh) meshes++; });
    assert.ok(meshes <= 16, `${style} car has ${meshes} meshes (was 87 before merging)`);
    assert.equal(wheels.length, 4);
    for (const wheel of wheels) assert.ok(wheel.userData.spin, 'wheel spin group exists');
  }
});

test('tyre bottoms sit exactly at ground level: parked, driven, road and marble', async () => {
  // Regression: parked DynamicCars got no suspension update (Engine only
  // updated the driven car), so they sank until the chassis rested on
  // the ground — tyre bottoms 27 cm below the surface — then popped up
  // when the player got in. Traffic cars looked right; his car did not.
  const THREE = await import('three');
  const { PhysicsWorld, RAPIER } = await import('../src/physics/PhysicsWorld.js');
  const { DynamicCar } = await import('../src/vehicles/DynamicCar.js');
  const { Groups } = await import('../src/physics/CollisionManager.js');
  const idle = { moveX: 0, moveY: 0, accelerator: false, brake: false };
  const gas = { moveX: 0, moveY: 1, accelerator: true, brake: false };
  const brake = { moveX: 0, moveY: -1, accelerator: false, brake: true };

  for (const groundTop of [3.06, 3.00]) { // road, marble
    const physics = await PhysicsWorld.create();
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 0.12, 400)
      .setTranslation(0, groundTop - 0.12, 0)
      .setFriction(0.95).setRestitution(0)
      .setCollisionGroups(Groups.world));
    const car = new DynamicCar(new THREE.Scene(), physics, 9.5, -123, 0, 'sports', groundTop);
    const bottoms = () => {
      car.syncVisual();
      car.visual.updateMatrixWorld(true);
      return car.wheelVisuals.map((w) => {
        const p = new THREE.Vector3();
        w.getWorldPosition(p);
        return p.y - CAR.wheelRadius;
      });
    };
    const assertLevel = (label) => {
      for (const bottom of bottoms()) {
        assert.ok(Math.abs(bottom - groundTop) < 0.01,
          `${label} on ${groundTop}: tyre bottom ${bottom.toFixed(3)}`);
      }
    };
    assertLevel('spawn');
    // Parked: Engine feeds idle input every step (guarded below).
    for (let i = 0; i < 180; i++) { car.update(idle, 1 / 60, 1); physics.stepFixed(1); }
    assertLevel('parked 3s');
    for (let i = 0; i < 300; i++) { car.update(gas, 1 / 60, 1); physics.stepFixed(1); }
    assertLevel('accelerating/cruising');
    for (let i = 0; i < 240; i++) { car.update(brake, 1 / 60, 1); physics.stepFixed(1); }
    for (let i = 0; i < 180; i++) { car.update(idle, 1 / 60, 1); physics.stepFixed(1); }
    assertLevel('after braking to rest');
    physics.dispose();
  }
});

test('every spawn ground height matches its surface (Green Island car not buried)', async () => {
  const { spawnGroundY } = await import('../src/vehicles/VehicleManager.js');
  assert.equal(spawnGroundY(380, 4), 3.06); // on asphalt
  assert.equal(spawnGroundY(360, -140), 3.00); // marble plateau
  assert.ok(spawnGroundY(1010, -8) > 6,
    `Green Island landing ground ${spawnGroundY(1010, -8)}`);
});

test('Engine updates parked cars on their suspension (idle input)', async () => {
  const { readFileSync } = await import('node:fs');
  const engine = readFileSync(new URL('../src/core/Engine.js', import.meta.url), 'utf8');
  assert.ok(engine.includes("vehicle.kind === 'car' && vehicle !== this.currentVehicle"),
    'parked cars must receive the idle suspension update every physics step');
  assert.ok(engine.includes('vehicle.update(IDLE_INPUT, STEP, 1)'));
});
