import * as THREE from 'three';

/**
 * Renders Rapier's collider wireframes over the world (toggle with F).
 * This is the fastest way to verify visual/physical alignment: road boxes
 * should hug the asphalt, the heightfield should hug the terrain.
 * Debug only — buffers are rebuilt from Rapier each frame while visible.
 */
export class PhysicsDebugRenderer {
  constructor(scene, physics) {
    this.physics = physics;
    this.geometry = new THREE.BufferGeometry();
    this.lines = new THREE.LineSegments(
      this.geometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 }),
    );
    this.lines.name = 'PhysicsDebug';
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  toggle() {
    this.lines.visible = !this.lines.visible;
    return this.lines.visible;
  }

  get visible() {
    return this.lines.visible;
  }

  update() {
    if (!this.lines.visible) return;
    const { vertices, colors } = this.physics.debugRender();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  }
}
