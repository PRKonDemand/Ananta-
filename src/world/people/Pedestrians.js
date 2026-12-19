import * as THREE from 'three';

const COLORS = [0xc0392b, 0x2471a3, 0x229954, 0xb7950b, 0x7d3c98, 0xca6f1e, 0x2e4053, 0x148f77];
/** People walking the marble pedestrian walkways beside the roads.
 * They steer around the player instead of colliding/collapsing. */
export class Pedestrians {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Pedestrians';
    scene.add(this.group);
    this.people = [];
    const routes = [];
    for (const x of [-8.8, 8.8]) routes.push({ axis: 'z', fixed: x, from: -420, to: 420 });
    for (const z of [-8.8, 8.8]) routes.push({ axis: 'x', fixed: z, from: -420, to: 420 });
    for (const x of [-268.8, 268.8]) routes.push({ axis: 'z', fixed: x, from: -330, to: 330 });
    for (let i = 0; i < 28; i++) {
      const route = routes[i % routes.length];
      const person = this.#makePerson(COLORS[i % COLORS.length]);
      this.group.add(person.root);
      this.people.push({
        ...person, route,
        pos: route.from + ((i * 67) % (route.to - route.from)),
        dir: i % 2 ? 1 : -1,
        speed: 1.1 + (i % 4) * 0.22,
        phase: i * 1.7,
        avoid: 0,
      });
    }
  }

  #makePerson(color) {
    const root = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a077, roughness: 0.8 });
    const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.9 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 3, 8), cloth);
    torso.position.y = 1.02; root.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin);
    head.position.y = 1.56; root.add(head);
    const limbs = {};
    for (const side of [-1, 1]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.12, 0.82, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.5, 3, 8), dark);
      leg.position.y = -0.38; legPivot.add(leg); root.add(legPivot);
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.3, 1.28, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 3, 8), cloth);
      arm.position.y = -0.3; armPivot.add(arm); root.add(armPivot);
      limbs[side < 0 ? 'legL' : 'legR'] = legPivot;
      limbs[side < 0 ? 'armL' : 'armR'] = armPivot;
    }
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return { root, limbs };
  }

  update(delta, playerPos) {
    for (const p of this.people) {
      p.pos += p.dir * p.speed * delta;
      if (p.pos > p.route.to) { p.pos = p.route.to; p.dir = -1; }
      if (p.pos < p.route.from) { p.pos = p.route.from; p.dir = 1; }
      let x = p.route.axis === 'z' ? p.route.fixed : p.pos;
      let z = p.route.axis === 'z' ? p.pos : p.route.fixed;
      // Steer around the player: sidestep smoothly, never collide.
      let targetAvoid = 0;
      if (playerPos) {
        const dx = x - playerPos.x, dz = z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.2) targetAvoid = (p.route.axis === 'z' ? Math.sign(dx || 1) : Math.sign(dz || 1)) * (3.2 - dist) * 0.9;
      }
      p.avoid += (targetAvoid - p.avoid) * Math.min(1, delta * 5);
      if (p.route.axis === 'z') x += p.avoid; else z += p.avoid;
      p.phase += delta * p.speed * 3.4;
      const swing = Math.sin(p.phase) * 0.55;
      p.limbs.legL.rotation.x = swing;
      p.limbs.legR.rotation.x = -swing;
      p.limbs.armL.rotation.x = -swing * 0.75;
      p.limbs.armR.rotation.x = swing * 0.75;
      p.root.position.set(x, 3.06 + Math.abs(Math.cos(p.phase)) * 0.035, z);
      const heading = p.route.axis === 'z'
        ? (p.dir > 0 ? Math.PI : 0)
        : (p.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      p.root.rotation.y = heading + p.avoid * 0.25;
    }
  }
}
