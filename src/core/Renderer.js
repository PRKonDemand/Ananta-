import * as THREE from 'three';

/**
 * WebGL renderer: anti-aliased, devicePixelRatio-aware (capped at 2 so high-
 * DPI phones do not render at 3-4x for no visible gain), ACES tone mapping,
 * sRGB output and soft shadows.
 */
export function maxPixelRatio() {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse ? 1.5 : 2;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio()));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function resizeRenderer(renderer, camera) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  // Preserve the current (possibly adapted) pixel ratio: resetting to the
  // cap on every resize — Android URL-bar show/hide fires these often —
  // undid adaptive quality and caused resolution flicker.
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
