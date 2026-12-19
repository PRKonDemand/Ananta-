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

/** Frame-rate independent damping factor for smooth camera following. */
export function dampFactor(rate, delta) {
  return 1 - Math.exp(-rate * Math.min(delta, 0.1));
}

function dampAngle(current, target, rate, delta) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * dampFactor(rate, delta);
}

/** Third-person follow camera with a dedicated right-side touch look zone. */
export class PlayerCamera {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.yaw = 0;
    this.pitch = 0.34;
    this.desiredYaw = 0;
    this.desiredPitch = 0.34;
    this.smoothedTarget = null;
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
        this.desiredYaw += lookYawDelta(dx) * (this.invertX ? -1 : 1);
        this.manualLookUntil = performance.now() + 2500;
        this.desiredPitch = THREE.MathUtils.clamp(
          this.desiredPitch + lookPitchDelta(dy) * (this.invertY ? -1 : 1), -0.35, 0.85);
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

  /** Snap yaw immediately (vehicle enter/exit), no smoothing lag. */
  setYaw(yaw) {
    this.yaw = yaw;
    this.desiredYaw = yaw;
  }

  /**
   * Smooth follow, fully separated from physics: the camera chases a
   * damped target with damped yaw/pitch/position, so physics steps and
   * frame drops never shake the view.
   */
  follow(target, delta, vehicle = false, headingYaw = null, speed = 0) {
    // Driving: camera auto-aligns behind the vehicle when it turns, so
    // the view swings to the new direction by itself. A manual swipe
    // pauses auto-align for 2.5 s so the player can still look around.
    if (vehicle && headingYaw !== null && Math.abs(speed) > 2
        && performance.now() > (this.manualLookUntil || 0)) {
      this.desiredYaw = dampAngle(this.desiredYaw, headingYaw, 2.4, delta);
    }
    const desiredDistance = (vehicle ? 9.2 : 7.2) * this.zoom;
    this.distance = THREE.MathUtils.lerp(
      this.distance, desiredDistance, dampFactor(5, delta));

    // Damped look angles: swipe input feels responsive but not twitchy.
    this.yaw = dampAngle(this.yaw, this.desiredYaw, 14, delta);
    this.pitch += (this.desiredPitch - this.pitch) * dampFactor(14, delta);

    // Damped target: snap only on teleports, otherwise glide.
    // Pooled temp vectors: zero allocation in the frame loop (GC pauses
    // are a classic source of movement hitches).
    if (!this.smoothedTarget) {
      this.smoothedTarget = new THREE.Vector3(target.x, target.y, target.z);
      this.tempTarget = new THREE.Vector3();
      this.tempDesired = new THREE.Vector3();
    }
    this.tempTarget.set(target.x, target.y, target.z);
    if (this.smoothedTarget.distanceTo(this.tempTarget) > 25) {
      this.smoothedTarget.copy(this.tempTarget);
    } else {
      this.smoothedTarget.lerp(this.tempTarget, dampFactor(10, delta));
    }
    this.target.copy(this.smoothedTarget);

    const horizontal = Math.cos(this.pitch) * this.distance;
    const height = Math.sin(this.pitch) * this.distance + 0.35;
    this.tempDesired.set(
      this.target.x + Math.sin(this.yaw) * horizontal,
      this.target.y + height,
      this.target.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.position.lerp(this.tempDesired, dampFactor(8, delta));
    this.camera.lookAt(this.target);
  }
}
