import { createIslandMesh } from '../world/island/Island.js';
import { createIslandCollider } from '../world/island/IslandColliders.js';
import { createRoadMeshes } from '../world/roads/Roads.js';
import { createRoadColliders } from '../world/roads/RoadColliders.js';
import { Water } from '../world/waterways/Water.js';
import { createSky } from '../world/environment/Sky.js';
import { createLighting } from '../world/environment/Lighting.js';
import { LandmarkManager } from '../world/landmarks/LandmarkManager.js';

/**
 * Builds the V1 world: island, roads, water, sky and lighting visuals, plus
 * the matching physics colliders. Visual and collider construction for each
 * feature happen side by side here so a feature is never added to one side
 * only.
 *
 * Future versions register buildings/nature/player/vehicles here (or in
 * their own managers) without touching the V1 foundation.
 */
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

    // Island: visual mesh + heightfield collider from the same samples.
    this.scene.add(createIslandMesh());
    this.colliders.push(createIslandCollider(this.physics).collider);

    // Roads: asphalt/shoulder/markings + segment box colliders.
    this.scene.add(createRoadMeshes());
    this.colliders.push(...createRoadColliders(this.physics));

    // Landmark district Phases 1-2 (Shanghai + Tokyo): models + simplified
    // static colliders, placed per docs/LANDMARKS_PLAN.md. Paris reserved.
    this.landmarks = new LandmarkManager(this.scene, this.physics).build([1, 2]);
    this.colliders.push(...this.landmarks.colliders);

    // Water surface at sea level (physics volume arrives in V2).
    this.water = new Water();
    this.scene.add(this.water.mesh);

    // One fixed step so raycasts and contacts are valid from frame one.
    this.physics.stepFixed(1);
    return this;
  }

  update(elapsedSeconds) {
    this.water?.update(elapsedSeconds);
    this.landmarks?.update(elapsedSeconds);
  }
}
