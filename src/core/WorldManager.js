import { createIslandMesh } from '../world/island/Island.js';
import { createIslandCollider } from '../world/island/IslandColliders.js';
import { createRoadMeshes } from '../world/roads/Roads.js';
import { createRoadColliders } from '../world/roads/RoadColliders.js';
import { createBuildings } from '../world/buildings/Buildings.js';
import { createBuildingColliders } from '../world/buildings/BuildingColliders.js';
import { Water } from '../world/waterways/Water.js';
import { createSky } from '../world/environment/Sky.js';
import { createLighting } from '../world/environment/Lighting.js';
import { LandmarkManager } from '../world/landmarks/LandmarkManager.js';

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
    this.scene.add(createSky());
    this.scene.add(createLighting());
    this.scene.add(createIslandMesh());
    this.colliders.push(createIslandCollider(this.physics).collider);
    this.scene.add(createRoadMeshes());
    this.colliders.push(...createRoadColliders(this.physics));
    this.scene.add(createBuildings());
    this.colliders.push(...createBuildingColliders(this.physics));
    this.landmarks = new LandmarkManager(this.scene, this.physics).build([1, 2]);
    this.colliders.push(...this.landmarks.colliders);
    this.water = new Water();
    this.scene.add(this.water.mesh);
    this.physics.stepFixed(1);
    return this;
  }
  update(elapsedSeconds) {
    this.water?.update(elapsedSeconds);
    this.landmarks?.update(elapsedSeconds);
  }
}
