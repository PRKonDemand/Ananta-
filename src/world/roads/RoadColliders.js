import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from '../../physics/PhysicsMaterials.js';
import { WORLD } from '../../config/WorldConfig.js';
import { ROADS, getRoadSegments } from './RoadSegments.js';

/**
 * Road colliders: oriented boxes over merged centreline runs.
 *
 * Audit fix: this used to create 2 colliders (asphalt + shoulder) for
 * every 10 m sampled segment — 672 segments = 1,344 colliders plus caps,
 * all permanently in the physics broadphase. Consecutive straight
 * segments are now merged into runs of up to ~184 m (one box per run per
 * layer, identical surface height/width, so driving behaviour is
 * unchanged), and ring-road segments are merged 5 at a time into chord
 * boxes whose width is widened by the chord sagitta and offset outward
 * by half of it, so the merged box still covers the full curved asphalt
 * with at most ~0.55 m of extra shoulder intrusion. Intersections are
 * unchanged: crossing boxes still overlap with one flat top height.
 *
 *  - Box top = asphalt surface (WORLD.roads.surfaceY), exactly where the
 *    visual asphalt ribbon sits. Boxes are embedded into the plateau, so
 *    there is no gap underneath and nothing can slip below a road.
 *  - Each box is lengthened by `overlap` so consecutive segments (and the
 *    curved ring segments) overlap at joints instead of leaving wedge gaps.
 *  - A wider, 2 cm lower shoulder box sits under each asphalt box, matching
 *    the visual shoulder and giving a realistic kerb step.
 *  - Open road ends get a cylinder cap collider matching the round visual
 *    end cap, so the drivable/walkable area ends where the asphalt ends.
 *  - Crossing roads simply overlap: the union of their boxes is the junction,
 *    with a single flat top height, so there is no bump or hole at crossings.
 */

const MAX_STRAIGHT_RUN = 184; // metres per merged straight collider
const RING_MERGE = 5; // ring segments per chord collider

/**
 * Merge sampled segments into collider runs. Straight roads: consecutive
 * collinear segments up to MAX_STRAIGHT_RUN. Ring: RING_MERGE consecutive
 * arc segments become one chord box widened/offset by the sagitta so the
 * curved asphalt stays fully covered. Deterministic: same input, same runs.
 */
export function getRoadColliderSegments() {
  const segments = getRoadSegments();
  const runs = [];
  let i = 0;
  while (i < segments.length) {
    const first = segments[i];
    if (first.kind === 'ring') {
      const group = segments.slice(i, i + RING_MERGE);
      const a = group[0].a;
      const b = group[group.length - 1].b;
      const radius = WORLD.roads.ringRadius;
      const chordLength = Math.hypot(b.x - a.x, b.z - a.z);
      const sagitta = radius - Math.sqrt(Math.max(0, radius * radius - (chordLength / 2) ** 2));
      const midX = (a.x + b.x) / 2;
      const midZ = (a.z + b.z) / 2;
      const radial = Math.hypot(midX, midZ) || 1;
      runs.push({
        roadId: first.roadId,
        kind: first.kind,
        width: first.width + sagitta,
        a, b,
        mid: {
          x: midX + (midX / radial) * (sagitta / 2),
          z: midZ + (midZ / radial) * (sagitta / 2),
        },
        length: chordLength,
        angle: Math.atan2(b.z - a.z, b.x - a.x),
      });
      i += group.length;
    } else {
      let length = first.length;
      let last = first;
      i += 1;
      while (i < segments.length
        && segments[i].roadId === first.roadId
        && Math.abs(segments[i].angle - first.angle) < 1e-9
        && length + segments[i].length <= MAX_STRAIGHT_RUN) {
        length += segments[i].length;
        last = segments[i];
        i += 1;
      }
      runs.push({
        roadId: first.roadId,
        kind: first.kind,
        width: first.width,
        a: first.a,
        b: last.b,
        mid: { x: (first.a.x + last.b.x) / 2, z: (first.a.z + last.b.z) / 2 },
        length,
        angle: first.angle,
      });
    }
  }
  return runs;
}

export function createRoadColliders(physics) {
  const { surfaceY, thickness, shoulderWidth, shoulderY } = WORLD.roads;
  const overlap = 1.2; // metres of extra length shared between neighbours
  const colliders = [];

  for (const segment of getRoadColliderSegments()) {
    const halfLength = segment.length / 2 + overlap / 2;
    const rotation = {
      x: 0,
      y: Math.sin(-segment.angle / 2),
      z: 0,
      w: Math.cos(-segment.angle / 2),
    };

    const shoulder = applyMaterial(
      RAPIER.ColliderDesc.cuboid(halfLength, thickness / 2, segment.width / 2 + shoulderWidth),
      PhysicsMaterials.shoulder,
    )
      .setTranslation(segment.mid.x, shoulderY - thickness / 2, segment.mid.z)
      .setRotation(rotation)
      .setCollisionGroups(Groups.world);
    colliders.push(physics.world.createCollider(shoulder));

    const asphalt = applyMaterial(
      RAPIER.ColliderDesc.cuboid(halfLength, thickness / 2, segment.width / 2),
      PhysicsMaterials.asphalt,
    )
      .setTranslation(segment.mid.x, surfaceY - thickness / 2, segment.mid.z)
      .setRotation(rotation)
      .setCollisionGroups(Groups.world);
    colliders.push(physics.world.createCollider(asphalt));
  }

  // Round end caps for open roads (main roads end on the plateau; secondary
  // roads end on the ring, where the cap just fills the junction corner).
  for (const road of ROADS) {
    if (road.closed) continue;
    for (const end of road.points) {
      const cap = applyMaterial(
        RAPIER.ColliderDesc.cylinder(thickness / 2, road.width / 2),
        PhysicsMaterials.asphalt,
      )
        .setTranslation(end.x, surfaceY - thickness / 2, end.z)
        .setCollisionGroups(Groups.world);
      colliders.push(physics.world.createCollider(cap));
    }
  }

  return colliders;
}
