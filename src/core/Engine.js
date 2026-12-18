import { createScene } from './Scene.js';
import { createCamera } from './Camera.js';
import { createRenderer, resizeRenderer } from './Renderer.js';
import { GameLoop } from './GameLoop.js';
import { WorldManager } from './WorldManager.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { GroundDetection } from '../physics/GroundDetection.js';
import { CameraControls } from '../controls/CameraControls.js';
import { CollisionTestRig } from '../systems/CollisionTestRig.js';
import { PhysicsDebugRenderer } from '../systems/PhysicsDebugRenderer.js';
import { Hud } from '../UI/Hud.js';

/**
 * Engine: owns renderer, scene, camera, physics and the world, and wires
 * input/HUD/debug systems together. Gameplay systems (player, vehicles) will
 * plug in here in V2 without changing the V1 foundation modules.
 */
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = createRenderer(canvas);
    this.scene = createScene();
    this.camera = createCamera(window.innerWidth / window.innerHeight);
    this.controls = new CameraControls(this.camera, canvas);
    this.loop = new GameLoop((delta, elapsed) => this.#frame(delta, elapsed));
    this.fps = 0;
    this.#fpsFrames = 0;
    this.#fpsTime = 0;
  }

  #fpsFrames;
  #fpsTime;

  async init() {
    this.physics = await PhysicsWorld.create();
    this.world = new WorldManager(this.scene, this.physics).build();
    this.ground = new GroundDetection(this.physics);
    this.testRig = new CollisionTestRig(this.scene, this.physics);
    this.debugRenderer = new PhysicsDebugRenderer(this.scene, this.physics);

    this.hud = new Hud({
      onDropTestBody: () => this.testRig.dropNext(),
      onResetCamera: () => this.controls.reset(),
      onToggleDebug: () => this.debugRenderer.toggle(),
    });

    window.addEventListener('resize', () => resizeRenderer(this.renderer, this.camera));
    window.addEventListener('keydown', (event) => {
      if (event.code === 'KeyB') this.testRig.dropNext();
      if (event.code === 'KeyF') this.debugRenderer.toggle();
      if (event.code === 'KeyR') this.controls.reset();
    });

    // A few test bodies up front so physics is visibly alive on load.
    this.testRig.dropNext();
    this.testRig.dropNext();
    this.testRig.dropNext();

    this.loop.start();
    return this;
  }

  #frame(delta, elapsed) {
    const { alpha } = this.physics.step(delta, {
      onBeforeStep: () => this.testRig.capturePrevious(),
      onAfterStep: () => this.testRig.captureCurrent(),
    });
    this.testRig.sync(alpha);
    this.controls.update(delta);
    this.world.update(elapsed);
    this.debugRenderer.update();
    this.renderer.render(this.scene, this.camera);

    this.#fpsFrames++;
    this.#fpsTime += delta;
    if (this.#fpsTime >= 0.5) {
      this.fps = Math.round(this.#fpsFrames / this.#fpsTime);
      this.#fpsFrames = 0;
      this.#fpsTime = 0;
      const probe = this.ground.probe(this.controls.target.x, this.controls.target.z);
      this.hud.setStats({
        fps: this.fps,
        bodies: this.physics.bodyCount,
        colliders: this.physics.colliderCount,
        groundHeight: probe ? probe.height : null,
      });
    }
  }
}
