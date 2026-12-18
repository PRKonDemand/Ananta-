import * as THREE from 'three';

/** Yaw change for a look-drag of dx pixels: swipe right moves camera right. */
export function lookYawDelta(dx) {
  return -dx * 0.0045;
}

/** Pitch change for a look-drag of dy pixels: swipe up looks up.
 * Pitch is the camera height angle and the camera looks down at the
 * target, so view direction y = -sin(pitch): swipe up (dy<0) must
 * decrease pitch for the view to rise. */
export function lookPitchDelta(dy) {
  return dy * 0.0035;
}

/** Third-person follow camera with a dedicated right-side touch look zone. */
export class PlayerCamera {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.yaw = 0;
    this.pitch = 0.34;
    this.distance = 7.2;
    this.zoom = 1;
    this.target = new THREE.Vector3();
    this.pointers = new Map();
    this.lastPinch = 0;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (event) => {
      if (event.clientX < window.innerWidth * 0.38 && event.pointerType !== 'mouse') return;
      if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) return;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    canvas.addEventListener('pointermove', (event) => {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size >= 2) {
        const points = [...this.pointers.values()];
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        if (this.lastPinch > 0 && distance > 0) {
          this.zoom = THREE.MathUtils.clamp(this.zoom * this.lastPinch / distance, 0.65, 1.55);
        }
        this.lastPinch = distance;
      } else {
        this.yaw += lookYawDelta(dx);
        this.pitch = THREE.MathUtils.clamp(this.pitch + lookPitchDelta(dy), -0.35, 0.85);
      }
    });
    const release = (event) => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.lastPinch = 0;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  follow(target, delta, vehicle = false) {
    const desiredDistance = (vehicle ? 9.2 : 7.2) * this.zoom;
    this.distance = THREE.MathUtils.lerp(this.distance, desiredDistance, 1 - Math.exp(-delta * 5));
    this.target.set(target.x, target.y, target.z);
    const horizontal = Math.cos(this.pitch) * this.distance;
    const height = Math.sin(this.pitch) * this.distance + 0.35;
    const desired = new THREE.Vector3(
      target.x + Math.sin(this.yaw) * horizontal,
      target.y + height,
      target.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.position.lerp(desired, 1 - Math.exp(-delta * 9));
    this.camera.lookAt(this.target);
  }
}
