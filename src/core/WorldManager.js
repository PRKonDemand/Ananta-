import { createIslandMesh } from '../world/island/Island.js';
import { createIslandCollider } from '../world/island/IslandColliders.js';
import { createRoadMeshes } from '../world/roads/Roads.js';
import { createRoadColliders } from '../world/roads/RoadColliders.js';
import { createBuildings } from '../world/buildings/Buildings.js';
import { createBuildingColliders } from '../world/buildings/BuildingColliders.js';
import { Water } from '../world/waterways/Water.js';
import { createSky } from '../world/environment/Sky.js';
import { createLighting, updateSunShadow } from '../world/environment/Lighting.js';
import { LandmarkManager } from '../world/landmarks/LandmarkManager.js';
import { createSecondIslandMesh, createSecondIslandCollider } from '../world/second-island/SecondIsland.js';
import { createTowerBridge, createTowerBridgeColliders } from '../world/second-island/TowerBridge.js';
import { ShanghaiElevator } from '../world/landmarks/shanghai/ShanghaiElevator.js';
import { createSignBoards } from '../world/signs/SignBoards.js';
import { Traffic } from '../world/traffic/Traffic.js';
import { createAirport } from '../world/second-island/Airport.js';
import { Pedestrians } from '../world/people/Pedestrians.js';
import { DayNight } from '../world/environment/DayNight.js';
import { createFairylandMesh, createFairylandCollider, createFairyBridge, createFairyCastle } from '../world/fairyland/Fairyland.js';
import { RollerCoaster } from '../world/fairyland/RollerCoaster.js';
import { FairylandAttractions } from '../world/fairyland/FairylandAttractions.js';
import { createFairyAirport } from '../world/fairyland/FairyAirport.js';

/** Builds the expanded city with walkable terrain and solid building footprints. */
export class WorldManager {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.water = null;
    this.landmarks = null;
    this.colliders = [];
  }
  build() {
    this.sky = createSky();
    this.scene.add(this.sky);
    this.skyDome = this.sky.getObjectByName('SkyGradient');
    this.lighting = createLighting();
    this.scene.add(this.lighting);
    this.scene.add(createIslandMesh());
    this.colliders.push(createIslandCollider(this.physics).collider);
    this.scene.add(createRoadMeshes());
    this.colliders.push(...createRoadColliders(this.physics));
    this.scene.add(createBuildings());
    this.buildingColliders = createBuildingColliders(this.physics);
    this.colliders.push(...this.buildingColliders);
    this.landmarks = new LandmarkManager(this.scene, this.physics).build([1, 2]);
    this.colliders.push(...this.landmarks.colliders);
    this.scene.add(createSecondIslandMesh());
    this.colliders.push(createSecondIslandCollider(this.physics));
    this.scene.add(createTowerBridge());
    this.colliders.push(...createTowerBridgeColliders(this.physics));
    this.elevator = new ShanghaiElevator(this.scene, this.physics);
    createSignBoards(this.scene, this.physics);
    this.traffic = new Traffic(this.scene, this.physics);
    createAirport(this.scene, this.physics);
    this.scene.add(createFairylandMesh());
    this.colliders.push(createFairylandCollider(this.physics));
    this.colliders.push(...createFairyBridge(this.scene, this.physics));
    createFairyCastle(this.scene, this.physics);
    createFairyAirport(this.scene, this.physics);
    this.coaster = new RollerCoaster(this.scene);
    this.fairyAttractions = new FairylandAttractions(this.scene, this.physics);
    this.water = new Water();
    this.scene.add(this.water.mesh);
    this.pedestrians = new Pedestrians(this.scene);
    this.dayNight = new DayNight(this.scene, this.lighting);
    this.physics.stepFixed(1);
    return this;
  }
  update(elapsedSeconds, delta = 0, focus = null) {
    // Sky dome follows the world focus (player/vehicle, ~12 m from the
    // camera) so its 6000 m radius always stays inside the 6500 m far
    // plane; a fixed dome was clipped and left a flat pale background.
    // Clouds and sun stay world-anchored. Menu orbit passes focus=null
    // and the dome rests at the origin, 300 m from the menu camera.
    if (focus && this.skyDome) this.skyDome.position.set(focus.x, 0, focus.z);
    this.water?.update(elapsedSeconds);
    updateSunShadow(this.lighting, focus);
    // Once a second, sleep far building colliders so the physics
    // broadphase only tracks what can actually be hit.
    this.colliderCheckTime = (this.colliderCheckTime || 0) + delta;
    if (focus && this.colliderCheckTime > 1 && this.buildingColliders) {
      this.colliderCheckTime = 0;
      for (const collider of this.buildingColliders) {
        const t = collider.translation();
        const near = Math.hypot(t.x - focus.x, t.z - focus.z) < 750;
        if (collider.isEnabled() !== near) collider.setEnabled(near);
      }
    }
    this.landmarks?.update(elapsedSeconds);
    this.pedestrians?.update(delta, focus);
    this.fairyAttractions?.update(delta, focus);
    this.nightFactor = this.dayNight?.update(delta) ?? 0;
  }
}
