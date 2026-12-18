import { Raycaster } from './Raycast.js';
import { CollisionLayer, interactionGroups } from './CollisionManager.js';

// Query groups that only match WORLD-layer colliders, so a crate or test
// sphere under the probe point is never mistaken for the ground.
const WORLD_ONLY = interactionGroups(CollisionLayer.PLAYER, CollisionLayer.WORLD);

/**
 * Ground detection built on physics raycasts. This is what the V2 character
 * controller will use for grounded checks, step-up and slope limits; V1 uses
 * it for collision tests and the debug HUD readout.
 */
export class GroundDetection {
  constructor(physics) {
    this.raycaster = new Raycaster(physics);
  }

  /**
   * Probe the ground below (x, z) from `fromY`.
   * Returns { height, normal, slopeDegrees, collider } or null over void.
   */
  probe(x, z, fromY = 200) {
    const hit = this.raycaster.castDown(x, z, fromY, WORLD_ONLY);
    if (!hit) return null;
    const slopeDegrees = (Math.acos(Math.max(-1, Math.min(1, hit.normal.y))) * 180) / Math.PI;
    return { height: hit.point.y, normal: hit.normal, slopeDegrees, collider: hit.collider };
  }

  /** True if (x, z) has ground within `maxDrop` metres below `fromY`. */
  hasGround(x, z, fromY, maxDrop = 3) {
    const hit = this.raycaster.castDown(x, z, fromY, WORLD_ONLY);
    return hit !== null && fromY - hit.point.y <= maxDrop;
  }
}
