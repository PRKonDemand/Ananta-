import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER } from '../physics/PhysicsWorld.js';
import { CollisionLayer, Groups, interactionGroups } from '../physics/CollisionManager.js';
import { WORLD } from '../config/WorldConfig.js';
import { clampSpeedMultiplier } from '../player/MovementConfig.js';
import {
  CAR, SURFACES, aeroDrag, clampTyreForce, drivetrainForce, maxSteerAtSpeed,
  rollingResistanceForce, suspensionForce,
} from './CarPhysics.js';
import { isOnRoad } from '../world/roads/RoadSegments.js';

/** Surface for a wheel contact. The city plateau is marble ground now
 * (grass was removed), so it drives like road; only coast/hill terrain
 * is loose grass. Elevated decks and Fairyland count as road, and the
 * seabed is its own grippy underwater surface. */
export function surfaceAt(x, y, z) {
  if (y < -0.5) return SURFACES.underwater;
  if (y > 4.2 || isOnRoad(x, z, 2.4)) return SURFACES.road;
  if (Math.hypot(x, z) <= 540 && z < 1000) return SURFACES.road; // marble plateau
  return SURFACES.grass;
}

/**
 * Dynamic raycast car: a real Rapier rigid body held up by four
 * spring-damper suspension rays, driven through a gearbox, slowed by
 * aero drag + rolling resistance, and gripping through a friction
 * circle whose limit follows suspension load — so acceleration,
 * braking and cornering visibly transfer weight (pitch/roll) and
 * change grip, Asphalt-style but physics-driven.
 */
const WHEEL_LOCAL = [
  { x: -0.95, z: -1.35, front: true },
  { x: 0.95, z: -1.35, front: true },
  { x: -0.95, z: 1.35, front: false },
  { x: 0.95, z: 1.35, front: false },
];

// The tyre must sit proud of the body shell. The physics wheel track is
// x=±0.95 and the body half-width is 0.97, so drawing the visual wheel at
// the physics x buried most of the tyre inside the body — only a black
// sliver showed under the sill. The visual wheel is therefore offset
// outward and made wider, with a bright rim face and spokes on the outer
// side so the whole tyre reads clearly against dark asphalt.
export const WHEEL_VISUAL = { x: 1.04, tyreWidth: 0.36, bodyHalfWidth: 0.97 };

/** Body-centre height above the surface when the car rests on its
 *  suspension: attach point (+0.05) + ray length at equilibrium
 *  (restLength 0.45 + wheelRadius 0.36 − static compression ~0.09)
 *  puts the body 0.67 m up and every tyre bottom exactly on the
 *  surface. Spawning at this height (not above it) means the car is
 *  at ground level from the first frame — no drop, no float. */
export const CAR_REST_BODY_HEIGHT = 0.67;
/** Static suspension compression under the car's own weight (m). */
export const CAR_REST_COMPRESSION = (CAR.mass * 9.81 / 4) / CAR.suspensionStiffness;

/** Merge a group's direct mesh children by shared material into one mesh
 *  per material, baking each child's transform into its geometry. The car
 *  was 87 meshes (10 spokes per wheel, every trim piece separate); with
 *  8 cars that was ~700 draw calls before the shadow pass. Merged, a car
 *  is ~14 meshes with identical visuals. Non-mesh children (wheel groups)
 *  pass through untouched. */
function mergeMeshesByMaterial(group) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map();
  const passthrough = [];
  for (const child of [...group.children]) {
    if (!child.isMesh) { passthrough.push(child); continue; }
    const geometry = child.geometry.index
      ? child.geometry.toNonIndexed() : child.geometry.clone();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute('uv',
        new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    }
    geometry.applyMatrix4(child.matrixWorld);
    const key = child.material.uuid;
    if (!byMaterial.has(key)) byMaterial.set(key, { material: child.material, geometries: [] });
    byMaterial.get(key).geometries.push(geometry);
  }
  group.clear();
  for (const { material, geometries } of byMaterial.values()) {
    group.add(new THREE.Mesh(mergeGeometries(geometries, false), material));
  }
  for (const child of passthrough) group.add(child);
  return group;
}

function createWheelVisual(side) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, WHEEL_VISUAL.tyreWidth, 28),
    new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.92 }));
  tire.rotation.z = Math.PI / 2;
  // Rim, spokes and hub share one material so they merge into one mesh.
  const spokeMaterial = new THREE.MeshStandardMaterial({
    color: 0x101317, metalness: 0.75, roughness: 0.3,
  });
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, WHEEL_VISUAL.tyreWidth + 0.02, 20),
    spokeMaterial);
  rim.rotation.z = Math.PI / 2;
  spin.add(tire, rim);
  // Ten spokes + hub on the outer face.
  for (let i = 0; i < 10; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.045), spokeMaterial);
    spoke.position.x = side * (WHEEL_VISUAL.tyreWidth / 2 + 0.015);
    spoke.rotation.x = (i / 10) * Math.PI * 2;
    spin.add(spoke);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), spokeMaterial);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = side * (WHEEL_VISUAL.tyreWidth / 2 + 0.02);
  spin.add(hub);
  mergeMeshesByMaterial(spin); // tyre + merged rim/spokes/hub = 2 meshes
  group.userData.spin = spin;
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return group;
}


/** Curved car shell: smooth side profile extruded across the width with
 *  bevelled edges, so no corner reads as a square box. */
function curvedShell(points, width, material) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    shape.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  shape.lineTo(points[points.length - 1][0], points[points.length - 1][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.24, bevelEnabled: true, bevelThickness: 0.12,
    bevelSize: 0.11, bevelSegments: 4, curveSegments: 24,
  });
  geo.translate(0, 0, -(width - 0.24) / 2);
  geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, material);
}

export const CAR_STYLES = {
  sports: { color: 0xf0441e, bodyH: 0.5, cabinH: 0.55, spoiler: true, name: 'Sports' },
  supercar: { color: 0xd61f2c, bodyH: 0.42, cabinH: 0.45, spoiler: true, name: 'Supercar' },
  sedan: { color: 0x14181d, bodyH: 0.58, cabinH: 0.62, spoiler: false, name: 'Sedan' },
  suv: { color: 0xf2f4f6, bodyH: 0.78, cabinH: 0.8, spoiler: false, name: 'SUV' },
};

export function createCarVisual(styleName = 'sports') {
  const style = CAR_STYLES[styleName] ?? CAR_STYLES.sports;
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide,
    color: style.color, metalness: 0.55, roughness: 0.14, envMapIntensity: 1.4,
  });
  const glass = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide,
    color: 0x10161d, metalness: 0.4, roughness: 0.12,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xffffff, metalness: 0.9, roughness: 0.25 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xdff2ff });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  // Curved GT body: long sloping bonnet, rounded nose and tail, no boxes.
  const body = curvedShell([
    [-2.62, -0.18], [-2.66, 0.02], [-2.45, 0.18], [-1.7, 0.3], [-0.7, 0.38],
    [0.4, 0.42], [1.5, 0.44], [2.05, 0.4], [2.2, 0.22], [2.2, -0.05],
    [2.05, -0.24], [1.2, -0.3], [-1.2, -0.3], [-2.35, -0.26],
  ], WHEEL_VISUAL.bodyHalfWidth * 2, paint);
  const softTopMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95, side: THREE.DoubleSide });
  const cabin = curvedShell([
    [-0.55, 0.36], [-0.3, 0.72], [0.05, 0.9], [0.75, 0.93], [1.25, 0.82],
    [1.6, 0.52], [1.68, 0.38], [0.6, 0.34], [-0.3, 0.34],
  ], 1.52, softTopMat);
  const roof = cabin;
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.42), dark);
  spoiler.position.set(0, 0.72, 2.05);
  spoiler.rotation.x = -0.18;
  root.add(body, cabin);
  if (style.spoiler) root.add(spoiler);
  for (const x of [-0.7, 0.7]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.08), dark);
    strut.position.set(x, 0.5, 2.0);
    root.add(strut);
    const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14),
      headlightMat);
    headlight.scale.set(0.95, 0.26, 0.42);
    headlight.rotation.y = Math.sign(x) * -0.35;
    headlight.position.set(x * 0.92, 0.13, -2.48);
    root.add(headlight);
    const taillight = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14),
      taillightMat);
    taillight.scale.set(1.2, 0.3, 0.45);
    taillight.rotation.y = Math.sign(x) * 0.3;
    taillight.position.set(x, 0.24, 2.12);
    root.add(taillight);
  }
  // Modern EV detailing: sloped windshield, glass canopy slope at rear,
  // front splitter + grille, side skirts, mirrors, diffuser, exhausts.
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.09, 0.55), dark);
  splitter.position.set(0, -0.28, -2.45);
  root.add(splitter);
  const grille = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), dark);
  grille.scale.set(1.35, 0.32, 0.3);
  grille.position.set(0, -0.1, -2.55);
  root.add(grille);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, 0.3), dark);
  diffuser.position.set(0, -0.22, 2.18);
  root.add(diffuser);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.34), paint);
  fin.position.set(0, 0.96, 0.85);
  root.add(fin);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 2.5), dark);
    skirt.position.set(side * 0.99, -0.24, 0);
    root.add(skirt);
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 2.9), chrome);
    crease.position.set(side * 0.985, 0.28, 0);
    root.add(crease);
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), dark);
    mirrorArm.position.set(side * 0.92, 0.62, -0.72);
    root.add(mirrorArm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.26), paint);
    mirror.position.set(side * 1.05, 0.64, -0.72);
    root.add(mirror);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 12),
      chrome);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 0.62, -0.2, 2.32);
    root.add(exhaust);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.55), dark);
    vent.position.set(side * 0.985, 0.12, -0.72);
    root.add(vent);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), dark);
    handle.scale.set(0.35, 0.45, 1.6);
    handle.position.set(side * 0.99, 0.3, 0.75);
    root.add(handle);
    const intake = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), dark);
    intake.scale.set(0.3, 0.75, 1.5);
    intake.position.set(side * 0.97, 0.02, 1.05);
    root.add(intake);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 1.65), chrome);
    trim.position.set(side * 0.77, 0.82, 0.58);
    root.add(trim);
  }
  // Dark wheel-arch flares frame each tyre so it reads as a wheel well,
  // not a black blob under the body.
  for (const wheel of WHEEL_LOCAL) {
    const side = Math.sign(wheel.x);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.065, 8, 20, Math.PI), dark);
    arch.position.set(side * WHEEL_VISUAL.bodyHalfWidth, -0.3, wheel.z);
    arch.rotation.y = Math.PI / 2;
    root.add(arch);
  }
  mergeMeshesByMaterial(root); // ~35 body/detail meshes -> one per material
  const wheels = WHEEL_LOCAL.map((wheel) => {
    const visual = createWheelVisual(Math.sign(wheel.x));
    visual.position.set(Math.sign(wheel.x) * WHEEL_VISUAL.x, -0.31, wheel.z);
    root.add(visual);
    return visual;
  });
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, wheels };
}

export class DynamicCar {
  constructor(scene, physics, x, z, yaw = 0, styleName = 'sports',
    groundY = WORLD.roads.surfaceY) {
    this.scene = scene;
    this.physics = physics;
    this.kind = 'car';
    this.styleName = styleName;
    this.gear = 0;
    this.rpm = CAR.idleRpm;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    // Start at static compression: starting at 0 makes the first
    // suspension update read a huge compression velocity and the
    // damper kicks the car upward.
    this.prevCompression = [0, 0, 0, 0].fill(CAR_REST_COMPRESSION);
    this.wheelLoad = [0, 0, 0, 0];
    this.groundedWheels = 0;

    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, groundY + CAR_REST_BODY_HEIGHT, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setLinearDamping(0.02)
        .setAngularDamping(0.6)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    // Chassis collider with low centre of mass for stable weight transfer.
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.95, 0.42, 2.1)
        .setTranslation(0, 0.02, 0)
        .setDensity(CAR.mass / (1.9 * 0.84 * 4.2))
        .setFriction(0.1)
        .setCollisionGroups(Groups.vehicle),
      this.body,
    );
    const { root, wheels } = createCarVisual(styleName);
    this.visual = root;
    this.visual.name = 'PlayerCar';
    this.headlight = new THREE.SpotLight(0xfff2cc, 0, 55, 0.42, 0.55, 1.2);
    this.headlight.position.set(0, 0.35, -2.4);
    this.headlight.target.position.set(0, -0.4, -26);
    this.visual.add(this.headlight, this.headlight.target);
    this.wheelVisuals = wheels;
    this.scene.add(this.visual);
    this.syncVisual();
  }

  get position() { return this.body.translation(); }

  get quaternion() { return this.body.rotation(); }

  /** Heading yaw derived from the body quaternion. */
  get yaw() {
    const q = this.body.rotation();
    const forward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
    return Math.atan2(-forward.x, -forward.z);
  }

  /** Forward speed (m/s), signed. */
  get speed() {
    const v = this.body.linvel();
    const q = this.body.rotation();
    const forward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
    return v.x * forward.x + v.y * forward.y + v.z * forward.z;
  }

  get cameraTarget() {
    const p = this.body.translation();
    return { x: p.x, y: p.y + 0.85, z: p.z };
  }

  update(input, delta, multiplier) {
    const dt = Math.min(delta, 1 / 30);
    const speedScale = clampSpeedMultiplier(multiplier);
    const body = this.body;
    const q = body.rotation();
    // Pooled temp vectors: no object creation inside the animation loop
    // (GC pauses are a classic source of frame drops/camera stutter).
    if (!this._temps) {
      this._temps = {
        quat: new THREE.Quaternion(), up: new THREE.Vector3(),
        forward: new THREE.Vector3(), right: new THREE.Vector3(),
        tmp: new THREE.Vector3(), attach: new THREE.Vector3(),
        contact: new THREE.Vector3(), wheelForward: new THREE.Vector3(),
        wheelRight: new THREE.Vector3(), pv: new THREE.Vector3(),
        impulsePool: Array.from({ length: 8 }, () => ({
          impulse: new THREE.Vector3(), contact: new THREE.Vector3(),
        })),
      };
    }
    const T = this._temps;
    const quat = T.quat.set(q.x, q.y, q.z, q.w);
    const up = T.up.set(0, 1, 0).applyQuaternion(quat);
    const forward = T.forward.set(0, 0, -1).applyQuaternion(quat);
    const right = T.right.set(1, 0, 0).applyQuaternion(quat);
    const velocity = body.linvel();
    const speed = this.speed;

    // Steering: smoothed, speed-sensitive angle.
    const steerInput = THREE.MathUtils.clamp(input.moveX || 0, -1, 1);
    const targetSteer = -steerInput * maxSteerAtSpeed(speed);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 24); // fast steering response

    // Throttle / brake / reverse.
    let throttle = input.accelerator ? 1 : Math.max(0, input.moveY || 0);
    const brakeInput = input.brake || (input.moveY || 0) < -0.1;
    let driveForce = 0;
    let brakeForce = 0;
    if (brakeInput) {
      if (speed > 0.5) {
        brakeForce = CAR.brakeForce;
        throttle = 0;
      } else {
        // Reverse gear.
        const reverseRpm = Math.max(CAR.idleRpm,
          Math.abs(speed) / CAR.wheelRadius * CAR.reverseGear * CAR.finalDrive * 9.55);
        driveForce = -Math.min(9000, 260 * CAR.reverseGear * CAR.finalDrive)
          * Math.min(1, reverseRpm / 3000 + 0.4);
        this.rpm = reverseRpm;
      }
    } else if (throttle > 0) {
      const drive = drivetrainForce(speed, throttle * speedScale, this.gear);
      driveForce = drive.force;
      this.gear = drive.gear;
      this.rpm = drive.rpm;
    } else {
      this.rpm = Math.max(CAR.idleRpm, this.rpm - dt * 3000);
    }

    // Underwater driving: gentle buoyancy (car stays on the seabed,
    // wheels keep grip), extra water drag, and upright stabilisation.
    const bodyPos = body.translation();
    if (bodyPos.y < 0.2) {
      const depth = Math.min(1, (0.2 - bodyPos.y) / 2);
      body.applyImpulse({ x: 0, y: CAR.mass * 9.81 * 0.55 * depth * dt, z: 0 }, true);
      const v = body.linvel();
      body.applyImpulse({
        x: -v.x * CAR.mass * 0.25 * depth * dt, y: 0,
        z: -v.z * CAR.mass * 0.25 * depth * dt,
      }, true);
    }
    // Anti-stuck: throttle held but barely moving (railing/kerb/stall)
    // for a moment -> gentle forward+up nudge so the car frees itself
    // instead of grinding against an obstacle forever.
    if (throttle > 0 && Math.abs(speed) < 0.8 && this.groundedWheels > 0) {
      this.stuckTime = (this.stuckTime || 0) + dt;
      if (this.stuckTime > 0.9) {
        const nudge = T.tmp.copy(forward).multiplyScalar(CAR.mass * 2.2 * dt);
        body.applyImpulse({ x: nudge.x, y: CAR.mass * 1.1 * dt, z: nudge.z }, true);
      }
    } else {
      this.stuckTime = 0;
    }

    // Aerodynamic drag + rolling resistance at the centre of mass.
    const centreSurface = surfaceAt(
      body.translation().x, body.translation().y - 0.7, body.translation().z);
    const drag = aeroDrag(speed)
      + rollingResistanceForce(speed, CAR.mass * 9.81) * centreSurface.rollingScale;
    const dragImpulse = T.tmp.copy(forward).multiplyScalar(-drag * dt);
    body.applyImpulse({ x: dragImpulse.x, y: 0, z: dragImpulse.z }, true);

    // Per-wheel suspension + tyre forces.
    const rayGroups = interactionGroups(
      CollisionLayer.VEHICLE, CollisionLayer.WORLD | CollisionLayer.DYNAMIC);
    this.groundedWheels = 0;
    const compressions = [0, 0, 0, 0];
    // Compute every wheel force from the SAME body state, then apply:
    // applying impulses wheel-by-wheel made later wheels see a changed
    // velocity, which biased the car to veer left with zero steering.
    const pendingImpulses = T.impulsePool; let pendingCount = 0;
    WHEEL_LOCAL.forEach((wheel, i) => {
      const bt = body.translation();
      const attach = T.attach.set(wheel.x, 0.05, wheel.z).applyQuaternion(quat)
        .add(T.tmp.set(bt.x, bt.y, bt.z));
      const ray = new RAPIER.Ray(
        { x: attach.x, y: attach.y, z: attach.z },
        { x: -up.x, y: -up.y, z: -up.z },
      );
      const maxLength = CAR.suspensionRestLength + CAR.wheelRadius;
      const hit = this.physics.world.castRay(
        ray, maxLength, true, undefined, rayGroups, undefined, body.handle);
      if (!hit) {
        this.prevCompression[i] = 0;
        this.wheelLoad[i] = 0;
        return;
      }
      this.groundedWheels++;
      const compression = maxLength - hit.timeOfImpact;
      compressions[i] = compression;
      const compressionVelocity = (compression - this.prevCompression[i]) / dt;
      this.prevCompression[i] = compression;
      const contactPoint = T.contact.copy(attach).addScaledVector(up, -hit.timeOfImpact);
      const surface = surfaceAt(contactPoint.x, contactPoint.y, contactPoint.z);
      const load = suspensionForce(
        compression, compressionVelocity * surface.suspensionDampingScale);
      this.wheelLoad[i] = load;
      const contact = contactPoint;

      // Suspension force along body up at the contact patch: this is
      // what creates pitch under braking and roll in corners.
      const slot = pendingImpulses[pendingCount++];
      slot.impulse.copy(up).multiplyScalar(load * dt);
      slot.contact.copy(contact);

      // Tyre forces in wheel frame (front wheels steered).
      const steer = wheel.front ? this.steerAngle : 0;
      const wheelForward = T.wheelForward.copy(forward).applyAxisAngle(up, steer);
      const wheelRight = T.wheelRight.copy(right).applyAxisAngle(up, steer);
      const pointVelocity = body.velocityAtPoint({ x: contact.x, y: contact.y, z: contact.z });
      const pv = T.pv.set(pointVelocity.x, pointVelocity.y, pointVelocity.z);
      const longitudinalSpeed = pv.dot(wheelForward);
      const lateralSpeed = pv.dot(wheelRight);

      let longitudinal = 0;
      // Rear-wheel drive on asphalt; off-road AWD assist sends a share
      // of torque to the front wheels so grass/kerbs don't bog the car.
      const frontShare = surface.frontDriveShare;
      longitudinal += driveForce * (wheel.front ? frontShare / 2 : (1 - frontShare) / 2);
      if (brakeForce > 0) {
        longitudinal -= Math.sign(longitudinalSpeed || 1) * brakeForce / 4;
      }
      // Lateral grip: oppose sideways slip, limited by friction circle.
      let lateral = -lateralSpeed * CAR.lateralStiffness * 0.09 * surface.lateralScale;
      const clamped = clampTyreForce(longitudinal, lateral, load, surface.mu);
      longitudinal = clamped.longitudinal;
      lateral = clamped.lateral;

      const tyreSlot = pendingImpulses[pendingCount++];
      tyreSlot.impulse.copy(wheelForward).multiplyScalar(longitudinal * dt)
        .add(T.tmp.copy(wheelRight).multiplyScalar(lateral * dt));
      tyreSlot.contact.copy(contact);
    });
    for (let pi = 0; pi < pendingCount; pi++) {
      const { impulse, contact } = pendingImpulses[pi];
      body.applyImpulseAtPoint(
        { x: impulse.x, y: impulse.y, z: impulse.z },
        { x: contact.x, y: contact.y, z: contact.z }, true);
    }

    // Zero-slip grip: directly cancel sideways velocity at the centre
    // of mass on road/marble so the car never slides sideways, even in
    // a full-lock turn at speed. (Underwater keeps a gentler feel.)
    if (this.groundedWheels >= 3) {
      const v = body.linvel();
      const latVel = v.x * right.x + v.z * right.z;
      const kill = centreSurface.mu >= 1.5 ? 10 : 4;
      const impulse = T.tmp.copy(right).multiplyScalar(-latVel * CAR.mass * Math.min(1, kill * dt));
      body.applyImpulse({ x: impulse.x, y: 0, z: impulse.z }, true);
    }

    // Angular damping: when steering is released, kill yaw rotation
    // quickly so the car straightens immediately instead of continuing
    // to rotate/drift.
    if (Math.abs(steerInput) < 0.05 && this.groundedWheels >= 3) {
      const angVel = body.angvel();
      body.applyTorqueImpulse(
        { x: 0, y: -angVel.y * CAR.mass * 2.4 * dt, z: 0 }, true);
    }

    // Anti-roll bars: torque opposing left/right compression difference.
    for (const [left, rightIndex] of [[0, 1], [2, 3]]) {
      const diff = compressions[left] - compressions[rightIndex];
      if (diff !== 0) {
        const torque = T.tmp.copy(forward).multiplyScalar(
          diff * CAR.antiRollStiffness * CAR.track * 0.5 * dt);
        body.applyTorqueImpulse({ x: torque.x, y: torque.y, z: torque.z }, true);
      }
    }

    // Visuals: wheel travel, steering and spin.
    this.wheelSpin += (speed / CAR.wheelRadius) * dt;
    WHEEL_LOCAL.forEach((wheel, i) => {
      const visual = this.wheelVisuals[i];
      visual.position.set(Math.sign(wheel.x) * WHEEL_VISUAL.x, -0.40 + compressions[i], wheel.z);
      visual.rotation.set(0, wheel.front ? this.steerAngle : 0, 0);
      visual.userData.spin.rotation.x = this.wheelSpin;
    });
    this.syncVisual();
  }

  syncVisual() {
    const p = this.body.translation();
    const q = this.body.rotation();
    this.visual.position.set(p.x, p.y, p.z);
    this.visual.quaternion.set(q.x, q.y, q.z, q.w);
  }

  setVisualTransform({ x, y, z, yaw, quaternion }) {
    this.visual.position.set(x, y, z);
    if (quaternion) {
      this.visual.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    } else {
      this.visual.rotation.set(0, yaw, 0);
    }
  }

  dispose() {
    this.physics.world.removeRigidBody(this.body);
    this.scene.remove(this.visual);
  }
}
