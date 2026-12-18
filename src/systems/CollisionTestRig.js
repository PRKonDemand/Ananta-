import * as THREE from 'three';
import { RigidBodyFactory } from '../physics/RigidBodyFactory.js';
import { WORLD } from '../config/WorldConfig.js';

/**
 * V1 collision test rig: drops spheres and crates onto key surfaces
 * (junction, ring road curve, grass, hill, beach, road end) so anyone can
 * see physics working — bodies must land, roll/slide and settle on the
 * visible surface, never sink, float or pass through.
 *
 * Transforms are interpolated between fixed physics steps for smooth
 * rendering on high-refresh displays.
 */

const DROP_POINTS = [
  { label: 'central junction', x: 0, z: 0, height: 14 },
  { label: 'ring road curve', x: 134, z: 134, height: 14 },
  { label: 'grass block', x: 70, z: 70, height: 12 },
  { label: 'main road end', x: 248, z: 0, height: 12 },
  { label: 'hill slope', x: -225, z: -205, height: 26 },
  { label: 'beach', x: 300, z: 60, height: 12 },
  { label: 'secondary junction', x: -140, z: 140, height: 14 },
];

const MAX_BODIES = 42;
const COLORS = [0xe74c3c, 0xf39c12, 0x2ecc71, 0x3498db, 0x9b59b6, 0xecf0f1];

export class CollisionTestRig {
  constructor(scene, physics) {
    this.scene = scene;
    this.factory = new RigidBodyFactory(physics);
    this.entries = [];
    this.dropIndex = 0;
    this.sphereGeometry = new THREE.SphereGeometry(0.55, 24, 18);
    this.boxGeometry = new THREE.BoxGeometry(1.1, 1.1, 1.1);
  }

  dropNext() {
    const point = DROP_POINTS[this.dropIndex % DROP_POINTS.length];
    const useSphere = this.dropIndex % 2 === 0;
    this.dropIndex++;

    const position = { x: point.x, y: WORLD.island.plateauHeight + point.height, z: point.z };
    const created = useSphere
      ? this.factory.createSphere({ position, radius: 0.55 })
      : this.factory.createBox({
          position,
          halfExtents: { x: 0.55, y: 0.55, z: 0.55 },
          rotationY: Math.random() * Math.PI,
        });

    const material = new THREE.MeshStandardMaterial({
      color: COLORS[this.dropIndex % COLORS.length],
      roughness: 0.55,
    });
    const mesh = new THREE.Mesh(useSphere ? this.sphereGeometry : this.boxGeometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(position);
    this.scene.add(mesh);

    const entry = {
      ...created,
      mesh,
      previous: { position: { ...position }, rotation: { ...created.body.rotation() } },
      current: { position: { ...position }, rotation: { ...created.body.rotation() } },
    };
    this.entries.push(entry);

    if (this.entries.length > MAX_BODIES) {
      const oldest = this.entries.shift();
      this.scene.remove(oldest.mesh);
      oldest.mesh.material.dispose();
      this.factory.remove(oldest);
    }
    return point.label;
  }

  /** Snapshot transforms before a physics step (for interpolation). */
  capturePrevious() {
    for (const entry of this.entries) {
      entry.previous = entry.current;
    }
  }

  /** Read transforms after a physics step. */
  captureCurrent() {
    for (const entry of this.entries) {
      entry.current = {
        position: { ...entry.body.translation() },
        rotation: { ...entry.body.rotation() },
      };
    }
  }

  /** Position meshes interpolated between the last two physics states. */
  sync(alpha) {
    const pos = new THREE.Vector3();
    const prevPos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const prevQuat = new THREE.Quaternion();
    for (const entry of this.entries) {
      prevPos.set(entry.previous.position.x, entry.previous.position.y, entry.previous.position.z);
      pos.set(entry.current.position.x, entry.current.position.y, entry.current.position.z);
      entry.mesh.position.lerpVectors(prevPos, pos, alpha);

      const pr = entry.previous.rotation;
      const cr = entry.current.rotation;
      prevQuat.set(pr.x, pr.y, pr.z, pr.w);
      quat.set(cr.x, cr.y, cr.z, cr.w);
      entry.mesh.quaternion.slerpQuaternions(prevQuat, quat, alpha);
    }
  }
}
