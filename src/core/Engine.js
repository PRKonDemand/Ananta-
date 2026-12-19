import * as THREE from 'three';
import { createScene } from './Scene.js';
import { createCamera } from './Camera.js';
import { createRenderer, maxPixelRatio, resizeRenderer } from './Renderer.js';
import { GameLoop } from './GameLoop.js';
import { WorldManager } from './WorldManager.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { GroundDetection } from '../physics/GroundDetection.js';
import { PlayerCamera } from '../controls/PlayerCamera.js';
import { PlayerController } from '../player/PlayerController.js';
import { VehicleManager } from '../vehicles/VehicleManager.js';
import { Hud } from '../UI/Hud.js';
import { MainMenu } from '../UI/MainMenu.js';
import { installLandscapeMode } from './Orientation.js';
import { interpolateTransform } from './Interpolation.js';
import { SoundManager } from '../audio/SoundManager.js';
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
    this.physicsAccumulator = 0;
    this.prevState = null;
    this.currentState = null;
    this.#fpsFrames = 0;
    this.#fpsTime = 0;
    this.currentVehicle = null;
    this.inElevator = false;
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
    this.sound = new SoundManager();
    this.prevJumpInput = false;
    const unlockAudio = () => this.sound.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });

    this.currentState = this.#snapshot();
    this.prevState = this.currentState;
    // Precompile shaders during load so first-appear hitches never
    // interrupt movement later.
    this.renderer.compileAsync?.(this.scene, this.camera).catch(() => {});
    installLandscapeMode(() => resizeRenderer(this.renderer, this.camera));
    this.menuOpen = true;
    this.hud.root.style.display = 'none';
    new MainMenu(this);
    this.loop.start();
    return this;
  }

  /** Leave the main menu and begin playing. */
  startGame() {
    this.menuOpen = false;
    this.hud.root.style.display = '';
    this.playerCamera.setYaw(0);
    this.playerCamera.smoothedTarget = null;
  }

  #interact() {
    const elevator = this.world.elevator;
    if (this.inElevator) {
      // Stop / resume the lift anywhere.
      const lift = this.world.elevator;
      if (lift.moving) { lift.stop(); this.sound.blip(620); }
      else if (lift.stopped) { lift.resume(); this.sound.blip(880); }
      return;
    }
    if (!this.currentVehicle && elevator && !elevator.moving
      && elevator.distanceTo(this.player.position) < 9) {
      this.inElevator = true;
      this.player.setEnabled(false);
      this.player.avatar.visible = true;
      this.player.avatar.scale.setScalar(1);
      elevator.ride();
      this.sound.blip(880);
      return;
    }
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
      this.playerCamera.setYaw(vehicle.yaw);
      this.currentVehicle = null;
      this.hud.setVehicleMode(false);
      return;
    }

    const vehicle = this.vehicles.nearest(this.player.position);
    if (!vehicle) return;
    this.currentVehicle = vehicle;
    this.player.setEnabled(false);
    this.player.setRiding(vehicle);
    this.playerCamera.setYaw(vehicle.yaw);
    this.hud.setVehicleMode(vehicle);
  }

  /** Physics transforms of player + vehicles, for render interpolation. */
  #snapshot() {
    const p = this.player.position;
    return {
      player: { x: p.x, y: p.y, z: p.z, yaw: this.player.yaw },
      elevatorY: this.world?.elevator?.floorY ?? 0,
      vehicles: this.vehicles.vehicles.map((vehicle) => {
        const v = vehicle.position;
        const q = vehicle.quaternion ?? { x: 0, y: Math.sin(vehicle.yaw / 2), z: 0, w: Math.cos(vehicle.yaw / 2) };
        return { x: v.x, y: v.y, z: v.z, yaw: vehicle.yaw, quaternion: { ...q } };
      }),
    };
  }

  #frame(delta, elapsed) {
    if (this.menuOpen) {
      // Slow cinematic orbit over the city behind the title menu.
      const t = elapsed * 0.03;
      this.camera.position.set(Math.sin(t) * 300, 130 + Math.sin(elapsed * 0.1) * 18, Math.cos(t) * 300);
      this.camera.lookAt(-20, 90, -20);
      this.world.update(elapsed, delta, null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const input = this.hud.getInput();
    if (input.interactPressed) {
      this.#interact();
      this.sound.blip(this.currentVehicle ? 760 : 520);
      this.currentState = this.#snapshot();
      this.prevState = this.currentState;
    }

    // Fixed 60 Hz physics, decoupled from render rate. Leftover time
    // becomes the interpolation alpha, so visuals move smoothly even
    // when the display runs at 30/90/120 Hz or frames drop.
    const STEP = 1 / 60;
    this.physicsAccumulator += Math.min(delta, 0.1);
    let steps = 0;
    while (this.physicsAccumulator >= STEP && steps < 6) {
      this.prevState = this.currentState;
      if (this.inElevator) {
        // Lift physics runs on the same fixed 60 Hz step as everything
        // else; the cabin visual is interpolated between steps below.
        if (this.world.elevator.update(STEP)) this.elevatorArrived = true;
      } else if (this.currentVehicle) {
        this.currentVehicle.update(input, STEP, this.hud.speedMultiplier);
      } else {
        this.player.update(input, STEP, this.hud.speedMultiplier, this.playerCamera.desiredYaw);
      }
      this.world.traffic?.update(STEP);
      this.physics.stepFixed(1);
      this.currentState = this.#snapshot();
      this.physicsAccumulator -= STEP;
      steps++;
    }
    if (steps === 6) this.physicsAccumulator = 0; // avoid spiral of death
    const alpha = this.physicsAccumulator / STEP;

    // Interpolated render transforms for player and vehicles.
    const playerRender = interpolateTransform(
      this.prevState.player, this.currentState.player, alpha);
    const vehicleRenders = this.currentState.vehicles.map((current, i) => {
      const prev = this.prevState.vehicles[i];
      const render = interpolateTransform(prev, current, alpha);
      if (prev.quaternion && current.quaternion) {
        const a = new THREE.Quaternion(
          prev.quaternion.x, prev.quaternion.y, prev.quaternion.z, prev.quaternion.w);
        const b = new THREE.Quaternion(
          current.quaternion.x, current.quaternion.y, current.quaternion.z, current.quaternion.w);
        render.quaternion = a.slerp(b, alpha);
      }
      return render;
    });
    this.vehicles.vehicles.forEach((vehicle, i) =>
      vehicle.setVisualTransform(vehicleRenders[i]));

    if (this.inElevator) {
      const elevator = this.world.elevator;
      const arrived = !!this.elevatorArrived;
      this.elevatorArrived = false;
      // Interpolated cabin height between fixed physics steps: no jitter
      // at any display refresh rate. Camera follows this smoothed target
      // through its own damping, separated from physics.
      const renderY = this.prevState.elevatorY
        + (this.currentState.elevatorY - this.prevState.elevatorY) * alpha;
      elevator.setRenderY(renderY);
      const cabin = { ...elevator.position, y: renderY };
      this.player.avatar.position.set(cabin.x, cabin.y + 0.25, cabin.z);
      this.player.avatar.rotation.y = this.playerCamera.desiredYaw + Math.PI;
      this.hud.setActionLabel(elevator.moving
        ? `⏸ STOP · ${Math.round(elevator.floorY)} m`
        : `▶ RESUME · ${Math.round(elevator.floorY)} m`);
      this.playerCamera.follow(
        { x: cabin.x, y: cabin.y + 1.7, z: cabin.z }, delta, false);
      if (arrived) {
        this.inElevator = false;
        this.hud.setActionLabel(null);
        if (elevator.atTop) {
          // Step out toward the tower onto the observation-deck walkway
          // (cabin is NE of the tower; deck is back toward centre).
          this.player.setPosition(cabin.x - 4.5, cabin.y + 1.1, cabin.z - 4.5);
        } else {
          this.player.setPosition(cabin.x + 6, cabin.y + 1.1, cabin.z + 6);
        }
        this.player.setEnabled(true);
        this.sound.blip(990);
        this.currentState = this.#snapshot();
        this.prevState = this.currentState;
      }
    } else if (this.currentVehicle) {
      const index = this.vehicles.vehicles.indexOf(this.currentVehicle);
      const render = vehicleRenders[index];
      this.player.syncRiding(this.currentVehicle);
      this.player.avatar.position.set(
        render.x, render.y + this.player.ridingOffset.y, render.z + this.player.ridingOffset.z);
      this.player.avatar.rotation.y = render.yaw;
      this.playerCamera.follow(
        { x: render.x, y: render.y + 0.85, z: render.z }, delta, true,
        render.yaw, this.currentVehicle.speed);
    } else {
      this.player.setVisualTransform(playerRender);
      const nearby = this.vehicles.nearest(this.player.position);
      const elevator = this.world.elevator;
      if (!nearby && elevator && !elevator.moving
        && elevator.distanceTo(this.player.position) < 9) {
        this.hud.setActionLabel(elevator.atTop ? 'LIFT DOWN' : 'ENTER LIFT');
      } else {
        this.hud.setNearbyVehicle(nearby);
      }
      this.playerCamera.follow(
        { x: playerRender.x, y: playerRender.y + 0.82, z: playerRender.z }, delta, false);
    }

    // Collision sound: sudden speed loss while driving = impact.
    if (this.currentVehicle) {
      const speedNow = Math.abs(this.currentVehicle.speed);
      if (this.prevVehicleSpeed !== undefined
        && this.prevVehicleSpeed - speedNow > 4.5 && !input.brake) {
        this.sound.crash(Math.min(1, (this.prevVehicleSpeed - speedNow) / 12));
      }
      this.prevVehicleSpeed = speedNow;
    } else {
      this.prevVehicleSpeed = undefined;
    }
    if (input.jump && !this.prevJumpInput && !this.currentVehicle) this.sound.jump();
    this.prevJumpInput = !!input.jump;
    if (this.currentVehicle?.kind === 'car') {
      const v = this.currentVehicle.body.linvel();
      const yaw = this.currentVehicle.yaw;
      const lateralSlip = Math.abs(v.x * Math.cos(yaw) - v.z * Math.sin(yaw)) / 8;
      this.sound.update({
        inVehicle: true, kind: 'car', braking: !!input.brake,
        rpm: this.currentVehicle.rpm,
        speed: this.currentVehicle.speed,
        throttle: input.accelerator ? 1 : Math.max(0, input.moveY || 0),
        lateralSlip,
      });
    } else if (this.currentVehicle) {
      this.sound.update({
        inVehicle: true, kind: 'bike', braking: !!input.brake,
        rpm: 1800 + Math.abs(this.currentVehicle.speed) * 420,
        speed: this.currentVehicle.speed,
        throttle: input.accelerator ? 1 : 0, lateralSlip: 0,
      });
    } else {
      this.sound.update({ inVehicle: false, speed: 0, lateralSlip: 0 });
    }

    this.world.update(elapsed, delta, this.player.position);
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
      this.#adaptQuality();
    }
  }

  /** Drop render resolution if FPS stays low; restore when it recovers. */
  #adaptQuality() {
    const cap = Math.min(window.devicePixelRatio || 1, maxPixelRatio());
    const current = this.renderer.getPixelRatio();
    if (this.fps > 0 && this.fps < 24 && current > 1) {
      this.renderer.setPixelRatio(Math.max(1, current - 0.25));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    } else if (this.fps >= 50 && current < cap) {
      this.renderer.setPixelRatio(Math.min(cap, current + 0.25));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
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
