import * as THREE from 'three';
import { landmarkMaterials } from './LandmarkMaterials.js';
import { placementById } from './LandmarkPlacement.js';

/**
 * Landmark accent lighting. The game has no day/night cycle yet, so night
 * illumination is emissive-led (lit windows, clock faces, lamp globes,
 * beacons) with a small number of non-shadow point lights for local glow —
 * mobile-safe. Beacon pulse is the only per-frame work.
 */
export function createLandmarkLighting() {
  const group = new THREE.Group();
  group.name = 'LandmarkLighting';

  const pearl = placementById('oriental-pearl-tower');
  const pearlGlow = new THREE.PointLight(0xff9ec4, 90000, 420, 1.9);
  pearlGlow.position.set(pearl.x, 300, pearl.z);
  group.add(pearlGlow);

  const shanghai = placementById('shanghai-tower');
  const crownGlow = new THREE.PointLight(0x9fd4e8, 70000, 380, 1.9);
  crownGlow.position.set(shanghai.x, 600, shanghai.z);
  group.add(crownGlow);

  // Warm wash along The Bund promenade (two lights, one per segment).
  for (const x of [-56, 56]) {
    const bundGlow = new THREE.PointLight(0xffc98a, 26000, 190, 1.9);
    bundGlow.position.set(x, 42, 262);
    group.add(bundGlow);
  }

  const skytree = placementById('tokyo-skytree');
  const skytreeGlow = new THREE.PointLight(0xbfe0f2, 80000, 400, 1.9);
  skytreeGlow.position.set(skytree.x, 360, skytree.z);
  group.add(skytreeGlow);

  const tokyoTower = placementById('tokyo-tower');
  const towerGlow = new THREE.PointLight(0xffb37a, 45000, 300, 1.9);
  towerGlow.position.set(tokyoTower.x, 170, tokyoTower.z);
  group.add(towerGlow);

  const materials = landmarkMaterials();
  return {
    group,
    update(elapsedSeconds) {
      const pulse = 0.65 + 0.35 * Math.sin(elapsedSeconds * 2.4);
      materials.beacon.emissiveIntensity = 2.2 * pulse;
      materials.lampGlow.emissiveIntensity = 1.45 + 0.15 * Math.sin(elapsedSeconds * 0.9);
    },
  };
}
