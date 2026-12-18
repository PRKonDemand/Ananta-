import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { LANDMARK_PLACEMENTS } from './LandmarkPlacement.js';
import { createLandmarkLighting } from './LandmarkLighting.js';
import { createShanghaiTower } from './shanghai/ShanghaiTower.js';
import { createShanghaiWorldFinancialCenter } from './shanghai/ShanghaiWorldFinancialCenter.js';
import { createJinMaoTower } from './shanghai/JinMaoTower.js';
import { createOrientalPearlTower } from './shanghai/OrientalPearlTower.js';
import { createTheBund } from './shanghai/TheBund.js';
import { createTokyoSkytree } from './tokyo/TokyoSkytree.js';
import { createTokyoTower } from './tokyo/TokyoTower.js';

/**
 * Builds the landmark district phase by phase. Phases 1 (Shanghai) and 2
 * (Tokyo) are built now; Paris placements are reserved in
 * LandmarkPlacement and register here in Phase 3.
 * Visual groups and Rapier colliders are created together per landmark.
 */
const BUILDERS = Object.freeze({
  'shanghai-tower': createShanghaiTower,
  'shanghai-world-financial-center': createShanghaiWorldFinancialCenter,
  'jin-mao-tower': createJinMaoTower,
  'oriental-pearl-tower': createOrientalPearlTower,
  'the-bund': createTheBund,
  'tokyo-skytree': createTokyoSkytree,
  'tokyo-tower': createTokyoTower,
});

export class LandmarkManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.group = new THREE.Group();
    this.group.name = 'Landmarks';
    this.colliders = [];
    this.built = [];
    this.lighting = null;
  }

  build(phases = [1]) {
    for (const placement of LANDMARK_PLACEMENTS) {
      if (!phases.includes(placement.phase)) continue;
      const builder = BUILDERS[placement.id];
      if (!builder) continue;
      const { group, colliders } = builder(placement);
      this.group.add(group);
      for (const descriptor of colliders) {
        this.colliders.push(this.#createCollider(descriptor));
      }
      this.built.push(placement.id);
    }
    this.lighting = createLandmarkLighting();
    this.group.add(this.lighting.group);
    this.scene.add(this.group);
    return this;
  }

  update(elapsedSeconds) {
    this.lighting?.update(elapsedSeconds);
  }

  #createCollider(d) {
    let desc;
    if (d.shape === 'box') {
      desc = RAPIER.ColliderDesc.cuboid(d.hx, d.hy, d.hz);
      if (d.rotationY) {
        const half = d.rotationY / 2;
        desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
      }
    } else if (d.shape === 'cylinder') {
      desc = RAPIER.ColliderDesc.cylinder(d.halfHeight, d.radius);
      if (d.quaternion) desc.setRotation(d.quaternion);
    } else if (d.shape === 'ball') {
      desc = RAPIER.ColliderDesc.ball(d.radius);
    } else {
      throw new Error(`Unknown landmark collider shape: ${d.shape}`);
    }
    desc.setTranslation(d.x, d.y, d.z);
    desc.setCollisionGroups(Groups.world);
    desc.setFriction(0.85);
    desc.setRestitution(0.02);
    return this.physics.world.createCollider(desc);
  }
}
