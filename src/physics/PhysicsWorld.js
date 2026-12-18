import RAPIER from '@dimforge/rapier3d-compat';
import { WORLD } from '../config/WorldConfig.js';

/**
 * The Rapier physics world: fixed-timestep simulation, decoupled from the
 * render frame rate.
 *
 * `step(frameDelta)` accumulates real elapsed time and runs as many fixed
 * 60 Hz physics steps as needed, returning the interpolation alpha for
 * rendering. This keeps physics deterministic and stable on 30 Hz phones and
 * 144 Hz monitors alike. The accumulator is clamped so returning from a
 * background tab cannot trigger a spiral of catch-up steps.
 */
export class PhysicsWorld {
  #accumulator = 0;

  constructor(rapierWorld) {
    this.world = rapierWorld;
    this.fixedTimeStep = WORLD.fixedTimeStep;
    this.stepCount = 0;
  }

  /** Initialise the Rapier WASM module and create the world. */
  static async create() {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: WORLD.gravity, z: 0 });
    world.timestep = WORLD.fixedTimeStep;
    return new PhysicsWorld(world);
  }

  /**
   * Advance physics by `frameDelta` seconds of real time.
   * `onBeforeStep` / `onAfterStep` bracket each fixed step (used by the
   * collision test rig to snapshot transforms for interpolation).
   * Returns { steps, alpha } where alpha in [0, 1) is render interpolation.
   */
  step(frameDelta, { onBeforeStep, onAfterStep } = {}) {
    const clamped = Math.min(frameDelta, WORLD.maxFrameDelta);
    this.#accumulator += clamped;

    let steps = 0;
    while (this.#accumulator >= this.fixedTimeStep) {
      onBeforeStep?.();
      this.world.step();
      this.stepCount++;
      steps++;
      onAfterStep?.();
      this.#accumulator -= this.fixedTimeStep;
    }
    return { steps, alpha: this.#accumulator / this.fixedTimeStep };
  }

  /** Run exactly `count` fixed steps (tests, deterministic checks). */
  stepFixed(count = 1) {
    for (let i = 0; i < count; i++) {
      this.world.step();
      this.stepCount++;
    }
  }

  get bodyCount() {
    return this.world.bodies.len();
  }

  get colliderCount() {
    return this.world.colliders.len();
  }

  /** Rapier debug-render line buffers (collider wireframes). Debug use only. */
  debugRender() {
    return this.world.debugRender();
  }

  dispose() {
    this.world.free();
  }
}

export { RAPIER };
