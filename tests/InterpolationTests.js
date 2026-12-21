import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolateTransform, lerp, lerpAngle } from '../src/core/Interpolation.js';

test('interpolation blends physics states by alpha', () => {
  assert.equal(lerp(0, 10, 0.25), 2.5);
  const mid = interpolateTransform(
    { x: 0, y: 0, z: 0, yaw: 0 }, { x: 2, y: 1, z: -4, yaw: 0.6 }, 0.5);
  assert.deepEqual(mid, { x: 1, y: 0.5, z: -2, yaw: 0.3 });
});

test('angle interpolation takes the shortest wrap-around path', () => {
  const a = Math.PI - 0.1;
  const b = -Math.PI + 0.1;
  const mid = lerpAngle(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-9, `mid ${mid}`);
});

test('world focus follows vehicle/elevator, not the stationary player body', async () => {
  const { resolveWorldFocus } = await import('../src/core/Engine.js');
  const playerPosition = { x: 0, y: 4, z: 0 }; // where the player got in
  const vehicle = { position: { x: 800, y: 4, z: -600 } }; // driven far away
  const elevatorPosition = { x: -36, y: 636.5, z: -36 };

  // Walking: focus is the player.
  assert.equal(resolveWorldFocus({
    inElevator: false, elevatorPosition, currentVehicle: null, playerPosition,
  }), playerPosition);
  // Driving far from spawn: focus is the vehicle, so nearby building
  // colliders stay enabled and shadows follow the car.
  assert.equal(resolveWorldFocus({
    inElevator: false, elevatorPosition, currentVehicle: vehicle, playerPosition,
  }), vehicle.position);
  // Riding the lift: focus is the cabin.
  assert.equal(resolveWorldFocus({
    inElevator: true, elevatorPosition, currentVehicle: null, playerPosition,
  }), elevatorPosition);
  // Elevator wins even if a stale vehicle reference existed.
  assert.equal(resolveWorldFocus({
    inElevator: true, elevatorPosition, currentVehicle: vehicle, playerPosition,
  }), elevatorPosition);
});

test('vehicle exit uses raycast ground height (road, bridge, Green Island)', async () => {
  const { findVehicleExitPosition } = await import('../src/core/Engine.js');
  const flat = (height) => () => ({ height, slopeDegrees: 0 });

  // Normal road: deck at 3.06, exit beside the car at ground + 0.92.
  let exit = findVehicleExitPosition(
    { position: { x: 0, y: 3.8, z: 0 }, yaw: 0 }, flat(3.06));
  assert.ok(Math.abs(exit.y - 3.98) < 1e-9, `road exit y=${exit.y}`);
  assert.ok(Math.abs(Math.abs(exit.x) - 1.9) < 1e-9, 'exit is beside the vehicle');

  // Tower Bridge deck at ~9 m: old fixed surfaceY+0.9 (=3.96) dropped the
  // player under the deck; raycast exit lands on the deck.
  exit = findVehicleExitPosition(
    { position: { x: 700, y: 9.7, z: 0 }, yaw: Math.PI / 2 }, flat(9.0));
  assert.ok(Math.abs(exit.y - 9.92) < 1e-9, `bridge exit y=${exit.y}`);

  // Green Island ground at ~6.2 m.
  exit = findVehicleExitPosition(
    { position: { x: 1180, y: 6.9, z: 40 }, yaw: 0 }, flat(6.2));
  assert.ok(Math.abs(exit.y - 7.12) < 1e-9, `island exit y=${exit.y}`);

  // Blocked/steep right side falls through to the left side.
  let calls = 0;
  exit = findVehicleExitPosition(
    { position: { x: 0, y: 3.8, z: 0 }, yaw: 0 },
    () => (++calls === 1 ? { height: 3.06, slopeDegrees: 80 } : { height: 3.06, slopeDegrees: 0 }));
  assert.ok(exit.x < 0, `steep side skipped, exit x=${exit.x}`);

  // Ground far below (vehicle over water/edge) is rejected; fallback is
  // beside the vehicle at vehicle height, never inside it.
  exit = findVehicleExitPosition(
    { position: { x: 0, y: 9.7, z: 0 }, yaw: 0 }, flat(-16));
  assert.ok(Math.abs(exit.y - 10.62) < 1e-9, `fallback exit y=${exit.y}`);
});

test('respawn guard only beyond the full map, never in normal play', async () => {
  const { needsRespawn } = await import('../src/core/Engine.js');
  assert.equal(needsRespawn({ x: 0, y: 3.96, z: -128 }), false); // spawn
  assert.equal(needsRespawn({ x: 700, y: 9.7, z: 0 }), false); // bridge deck
  assert.equal(needsRespawn({ x: 1180, y: 6.9, z: 40 }), false); // Green Island
  assert.equal(needsRespawn({ x: -36, y: 636.5, z: -36 }), false); // lift top
  assert.equal(needsRespawn({ x: 0, y: 0.4, z: 900 }), false); // beach/shallows
  assert.equal(needsRespawn({ x: 0, y: -5, z: 900 }), false); // underwater driving
  assert.equal(needsRespawn({ x: 0, y: -15, z: 900 }), false); // seabed driving
  assert.equal(needsRespawn({ x: 0, y: 9.7, z: 900 }), false); // Fairyland bridge
  assert.equal(needsRespawn({ x: 0, y: 7, z: 1550 }), false); // Fairyland
  assert.equal(needsRespawn({ x: 0, y: -40, z: 0 }), true); // fell out of world
  assert.equal(needsRespawn({ x: 2600, y: 4, z: 0 }), true); // beyond edge
  assert.equal(needsRespawn({ x: 0, y: 4, z: -2600 }), true);
});

test('adaptive resolution responds at 38 FPS, holds at target, recovers slowly', async () => {
  const { AdaptiveResolution } = await import('../src/core/AdaptiveResolution.js');
  const budget45 = 1000 / 45; // paced target on the 90 Hz phone
  const run = (controller, frameMs, seconds, startAt) => {
    const changes = [];
    let now = startAt;
    const frames = Math.round(seconds * 1000 / frameMs);
    for (let i = 0; i < frames; i++) {
      now += frameMs;
      const next = controller.sample(frameMs, now, budget45);
      if (next !== null) changes.push({ at: now, ratio: next });
    }
    return { changes, now };
  };

  // Sustained ~38 FPS (26.3 ms) at ratio 1.5: must step down (old logic
  // never engaged above 24 FPS), but at most once per 2.5 s cooldown.
  const low = new AdaptiveResolution({ minRatio: 0.9, maxRatio: 1.5, initialRatio: 1.5 });
  const lowRun = run(low, 26.3, 12, 0);
  assert.ok(lowRun.changes.length >= 2, `expected step-downs, got ${JSON.stringify(lowRun.changes)}`);
  assert.ok(low.ratio < 1.5 && low.ratio >= 0.9, `ratio bounded: ${low.ratio}`);
  for (let i = 1; i < lowRun.changes.length; i++) {
    assert.ok(lowRun.changes[i].at - lowRun.changes[i - 1].at >= 2500,
      'cooldown respected between changes');
  }

  // At the 45 FPS budget exactly: no changes, clarity preserved.
  const steady = new AdaptiveResolution({ minRatio: 0.9, maxRatio: 1.5, initialRatio: 1.5 });
  assert.equal(run(steady, budget45, 10, 0).changes.length, 0);
  assert.equal(steady.ratio, 1.5);

  // Recovery: after stepping down, fast frames (90 FPS) step back up only
  // after sustained headroom, and never above the cap.
  const recovering = new AdaptiveResolution({ minRatio: 0.9, maxRatio: 1.5, initialRatio: 1.05 });
  const upRun = run(recovering, 11.1, 12, 0);
  assert.ok(upRun.changes.length >= 1, 'steps back up under sustained headroom');
  assert.ok(recovering.ratio <= 1.5, 'never above cap');

  // Oscillation guard: alternating slow/fast bursts must not flip-flop.
  const oscillating = new AdaptiveResolution({ minRatio: 0.9, maxRatio: 1.5, initialRatio: 1.2 });
  let now = 0; let totalChanges = 0;
  for (let burst = 0; burst < 6; burst++) {
    const frameMs = burst % 2 === 0 ? 26.3 : 14;
    const result = run(oscillating, frameMs, 1.2, now);
    totalChanges += result.changes.length;
    now = result.now;
  }
  assert.ok(totalChanges <= 2, `no flip-flopping, changes=${totalChanges}`);

  // Floor: endless load stops at minRatio.
  const floored = new AdaptiveResolution({ minRatio: 0.9, maxRatio: 1.5, initialRatio: 0.95 });
  run(floored, 40, 20, 0);
  assert.equal(floored.ratio, 0.9);
});

test('camera distance clamps before obstacles and restores when clear', async () => {
  const { clampCameraDistance, lookYawDelta, lookPitchDelta } =
    await import('../src/controls/PlayerCamera.js');
  // No obstacle: full desired distance (walking 7.2, driving 9.2, zoomed).
  assert.equal(clampCameraDistance(7.2, null), 7.2);
  assert.equal(clampCameraDistance(9.2, undefined), 9.2);
  // Wall 3 m behind the player: camera stops 0.35 m before it.
  assert.ok(Math.abs(clampCameraDistance(7.2, 3) - 2.65) < 1e-9);
  // Obstacle very close: never closer than the 0.7 m minimum.
  assert.equal(clampCameraDistance(7.2, 0.4), 0.7);
  // Obstacle beyond desired distance does not push the camera out.
  assert.equal(clampCameraDistance(7.2, 20), 7.2);
  // Swipe signs unchanged by the collision work (all four directions).
  assert.ok(lookYawDelta(10) < 0 && lookYawDelta(-10) > 0); // swipe right = view right
  assert.ok(lookPitchDelta(-10) < 0 && lookPitchDelta(10) > 0); // swipe up = view up
});

test('camera floor keeps camera above ground at every angle', async () => {
  const { cameraFloorY } = await import('../src/controls/PlayerCamera.js');
  const { heightAt } = await import('../src/world/island/TerrainHeight.js');
  for (const [x, z, targetY] of [
    [0, -128, 4.8], [-180, 180, 4.7], [560, 0, 3.5], [700, 0, 10.8],
    [900, 0, 7.8], [-520, -145, 8], [0, 0, 4.8],
  ]) {
    const floor = cameraFloorY(x, z, targetY);
    assert.ok(floor >= heightAt(x, z) + 0.5, `floor ${floor} above terrain`);
    assert.ok(floor >= targetY - 1.6 + 0.5);
  }
});
