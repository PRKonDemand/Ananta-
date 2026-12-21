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

test('steering lock follows the requested km/h calibration curve', () => {
  const radians = (degrees) => degrees * Math.PI / 180;
  const speedMs = (kmh) => kmh / 3.6;
  const targets = [[0, 42], [30, 24], [60, 17], [100, 12], [140, 9]];
  for (const [kmh, degrees] of targets) {
    assert.ok(Math.abs(maxSteerAtSpeed(speedMs(kmh)) - radians(degrees)) < 1e-10,
      `steering at ${kmh} km/h should be ${degrees} degrees`);
  }
  assert.ok(maxSteerAtSpeed(speedMs(160)) <= radians(9));
  assert.ok(maxSteerAtSpeed(0) > maxSteerAtSpeed(speedMs(30)));
});

test('road surface provides stronger lateral grip than the old baseline', async () => {
  const { SURFACES } = await import('../src/vehicles/CarPhysics.js');
  assert.ok(SURFACES.road.mu > 1.65);
  assert.ok(SURFACES.road.lateralScale > 1);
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
