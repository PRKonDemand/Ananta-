import * as THREE from 'three';
import { RAPIER } from '../physics/PhysicsWorld.js';
import { Groups } from '../physics/CollisionManager.js';
import { WORLD } from '../config/WorldConfig.js';
import { getPlayerSpeed } from './MovementConfig.js';

/** Safe spawn/checkpoint: on the main road near the first car. */
export const PLAYER_START = Object.freeze({ x: -3.8, y: WORLD.roads.surfaceY + 0.9, z: -128 });

function makeAvatar() {
  const root = new THREE.Group();
  root.name = 'PlayerAvatar';
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.75 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0x123a6d, roughness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x37c8e8, roughness: 0.5 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x1d2733, roughness: 0.85 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.6 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x1a120b, roughness: 0.9 });
  // Torso: modern jacket with accent stripe and collar.
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.46, 4, 10), jacket);
  torso.position.y = 0.02;
  root.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.52), accent);
  stripe.position.y = 0.16;
  root.add(stripe);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 8, 16), accent);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.42;
  root.add(collar);
  // Head with hair cap and face.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 14), skin);
  head.position.y = 0.6;
  root.add(head);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
  hairCap.position.y = 0.625;
  root.add(hairCap);
  for (const dx of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x14100c }));
    eye.position.set(dx, 0.62, -0.185);
    root.add(eye);
  }
  // Legs on hip pivots + sneakers, so walking swings like a human.
  const limbs = {};
  const legGeometry = new THREE.CapsuleGeometry(0.105, 0.34, 3, 8);
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, -0.22, 0);
    const leg = new THREE.Mesh(legGeometry, trousers);
    leg.position.y = -0.26;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.32), shoes);
    shoe.position.set(0, -0.56, -0.05);
    pivot.add(shoe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.34), accent);
    sole.position.set(0, -0.625, -0.05);
    pivot.add(sole);
    root.add(pivot);
    limbs[side < 0 ? 'legL' : 'legR'] = pivot;
  }
  // Arms on shoulder pivots with skin hands.
  const armGeometry = new THREE.CapsuleGeometry(0.075, 0.38, 3, 8);
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.28, 0);
    pivot.rotation.z = side * -0.1;
    const arm = new THREE.Mesh(armGeometry, jacket);
    arm.position.y = -0.26;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skin);
    hand.position.set(side * 0.03, -0.56, 0);
    pivot.add(hand);
    root.add(pivot);
    limbs[side < 0 ? 'armL' : 'armR'] = pivot;
  }
  root.userData.limbs = limbs;
  root.userData.torso = torso;
  root.userData.head = head;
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
    this.#animateWalk(moving ? speed * magnitude : 0, dt);
    this.syncVisual();
  }

  /** Natural human gait: leg swing, opposite arm swing, hip bob, lean. */
  #animateWalk(speed, dt) {
    const limbs = this.avatar.userData.limbs;
    if (!limbs) return;
    this.walkPhase = (this.walkPhase || 0) + dt * (2.2 + speed * 1.55);
    const amount = Math.min(1, speed / 3.2);
    this.walkAmount = ((this.walkAmount || 0) + (amount - (this.walkAmount || 0)) * Math.min(1, dt * 8));
    const a = this.walkAmount;
    const swing = Math.sin(this.walkPhase) * 0.62 * a;
    limbs.legL.rotation.x = swing;
    limbs.legR.rotation.x = -swing;
    limbs.armL.rotation.x = -swing * 0.8;
    limbs.armR.rotation.x = swing * 0.8;
    this.bobY = Math.abs(Math.cos(this.walkPhase)) * 0.05 * a;
    this.avatar.rotation.x = 0.06 * a;
    if (this.avatar.userData.torso) {
      this.avatar.userData.torso.rotation.y = Math.sin(this.walkPhase) * 0.07 * a;
    }
  }

  syncVisual() {
    const p = this.body.translation();
    this.avatar.position.set(p.x, p.y + (this.bobY || 0), p.z);
    this.avatar.rotation.y = this.yaw;
  }

  /** Place the avatar at an interpolated render transform. */
  setVisualTransform({ x, y, z, yaw }) {
    this.avatar.position.set(x, y + (this.bobY || 0), z);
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
