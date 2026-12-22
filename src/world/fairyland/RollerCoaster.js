import * as THREE from 'three';
import { FAIRYLAND } from './Fairyland.js';

/**
 * Working roller coaster: a long closed track with a lift hill, big
 * first drop, banked turns, hills and a helix. The train's speed comes
 * from energy (fast in the valleys, slow on the crests), the lift hill
 * is chain-driven at constant speed, and the player can board at the
 * station and ride a full lap.
 */
const CENTER = { x: 0, z: FAIRYLAND.centerZ - 40 };
const GROUND = FAIRYLAND.plateauHeight;

/** Priyanshu asked for the coaster 5x faster (2026-12-21, reduced
 *  from 10x, then 7x, the same day): every speed below — start,
 *  lift chain, energy target, minimum rolling speed and the cap —
 *  is the original realistic value times this.
 *  Max ~737 km/h, lift 126 km/h, lap ~19.6 s. Tune here. */
export const COASTER_SPEED_MULTIPLIER = 5;

// Track control points (angle degrees around centre, radius, height).
const PROFILE = [
  [270, 250, 12], // station (north side, near bridge landing)
  [300, 255, 14],
  [330, 250, 30], // lift hill climbing
  [0, 245, 62],
  [30, 240, 96],  // crest
  [58, 250, 22],  // big first drop
  [85, 265, 40],
  [112, 240, 16],
  [140, 255, 52], // second hill
  [168, 235, 18],
  [192, 215, 44], // helix in
  [214, 185, 58],
  [236, 205, 30],
  [252, 235, 16],
];

export function coasterCurve() {
  const points = PROFILE.map(([deg, radius, height]) => {
    const a = (deg * Math.PI) / 180;
    return new THREE.Vector3(
      CENTER.x + Math.cos(a) * radius, height, CENTER.z + Math.sin(a) * radius);
  });
  return new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.35);
}

export class RollerCoaster {
  constructor(scene) {
    this.curve = coasterCurve();
    this.length = this.curve.getLength();
    // Precomputed arc-length samples: getPointAt per frame is too slow.
    this.samples = this.curve.getSpacedPoints(1600);
    this.u = 0; // station
    this.speed = 0;
    this.state = 'station'; // station | riding
    this.lapDistance = 0;
    this.station = this.pointAt(0);
    this.#buildTrack(scene);
    this.#buildTrain(scene);
    this.#placeTrain();
  }

  pointAt(u) {
    const n = this.samples.length - 1;
    const f = (((u % 1) + 1) % 1) * n;
    const i = Math.floor(f);
    return this.samples[i].clone().lerp(this.samples[(i + 1) % (n + 1)] ?? this.samples[0], f - i);
  }

  tangentAt(u) {
    const a = this.pointAt(u - 0.0015);
    const b = this.pointAt(u + 0.0015);
    return b.sub(a).normalize();
  }

  #buildTrack(scene) {
    const group = new THREE.Group();
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xff2e88, roughness: 0.35, metalness: 0.5, emissive: 0x55002a });
    // Two rails offset sideways from the centreline.
    const samples = 420;
    for (const side of [-0.75, 0.75]) {
      const pts = [];
      for (let i = 0; i < samples; i++) {
        const u = i / samples;
        const p = this.pointAt(u);
        const t = this.tangentAt(u);
        const sideV = new THREE.Vector3(-t.z, 0, t.x).normalize();
        pts.push(p.clone().addScaledVector(sideV, side));
      }
      const railCurve = new THREE.CatmullRomCurve3(pts, true);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 640, 0.14, 8, true), railMat);
      rail.castShadow = true;
      group.add(rail);
    }
    // Sleepers + supports, instanced.
    const sleeperCount = 260;
    const sleepers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.1, 0.14, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x5b3a8a, roughness: 0.8 }), sleeperCount);
    const supportCount = 110;
    const supports = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.42, 1, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8e2f4, roughness: 0.7 }), supportCount);
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < sleeperCount; i++) {
      const u = i / sleeperCount;
      const p = this.pointAt(u);
      const t = this.tangentAt(u);
      quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.clone().setY(0).normalize());
      m4.compose(new THREE.Vector3(p.x, p.y - 0.22, p.z), quat, new THREE.Vector3(1, 1, 1));
      sleepers.setMatrixAt(i, m4);
    }
    for (let i = 0; i < supportCount; i++) {
      const u = i / supportCount;
      const p = this.pointAt(u);
      const h = Math.max(1, p.y - GROUND);
      m4.compose(
        new THREE.Vector3(p.x, GROUND + h / 2, p.z),
        new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
      supports.setMatrixAt(i, m4);
    }
    group.add(sleepers, supports);
    // Station platform + canopy.
    const platMat = new THREE.MeshStandardMaterial({ color: 0x8a6fd6, roughness: 0.7 });
    const platform = new THREE.Mesh(new THREE.BoxGeometry(16, 1, 7), platMat);
    platform.position.set(this.station.x, this.station.y - 1.1, this.station.z - 4.6);
    platform.castShadow = platform.receiveShadow = true;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(11, 4.5, 4),
      new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.6 }));
    canopy.position.set(this.station.x, this.station.y + 7.5, this.station.z - 4.6);
    canopy.rotation.y = Math.PI / 4;
    canopy.castShadow = true;
    group.add(platform, canopy);
    scene.add(group);
  }

  #buildTrain(scene) {
    this.cars = [];
    const colors = [0xff2e88, 0xff8c42, 0xffd166, 0x37c8e8, 0x8a6fd6];
    for (let i = 0; i < 5; i++) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.75, 3.1),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.35, metalness: 0.3 }));
      body.position.y = 0.55;
      body.castShadow = true;
      const nose = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 16, 12),
        body.material);
      nose.scale.set(1, 0.5, 1.1);
      nose.position.set(0, 0.5, -1.55);
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.7, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.9 }));
      seat.position.set(0, 1.05, 1.15);
      car.add(body, nose, seat);
      scene.add(car);
      this.cars.push(car);
    }
  }

  #placeTrain() {
    const spacing = 3.6 / this.length;
    this.cars.forEach((car, i) => {
      const u = ((this.u - i * spacing) % 1 + 1) % 1;
      const p = this.pointAt(u);
      const t = this.tangentAt(u);
      car.position.copy(p);
      car.lookAt(p.clone().add(t));
      // Bank into turns by track curvature.
      const t2 = this.tangentAt((u + 0.004) % 1);
      const turn = (t.x * t2.z - t.z * t2.x) * 60;
      car.rotateZ(THREE.MathUtils.clamp(turn, -0.7, 0.7));
    });
    const head = this.pointAt(this.u);
    this.position = head;
    this.tangent = this.tangentAt(this.u);
  }

  distanceToStation(position) {
    return Math.hypot(position.x - this.station.x, position.z - (this.station.z - 4.6));
  }

  startRide() {
    if (this.state !== 'station') return false;
    this.state = 'riding';
    this.lapDistance = 0;
    this.speed = 4 * COASTER_SPEED_MULTIPLIER;
    return true;
  }

  /** Advance on the fixed step. Returns true when the lap finishes. */
  update(dt) {
    if (this.state !== 'riding') return false;
    const p = this.pointAt(this.u);
    const onLift = this.lapDistance < this.length * 0.24 && p.y < 94;
    // Approach rates scale too: the whole ride is time-scaled by the
    // multiplier, so the speed-vs-distance profile is identical to the
    // original, just covered that many times faster (without this the
    // smoothing lags in space and max speed undershoots).
    if (onLift) {
      this.speed += (7 * COASTER_SPEED_MULTIPLIER - this.speed)
        * Math.min(1, dt * 1.5 * COASTER_SPEED_MULTIPLIER);
    } else {
      // Energy: v from height below the 96 m crest, min rolling speed
      // (sqrt(36) = 6 m/s), capped — all scaled by the multiplier.
      const target = Math.sqrt(Math.max(36, 2 * 9.81 * (98 - p.y)))
        * COASTER_SPEED_MULTIPLIER;
      this.speed += (Math.min(target, 42 * COASTER_SPEED_MULTIPLIER) - this.speed)
        * Math.min(1, dt * 2.2 * COASTER_SPEED_MULTIPLIER);
    }
    const step = this.speed * dt;
    this.lapDistance += step;
    this.u = (this.u + step / this.length) % 1;
    this.#placeTrain();
    // >= (not a window) so even a ~3.5 m step at top speed (210 m/s
    // at 60 Hz) can never overshoot-skip the station stop.
    if (this.lapDistance >= this.length - 2) {
      this.u = 0;
      this.speed = 0;
      this.state = 'station';
      this.#placeTrain();
      return true;
    }
    return false;
  }
}
