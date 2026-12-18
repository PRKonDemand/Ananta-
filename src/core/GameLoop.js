/**
 * Render loop driven by requestAnimationFrame with a real delta time.
 * Physics stepping (fixed timestep + interpolation) is handled by
 * PhysicsWorld; this loop only measures time and calls the frame callback.
 */
export class GameLoop {
  #rafId = null;
  #lastTime = null;

  constructor(onFrame) {
    this.onFrame = onFrame;
    this.elapsed = 0;
  }

  start() {
    if (this.#rafId !== null) return;
    const tick = (nowMs) => {
      this.#rafId = requestAnimationFrame(tick);
      if (this.#lastTime === null) this.#lastTime = nowMs;
      const delta = Math.min((nowMs - this.#lastTime) / 1000, 0.25);
      this.#lastTime = nowMs;
      this.elapsed += delta;
      this.onFrame(delta, this.elapsed);
    };
    this.#rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.#rafId !== null) cancelAnimationFrame(this.#rafId);
    this.#rafId = null;
    this.#lastTime = null;
  }
}
