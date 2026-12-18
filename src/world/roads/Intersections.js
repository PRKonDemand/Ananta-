import { ROADS } from './RoadSegments.js';

/**
 * Intersection detection for the road network (pure maths).
 *
 * Used to (a) break centre-line markings before junctions, the way real roads
 * do, and (b) let tests raycast every junction centre and prove the colliders
 * of crossing roads meet with no hole.
 */

function straightStraightIntersection(r1, r2) {
  const [a, b] = r1.points;
  const [c, d] = r2.points;
  const r = { x: b.x - a.x, z: b.z - a.z };
  const s = { x: d.x - c.x, z: d.z - c.z };
  const denom = r.x * s.z - r.z * s.x;
  if (Math.abs(denom) < 1e-9) return null; // parallel
  const t = ((c.x - a.x) * s.z - (c.z - a.z) * s.x) / denom;
  const u = ((c.x - a.x) * r.z - (c.z - a.z) * r.x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + r.x * t, z: a.z + r.z * t };
}

function straightRingIntersections(road, ringRoad) {
  const [a, b] = road.points;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const qa = dx * dx + dz * dz;
  const qb = 2 * (a.x * dx + a.z * dz);
  const qc = a.x * a.x + a.z * a.z - ringRoad.radius * ringRoad.radius;
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return [];
  const sqrt = Math.sqrt(disc);
  const hits = [];
  for (const t of [(-qb - sqrt) / (2 * qa), (-qb + sqrt) / (2 * qa)]) {
    if (t >= 0 && t <= 1) hits.push({ x: a.x + dx * t, z: a.z + dz * t });
  }
  return hits;
}

/**
 * All junction centres: { x, z, roadIds, clearance } where clearance is the
 * radius around the centre that markings must stay out of.
 */
export function getIntersections() {
  const found = [];
  const straights = ROADS.filter((r) => !r.closed);
  const rings = ROADS.filter((r) => r.closed);

  for (let i = 0; i < straights.length; i++) {
    for (let j = i + 1; j < straights.length; j++) {
      const hit = straightStraightIntersection(straights[i], straights[j]);
      if (hit) {
        found.push({
          ...hit,
          roadIds: [straights[i].id, straights[j].id],
          clearance: Math.max(straights[i].width, straights[j].width) / 2 + 1,
        });
      }
    }
    for (const ringRoad of rings) {
      for (const hit of straightRingIntersections(straights[i], ringRoad)) {
        found.push({
          ...hit,
          roadIds: [straights[i].id, ringRoad.id],
          clearance: Math.max(straights[i].width, ringRoad.width) / 2 + 1,
        });
      }
    }
  }

  // De-duplicate junctions where more than two roads meet at one point.
  const unique = [];
  for (const item of found) {
    const existing = unique.find((u) => Math.hypot(u.x - item.x, u.z - item.z) < 1);
    if (existing) {
      existing.roadIds = [...new Set([...existing.roadIds, ...item.roadIds])];
      existing.clearance = Math.max(existing.clearance, item.clearance);
    } else {
      unique.push(item);
    }
  }
  return unique;
}
