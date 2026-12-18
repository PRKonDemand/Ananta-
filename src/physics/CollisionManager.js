/**
 * Collision layers and filtering.
 *
 * Every collider declares which layer it belongs to (membership) and which
 * layers it collides with (filter). Rapier packs both into one 32-bit
 * interaction-groups value: (membership << 16) | filter.
 *
 * Layers are reserved now for the player and vehicles (V2/V3) so adding them
 * later cannot change how V1 world geometry collides.
 */
export const CollisionLayer = Object.freeze({
  WORLD: 0b0000_0001, // terrain, roads, buildings, solid props
  DYNAMIC: 0b0000_0010, // loose physics objects (crates, test bodies, debris)
  PLAYER: 0b0000_0100, // player character capsule (V2)
  VEHICLE: 0b0000_1000, // cars and boats (V2/V3)
  WATER: 0b0001_0000, // water volume sensor for buoyancy/swimming (V2)
});

const ALL_SOLID =
  CollisionLayer.WORLD | CollisionLayer.DYNAMIC | CollisionLayer.PLAYER | CollisionLayer.VEHICLE;

/** Pack membership + filter layers into Rapier interaction groups. */
export function interactionGroups(membership, filter) {
  return (membership << 16) | filter;
}

export const Groups = Object.freeze({
  /** Static world geometry: collides with everything solid. */
  world: interactionGroups(CollisionLayer.WORLD, ALL_SOLID),
  /** Loose dynamic objects. */
  dynamic: interactionGroups(CollisionLayer.DYNAMIC, ALL_SOLID),
  /** Player capsule (reserved for V2). */
  player: interactionGroups(CollisionLayer.PLAYER, ALL_SOLID),
  /** Vehicle chassis (reserved for V2/V3). */
  vehicle: interactionGroups(CollisionLayer.VEHICLE, ALL_SOLID),
  /** Water sensor volume: detects bodies, never blocks them (reserved for V2). */
  waterSensor: interactionGroups(
    CollisionLayer.WATER,
    CollisionLayer.DYNAMIC | CollisionLayer.PLAYER | CollisionLayer.VEHICLE,
  ),
});
