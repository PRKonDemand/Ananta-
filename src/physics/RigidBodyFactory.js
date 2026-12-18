import { RAPIER } from './PhysicsWorld.js';
import { Groups } from './CollisionManager.js';
import { PhysicsMaterials, applyMaterial } from './PhysicsMaterials.js';

/**
 * Factory for dynamic rigid bodies with consistent physical properties:
 * real mass from density x volume, continuous collision detection (CCD) so
 * fast bodies cannot tunnel through roads or terrain, and sleeping enabled
 * so settled bodies cost nothing.
 */
export class RigidBodyFactory {
  constructor(physics) {
    this.physics = physics;
  }

  createSphere({ position, radius = 0.5, density = 400, material = PhysicsMaterials.rubber, velocity }) {
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setCcdEnabled(true)
        .setCanSleep(true),
    );
    if (velocity) body.setLinvel(velocity, true);
    const desc = applyMaterial(RAPIER.ColliderDesc.ball(radius), material)
      .setDensity(density)
      .setCollisionGroups(Groups.dynamic);
    const collider = this.physics.world.createCollider(desc, body);
    return { body, collider };
  }

  createBox({ position, halfExtents, density = 500, material = PhysicsMaterials.wood, rotationY = 0 }) {
    const body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setRotation({ x: 0, y: Math.sin(rotationY / 2), z: 0, w: Math.cos(rotationY / 2) })
        .setCcdEnabled(true)
        .setCanSleep(true),
    );
    const desc = applyMaterial(
      RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z),
      material,
    )
      .setDensity(density)
      .setCollisionGroups(Groups.dynamic);
    const collider = this.physics.world.createCollider(desc, body);
    return { body, collider };
  }

  remove({ body }) {
    this.physics.world.removeRigidBody(body);
  }
}
