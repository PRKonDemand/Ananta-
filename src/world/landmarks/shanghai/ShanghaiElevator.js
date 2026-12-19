import * as THREE from 'three';
import { RAPIER } from '../../../physics/PhysicsWorld.js';
import { Groups } from '../../../physics/CollisionManager.js';

/**
 * Shanghai Tower glass elevator: a spacious 6 m × 6 m glass cabin on the
 * city-facing side of the tower, riding at the real lift's 20.5 m/s from
 * the plaza to a glass-railed observation deck at the top (630 m), where
 * the whole city, landmarks, bridge and second island are visible.
 * Guide rails and support arms tie the shaft to the tower.
 */
export const ELEVATOR = Object.freeze({
  towerX: -70,
  towerZ: -70,
  cabinX: -36, // 48 m from tower centre, toward the city
  cabinZ: -36,
  bottomFloorY: 3.2,
  topFloorY: 636.5,
  cabinSize: 6,
  cabinHeight: 3.6,
  speed: 20.5, // m/s, the real Shanghai Tower lift speed
  deckRadius: 21,
});

const MAT = {
  frame: new THREE.MeshStandardMaterial({ color: 0x2b3a44, metalness: 0.7, roughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9fb4c0, metalness: 0.8, roughness: 0.25 }),
  glass: new THREE.MeshStandardMaterial({
    color: 0xbfe6f2, transparent: true, opacity: 0.22, metalness: 0.1, roughness: 0.08,
    side: THREE.DoubleSide, depthWrite: false,
  }),
  floor: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.7 }),
  deck: new THREE.MeshStandardMaterial({ color: 0x565e66, roughness: 0.85 }),
  light: new THREE.MeshBasicMaterial({ color: 0xfff2cf }),
  accent: new THREE.MeshBasicMaterial({ color: 0x37c8e8 }),
};

function box(group, material, sx, sy, sz, x, y, z, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export class ShanghaiElevator {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.floorY = ELEVATOR.bottomFloorY;
    this.targetY = ELEVATOR.bottomFloorY;
    this.velocity = 0;
    this.moving = false;
    this.group = new THREE.Group();
    this.group.name = 'ShanghaiElevator';
    this.#buildShaft();
    this.#buildDeck();
    this.cabin = this.#buildCabin();
    this.scene.add(this.group);
    this.#buildColliders();
    this.#syncCabin();
  }

  get atTop() { return Math.abs(this.floorY - ELEVATOR.topFloorY) < 0.1; }
  get atBottom() { return Math.abs(this.floorY - ELEVATOR.bottomFloorY) < 0.1; }
  get position() { return { x: ELEVATOR.cabinX, y: this.floorY, z: ELEVATOR.cabinZ }; }

  /** Distance from a point to the cabin door (for interact prompts). */
  distanceTo(point) {
    return Math.hypot(point.x - ELEVATOR.cabinX, point.z - ELEVATOR.cabinZ)
      + Math.abs(point.y - (this.floorY + 1)) * 0.5;
  }

  /** Start riding to the other end. Returns false if already moving. */
  ride() {
    if (this.moving) return false;
    this.targetY = this.atTop ? ELEVATOR.bottomFloorY : ELEVATOR.topFloorY;
    this.moving = true;
    this.stopped = false;
    return true;
  }

  /** Stop the lift wherever it is (smooth deceleration). */
  stop() {
    if (!this.moving) return false;
    this.moving = false;
    this.stopped = true;
    this.velocity = 0;
    return true;
  }

  /** Resume toward the original destination after a stop. */
  resume() {
    if (this.moving || !this.stopped) return false;
    this.stopped = false;
    this.moving = true;
    return true;
  }

  update(delta) {
    if (!this.moving) return false;
    const dt = Math.min(delta, 0.05);
    const remaining = this.targetY - this.floorY;
    const direction = Math.sign(remaining);
    // Smooth acceleration/deceleration, capped at real lift speed.
    const brakingDistance = (this.velocity * this.velocity) / (2 * 4);
    if (Math.abs(remaining) < brakingDistance + 0.5) {
      this.velocity = Math.max(1.2, this.velocity - 4 * dt);
    } else {
      this.velocity = Math.min(ELEVATOR.speed, this.velocity + 5 * dt);
    }
    const step = direction * this.velocity * dt;
    if (Math.abs(step) >= Math.abs(remaining)) {
      this.floorY = this.targetY;
      this.velocity = 0;
      this.moving = false;
      this.#syncCabin();
      return true; // arrived this frame
    }
    this.floorY += step;
    this.#syncCabin();
    return false;
  }

  /** Place cabin visual at an interpolated render height (physics floorY unchanged). */
  setRenderY(y) {
    this.cabin.position.set(ELEVATOR.cabinX, y, ELEVATOR.cabinZ);
  }

  #syncCabin() {
    this.cabin.position.set(ELEVATOR.cabinX, this.floorY, ELEVATOR.cabinZ);
  }

  #buildCabin() {
    const cabin = new THREE.Group();
    cabin.name = 'ElevatorCabin';
    const s = ELEVATOR.cabinSize;
    const h = ELEVATOR.cabinHeight;
    // Floor, ceiling with light panel, corner posts, glass walls all round.
    box(cabin, MAT.floor, s, 0.25, s, 0, 0.12, 0);
    box(cabin, MAT.frame, s + 0.3, 0.35, s + 0.3, 0, h + 0.17, 0);
    box(cabin, MAT.light, s - 1.2, 0.08, s - 1.2, 0, h - 0.04, 0);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      box(cabin, MAT.frame, 0.28, h, 0.28, dx * (s / 2 - 0.14), h / 2, dz * (s / 2 - 0.14));
    }
    for (const side of [-1, 1]) {
      box(cabin, MAT.glass, s - 0.3, h - 0.5, 0.06, 0, h / 2, side * (s / 2 - 0.05));
      box(cabin, MAT.glass, 0.06, h - 0.5, s - 0.3, side * (s / 2 - 0.05), h / 2, 0);
      // Handrails inside the glass.
      box(cabin, MAT.steel, s - 0.6, 0.07, 0.07, 0, 1.05, side * (s / 2 - 0.35));
      box(cabin, MAT.steel, 0.07, 0.07, s - 0.6, side * (s / 2 - 0.35), 1.05, 0);
    }
    // Control panel with glowing button.
    box(cabin, MAT.frame, 0.5, 1.1, 0.12, s / 2 - 0.45, 1.35, s / 2 - 0.3);
    const button = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), MAT.accent);
    button.position.set(s / 2 - 0.45, 1.55, s / 2 - 0.23);
    cabin.add(button);
    this.group.add(cabin);
    return cabin;
  }

  #buildShaft() {
    const { cabinX, cabinZ, bottomFloorY, topFloorY, cabinSize } = ELEVATOR;
    const height = topFloorY - bottomFloorY + 8;
    const midY = bottomFloorY + height / 2 - 2;
    // Four guide rails the cabin slides between.
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      box(this.group, MAT.steel, 0.35, height, 0.35,
        cabinX + dx * (cabinSize / 2 + 0.35), midY, cabinZ + dz * (cabinSize / 2 + 0.35));
    }
    // Support arms reaching back to the tower skin every 90 m.
    const dirX = ELEVATOR.towerX - cabinX;
    const dirZ = ELEVATOR.towerZ - cabinZ;
    const armLength = Math.hypot(dirX, dirZ) - 16;
    const angle = Math.atan2(dirX, dirZ);
    for (let y = 60; y < topFloorY; y += 90) {
      const arm = box(this.group, MAT.frame, 1.1, 1.4, armLength,
        cabinX + (dirX / Math.hypot(dirX, dirZ)) * (armLength / 2 + 3), y,
        cabinZ + (dirZ / Math.hypot(dirX, dirZ)) * (armLength / 2 + 3));
      arm.rotation.y = angle;
    }
    // Ground lobby: platform, canopy, glowing sign strip.
    box(this.group, MAT.deck, 12, 0.5, 12, cabinX, bottomFloorY - 0.25, cabinZ);
    box(this.group, MAT.frame, 11, 0.4, 11, cabinX, bottomFloorY + 5.4, cabinZ);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      box(this.group, MAT.frame, 0.35, 5.4, 0.35, cabinX + dx * 5.2, bottomFloorY + 2.7, cabinZ + dz * 5.2);
    }
    box(this.group, MAT.accent, 8, 0.35, 0.15, cabinX, bottomFloorY + 4.9, cabinZ + 5.55);
  }

  #buildDeck() {
    const { towerX, towerZ, topFloorY, deckRadius, cabinX, cabinZ } = ELEVATOR;
    // Observation deck disc at the crown + glass railing ring.
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(deckRadius, deckRadius, 1.2, 48), MAT.deck);
    deck.position.set(towerX, topFloorY - 0.6, towerZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.group.add(deck);
    const railing = new THREE.Mesh(
      new THREE.CylinderGeometry(deckRadius - 0.3, deckRadius - 0.3, 1.5, 48, 1, true),
      MAT.glass);
    railing.position.set(towerX, topFloorY + 0.75, towerZ);
    this.group.add(railing);
    const railTop = new THREE.Mesh(
      new THREE.TorusGeometry(deckRadius - 0.3, 0.09, 8, 64), MAT.steel);
    railTop.rotation.x = Math.PI / 2;
    railTop.position.set(towerX, topFloorY + 1.5, towerZ);
    this.group.add(railTop);
    // Walkway from deck edge to the cabin dock.
    const dirX = cabinX - towerX;
    const dirZ = cabinZ - towerZ;
    const dist = Math.hypot(dirX, dirZ);
    const walkLength = dist - deckRadius + 4;
    const walk = box(this.group, MAT.deck, 5, 0.8, walkLength,
      towerX + (dirX / dist) * (deckRadius + walkLength / 2 - 2), topFloorY - 0.4,
      towerZ + (dirZ / dist) * (deckRadius + walkLength / 2 - 2));
    walk.rotation.y = Math.atan2(dirX, dirZ);
    for (const side of [-1, 1]) {
      const rail = box(this.group, MAT.glass, 0.08, 1.3, walkLength,
        towerX + (dirX / dist) * (deckRadius + walkLength / 2 - 2)
          + (dirZ / dist) * side * 2.4,
        topFloorY + 0.65,
        towerZ + (dirZ / dist) * (deckRadius + walkLength / 2 - 2)
          - (dirX / dist) * side * 2.4);
      rail.rotation.y = Math.atan2(dirX, dirZ);
    }
  }

  #buildColliders() {
    const { towerX, towerZ, topFloorY, deckRadius, cabinX, cabinZ } = ELEVATOR;
    const add = (desc) => this.physics.world.createCollider(
      desc.setFriction(0.9).setCollisionGroups(Groups.world));
    // Observation deck floor.
    add(RAPIER.ColliderDesc.cylinder(0.6, deckRadius)
      .setTranslation(towerX, topFloorY - 0.6, towerZ));
    // Railing ring segments.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const segLength = (2 * Math.PI * deckRadius) / 24;
      add(RAPIER.ColliderDesc.cuboid(segLength / 2, 0.9, 0.15)
        .setTranslation(
          towerX + Math.cos(a) * (deckRadius - 0.3),
          topFloorY + 0.9,
          towerZ + Math.sin(a) * (deckRadius - 0.3))
        .setRotation({ x: 0, y: Math.sin(-a / 2), z: 0, w: Math.cos(a / 2) }));
    }
    // Walkway floor + side rails.
    const dirX = cabinX - towerX;
    const dirZ = cabinZ - towerZ;
    const dist = Math.hypot(dirX, dirZ);
    const walkLength = dist - deckRadius + 4;
    const midX = towerX + (dirX / dist) * (deckRadius + walkLength / 2 - 2);
    const midZ = towerZ + (dirZ / dist) * (deckRadius + walkLength / 2 - 2);
    const yaw = Math.atan2(dirX, dirZ);
    const rot = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    add(RAPIER.ColliderDesc.cuboid(2.5, 0.4, walkLength / 2)
      .setTranslation(midX, topFloorY - 0.4, midZ).setRotation(rot));
    for (const side of [-1, 1]) {
      add(RAPIER.ColliderDesc.cuboid(0.12, 0.8, walkLength / 2)
        .setTranslation(midX + (dirZ / dist) * side * 2.4, topFloorY + 0.8,
          midZ - (dirX / dist) * side * 2.4).setRotation(rot));
    }
  }
}
