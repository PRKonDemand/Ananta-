import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from '../../physics/PhysicsMaterials.js';
import { WORLD } from '../../config/WorldConfig.js';
import { ROADS, getRoadSegments } from './RoadSegments.js';

/**
 * Road colliders: one oriented box per sampled centreline segment.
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
export function createRoadColliders(physics) {
  const { surfaceY, thickness, shoulderWidth, shoulderY } = WORLD.roads;
  const overlap = 1.2; // metres of extra length shared between neighbours
  const colliders = [];

  for (const segment of getRoadSegments()) {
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
