import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/config/WorldConfig.js';
import { heightAt, coastRadiusAt, sampleHeightGrid } from '../src/world/island/TerrainHeight.js';
import { ROADS, getRoadSegments, isOnRoad, distanceToRoadNetwork } from '../src/world/roads/RoadSegments.js';
import { getIntersections } from '../src/world/roads/Intersections.js';
import { getBuildingLots } from '../src/world/buildings/Buildings.js';
import { createSky, SKY_DOME_RADIUS } from '../src/world/environment/Sky.js';
import { createScene } from '../src/core/Scene.js';

test('expanded plateau is flat across the city footprint', () => {
  assert.equal(WORLD.island.size, 2000);
  assert.equal(WORLD.island.plateauRadius, 520);
  for (const [x, z] of [[0, 0], [400, 40], [-420, -90], [90, 430], [-460, 0], [0, 460]]) {
    assert.equal(heightAt(x, z), WORLD.island.plateauHeight, `height at ${x},${z}`);
  }
});

test('every road centreline point sits on the flat plateau', () => {
  for (const segment of getRoadSegments()) {
    assert.equal(heightAt(segment.mid.x, segment.mid.z), WORLD.island.plateauHeight, segment.roadId);
  }
});

test('island is surrounded by water: seabed below sea level in every direction', () => {
  for (let i = 0; i < 72; i++) {
    const theta = (i / 72) * Math.PI * 2;
    const coast = coastRadiusAt(theta);
    assert.ok(coast > WORLD.island.plateauRadius + 40, `coast too close at ${theta}`);
    assert.ok(heightAt(Math.cos(theta) * (coast - 25), Math.sin(theta) * (coast - 25)) > 0);
    assert.ok(heightAt(Math.cos(theta) * (coast + 130), Math.sin(theta) * (coast + 130)) < -3);
    assert.ok(heightAt(Math.cos(theta) * 850, Math.sin(theta) * 850) < 0);
  }
});

test('coastline is continuous (no gaps or spikes)', () => {
  let previous = coastRadiusAt(0);
  for (let i = 1; i <= 720; i++) {
    const radius = coastRadiusAt((i / 720) * Math.PI * 2);
    assert.ok(Math.abs(radius - previous) < 3, `coast jump at step ${i}`);
    previous = radius;
  }
});

test('height grid matches the height function at sample points', () => {
  const { size, segments } = WORLD.island;
  const heights = sampleHeightGrid();
  assert.equal(heights.length, (segments + 1) * (segments + 1));
  for (const [ix, iz] of [[0, 0], [120, 120], [200, 40], [37, 211], [240, 240]]) {
    const x = -size / 2 + (ix / segments) * size;
    const z = -size / 2 + (iz / segments) * size;
    assert.ok(Math.abs(heights[ix * (segments + 1) + iz] - heightAt(x, z)) < 1e-5);
  }
});

test('expanded road network stays connected with 21 intersections', () => {
  assert.equal(ROADS.length, 7);
  const segments = getRoadSegments();
  assert.ok(segments.length > 400, `expected expanded segment network, got ${segments.length}`);
  for (const segment of segments) {
    assert.ok(segment.length > 0 && segment.length <= 12, `segment length ${segment.length}`);
    assert.ok(isOnRoad(segment.mid.x, segment.mid.z), `midpoint on road ${segment.roadId}`);
  }
  for (const road of ROADS) {
    const own = segments.filter((s) => s.roadId === road.id);
    for (let i = 0; i < own.length - 1; i++) {
      assert.equal(own[i].b.x, own[i + 1].a.x);
      assert.equal(own[i].b.z, own[i + 1].a.z);
    }
    if (road.closed) {
      assert.equal(own[own.length - 1].b.x, own[0].a.x);
      assert.equal(own[own.length - 1].b.z, own[0].a.z);
    }
  }
  const intersections = getIntersections();
  assert.equal(intersections.length, 21);
  for (const junction of intersections) {
    assert.ok(isOnRoad(junction.x, junction.z), `junction ${junction.roadIds.join('+')}`);
    assert.equal(distanceToRoadNetwork(junction.x, junction.z) < 0.01, true);
  }
});

test('coastal hills are outside the urban plateau and roads', () => {
  assert.ok(heightAt(-545, -145) > 9);
  assert.ok(heightAt(545, 150) > 7);
  for (const segment of getRoadSegments()) {
    assert.ok(distanceToRoadNetwork(segment.mid.x, segment.mid.z) < 0.1);
  }
});

test('procedural building lots are distributed and kept clear of roads', () => {
  const lots = getBuildingLots();
  assert.ok(lots.length >= 35, `expected city blocks, got ${lots.length}`);
  for (const lot of lots) {
    assert.ok(Math.hypot(lot.x, lot.z) < WORLD.island.plateauRadius - 28);
    assert.ok(distanceToRoadNetwork(lot.x, lot.z) >= 34);
    assert.equal(heightAt(lot.x, lot.z), WORLD.island.plateauHeight);
  }
});

test('camera near plane avoids slicing nearby geometry, far covers sky', () => {
  const { near, far } = WORLD.camera;
  // Near 0.5 m: walls/terrain next to the camera are not clipped away.
  // Road-layer z-fighting is handled by polygon offsets / logarithmic
  // depth, not by a distant near plane.
  assert.ok(near >= 0.5 && near <= 1, `near=${near}`);
  // Regression (white-fog bug): the dome follows the world focus, so
  // its radius plus the camera boom must stay inside the far plane.
  // A 9800 m dome with far trimmed to 6500 m was clipped entirely and
  // only the flat pale background showed.
  assert.ok(SKY_DOME_RADIUS + 100 < far,
    `sky dome radius ${SKY_DOME_RADIUS} must stay inside far=${far}`);
  const dome = createSky().getObjectByName('SkyGradient');
  assert.equal(dome.geometry.parameters.radius, SKY_DOME_RADIUS);
});

test('no white fog over the playable world', () => {
  const scene = createScene();
  // Fog only at the extreme horizon: every playable view (city to
  // Fairyland ~1550 m, to Green Island ~900 m) must be fully clear.
  assert.ok(scene.fog.near >= 3000, `fog near=${scene.fog.near}`);
  assert.ok(scene.fog.far <= WORLD.camera.far, `fog far=${scene.fog.far}`);
  // Fog/background/horizon colour is a clear blue, not near-white.
  const hsl = {};
  scene.fog.color.getHSL(hsl);
  assert.ok(hsl.l < 0.82, `fog colour lightness=${hsl.l.toFixed(2)}`);
  assert.ok(scene.background.equals(scene.fog.color));
  const dome = createSky().getObjectByName('SkyGradient');
  assert.ok(dome.material.uniforms.horizonColor.value.equals(scene.fog.color));
});

test('night falls 10 minutes after game start', async () => {
  const { DAY_CYCLE_SECONDS, START_TIME, SUNSET_TIME } =
    await import('../src/world/environment/DayNight.js');
  const secondsToSunset = (SUNSET_TIME - START_TIME) * DAY_CYCLE_SECONDS;
  assert.ok(Math.abs(secondsToSunset - 600) < 5,
    `sunset at ${secondsToSunset.toFixed(0)}s, expected ~600s`);
});

test('roller coaster runs 5x: ~737 km/h max, ~19.6 s lap, stops at station', async () => {
  const THREE = await import('three');
  const { RollerCoaster, COASTER_SPEED_MULTIPLIER } =
    await import('../src/world/fairyland/RollerCoaster.js');
  assert.equal(COASTER_SPEED_MULTIPLIER, 5);
  const coaster = new RollerCoaster(new THREE.Scene());
  assert.ok(coaster.startRide());
  let seconds = 0;
  let maxSpeed = 0;
  let finished = false;
  while (seconds < 60) {
    finished = coaster.update(1 / 60);
    seconds += 1 / 60;
    maxSpeed = Math.max(maxSpeed, coaster.speed);
    if (finished) break;
  }
  assert.ok(finished, 'lap completes and returns to station');
  assert.equal(coaster.state, 'station');
  assert.equal(coaster.u, 0);
  assert.ok(maxSpeed * 3.6 > 690 && maxSpeed * 3.6 < 790,
    `max ${(maxSpeed * 3.6).toFixed(0)} km/h`);
  assert.ok(seconds > 18 && seconds < 22, `lap ${seconds.toFixed(1)}s`);
});

test('coaster screams: loud on drops, soft whoop on lift, cooldown respected', async () => {
  const { coasterScreamIntensity } =
    await import('../src/audio/SoundManager.js');
  // Fast steep descent = full scream.
  assert.ok(coasterScreamIntensity(
    { speed: 200, tangentY: -0.5, secondsSinceLastScream: 9 }) > 0.8);
  // Very high speed even on the flat still screams.
  assert.ok(coasterScreamIntensity(
    { speed: 190, tangentY: 0, secondsSinceLastScream: 9 }) > 0.5);
  // Lift climb: silent right after a scream, soft whoop later.
  assert.equal(coasterScreamIntensity(
    { speed: 35, tangentY: 0.25, secondsSinceLastScream: 2 }), 0);
  const whoop = coasterScreamIntensity(
    { speed: 35, tangentY: 0.25, secondsSinceLastScream: 9 });
  assert.ok(whoop > 0 && whoop <= 0.3, `whoop ${whoop}`);
  // Cooldown blocks everything, even a huge drop.
  assert.equal(coasterScreamIntensity(
    { speed: 205, tangentY: -0.6, cooldownRemaining: 1, secondsSinceLastScream: 9 }), 0);
  // Slow and flat (station) is silent.
  assert.equal(coasterScreamIntensity(
    { speed: 20, tangentY: 0, secondsSinceLastScream: 99 }), 0);
});
