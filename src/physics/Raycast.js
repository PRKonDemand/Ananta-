import { RAPIER } from './PhysicsWorld.js';

/**
 * Raycasting helpers over the physics world (not the render meshes), so
 * ground checks, line-of-sight and later interaction all agree with the
 * colliders that actually block movement.
 */
export class Raycaster {
  constructor(physics) {
    this.physics = physics;
  }

  /**
   * Cast a ray. `direction` need not be normalised.
   * Returns { point, normal, distance, collider } or null.
   */
  cast(origin, direction, maxDistance = 1000, filterGroups = undefined) {
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length === 0) return null;
    const dir = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const hit = this.physics.world.castRayAndGetNormal(
      new RAPIER.Ray(origin, dir),
      maxDistance,
      true, // solid: a ray starting inside a collider still reports it
      undefined, // filter flags
      filterGroups,
    );
    if (!hit) return null;
    return {
      distance: hit.timeOfImpact,
      point: {
        x: origin.x + dir.x * hit.timeOfImpact,
        y: origin.y + dir.y * hit.timeOfImpact,
        z: origin.z + dir.z * hit.timeOfImpact,
      },
      normal: hit.normal,
      collider: hit.collider,
    };
  }

  /**
   * Cast straight down from `height` metres above (x, z).
   *
   * Rapier heightfield raycasts can miss when the ray falls exactly on a grid
   * edge (verified against Rapier 0.21), so a miss is retried with sub-
   * millimetre offsets before giving up. The returned height is unaffected
   * at any gameplay scale.
   */
  castDown(x, z, fromY = 200, filterGroups = undefined) {
    const offsets = [
      [0, 0],
      [0.0013, 0.0007],
      [-0.0007, 0.0013],
      [0.0021, -0.0017],
    ];
    for (const [dx, dz] of offsets) {
      const hit = this.cast({ x: x + dx, y: fromY, z: z + dz }, { x: 0, y: -1, z: 0 }, fromY + 100, filterGroups);
      if (hit) return hit;
    }
    return null;
  }
}
