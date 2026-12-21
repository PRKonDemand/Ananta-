import * as THREE from 'three';
import { fairylandHeightAt } from '../world/fairyland/Fairyland.js';
import { secondIslandHeightAt } from '../world/second-island/SecondIsland.js';

/** Flyable plane: throttle, lift from airspeed, banked turns, ground
 *  roll and landing. GAS = throttle up, BRAKE = throttle down,
 *  ◀ ▶ = turn (banked in the air, nose-wheel steering on ground). */
function groundHeightAt(x, z) {
  if (z > 4300) return Math.max(0, fairylandHeightAt(x, z));
  if (x > 700) return Math.max(0, secondIslandHeightAt(x, z));
  const r = Math.hypot(x, z);
  return r < 700 ? 3 : 0;
}

function createPlaneVisual(color = 0xff5d8f) {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xf4f7f9, metalness: 0.35, roughness: 0.28 });
  const accent = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.6 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 26, 18), paint);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 3.1;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 12), paint);
  nose.scale.set(1, 1, 1.8);
  nose.position.set(0, 3.1, -13.5);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 12), dark);
  cockpit.scale.set(0.95, 0.62, 1.7);
  cockpit.position.set(0, 4.15, -10.5);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.7, 7, 14), paint);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 3.8, 16);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.35, 4.6), accent);
  wing.position.set(0, 2.7, -1);
  wing.rotation.z = 0.03;
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.28, 2.6), accent);
  tailWing.position.set(0, 4.6, 17.5);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 3.6), accent);
  fin.position.set(0, 6.6, 17.2);
  root.add(fuselage, nose, cockpit, tailCone, wing, tailWing, fin);
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 4.6, 16), dark);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 7.5, 1.9, -2.2);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.92, 16),
      new THREE.MeshBasicMaterial({ color: 0x0a0e14 }));
    intake.position.set(side * 7.5, 1.9, -4.55);
    intake.rotation.y = Math.PI;
    root.add(engine, intake);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 20), accent);
    stripe.position.set(side * 1.72, 3.3, 0);
    root.add(stripe);
  }
  // Landing gear.
  for (const [x, z] of [[0, -10], [-2.4, 1.5], [2.4, 1.5]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 8), dark);
    leg.position.set(x, 0.95, z);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.55, z);
    root.add(leg, wheel);
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

export class Plane {
  constructor(scene, x, z, yaw = 0, color = 0xff5d8f) {
    this.kind = 'plane';
    this.visual = createPlaneVisual(color);
    this.visual.name = 'PlayerPlane';
    scene.add(this.visual);
    this.position = new THREE.Vector3(x, groundHeightAt(x, z), z);
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.rpm = 900;
    this.gear = 0;
    this.quaternion = new THREE.Quaternion();
    this.syncVisual();
  }

  syncVisual() {
    this.visual.position.copy(this.position);
    const euler = new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ');
    this.quaternion.setFromEuler(euler);
    this.visual.quaternion.copy(this.quaternion);
  }

  setVisualTransform() { this.syncVisual(); }

  update(input, dt, speedMultiplier = 1) {
    if (input.accelerator) this.throttle = Math.min(1, this.throttle + dt * 0.45);
    if (input.brake) this.throttle = Math.max(0, this.throttle - dt * 0.6);
    const groundY = groundHeightAt(this.position.x, this.position.z);
    const airborne = this.position.y > groundY + 0.4;
    const targetSpeed = this.throttle * 95 * speedMultiplier;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (airborne ? 0.35 : 0.55));
    const steer = THREE.MathUtils.clamp(input.moveX || 0, -1, 1);
    if (airborne) {
      this.roll += ((-steer * 0.65) - this.roll) * Math.min(1, dt * 2.4);
      this.yaw -= steer * dt * 0.42 * Math.min(1, this.speed / 45);
    } else {
      this.roll += (0 - this.roll) * Math.min(1, dt * 3);
      this.yaw -= steer * dt * 0.5 * Math.min(1, this.speed / 18);
    }
    // Pitch: climb with throttle above takeoff speed, descend when slow.
    const liftSpeed = 30;
    let targetPitch = 0;
    if (this.speed > liftSpeed) targetPitch = -0.16 * this.throttle + 0.05;
    else if (airborne) targetPitch = 0.12;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 1.6);
    const forward = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch));
    this.position.addScaledVector(forward, this.speed * dt);
    // Vertical: lift vs gravity sink.
    if (airborne && this.speed <= liftSpeed) {
      this.position.y -= 14 * dt; // stall sink
    } else if (this.speed > liftSpeed) {
      const climb = (this.throttle - 0.45) * 9 * Math.min(1, this.speed / 55);
      this.position.y += climb * dt;
    }
    const newGroundY = groundHeightAt(this.position.x, this.position.z);
    if (this.position.y < newGroundY) {
      this.position.y = newGroundY;
      if (this.throttle < 0.25) this.speed = Math.max(0, this.speed - dt * 14);
    }
    this.position.y = Math.min(this.position.y, 900);
    this.rpm = 900 + this.throttle * 5200;
    this.syncVisual();
  }
}
