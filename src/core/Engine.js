import * as THREE from 'three';
import { createScene } from './Scene.js';
import { createCamera } from './Camera.js';
import { createRenderer, maxPixelRatio, resizeRenderer } from './Renderer.js';
import { GameLoop } from './GameLoop.js';
import { AdaptiveResolution } from './AdaptiveResolution.js';
import { Settings } from './Settings.js';
import { WorldManager } from './WorldManager.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { GroundDetection } from '../physics/GroundDetection.js';
import { PlayerCamera } from '../controls/PlayerCamera.js';
import { PlayerController, PLAYER_START } from '../player/PlayerController.js';
import { VehicleManager } from '../vehicles/VehicleManager.js';
import { Hud } from '../UI/Hud.js';
import { MainMenu } from '../UI/MainMenu.js';
import { installLandscapeMode } from './Orientation.js';
import { interpolateTransform } from './Interpolation.js';
import { SoundManager, coasterScreamIntensity } from '../audio/SoundManager.js';
import { setupEnvironment, createComposer } from './PostProcessing.js';

/** No-input state fed to parked cars every physics step (see #frame). */
const IDLE_INPUT = Object.freeze({
  moveX: 0, moveY: 0, accelerator: false, brake: false,
});

/**
 * World focus: the point building-collider activation and the sun shadow
 * frustum follow. While driving it must be the vehicle and while riding
 * the lift it must be the cabin — the player physics body stays where it
 * was when the player got in, so using it would disable colliders and
 * shadows around the moving vehicle. Enter/exit points are adjacent
 * (vehicle within 6.5 m, cabin door within 9 m), so switching focus on
 * enter/exit never jumps.
 */
export function resolveWorldFocus({ inElevator, elevatorPosition, currentVehicle, playerPosition }) {
  if (inElevator && elevatorPosition) return elevatorPosition;
  if (currentVehicle) return currentVehicle.position;
  return playerPosition;
}


/**
 * Safe vehicle-exit position: try both sides of the vehicle (then wider,
 * then rear/front), probing the walkable surface below each candidate with
 * a downward ground raycast. The first candidate whose ground is near the
 * vehicle's own height and not too steep wins, so exiting on the Tower
 * Bridge deck, Green Island or an elevated road places the player on that
 * surface instead of at fixed road height. Falls back beside the vehicle
 * at vehicle height if no ground is found (e.g. mid-air).
 * `probeGround(x, z, fromY)` returns { height, slopeDegrees } or null.
 */
export function findVehicleExitPosition(vehicle, probeGround) {
  const p = vehicle.position;
  const right = { x: Math.cos(vehicle.yaw), z: -Math.sin(vehicle.yaw) };
  const forward = { x: -Math.sin(vehicle.yaw), z: -Math.cos(vehicle.yaw) };
  const candidates = [
    { x: p.x + right.x * 1.9, z: p.z + right.z * 1.9 },
    { x: p.x - right.x * 1.9, z: p.z - right.z * 1.9 },
    { x: p.x + right.x * 2.9, z: p.z + right.z * 2.9 },
    { x: p.x - right.x * 2.9, z: p.z - right.z * 2.9 },
    { x: p.x - forward.x * 3.4, z: p.z - forward.z * 3.4 },
    { x: p.x + forward.x * 3.4, z: p.z + forward.z * 3.4 },
  ];
  for (const candidate of candidates) {
    const ground = probeGround(candidate.x, candidate.z, p.y + 3);
    if (!ground) continue;
    if (ground.height < p.y - 4 || ground.height > p.y + 2) continue;
    if ((ground.slopeDegrees ?? 0) > 45) continue;
    return { x: candidate.x, y: ground.height + 0.92, z: candidate.z };
  }
  return { x: candidates[0].x, y: p.y + 0.92, z: candidates[0].z };
}

/**
 * Respawn guard: only for truly falling out of the world. Bounds cover
 * the whole map including Fairyland (centre z=1550, bridge to z=1270)
 * and the seabed (y~-16) so cars can drive the full bridge and even
 * underwater without being teleported back — the old |z|>2350 / y<-2
 * limits fired mid-bridge and in the sea, which felt like invisible
 * collisions.
 */
export function needsRespawn(position) {
  return position.y < -30
    || Math.abs(position.x) > 1700
    || position.z < -1700
    || position.z > 2600;
}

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
    this.onCoaster = false;
  }

  #fpsFrames;
  #fpsTime;

  async init() {
    this.physics = await PhysicsWorld.create();
    this.world = new WorldManager(this.scene, this.physics).build();
    setupEnvironment(this.renderer, this.scene);
    this.composer = createComposer(this.renderer, this.scene, this.camera);
    // Anti-glitter pass: distant road/marble textures shimmer when sampled
    // at a shallow angle with weak filtering. Give every texture full
    // mipmaps + the best anisotropy the GPU offers (capped at 8 for phone
    // GPUs) so far surfaces stay stable while moving.
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const seenTextures = new Set();
    this.scene.traverse((o) => {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        for (const key of ['map', 'emissiveMap', 'roughnessMap', 'normalMap']) {
          const tex = m?.[key];
          if (tex && !seenTextures.has(tex)) {
            seenTextures.add(tex);
            tex.anisotropy = maxAniso;
            tex.generateMipmaps = true;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.needsUpdate = true;
          }
        }
      }
    });
    this.ground = new GroundDetection(this.physics);
    this.player = new PlayerController(this.scene, this.physics);
    this.vehicles = new VehicleManager(this.scene, this.physics);
    this.playerCamera = new PlayerCamera(this.camera, this.canvas, this.physics);
    this.adaptiveResolution = new AdaptiveResolution({
      minRatio: 0.9,
      maxRatio: Math.min(window.devicePixelRatio || 1, maxPixelRatio()),
      initialRatio: this.renderer.getPixelRatio(),
    });
    this.hud = new Hud();
    this.sound = new SoundManager();
    this.sound.muted = !Settings.sound;
    this.playerCamera.invertX = Settings.invertX;
    this.playerCamera.invertY = Settings.invertY;
    Settings.onChange(() => {
      this.sound.muted = !Settings.sound;
      this.playerCamera.invertX = Settings.invertX;
      this.playerCamera.invertY = Settings.invertY;
    });
    this.prevJumpInput = false;
    const unlockAudio = () => this.sound.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });

    this.currentState = this.#snapshot();
    this.prevState = this.currentState;
    // Precompile shaders during load so first-appear hitches never
    // interrupt movement later.
    this.renderer.compileAsync?.(this.scene, this.camera).catch(() => {});
    installLandscapeMode(() => {
      resizeRenderer(this.renderer, this.camera);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
    });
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
    const coaster = this.world.coaster;
    if (!this.currentVehicle && coaster && coaster.state === 'station'
      && coaster.distanceToStation(this.player.position) < 12) {
      this.onCoaster = true;
      this.player.setEnabled(false);
      this.coasterScreamCooldown = 0;
      this.coasterScreamAge = 2.5; // first lift whoop a couple of seconds in
      coaster.startRide();
      this.sound.blip(990);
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
      const exit = findVehicleExitPosition(vehicle,
        (x, z, fromY) => this.ground.probe(x, z, fromY));
      this.player.setPosition(exit.x, exit.y, exit.z);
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
      this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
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
      if (this.onCoaster) {
        if (this.world.coaster.update(STEP)) this.coasterDone = true;
      } else if (this.inElevator) {
        // Lift physics runs on the same fixed 60 Hz step as everything
        // else; the cabin visual is interpolated between steps below.
        if (this.world.elevator.update(STEP)) this.elevatorArrived = true;
      } else if (this.currentVehicle) {
        this.currentVehicle.update(input, STEP, this.hud.speedMultiplier);
      } else {
        this.player.update(input, STEP, this.hud.speedMultiplier, this.playerCamera.desiredYaw);
      }
      // Parked cars get the same suspension update with no input.
      // Without it a parked DynamicCar has gravity + chassis collider
      // but no suspension force, so it sinks until the chassis rests
      // on the ground — tyre bottoms 27 cm BELOW the surface — then
      // pops up when the player gets in and update() starts running.
      // Idle update keeps every parked car's tyres exactly at ground
      // level (32 suspension rays/step for 8 cars is negligible).
      for (const vehicle of this.vehicles.vehicles) {
        if (vehicle.kind === 'car' && vehicle !== this.currentVehicle) {
          vehicle.update(IDLE_INPUT, STEP, 1);
        }
      }
      this.world.traffic?.update(STEP);
      this.physics.stepFixed(1);
      this.currentState = this.#snapshot();
      this.physicsAccumulator -= STEP;
      steps++;
    }
    if (steps === 6) this.physicsAccumulator = 0; // avoid spiral of death
    this.#checkRespawn(elapsed);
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

    if (this.onCoaster) {
      const coaster = this.world.coaster;
      const head = coaster.position;
      this.player.avatar.position.set(head.x, head.y + 1.05, head.z);
      this.player.avatar.rotation.y = Math.atan2(-coaster.tangent.x, -coaster.tangent.z);
      this.hud.setActionLabel(`🎢 ${Math.round(coaster.speed * 3.6)} km/h`);
      // Rider screams: decision check only per frame (nodes are
      // created just on a burst), cooldown stops bursts stacking.
      // No new screams once the lap has finished.
      if (!this.coasterDone) {
        this.coasterScreamCooldown = Math.max(
          0, (this.coasterScreamCooldown || 0) - delta);
        this.coasterScreamAge = (this.coasterScreamAge ?? 99) + delta;
        const scream = coasterScreamIntensity({
          speed: coaster.speed,
          tangentY: coaster.tangent.y,
          cooldownRemaining: this.coasterScreamCooldown,
          secondsSinceLastScream: this.coasterScreamAge,
        });
        if (scream > 0) {
          this.sound.coasterScreams(scream);
          this.coasterScreamCooldown = 2.2 - scream * 0.7;
          this.coasterScreamAge = 0;
        }
      }
      this.playerCamera.follow(
        { x: head.x, y: head.y + 1.6, z: head.z }, delta, true,
        Math.atan2(-coaster.tangent.x, -coaster.tangent.z), coaster.speed);
      if (this.coasterDone) {
        this.coasterDone = false;
        this.onCoaster = false;
        this.hud.setActionLabel(null);
        const st = coaster.station;
        this.player.setPosition(st.x, st.y + 0.4, st.z - 4.6);
        this.player.setEnabled(true);
        this.sound.blip(990);
        this.currentState = this.#snapshot();
        this.prevState = this.currentState;
      }
    } else if (this.inElevator) {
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
      this.player.avatar.position.set(cabin.x, cabin.y + 0.62, cabin.z);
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
      const coaster = this.world.coaster;
      if (!nearby && coaster && coaster.state === 'station'
        && coaster.distanceToStation(this.player.position) < 12) {
        this.hud.setActionLabel('🎢 RIDE COASTER');
      } else if (!nearby && elevator && !elevator.moving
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
    if (this.currentVehicle?.kind === 'car' || this.currentVehicle?.kind === 'plane') {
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
      // On the coaster, feed a scaled speed so the wind rushes too.
      this.sound.update({
        inVehicle: false,
        speed: this.onCoaster ? this.world.coaster.speed * 0.22 : 0,
        lateralSlip: 0,
      });
    }

    const worldFocus = resolveWorldFocus({
      inElevator: this.inElevator,
      elevatorPosition: this.world.elevator?.position,
      currentVehicle: this.currentVehicle,
      playerPosition: this.player.position,
    });
    this.world.update(elapsed, delta, worldFocus);
    this.minimapTime = (this.minimapTime || 0) + delta;
    if (this.minimapTime > 0.12) {
      this.minimapTime = 0;
      const focusPos = this.currentVehicle ? this.currentVehicle.position : this.player.position;
      this.hud.drawMinimap(focusPos.x, focusPos.z, this.playerCamera.desiredYaw);
      if (this.currentVehicle?.kind === 'car' || this.currentVehicle?.kind === 'plane') {
        this.hud.drawSpeedometer(this.currentVehicle.speed, this.currentVehicle.gear, this.currentVehicle.rpm);
      }
    }
    for (const vehicle of this.vehicles.vehicles) {
      if (vehicle.headlight) vehicle.headlight.intensity = (this.world.nightFactor || 0) * 260;
    }
    // Ambient life: occasional distant chatter, footsteps while walking.
    this.chatterTime = (this.chatterTime || 4) - delta;
    if (this.chatterTime < 0) {
      this.chatterTime = 5 + Math.random() * 9;
      this.sound.chatter();
    }
    if (!this.currentVehicle && (input.moveX || input.moveY)) {
      this.stepTime = (this.stepTime || 0) - delta;
      if (this.stepTime < 0) {
        this.stepTime = input.sprint ? 0.3 : 0.42;
        this.sound.footstep();
      }
    }
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);

    const budgetMs = this.loop.cappedTo45 ? 1000 / 45 : 1000 / 60;
    const nextRatio = this.adaptiveResolution.sample(
      delta * 1000, performance.now(), budgetMs);
    if (nextRatio !== null) {
      this.renderer.setPixelRatio(nextRatio);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer?.setPixelRatio(nextRatio);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
    }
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


  /**
   * World-edge / sea recovery: if the active body (vehicle, lift cabin or
   * player) falls below the safe threshold or leaves the world boundary,
   * return the player to the safe spawn with all interaction state reset.
   * A 2 s cooldown plus the safe spawn height prevent respawn loops.
   */
  #checkRespawn(elapsed) {
    const active = this.inElevator
      ? this.world.elevator?.position
      : this.currentVehicle
        ? this.currentVehicle.position
        : this.player.position;
    if (!active || !needsRespawn(active)) return;
    if (elapsed - (this.lastRespawnAt ?? -10) < 2) return;
    this.lastRespawnAt = elapsed;
    this.currentVehicle = null;
    this.inElevator = false;
    this.elevatorArrived = false;
    this.hud.setVehicleMode(false);
    this.hud.setActionLabel(null);
    this.player.setEnabled(true);
    this.player.setPosition(PLAYER_START.x, PLAYER_START.y, PLAYER_START.z);
    this.playerCamera.setYaw(0);
    this.playerCamera.smoothedTarget = null;
    this.currentState = this.#snapshot();
    this.prevState = this.currentState;
    this.sound.blip(660);
  }

  dispose() {
    this.loop.stop();
    this.player?.dispose();
    this.vehicles?.dispose();
    this.physics?.dispose();
    this.renderer?.dispose();
  }
}
