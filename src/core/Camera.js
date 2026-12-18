import * as THREE from 'three';
import { WORLD } from '../config/WorldConfig.js';

/** Perspective camera configured from WorldConfig (metre scale). */
export function createCamera(aspect) {
  const { fov, near, far } = WORLD.camera;
  return new THREE.PerspectiveCamera(fov, aspect, near, far);
}
