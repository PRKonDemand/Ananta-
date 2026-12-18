import { WORLD } from '../../config/WorldConfig.js';

/**
 * Road network definition (pure data + geometry maths, no Three.js / Rapier).
 *
 * Both the visual road builder (Roads.js) and the collider builder
 * (RoadColliders.js) sample the same centreline definitions from here, so the
 * asphalt you see is exactly the surface physics collides with.
 *
 * V1 network:
 *  - Main Avenue: east-west through the centre, 12 m wide.
 *  - Main Street: north-south through the centre, 12 m wide.
 *  - Four secondary roads (x = +/-140, z = +/-140), 9 m wide.
 *  - A ring road of radius 190 m, 9 m wide, giving the network smooth curves
 *    and connecting every secondary road.
 */

const { mainWidth, secondaryWidth, ringRadius, mainHalfLength, secondaryHalfLength } = WORLD.roads;

function straight(id, name, kind, width, ax, az, bx, bz) {
  return Object.freeze({
    id,
    name,
    kind,
    width,
    closed: false,
    points: Object.freeze([Object.freeze({ x: ax, z: az }), Object.freeze({ x: bx, z: bz })]),
  });
}

function ring(id, name, width, radius) {
  const points = [];
  const count = 120; // one point every 3 degrees -> ~10 m arc segments
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    points.push(Object.freeze({ x: Math.cos(a) * radius, z: Math.sin(a) * radius }));
  }
  return Object.freeze({ id, name, kind: 'ring', width, closed: true, radius, points: Object.freeze(points) });
}

export const ROADS = Object.freeze([
  straight('main-avenue', 'Main Avenue', 'main', mainWidth, -mainHalfLength, 0, mainHalfLength, 0),
  straight('main-street', 'Main Street', 'main', mainWidth, 0, -mainHalfLength, 0, mainHalfLength),
  straight('west-road', 'West Road', 'secondary', secondaryWidth, -140, -secondaryHalfLength, -140, secondaryHalfLength),
  straight('east-road', 'East Road', 'secondary', secondaryWidth, 140, -secondaryHalfLength, 140, secondaryHalfLength),
  straight('south-road', 'South Road', 'secondary', secondaryWidth, -secondaryHalfLength, -140, secondaryHalfLength, -140),
  straight('north-road', 'North Road', 'secondary', secondaryWidth, -secondaryHalfLength, 140, secondaryHalfLength, 140),
  ring('ring-road', 'Ring Road', secondaryWidth, ringRadius),
]);

/**
 * Sample a road centreline into points spaced roughly `spacing` metres apart.
 * Straight roads are subdivided evenly; the ring keeps its 3-degree samples.
 * The final point of an open road is its exact endpoint.
 */
export function sampleRoad(road, spacing = WORLD.roads.sampleSpacing) {
  if (road.closed) return [...road.points];
  const [a, b] = road.points;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.round(length / spacing));
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return points;
}

/**
 * Every sampled centreline segment in the network. Consecutive segments share
 * endpoints (and the ring wraps around), so collider boxes built from these
 * overlap at the joints and leave no gaps.
 */
export function getRoadSegments(spacing = WORLD.roads.sampleSpacing) {
  const segments = [];
  for (const road of ROADS) {
    const points = sampleRoad(road, spacing);
    const count = road.closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      segments.push({
        roadId: road.id,
        kind: road.kind,
        width: road.width,
        a,
        b,
        mid: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
        length: Math.hypot(b.x - a.x, b.z - a.z),
        angle: Math.atan2(b.z - a.z, b.x - a.x),
      });
    }
  }
  return segments;
}

function distanceToSegment(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / lengthSq));
  return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
}

/** Shortest distance from a point to any road centreline (analytic, exact). */
export function distanceToRoadNetwork(x, z) {
  let best = Infinity;
  for (const road of ROADS) {
    if (road.closed) {
      best = Math.min(best, Math.abs(Math.hypot(x, z) - road.radius));
    } else {
      best = Math.min(best, distanceToSegment(x, z, road.points[0], road.points[1]));
    }
  }
  return best;
}

/** True if the point lies on asphalt (optionally with a safety margin). */
export function isOnRoad(x, z, margin = 0) {
  for (const road of ROADS) {
    const d = road.closed
      ? Math.abs(Math.hypot(x, z) - road.radius)
      : distanceToSegment(x, z, road.points[0], road.points[1]);
    if (d <= road.width / 2 + margin) return true;
  }
  return false;
}
