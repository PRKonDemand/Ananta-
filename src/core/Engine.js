import { createScene } from './Scene.js';
import { createCamera } from './Camera.js';
import { createRenderer, resizeRenderer } from './Renderer.js';
import { GameLoop } from './GameLoop.js';
import { WorldManager } from './WorldManager.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { GroundDetection } from '../physics/GroundDetection.js';
import { PlayerCamera } from '../controls/PlayerCamera.js';
import { PlayerController } from '../player/PlayerController.js';
import { VehicleManager } from '../vehicles/VehicleManager.js';
import { Hud } from '../UI/Hud.js';
import { installLandscapeMode } from './Orientation.js';
import { WORLD } from '../config/WorldConfig.js';

/** Gameplay engine: player, touch controls, follow camera and arcade vehicles. */
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = createRenderer(canvas);
    this.scene = createScene();
    this.camera = createCamera(window.innerWidth / window.innerHeight);
    this.loop = new GameLoop((delta, elapsed) => this.#frame(delta, elapsed));
    this.fps = 0;
    this.#fpsFrames = 0;
    this.#fpsTime = 0;
    this.currentVehicle = null;
  }

  #fpsFrames;
  #fpsTime;

  async init() {
    this.physics = await PhysicsWorld.create();
    this.world = new WorldManager(this.scene, this.physics).build();
    this.ground = new GroundDetection(this.physics);
    this.player = new PlayerController(this.scene, this.physics);
    this.vehicles = new VehicleManager(this.scene, this.physics);
    this.playerCamera = new PlayerCamera(this.camera, this.canvas);
    this.hud = new Hud();

    installLandscapeMode(() => resizeRenderer(this.renderer, this.camera));
    this.loop.start();
    return this;
  }

  #interact() {
    if (this.currentVehicle) {
      const vehicle = this.currentVehicle;
      const p = vehicle.position;
      const sideX = Math.cos(vehicle.yaw) * 1.75;
      const sideZ = -Math.sin(vehicle.yaw) * 1.75;
      this.player.setPosition(
        p.x + sideX,
        WORLD.roads.surfaceY + 0.9,
        p.z + sideZ,
      );
      this.player.setEnabled(true);
      this.playerCamera.yaw = vehicle.yaw;
      this.currentVehicle = null;
      this.hud.setVehicleMode(false);
      return;
    }

    const vehicle = this.vehicles.nearest(this.player.position);
    if (!vehicle) return;
    this.currentVehicle = vehicle;
    this.player.setEnabled(false);
    this.player.setRiding(vehicle);
    this.playerCamera.yaw = vehicle.yaw;
    this.hud.setVehicleMode(vehicle);
  }

  #frame(delta, elapsed) {
    this.physics.step(delta);
    const input = this.hud.getInput();

    if (input.interactPressed) this.#interact();

    if (this.currentVehicle) {
      this.currentVehicle.update(input, delta, this.hud.speedMultiplier);
      this.player.syncRiding(this.currentVehicle);
      this.playerCamera.follow(this.currentVehicle.cameraTarget, delta, true);
    } else {
      this.player.update(input, delta, this.hud.speedMultiplier, this.playerCamera.yaw);
      const nearby = this.vehicles.nearest(this.player.position);
      this.hud.setNearbyVehicle(nearby);
      this.playerCamera.follow(this.player.cameraTarget, delta, false);
    }

    this.world.update(elapsed);
    this.renderer.render(this.scene, this.camera);

    this.#fpsFrames++;
    this.#fpsTime += delta;
    if (this.#fpsTime >= 0.5) {
      this.fps = Math.round(this.#fpsFrames / this.#fpsTime);
      this.#fpsFrames = 0;
      this.#fpsTime = 0;
      this.hud.setStats({
        fps: this.fps,
        bodies: this.physics.bodyCount,
        colliders: this.physics.colliderCount,
      });
    }
  }

  dispose() {
    this.loop.stop();
    this.player?.dispose();
    this.vehicles?.dispose();
    this.physics?.dispose();
    this.renderer?.dispose();
  }
}
