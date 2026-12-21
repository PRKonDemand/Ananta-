import * as THREE from 'three';
import { SKY_HORIZON_COLOR } from '../world/environment/Sky.js';

/**
 * Root scene. Fog is only for the extreme horizon edge: it starts at
 * 3000 m, well beyond every playable view (city <-> Fairyland is
 * ~1550 m, city <-> Green Island ~900 m), so the whole game world
 * stays completely clear with no white haze. Its colour is the clear
 * blue sky horizon, and DayNight keeps fog/background matched to the
 * horizon colour through dusk and night.
 */
export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY_HORIZON_COLOR);
  scene.fog = new THREE.Fog(SKY_HORIZON_COLOR, 3000, 6200);
  return scene;
}
