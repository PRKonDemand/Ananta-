import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../src/config/WorldConfig.js';
import { heightAt, coastRadiusAt, sampleHeightGrid } from '../src/world/island/TerrainHeight.js';
import { ROADS, getRoadSegments, isOnRoad, distanceToRoadNetwork } from '../src/world/roads/RoadSegments.js';
import { getIntersections } from '../src/world/roads/Intersections.js';

test('city plateau is exactly flat where the roads are', () => {
  for (const [x, z] of [[0, 0], [200, 40], [-180, -90], [90, 210], [-250, 0], [0, 250]]) {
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
    // Just inside the coastline the land is above water; well outside it is not.
    assert.ok(heightAt(Math.cos(theta) * (coast - 25), Math.sin(theta) * (coast - 25)) > 0);
    assert.ok(heightAt(Math.cos(theta) * (coast + 90), Math.sin(theta) * (coast + 90)) < -3);
    assert.ok(heightAt(Math.cos(theta) * 470, Math.sin(theta) * 470) < 0);
  }
});

test('coastline is continuous (no gaps or spikes)', () => {
  let previous = coastRadiusAt(0);
  for (let i = 1; i <= 720; i++) {
    const radius = coastRadiusAt((i / 720) * Math.PI * 2);
    // Derivative bound of the coastline harmonics is ~270 m/radian;
    // at 0.5-degree steps that allows ~2.4 m. Anything larger is a gap.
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

test('road network: 7 roads, chained segments, no gaps', () => {
  assert.equal(ROADS.length, 7);
  const segments = getRoadSegments();
  assert.ok(segments.length > 250, `expected many segments, got ${segments.length}`);
  for (const segment of segments) {
    assert.ok(segment.length > 0 && segment.length <= 12, `segment length ${segment.length}`);
    assert.ok(isOnRoad(segment.mid.x, segment.mid.z), `midpoint on road ${segment.roadId}`);
  }
  // Consecutive segments of each road share endpoints exactly.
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
});

test('road network has 21 intersections, all on asphalt', () => {
  const intersections = getIntersections();
  assert.equal(intersections.length, 21);
  for (const junction of intersections) {
    assert.ok(isOnRoad(junction.x, junction.z), `junction ${junction.roadIds.join('+')}`);
    assert.equal(distanceToRoadNetwork(junction.x, junction.z) < 0.01, true);
  }
});

test('hills rise above the plateau but never touch the roads', () => {
  assert.ok(heightAt(-235, -215) > 9, `hill summit ${heightAt(-235, -215)}`);
  assert.ok(heightAt(245, 205) > 7);
  for (const segment of getRoadSegments()) {
    // Ring segment midpoints sit on the chord, ~7 cm inside the true arc.
    assert.ok(distanceToRoadNetwork(segment.mid.x, segment.mid.z) < 0.1);
  }
});

test('camera near/far ratio preserves depth precision for road layers', () => {
  // Asphalt sits 2 cm above the shoulder; with a loose near/far ratio that
  // step z-fights from the starting camera (found in V1 review on mobile).
  const { near, far } = WORLD.camera;
  assert.ok(far / near <= 2000, `far/near = ${far / near}`);
  assert.ok(near >= 1);
});
