import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';

/**
 * City traffic: traffic lights at the main intersections (NS/EW phases
 * with yellow) and AI cars driving road loops, stopping at red lights
 * and keeping distance from the car ahead. Cars are simple modern
 * low-poly models with headlights/taillights. Each car carries a
 * kinematic-position-based physics body with one cuboid collider, and
 * each light pole a static cylinder collider, so the player and player
 * vehicles can no longer pass through traffic — while costing no
 * dynamic simulation. Traffic-light parts are instanced (5 draw calls
 * instead of ~180 meshes).
 */
const INTERSECTIONS = [
  [0, 0], [260, 0], [-260, 0], [0, 260], [0, -260],
  [260, 260], [260, -260], [-260, 260], [-260, -260],
];

// Rectangular driving loops on the road network (right-hand lane offset).
const LOOPS = [
  { points: [[3.5, -260], [3.5, 260], [-3.5, 260], [-3.5, -260]] },
  { points: [[-260, 3.5], [260, 3.5], [260, -3.5], [-260, -3.5]] },
  { points: [[263.5, -260], [263.5, 260], [256.5, 260], [256.5, -260]] },
  { points: [[-256.5, -260], [-256.5, 260], [-263.5, 260], [-263.5, -260]] },
];
const CAR_COLORS = [0xd61f2c, 0x1f6fd6, 0xf2f4f6, 0x14181d, 0xf0b429, 0x1faa59, 0x8e44ad, 0xe67e22];

const TRAFFIC_PARTS = [
  // [geometry, materialKey, localPos, localRotZ]
  [() => new THREE.BoxGeometry(1.9, 0.55, 4.2), 'paint', [0, 0.55, 0], 0],
  [() => new THREE.BoxGeometry(1.6, 0.55, 2.0), 'glass', [0, 1.05, 0.1], 0],
  [() => new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16), 'wheel', [-0.98, 0.36, -1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16), 'wheel', [0.98, 0.36, -1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16), 'wheel', [-0.98, 0.36, 1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16), 'wheel', [0.98, 0.36, 1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12), 'rim', [-0.98, 0.36, -1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12), 'rim', [0.98, 0.36, -1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12), 'rim', [-0.98, 0.36, 1.35], Math.PI / 2],
  [() => new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12), 'rim', [0.98, 0.36, 1.35], Math.PI / 2],
  [() => new THREE.BoxGeometry(1.5, 0.14, 0.06), 'head', [0, 0.62, -2.12], 0],
  [() => new THREE.BoxGeometry(1.5, 0.12, 0.06), 'tail', [0, 0.66, 2.12], 0],
];

export class Traffic {
  constructor(scene, physics = null) {
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'Traffic';
    this.phaseTime = 0;
    this.#buildLights();
    this.cars = [];
    let colorIndex = 0;
    LOOPS.forEach((loop, loopIndex) => {
      const count = 4;
      for (let i = 0; i < count; i++) {
        this.cars.push({
          color: CAR_COLORS[colorIndex++ % CAR_COLORS.length],
          loop: loop.points,
          segment: i % loop.points.length,
          t: (i / count + loopIndex * 0.13) % 1,
          speed: 0,
          cruise: 9 + (colorIndex % 4) * 1.6,
          visual: { position: new THREE.Vector3(), rotation: { y: 0 } },
        });
      }
    });
    // One InstancedMesh per part across all traffic cars.
    const materials = {
      paint: new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.3 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x10161d, metalness: 0.4, roughness: 0.15 }),
      wheel: new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xd7dee6, metalness: 0.85, roughness: 0.25 }),
      head: new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
      tail: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
    };
    this.partMeshes = TRAFFIC_PARTS.map(([makeGeo, matKey]) => {
      const mesh = new THREE.InstancedMesh(makeGeo(), materials[matKey], this.cars.length);
      mesh.castShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    });
    const color = new THREE.Color();
    this.cars.forEach((car, i) => {
      this.partMeshes[0].setColorAt(i, color.setHex(car.color));
    });
    if (this.partMeshes[0].instanceColor) {
      this.partMeshes[0].instanceColor.needsUpdate = true;
    }
    this.tempMatrix = new THREE.Matrix4();
    this.tempQuat = new THREE.Quaternion();
    this.tempEuler = new THREE.Euler();
    this.tempPos = new THREE.Vector3();
    this.tempScale = new THREE.Vector3(1, 1, 1);
    if (this.physics) {
      for (const car of this.cars) {
        const body = this.physics.world.createRigidBody(
          RAPIER.RigidBodyDesc.kinematicPositionBased());
        const collider = RAPIER.ColliderDesc.cuboid(0.95, 0.65, 2.1)
          .setTranslation(0, 0.75, 0)
          .setCollisionGroups(Groups.world);
        this.physics.world.createCollider(collider, body);
        car.body = body;
      }
    }
    scene.add(this.group);
    this.#syncCars();
  }

  /** Current light state for a travel axis: 'green' | 'yellow' | 'red'. */
  lightState(axis) {
    const cycle = this.phaseTime % 24;
    if (axis === 'ns') {
      if (cycle < 9) return 'green';
      if (cycle < 11) return 'yellow';
      return 'red';
    }
    if (cycle < 12) return 'red';
    if (cycle < 21) return 'green';
    if (cycle < 23) return 'yellow';
    return 'red';
  }

  #buildLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.6, roughness: 0.4 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
    const placements = [];
    for (const [ix, iz] of INTERSECTIONS) {
      for (const [dx, dz, axis] of [[8, 8, 'ns'], [-8, -8, 'ns'], [8, -8, 'ew'], [-8, 8, 'ew']]) {
        placements.push({ x: ix + dx, z: iz + dz, axis });
      }
    }
    this.lightPlacements = placements;
    const matrix = new THREE.Matrix4();
    const makeInstanced = (geometry, material, y) => {
      const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
      placements.forEach((place, i) => {
        matrix.makeTranslation(place.x, y, place.z);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
      return mesh;
    };
    makeInstanced(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 8), poleMat, 3.06 + 2.7);
    makeInstanced(new THREE.BoxGeometry(0.55, 1.5, 0.55), boxMat, 3.06 + 5.6);
    // One instanced mesh per lamp colour; instance colour toggles on/off.
    this.lampMeshes = {};
    for (const [name, color, dy] of [['red', 0xff2222, 0.48], ['yellow', 0xffbb00, 0], ['green', 0x22dd55, -0.48]]) {
      const mesh = makeInstanced(
        new THREE.SphereGeometry(0.19, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        3.06 + 5.6 + dy);
      mesh.userData.onColor = color;
      this.lampMeshes[name] = mesh;
    }
    this.#syncLamps(true);
    // Static pole colliders: solid to player/vehicles, zero sim cost.
    if (this.physics) {
      for (const place of placements) {
        const desc = RAPIER.ColliderDesc.cylinder(2.7, 0.16)
          .setTranslation(place.x, 3.06 + 2.7, place.z)
          .setCollisionGroups(Groups.world);
        this.physics.world.createCollider(desc);
      }
    }
  }

  #syncLamps(force = false) {
    const states = { ns: this.lightState('ns'), ew: this.lightState('ew') };
    const key = `${states.ns}/${states.ew}`;
    if (!force && key === this.lastLampKey) return;
    this.lastLampKey = key;
    const color = new THREE.Color();
    for (const [name, mesh] of Object.entries(this.lampMeshes)) {
      this.lightPlacements.forEach((place, i) => {
        const on = states[place.axis] === name;
        mesh.setColorAt(i, color.setHex(on ? mesh.userData.onColor : 0x222222));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  #segmentLength(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }

  #carPosition(car) {
    const a = car.loop[car.segment];
    const b = car.loop[(car.segment + 1) % car.loop.length];
    return {
      x: a[0] + (b[0] - a[0]) * car.t,
      z: a[1] + (b[1] - a[1]) * car.t,
      dirX: Math.sign(b[0] - a[0]),
      dirZ: Math.sign(b[1] - a[1]),
    };
  }

  update(delta) {
    const dt = Math.min(delta, 0.05);
    this.phaseTime += dt;
    this.#syncLamps();
    // AI cars: cruise, stop at red/yellow, keep gap to car ahead.
    const positions = this.cars.map((car) => this.#carPosition(car));
    this.cars.forEach((car, i) => {
      const pos = positions[i];
      const axis = pos.dirZ !== 0 ? 'ns' : 'ew';
      let target = car.cruise;
      // Approaching an intersection on this axis?
      for (const [ix, iz] of INTERSECTIONS) {
        const ahead = axis === 'ns'
          ? (iz - pos.z) * pos.dirZ : (ix - pos.x) * pos.dirX;
        const lateral = axis === 'ns' ? Math.abs(ix - pos.x) : Math.abs(iz - pos.z);
        if (ahead > 6 && ahead < 26 && lateral < 6) {
          const state = this.lightState(axis);
          if (state !== 'green') target = Math.min(target, Math.max(0, (ahead - 9) * 0.7));
        }
      }
      // Intersection reservation: if another car is inside the junction
      // box ahead, wait outside it — crossing cars never overlap.
      for (const [ix, iz] of INTERSECTIONS) {
        const ahead = axis === 'ns' ? (iz - pos.z) * pos.dirZ : (ix - pos.x) * pos.dirX;
        const lateral = axis === 'ns' ? Math.abs(ix - pos.x) : Math.abs(iz - pos.z);
        if (ahead > 10 && ahead < 48 && lateral < 6) {
          const occupied = positions.some((other, j) => j !== i
            && Math.hypot(other.x - ix, other.z - iz) < 11);
          if (occupied) target = Math.min(target, Math.max(0, (ahead - 14) * 0.55));
        }
      }
      // Gap keeping: same-lane ahead AND crossing traffic at
      // intersections — never overlap another car.
      positions.forEach((other, j) => {
        if (i === j) return;
        const dx = other.x - pos.x;
        const dz = other.z - pos.z;
        const ahead = dx * pos.dirX + dz * pos.dirZ;
        const lateral = Math.abs(dx * pos.dirZ - dz * pos.dirX);
        if (ahead > 0 && ahead < 18 && lateral < 2.5) {
          target = Math.min(target, Math.max(0, (ahead - 8) * 0.9));
        }
        // Crossing car inside the junction box ahead: yield.
        const dist = Math.hypot(dx, dz);
        if (ahead > 2 && ahead < 13 && lateral >= 2.5 && lateral < 9 && dist < 14) {
          target = Math.min(target, Math.max(0, (ahead - 7) * 0.8));
        }
        // Absolute minimum separation, any direction.
        if (dist < 8 && ahead > 0) target = 0;
      });
      car.speed += THREE.MathUtils.clamp(target - car.speed, -7 * dt, 3.2 * dt);
      const a = car.loop[car.segment];
      const b = car.loop[(car.segment + 1) % car.loop.length];
      car.t += (car.speed * dt) / this.#segmentLength(a, b);
      if (car.t >= 1) {
        car.t = 0;
        car.segment = (car.segment + 1) % car.loop.length;
      }
    });
    this.#syncCars();
  }

  #syncCars() {
    this.cars.forEach((car, i) => {
      const pos = this.#carPosition(car);
      const yaw = Math.atan2(-pos.dirX, -pos.dirZ);
      car.visual.position.set(pos.x, 3.06, pos.z);
      car.visual.rotation.y = yaw;
      if (car.body) {
        car.body.setNextKinematicTranslation({ x: pos.x, y: 3.06, z: pos.z });
        car.body.setNextKinematicRotation({
          x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2),
        });
      }
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      TRAFFIC_PARTS.forEach(([, , local, rotZ], partIndex) => {
        const [lx, ly, lz] = local;
        this.tempPos.set(
          pos.x + lx * cos + lz * sin,
          3.06 + ly,
          pos.z - lx * sin + lz * cos,
        );
        this.tempEuler.set(0, yaw, rotZ, 'YXZ');
        this.tempQuat.setFromEuler(this.tempEuler);
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
        this.partMeshes[partIndex].setMatrixAt(i, this.tempMatrix);
      });
    });
    for (const mesh of this.partMeshes) mesh.instanceMatrix.needsUpdate = true;
  }
}
