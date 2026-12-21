import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { FAIRYLAND, fairylandHeightAt } from './Fairyland.js';

/** Fairyland life: bursting fireworks, a crowd, market stalls and a big
 *  turning windmill. */
export class FairylandAttractions {
  constructor(scene, physics) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;
    this.#stalls(physics);
    this.#windmill(physics);
    this.#crowd();
    this.#fireworks();
  }

  #stalls(physics) {
    const canopyColors = [0xff5d8f, 0xffd166, 0x37c8e8, 0x9dff70, 0xff8c42, 0x8a6fd6];
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 0.9 });
    const names = 12;
    for (let i = 0; i < names; i++) {
      const angle = (i / names) * Math.PI * 2;
      const r = 92 + (i % 3) * 26;
      const x = Math.cos(angle) * r;
      const z = FAIRYLAND.centerZ + 40 + Math.sin(angle) * r;
      if (Math.abs(x) < 20 && z < FAIRYLAND.centerZ) continue;
      const y = fairylandHeightAt(x, z);
      const stall = new THREE.Group();
      stall.position.set(x, y, z);
      stall.rotation.y = -angle + Math.PI / 2;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 2.4), wood);
      counter.position.y = 0.8;
      counter.castShadow = counter.receiveShadow = true;
      stall.add(counter);
      for (const px of [-2.7, 2.7]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.4, 8), wood);
        post.position.set(px, 2.2, -0.9);
        stall.add(post);
      }
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(4.6, 2.2, 4),
        new THREE.MeshStandardMaterial({ color: canopyColors[i % 6], roughness: 0.7 }));
      canopy.position.y = 5.2;
      canopy.rotation.y = Math.PI / 4;
      canopy.scale.z = 0.62;
      canopy.castShadow = true;
      stall.add(canopy);
      // Colourful goods on the counter.
      for (let g = 0; g < 5; g++) {
        const goods = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 10),
          new THREE.MeshStandardMaterial({
            color: canopyColors[(i + g) % 6], roughness: 0.5 }));
        goods.position.set(-2 + g, 1.95, 0);
        stall.add(goods);
      }
      this.group.add(stall);
      const desc = RAPIER.ColliderDesc.cuboid(3, 1.2, 1.4)
        .setCollisionGroups(Groups.world)
        .setTranslation(x, y + 1.2, z)
        .setRotation({ x: 0, y: Math.sin(stall.rotation.y / 2), z: 0, w: Math.cos(stall.rotation.y / 2) });
      physics.world.createCollider(desc);
    }
  }

  #windmill(physics) {
    const x = -190, z = FAIRYLAND.centerZ + 210;
    const y = fairylandHeightAt(x, z);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 9.5, 52, 16),
      new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.8 }));
    tower.position.set(x, y + 26, z);
    tower.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(7.5, 9, 16),
      new THREE.MeshStandardMaterial({ color: 0xff5d8f, roughness: 0.6 }));
    cap.position.set(x, y + 56.5, z);
    cap.castShadow = true;
    this.group.add(tower, cap);
    const desc = RAPIER.ColliderDesc.cylinder(26, 8)
      .setCollisionGroups(Groups.world).setTranslation(x, y + 26, z);
    physics.world.createCollider(desc);
    // Four big lattice blades on a hub facing the fairground.
    this.blades = new THREE.Group();
    this.blades.position.set(x + 8.5, y + 47, z);
    this.blades.rotation.y = Math.PI / 2;
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffd166, roughness: 0.55, side: THREE.DoubleSide });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Group();
      const sail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 21, 0.18), bladeMat);
      sail.position.set(2.1, 12.5, 0);
      sail.castShadow = true;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 24, 0.45), frameMat);
      spar.position.y = 12;
      blade.add(sail, spar);
      blade.rotation.z = (i / 4) * Math.PI * 2;
      this.blades.add(blade);
    }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), frameMat);
    this.blades.add(hub);
    this.group.add(this.blades);
  }

  #crowd() {
    this.people = [];
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8b48c, roughness: 0.8 });
    for (let i = 0; i < 70; i++) {
      const person = new THREE.Group();
      const color = new THREE.Color().setHSL((i % 11) / 11, 0.72, 0.55);
      const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.75, 4, 10), bodyMat);
      torso.position.y = 1.05;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skin);
      head.position.y = 1.85;
      person.add(torso, head);
      const legs = [];
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.55, 4, 8),
          new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.9 }));
        leg.geometry.translate(0, -0.36, 0);
        leg.position.set(side * 0.17, 0.78, 0);
        person.add(leg);
        legs.push(leg);
      }
      const angle = i * 2.39996;
      const radius = 55 + (i % 13) * 17;
      this.people.push({
        root: person, legs, angle, radius,
        speed: (0.25 + (i % 5) * 0.07) * (i % 2 ? 1 : -1),
        phase: i * 1.37,
      });
      this.group.add(person);
    }
  }

  #fireworks() {
    this.bursts = [];
    const geo = new THREE.BufferGeometry();
    this.maxParticles = 2400;
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 2.6, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.nextBurst = 0;
  }

  #launchBurst() {
    const cx = (Math.random() - 0.5) * 520;
    const cy = 150 + Math.random() * 110;
    const cz = FAIRYLAND.centerZ + (Math.random() - 0.5) * 520;
    const hue = Math.random();
    const count = 130;
    const particles = [];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 17 + Math.random() * 15;
      particles.push({
        x: cx, y: cy, z: cz,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
      });
    }
    this.bursts.push({ particles, age: 0, life: 2.6, hue });
    if (this.bursts.length > 14) this.bursts.shift();
  }

  update(dt, focus = null) {
    this.time += dt;
    if (this.blades) this.blades.rotation.z += dt * 0.45;
    const near = !focus || Math.hypot(focus.x, focus.z - FAIRYLAND.centerZ) < 1500;
    this.group.visible = near;
    if (!near) return;
    for (const p of this.people) {
      p.angle += (p.speed * dt) / Math.max(20, p.radius) * 8;
      const x = Math.cos(p.angle) * p.radius;
      const z = FAIRYLAND.centerZ + 40 + Math.sin(p.angle) * p.radius;
      const y = fairylandHeightAt(x, z);
      const bob = Math.abs(Math.sin(this.time * 5 + p.phase)) * 0.09;
      p.root.position.set(x, y + bob, z);
      p.root.rotation.y = -p.angle + (p.speed > 0 ? 0 : Math.PI);
      const swing = Math.sin(this.time * 5 + p.phase) * 0.55;
      p.legs[0].rotation.x = swing;
      p.legs[1].rotation.x = -swing;
    }
    // Fireworks: a fresh burst roughly every 0.7 s, 30-40 alive at once
    // across the sky over the island.
    this.nextBurst -= dt;
    if (this.nextBurst <= 0) {
      this.#launchBurst();
      if (Math.random() < 0.45) this.#launchBurst();
      this.nextBurst = 0.55 + Math.random() * 0.5;
    }
    let idx = 0;
    const color = new THREE.Color();
    this.bursts = this.bursts.filter((b) => b.age < b.life);
    for (const burst of this.bursts) {
      burst.age += dt;
      const fade = 1 - burst.age / burst.life;
      color.setHSL(burst.hue, 0.95, 0.35 + 0.35 * fade);
      for (const p of burst.particles) {
        p.vy -= 5.5 * dt;
        p.vx *= (1 - 0.55 * dt); p.vy *= (1 - 0.35 * dt); p.vz *= (1 - 0.55 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (idx < this.maxParticles) {
          this.positions.set([p.x, p.y, p.z], idx * 3);
          this.colors.set([color.r * fade, color.g * fade, color.b * fade], idx * 3);
          idx++;
        }
      }
    }
    for (let i = idx; i < this.maxParticles; i++) this.positions[i * 3 + 1] = -100;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
