import * as THREE from 'three';

/**
 * V1 environmental lighting: hemisphere ambient + one directional sun with
 * shadows over the central island. Shadow camera covers the road network
 * (the area V1 gameplay/testing happens in) at reasonable resolution.
 */
export function createLighting() {
  const group = new THREE.Group();
  group.name = 'Lighting';

  const hemisphere = new THREE.HemisphereLight(0xcfe6f5, 0x5d7a4a, 1.15);
  group.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
  sun.position.set(260, 380, 170);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -300;
  sun.shadow.camera.right = 300;
  sun.shadow.camera.top = 300;
  sun.shadow.camera.bottom = -300;
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 1000;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  group.add(sun);
  group.add(sun.target);

  return group;
}
