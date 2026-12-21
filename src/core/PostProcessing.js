import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Visual polish layer: image-based lighting (environment reflections so
 * car paint and glass look glossy) + bloom for true emissives only
 * (landmark lamp glow / beacons, emissiveIntensity > 1). Threshold 1.0
 * keeps sunlit pale marble and sky out of the bloom pass — at 0.85
 * they bloomed and spread a white haze over the whole screen.
 * Environment intensity stays low so the white studio room does not
 * wash every surface pale; car paint still reads glossy.
 */
export function setupEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.15;
  pmrem.dispose();
}

export function createComposer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.18, // strength: gentle, no screen-wide glow
    0.4, // radius: tight around the emissive itself
    1.0, // threshold: only true emissives (intensity > 1) bloom
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return composer;
}
