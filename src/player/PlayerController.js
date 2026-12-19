import * as THREE from 'three';
import { RAPIER } from '../physics/PhysicsWorld.js';
import { Groups } from '../physics/CollisionManager.js';
import { WORLD } from '../config/WorldConfig.js';
import { getPlayerSpeed } from './MovementConfig.js';

const PLAYER_START = Object.freeze({ x: -3.8, y: WORLD.roads.surfaceY + 0.9, z: -128 });

function makeAvatar() {
  const root = new THREE.Group();
  root.name = 'PlayerAvatar';
  const skin = new THREE.MeshStandardMaterial({ color: 0xc88f68, roughness: 0.82 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1678bd, roughness: 0.72 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x263849, roughness: 0.9 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.46, 4, 8), shirt);
  torso.position.y = 0.02;
  root.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), skin);
  head.position.y = 0.57;
  root.add(head);
  const legGeometry = new THREE.CapsuleGeometry(0.105, 0.34, 3, 6);
  for (const x of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(legGeometry, trousers);
    leg.position.set(x, -0.48, 0);
    root.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.3), shoes);
    shoe.position.set(x, -0.78, -0.045);
    root.add(shoe);
  }
  const armGeometry = new THREE.CapsuleGeometry(0.075, 0.38, 3, 6);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeometry, shirt);
    arm.position.set(side * 0.34, 0.02, 0);
    arm.rotation.z = side * -0.12;
    root.add(arm);
  }
  root.traverse((object) => {
    if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
  });
  return root;
}

export class PlayerController {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.enabled = true;
    this.verticalVelocity = 0;
    this.yaw = 0;
    this.walkSpeed = 3.2;
    this.runSpeed = 6.2;
    this.previousJump = false;
    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(PLAYER_START.x, PLAYER_START.y, PLAYER_START.z)
        .setCanSleep(false),
    );
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.52, 0.36)
        .setFriction(0)
        .setCollisionGroups(Groups.player),
      this.body,
    );
    this.controller = physics.world.createCharacterController(0.025);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle(45 * Math.PI / 180);
    this.controller.setMinSlopeSlideAngle(30 * Math.PI / 180);
    this.controller.enableAutostep(0.32, 0.22, true);
    this.controller.enableSnapToGround(0.18);
    this.avatar = makeAvatar();
    this.scene.add(this.avatar);
    this.syncVisual();
  }

  update(input, delta, speedMultiplier, cameraYaw) {
    if (!this.enabled) return;
    const dt = Math.min(delta, 0.05);
    let x = input.moveX || 0;
    let forward = input.moveY || 0;
    const magnitude = Math.hypot(x, forward);
    if (magnitude > 1) { x /= magnitude; forward /= magnitude; }
    const moving = magnitude > 0.08;
    const running = input.sprint && moving;
    const speed = getPlayerSpeed(running, speedMultiplier);
    const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
    const dirX = x * cos - forward * sin;
    const dirZ = -x * sin - forward * cos;
    if (moving) this.yaw = Math.atan2(-dirX, -dirZ);

    if (input.jump && !this.previousJump && this.controller.computedGrounded()) {
      this.verticalVelocity = 5.2;
    }
    this.previousJump = !!input.jump;
    this.verticalVelocity = Math.max(-28, this.verticalVelocity - 9.81 * dt);

    const desired = {
      x: dirX * speed * dt,
      y: this.verticalVelocity * dt,
      z: dirZ * speed * dt,
    };
    this.controller.computeColliderMovement(this.collider, desired);
    const corrected = this.controller.computedMovement();
    const p = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: p.x + corrected.x,
      y: p.y + corrected.y,
      z: p.z + corrected.z,
    });
    if (this.controller.computedGrounded() && this.verticalVelocity < 0) this.verticalVelocity = -1.2;
    this.syncVisual();
  }

  syncVisual() {
    const p = this.body.translation();
    this.avatar.position.set(p.x, p.y, p.z);
    this.avatar.rotation.y = this.yaw;
  }

  /** Place the avatar at an interpolated render transform. */
  setVisualTransform({ x, y, z, yaw }) {
    this.avatar.position.set(x, y, z);
    this.avatar.rotation.y = yaw;
  }

  setPosition(x, y, z) {
    this.body.setTranslation({ x, y, z }, true);
    this.body.setNextKinematicTranslation({ x, y, z });
    this.verticalVelocity = 0;
    this.syncVisual();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.collider.setEnabled(enabled);
    this.avatar.visible = enabled;
    if (enabled) {
      this.avatar.scale.setScalar(1);
      this.walkAmount = 0;
    }
  }

  setRiding(vehicle) {
    this.avatar.visible = true;
    const isCar = vehicle.kind === 'car';
    this.avatar.scale.setScalar(isCar ? 0.55 : 0.72);
    this.ridingOffset = isCar ? { y: 0.30, z: 0.05 } : { y: 0.48, z: 0.12 };
    this.syncRiding(vehicle);
  }

  syncRiding(vehicle) {
    if (!this.ridingOffset) return;
    const p = vehicle.position;
    this.avatar.position.set(p.x, p.y + this.ridingOffset.y, p.z + this.ridingOffset.z);
    this.avatar.rotation.y = vehicle.yaw;
  }

  get position() { return this.body.translation(); }
  get cameraTarget() {
    const p = this.body.translation();
    return { x: p.x, y: p.y + 0.82, z: p.z };
  }

  dispose() {
    this.physics.world.removeCharacterController(this.controller);
    this.physics.world.removeRigidBody(this.body);
    this.scene.remove(this.avatar);
  }
}
