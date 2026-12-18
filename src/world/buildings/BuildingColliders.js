import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { WORLD } from '../../config/WorldConfig.js';
import { getBuildingLots } from './Buildings.js';

/** Static collision boxes matching the decorative procedural building lots. */
export function createBuildingColliders(physics) {
  const colliders = [];
  for (const lot of getBuildingLots()) {
    const half = lot.yaw / 2;
    const collider = RAPIER.ColliderDesc.cuboid(lot.width / 2, lot.height / 2, lot.depth / 2)
      .setTranslation(lot.x, WORLD.island.plateauHeight + lot.height / 2, lot.z)
      .setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) })
      .setCollisionGroups(Groups.world)
      .setFriction(0.85);
    colliders.push(physics.world.createCollider(collider));
  }
  return colliders;
}
