import * as THREE from 'three';

/** Broad daylight fill and expanded shadow coverage for the larger city. */
export function createLighting() {
  const group = new THREE.Group();
  group.name = 'Lighting';
  group.add(new THREE.HemisphereLight(0xd8edff, 0x687b55, 1.3));

  const sun = new THREE.DirectionalLight(0xfff0d9, 2.35);
  sun.position.set(650, 900, 480);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -680;
  sun.shadow.camera.right = 680;
  sun.shadow.camera.top = 680;
  sun.shadow.camera.bottom = -680;
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 2200;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.55;
  sun.shadow.radius = 3;
  group.add(sun);
  group.add(sun.target);
  return group;
}
