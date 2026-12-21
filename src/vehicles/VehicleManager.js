import * as THREE from 'three';
import { RAPIER } from '../physics/PhysicsWorld.js';
import { Groups } from '../physics/CollisionManager.js';
import { WORLD } from '../config/WorldConfig.js';
import { clampSpeedMultiplier } from '../player/MovementConfig.js';
import { DynamicCar } from './DynamicCar.js';
import { Plane } from './Plane.js';
import { heightAt } from '../world/island/TerrainHeight.js';
import { secondIslandHeightAt } from '../world/second-island/SecondIsland.js';
import { isOnRoad } from '../world/roads/RoadSegments.js';

/** Surface height a car spawns on, so its tyres start exactly at
 *  ground level wherever it is parked: road top on asphalt, marble
 *  plateau height off-road, and the raised Green Island landing
 *  (6.45 m — spawning that car at city height buried it underground). */
export function spawnGroundY(x, z) {
  if (x > 700) return secondIslandHeightAt(x, z);
  return isOnRoad(x, z) ? WORLD.roads.surfaceY : heightAt(x, z);
}

function wheel(group, x, y, z, radius) {
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.19, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.96 }));
  tire.rotation.y = Math.PI / 2;
  tire.position.set(x, y, z);
  tire.castShadow = true;
  group.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0xaab6bf, metalness: 0.7, roughness: 0.35 }));
  hub.rotation.z = Math.PI / 2;
  hub.position.set(x, y, z);
  group.add(hub);
}
function createCarVisual() {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x1769aa, metalness: 0.48, roughness: 0.32 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x8db6c9, metalness: 0.35, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.86 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 4.05), paint);
  body.position.y = -0.05; root.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.72, 1.9), glass);
  cabin.position.set(0, 0.57, -0.12); root.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.95), paint);
  roof.position.set(0, 0.97, -0.12); root.add(roof);
  for (const x of [-1.02, 1.02]) for (const z of [-1.32, 1.32]) wheel(root, x, -0.32, z, 0.39);
  for (const x of [-0.72, 0.72]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xfff0c7 }));
    lamp.position.set(x, 0.02, -2.05); root.add(lamp);
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}
function createBikeVisual(color = 0xc73d32) {
  const root = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20252a, roughness: 0.88 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa8b1, metalness: 0.72, roughness: 0.32 });
  wheel(root, 0, -0.34, -0.78, 0.42);
  wheel(root, 0, -0.34, 0.78, 0.42);
  const beam = (a, b, radius, material) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = new THREE.Vector3().subVectors(end, start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true; root.add(mesh);
  };
  beam([0, -0.25, -0.78], [0, 0.28, 0.2], 0.065, frame);
  beam([0, -0.25, 0.78], [0, 0.28, 0.2], 0.065, frame);
  beam([0, 0.28, 0.2], [0, -0.25, 0.78], 0.065, metal);
  beam([0, 0.25, -0.78], [0, 0.76, -0.55], 0.045, metal);
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), frame);
  tank.scale.set(0.8, 0.65, 1.25); tank.position.set(0, 0.47, -0.1); root.add(tank);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.72), dark);
  seat.position.set(0, 0.48, 0.45); root.add(seat);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.76, 8), metal);
  handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.78, -0.7); root.add(handle);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
  lamp.position.set(0, 0.48, -0.82); root.add(lamp);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

class ArcadeVehicle {
  constructor(scene, physics, kind, x, z, yaw = 0, color = 0xc73d32) {
    this.scene = scene; this.physics = physics; this.kind = kind;
    this.yaw = yaw; this.speed = 0; this.lean = 0; this.steerSmooth = 0;
    this.maxSpeed = kind === 'car' ? 16 : 12;
    this.acceleration = kind === 'car' ? 9 : 7;
    this.turnRate = kind === 'car' ? 1.45 : 1.8;
    const half = kind === 'car' ? { x: 1.12, y: 0.55, z: 2.05 } : { x: 0.48, y: 0.48, z: 1.08 };
    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(x, WORLD.roads.surfaceY + half.y, z)
        .setCanSleep(false),
    );
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
        .setFriction(0.65)
        .setCollisionGroups(Groups.vehicle),
      this.body,
    );
    this.controller = physics.world.createCharacterController(0.04);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle(24 * Math.PI / 180);
    this.controller.setMinSlopeSlideAngle(18 * Math.PI / 180);
    this.controller.enableAutostep(0.18, 0.2, true);
    this.controller.enableSnapToGround(0.5);
    this.visual = createBikeVisual(color);
    this.visual.name = kind === 'car' ? 'PlayerCar' : 'PlayerBike';
    this.scene.add(this.visual);
    this.syncVisual();
  }

  update(input, delta, multiplier) {
    const dt = Math.min(delta, 0.05);
    const steering = THREE.MathUtils.clamp(input.moveX || 0, -1, 1);
    let throttle = input.accelerator ? 1 : (input.moveY || 0);
    if (input.brake) throttle = -1;
    const speedScale = clampSpeedMultiplier(multiplier);
    const maxSpeed = this.maxSpeed * speedScale;
    if (throttle > 0) this.speed = Math.min(maxSpeed, this.speed + throttle * this.acceleration * speedScale * dt);
    else if (throttle < 0) this.speed = Math.max(-maxSpeed * 0.35, this.speed + throttle * this.acceleration * 1.6 * dt);
    else this.speed *= Math.exp(-1.45 * dt);
    if (Math.abs(this.speed) < 0.08) this.speed = 0;

    const steerFactor = Math.min(1, Math.abs(this.speed) / 3.2);
    this.steerSmooth += (steering - this.steerSmooth) * Math.min(1, dt * 7);
    this.yaw -= this.steerSmooth * this.turnRate * steerFactor * dt * (this.speed < 0 ? -1 : 1);
    this.lean += ((this.steerSmooth * Math.min(1, Math.abs(this.speed) / 10) * 0.45) - this.lean)
      * Math.min(1, dt * 5);
    const forwardX = -Math.sin(this.yaw), forwardZ = -Math.cos(this.yaw);
    const desired = { x: forwardX * this.speed * dt, y: -3 * dt, z: forwardZ * this.speed * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const corrected = this.controller.computedMovement();
    const p = this.body.translation();
    this.body.setNextKinematicTranslation({ x: p.x + corrected.x, y: p.y + corrected.y, z: p.z + corrected.z });
    this.body.setNextKinematicRotation({
      x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2),
    });
    const wanted = Math.hypot(desired.x, desired.z);
    const moved = Math.hypot(corrected.x, corrected.z);
    if (wanted > 0.01 && moved < wanted * 0.35) this.speed *= 0.25;
    this.syncVisual();
  }

  syncVisual() {
    const p = this.body.translation();
    this.visual.position.set(p.x, p.y + (this.kind === 'bike' ? 0.36 : 0), p.z);
    this.visual.rotation.set(0, this.yaw, this.lean || 0);
  }

  /** Place the vehicle visual at an interpolated render transform. */
  setVisualTransform({ x, y, z, yaw }) {
    this.visual.position.set(x, y + (this.kind === 'bike' ? 0.36 : 0), z);
    this.visual.rotation.set(0, yaw, this.lean || 0);
  }

  get position() { return this.body.translation(); }
  get cameraTarget() {
    const p = this.body.translation();
    return { x: p.x, y: p.y + 0.85, z: p.z };
  }

  dispose() {
    this.physics.world.removeCharacterController(this.controller);
    this.physics.world.removeRigidBody(this.body);
    this.scene.remove(this.visual);
  }
}

export class VehicleManager {
  constructor(scene, physics) {
    const car = (x, z, yaw, style) =>
      new DynamicCar(scene, physics, x, z, yaw, style, spawnGroundY(x, z));
    this.vehicles = [
      // 4 distinct modern cars
      car(9.5, -123, 0, 'sports'),
      car(360, -140, 0, 'supercar'),
      car(30, 190, Math.PI, 'sedan'),
      car(380, 4, -Math.PI / 2, 'suv'),
      // 4 more cars where bikes used to be (bikes removed)
      car(-30, -30, Math.PI / 4, 'supercar'),
      // Was (360, 140): inside Tokyo Tower's plaza platform collider
      // (top 4.5 m), so the car spawned buried and got ejected upward.
      car(320, 110, 0, 'sports'),
      car(1010, -8, -Math.PI / 2, 'suv'),
      car(-260, 30, 0, 'sedan'),
      // Flyable planes: Green Island Airport and Fairyland Airport.
      new Plane(scene, 1240, -165, Math.PI, 0x37c8e8),
      new Plane(scene, 335, 5165, 0, 0xff5d8f),
    ];
  }
  nearest(position, maxDistance = 6.5) {
    let best = null, bestDistance = maxDistance;
    for (const vehicle of this.vehicles) {
      const p = vehicle.position;
      const distance = Math.hypot(p.x - position.x, p.z - position.z);
      const limit = vehicle.kind === 'plane' ? 16 : maxDistance;
      if (distance < limit && distance < bestDistance + (vehicle.kind === 'plane' ? 10 : 0)) { best = vehicle; bestDistance = distance; }
    }
    return best;
  }
  dispose() { for (const vehicle of this.vehicles) vehicle.dispose(); }
}
