import * as THREE from 'three';
import { WORLD } from '../config/WorldConfig.js';

/**
 * V1 inspection camera: orbit / pan / zoom over the island so the world
 * foundation can be examined from any angle. This is a development camera,
 * not the V2 player camera.
 *
 *  - Drag: orbit. Right-drag / two-finger drag: pan. Wheel / pinch: zoom.
 *  - WASD or arrow keys: move the focus point. Shift: faster. R: reset.
 */
export class CameraControls {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.target = new THREE.Vector3();
    this.spherical = new THREE.Spherical();
    this.keys = new Set();
    this.pointers = new Map();
    this.pinchDistance = null;
    this.reset();
    this.#bindEvents();
  }

  reset() {
    const { startTarget, startDistance } = WORLD.camera;
    this.target.set(startTarget.x, startTarget.y, startTarget.z);
    // Azimuth -35 degrees, polar 58 degrees: a three-quarter aerial view.
    this.spherical.set(startDistance, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(-35));
    this.update(0);
  }

  #bindEvents() {
    const el = this.domElement;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (event) => {
      el.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, button: event.button });
    });
    el.addEventListener('pointermove', (event) => {
      const prev = this.pointers.get(event.pointerId);
      if (!prev) return;
      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, button: prev.button });

      if (this.pointers.size === 2) {
        const [p1, p2] = [...this.pointers.values()];
        const distance = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (this.pinchDistance !== null && distance > 0) {
          this.#zoom(this.pinchDistance / distance);
        }
        this.pinchDistance = distance;
        this.#pan(dx / 2, dy / 2);
      } else if (prev.button === 2 || prev.button === 1) {
        this.#pan(dx, dy);
      } else {
        this.spherical.theta -= dx * 0.005;
        this.spherical.phi = THREE.MathUtils.clamp(this.spherical.phi - dy * 0.005, 0.12, 1.52);
      }
    });
    const release = (event) => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.pinchDistance = null;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('contextmenu', (event) => event.preventDefault());
    el.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.#zoom(event.deltaY > 0 ? 1.1 : 0.9);
      },
      { passive: false },
    );
    window.addEventListener('keydown', (event) => this.keys.add(event.code));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  #zoom(factor) {
    const { minDistance, maxDistance } = WORLD.camera;
    this.spherical.radius = THREE.MathUtils.clamp(this.spherical.radius * factor, minDistance, maxDistance);
  }

  #pan(dx, dy) {
    const scale = this.spherical.radius * 0.0016;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    this.target.addScaledVector(right, -dx * scale); // grab-the-world panning
    this.target.addScaledVector(forward, dy * scale);
    this.#clampTarget();
  }

  #clampTarget() {
    this.target.x = THREE.MathUtils.clamp(this.target.x, -520, 520);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -520, 520);
    this.target.y = THREE.MathUtils.clamp(this.target.y, 0, 160);
  }

  update(deltaSeconds) {
    if (deltaSeconds > 0 && this.keys.size > 0) {
      const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 160 : 55) * deltaSeconds;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.target.addScaledVector(forward, speed);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.target.addScaledVector(forward, -speed);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.target.addScaledVector(right, -speed);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.target.addScaledVector(right, speed);
      if (this.keys.has('KeyQ')) this.target.y -= speed * 0.6;
      if (this.keys.has('KeyE')) this.target.y += speed * 0.6;
      this.#clampTarget();
    }

    const offset = new THREE.Vector3().setFromSpherical(this.spherical);
    this.camera.position.copy(this.target).add(offset);
    if (this.camera.position.y < 1.2) this.camera.position.y = 1.2; // never below sea level
    this.camera.lookAt(this.target);
  }
}
