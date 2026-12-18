import { WORLD } from '../../config/WorldConfig.js';
import { distanceToRoadNetwork } from '../roads/RoadSegments.js';

const { plateauHeight, plateauRadius, coastBaseRadius } = WORLD.island;
const HILLS = Object.freeze([
  Object.freeze({ x: -545, z: -145, height: 18, sigma: 62 }),
  Object.freeze({ x: 545, z: 150, height: 15, sigma: 58 }),
  Object.freeze({ x: -105, z: 565, height: 12, sigma: 54 }),
]);
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function smootherstep(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }
function smoothstep(a, b, x) { return smootherstep((x - a) / (b - a)); }
export function coastRadiusAt(theta) {
  return coastBaseRadius + 30 * Math.sin(3 * theta + 1.3)
    + 18 * Math.sin(5 * theta - 0.7) + 10 * Math.sin(9 * theta + 0.4);
}
export function heightAt(x, z) {
  const r = Math.hypot(x, z), coast = coastRadiusAt(Math.atan2(z, x));
  let height;
  if (r <= plateauRadius) height = plateauHeight;
  else if (r <= coast) {
    const t = smootherstep((r - plateauRadius) / (coast - plateauRadius));
    height = plateauHeight + (0.35 - plateauHeight) * t;
  } else {
    const t = smootherstep((r - coast) / 150);
    height = 0.35 + (-16 - 0.35) * t;
  }
  if (r > plateauRadius && height > 0) {
    const roadMask = smoothstep(20, 64, distanceToRoadNetwork(x, z))
      * smoothstep(plateauRadius + 8, plateauRadius + 55, r);
    if (roadMask > 0) {
      let hills = 0;
      for (const hill of HILLS) {
        const dx = x - hill.x, dz = z - hill.z;
        hills += hill.height * Math.exp(-(dx * dx + dz * dz) / (2 * hill.sigma * hill.sigma));
      }
      height += hills * roadMask * smoothstep(0, 1.8, height);
    }
  }
  return height;
}
export function sampleHeightGrid() {
  const { size, segments } = WORLD.island;
  const heights = new Float32Array((segments + 1) * (segments + 1));
  for (let ix = 0; ix <= segments; ix++) {
    const x = -size / 2 + (ix / segments) * size;
    for (let iz = 0; iz <= segments; iz++) {
      const z = -size / 2 + (iz / segments) * size;
      heights[ix * (segments + 1) + iz] = heightAt(x, z);
    }
  }
  return heights;
}
