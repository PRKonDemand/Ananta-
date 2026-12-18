import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from '../../physics/PhysicsMaterials.js';
import { WORLD } from '../../config/WorldConfig.js';
import { sampleHeightGrid } from './TerrainHeight.js';

/**
 * Terrain collider: a Rapier heightfield sampled from the exact same grid as
 * the visual terrain mesh (TerrainHeight.sampleHeightGrid), with the same
 * cell diagonal Rapier uses internally (from (ix, iz+1) to (ix+1, iz), which
 * Island.js mirrors in its index buffer). Visual and physical terrain are
 * therefore the same surface, not an approximation of each other.
 *
 * Heightfield layout note (verified empirically against Rapier 0.21):
 * heights are indexed `heights[ix * (segments + 1) + iz]`, x-major, and the
 * scale's x/z are the full plane size while y multiplies the heights (1 here,
 * since heights are already in metres).
 */
export function createIslandCollider(physics) {
  const { size, segments } = WORLD.island;
  const heights = sampleHeightGrid();
  const desc = applyMaterial(
    RAPIER.ColliderDesc.heightfield(segments, segments, heights, { x: size, y: 1, z: size }),
    PhysicsMaterials.terrain,
  ).setCollisionGroups(Groups.world);
  const collider = physics.world.createCollider(desc);
  return { collider, heights };
}
