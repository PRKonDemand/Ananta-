/**
 * Physical surface materials: friction and restitution (bounciness) per
 * surface type. Applied to colliders so a ball, a character and later a tyre
 * all feel the same ground. Values are dimensionless Rapier coefficients.
 */
export const PhysicsMaterials = Object.freeze({
  terrain: Object.freeze({ friction: 0.9, restitution: 0.0 }),
  asphalt: Object.freeze({ friction: 0.95, restitution: 0.0 }),
  shoulder: Object.freeze({ friction: 0.85, restitution: 0.0 }),
  concrete: Object.freeze({ friction: 0.8, restitution: 0.05 }),
  wood: Object.freeze({ friction: 0.6, restitution: 0.1 }),
  rubber: Object.freeze({ friction: 1.0, restitution: 0.35 }),
  metal: Object.freeze({ friction: 0.4, restitution: 0.2 }),
});

/** Apply a named material to a Rapier ColliderDesc. Returns the descriptor. */
export function applyMaterial(desc, material) {
  return desc.setFriction(material.friction).setRestitution(material.restitution);
}
