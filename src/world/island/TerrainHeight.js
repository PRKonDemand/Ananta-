import { WORLD } from '../../config/WorldConfig.js';
import { distanceToRoadNetwork } from '../roads/RoadSegments.js';

/**
 * Terrain height function — the single source of truth for the island shape.
 *
 * The visual terrain mesh (Island.js) and the Rapier heightfield collider
 * (IslandColliders.js) both sample THIS function on the same grid, so what
 * you see is exactly what physics collides with.
 *
 * Shape:
 *  - A flat circular plateau (radius 270 m, height 3 m) for the future city.
 *    Every V1 road sits on it, so roads are perfectly level with the ground.
 *  - A beach slope from the plateau edge down through sea level (0 m) at a
 *    coastline whose radius varies smoothly with angle, then a seabed.
 *  - Three gentle hills outside the road network for terrain variety. Hills
 *    are flattened near roads so they can never bury or lift a road.
 */

const { plateauHeight, plateauRadius, coastBaseRadius } = WORLD.island;

const HILLS = Object.freeze([
  Object.freeze({ x: -235, z: -215, height: 11, sigma: 55 }),
  Object.freeze({ x: 245, z: 205, height: 8, sigma: 48 }),
  Object.freeze({ x: -255, z: 185, height: 6, sigma: 42 }),
]);

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/** Smootherstep: zero slope at both ends, so profile joins have no creases. */
function smootherstep(t) {
  t = clamp01(t);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function smoothstep(edge0, edge1, x) {
  return smootherstep((x - edge0) / (edge1 - edge0));
}

/** Coastline radius at a given angle: a smooth, closed, organic shoreline. */
export function coastRadiusAt(theta) {
  return (
    coastBaseRadius +
    30 * Math.sin(3 * theta + 1.3) +
    18 * Math.sin(5 * theta - 0.7) +
    10 * Math.sin(9 * theta + 0.4)
  );
}

/** Terrain height (metres above sea level) at world position (x, z). */
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const coast = coastRadiusAt(Math.atan2(z, x));

  let height;
  if (r <= plateauRadius) {
    height = plateauHeight;
  } else if (r <= coast) {
    // Beach slope: plateau -> just above sea level at the coastline.
    const t = smootherstep((r - plateauRadius) / (coast - plateauRadius));
    height = plateauHeight + (0.35 - plateauHeight) * t;
  } else {
    // Seabed: coastline -> deep water, so the island is fully surrounded.
    const t = smootherstep((r - coast) / 110);
    height = 0.35 + (-13 - 0.35) * t;
  }

  // Hills, faded in only beyond the plateau (so the city area stays exactly
  // flat), faded out near roads and below the beach so they stay landforms.
  if (r > plateauRadius && height > 0) {
    const roadDistance = distanceToRoadNetwork(x, z);
    const roadMask = smoothstep(16, 52, roadDistance) * smoothstep(plateauRadius + 5, plateauRadius + 45, r);
    if (roadMask > 0) {
      let hills = 0;
      for (const hill of HILLS) {
        const dx = x - hill.x;
        const dz = z - hill.z;
        hills += hill.height * Math.exp(-(dx * dx + dz * dz) / (2 * hill.sigma * hill.sigma));
      }
      const landMask = smoothstep(0, 1.6, height);
      height += hills * roadMask * landMask;
    }
  }

  return height;
}

/**
 * Heightfield samples for both the visual mesh and the physics collider.
 * Returns a (segments+1) x (segments+1) grid covering the terrain plane,
 * indexed [ix][iz] via `heights[ix * (segments + 1) + iz]` — the layout
 * Rapier's heightfield expects (verified empirically, see IslandColliders).
 */
export function sampleHeightGrid() {
  const { size, segments } = WORLD.island;
  const heights = new Float32Array((segments + 1) * (segments + 1));
  for (let ix = 0; ix <= segments; ix++) {
    const x = -size / 2 + (ix / segments) * size;
    for (let iz = 0; iz <= segments; iz++) {
      const z = -size / 2 + (iz / segments) * size;
      heights[ix * (segments + 1) + iz] = heightAt(x, z);
    }
  }
  return heights;
}
