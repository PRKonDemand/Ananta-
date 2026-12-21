import * as THREE from 'three';

/** Broad daylight fill and expanded shadow coverage for the larger city. */
export function createLighting() {
  const group = new THREE.Group();
  group.name = 'Lighting';
  group.add(new THREE.HemisphereLight(0xd8edff, 0x687b55, 1.3));

  const sun = new THREE.DirectionalLight(0xfff0d9, 2.35);
  sun.position.set(650, 900, 480);
  sun.castShadow = true;
  const coarse = typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const shadowSize = coarse ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  // Tight shadow frustum that follows the player (see updateSunShadow):
  // far sharper and cheaper than covering the whole 2000 m island.
  sun.shadow.camera.left = -130;
  sun.shadow.camera.right = 130;
  sun.shadow.camera.top = 130;
  sun.shadow.camera.bottom = -130;
  sun.shadow.camera.near = 50;
  sun.shadow.camera.far = 2200;
  sun.shadow.bias = -0.0005;
  // Single normalBias (a duplicate 0.02 line above this was dead code):
  // stops shadow acne/shimmer on curved surfaces.
  sun.shadow.normalBias = 0.55;
  sun.shadow.radius = 3;
  group.add(sun);
  group.add(sun.target);
  group.userData.sun = sun;
  return group;
}

/** Move the sun shadow frustum with the player, snapped to shadow texels. */
export function updateSunShadow(lighting, target) {
  const sun = lighting?.userData?.sun;
  if (!sun || !target) return;
  const texel = 260 / sun.shadow.mapSize.x;
  const snap = (v) => Math.round(v / texel) * texel;
  const x = snap(target.x);
  const z = snap(target.z);
  sun.position.set(x + 650, 900, z + 480);
  sun.target.position.set(x, 0, z);
  sun.target.updateMatrixWorld();
}
