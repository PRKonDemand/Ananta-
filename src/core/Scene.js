import * as THREE from 'three';

/** Root scene with distance fog matched to the sky horizon colour. */
export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6f5);
  scene.fog = new THREE.Fog(0xcfe6f5, 1600, 4300);
  return scene;
}
