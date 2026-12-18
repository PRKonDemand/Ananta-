import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, cylinder, cylinderCollider, loftGeometry, mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Jin Mao Tower (SOM / Adrian Smith, 1999) — 420.5 m.
 * Pagoda-inspired stepped silhouette: 16 tiers over a 55.5 m square plan,
 * each tier stepping back with a slightly flared eave, corners tapering
 * inward until the plan reads octagonal near the top, then a pyramidal
 * crown and spire. Stainless-steel and glass skin.
 */
export const JIN_MAO_HEIGHT = 420.5;
const BASE_HALF = 27.75; // 55.5 m square plan
const ROOF_Y = 385.5;
const TIERS = 16;

/** Tier i: [yBottom, yTop, halfWidth]. Base tier is tallest; each following
 *  tier is shorter and narrower, accelerating near the crown. */
function tier(i) {
  const heights = [];
  let total = 0;
  for (let k = 0; k < TIERS; k++) {
    const h = k === 0 ? 64 : 64 * Math.pow(0.9, k);
    heights.push(h);
    total += h;
  }
  const scale = ROOF_Y / total;
  let y = 0;
  for (let k = 0; k < i; k++) y += heights[k] * scale;
  const half = BASE_HALF * (1 - 0.62 * Math.pow(i / (TIERS - 1), 1.35));
  return [y, y + heights[i] * scale, half];
}

/** Square section with cut corners; cut grows with height (octagonal top). */
function section(y, half, cut) {
  const c = Math.min(cut, half * 0.8);
  return {
    y,
    points: [
      [-half + c, -half], [half - c, -half], [half, -half + c],
      [half, half - c], [half - c, half], [-half + c, half],
      [-half, half - c], [-half, -half + c],
    ],
  };
}

export function createJinMaoTower(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];

  for (let i = 0; i < TIERS; i++) {
    const [y0, y1, half] = tier(i);
    const cut = 3 + 13 * (i / (TIERS - 1));
    // Tier body, flaring slightly outward at its top like a pagoda eave.
    group.add(mesh(loftGeometry([
      section(y0, half, cut),
      section(y1 - 2.2, half * 0.995, cut),
      section(y1, half * 1.035, cut),
    ]), m.jinMaoGlass));
    // Stainless eave slab capping the tier.
    const eave = box(half * 2 * 1.05, 1.1, half * 2 * 1.05, m.stainless, 0, y1 + 0.4, 0);
    group.add(eave);
    colliders.push(boxCollider(
      placement, 0, LANDMARK_BASE_Y + (y0 + y1) / 2, 0,
      half * 1.03, (y1 - y0) / 2, half * 1.03,
    ));
  }

  // Vertical stainless fins on the four faces of the base tiers.
  for (let f = -2; f <= 2; f++) {
    if (f === 0) continue;
    const offset = f * 10;
    group.add(box(1.4, 150, 1.4, m.stainless, offset, 75, BASE_HALF + 0.4));
    group.add(box(1.4, 150, 1.4, m.stainless, offset, 75, -BASE_HALF - 0.4));
    group.add(box(1.4, 150, 1.4, m.stainless, BASE_HALF + 0.4, 75, offset));
    group.add(box(1.4, 150, 1.4, m.stainless, -BASE_HALF - 0.4, 75, offset));
  }

  // Pyramidal crown, spire and beacon to the full 420.5 m.
  const [, , topHalf] = tier(TIERS - 1);
  group.add(mesh(loftGeometry([
    section(ROOF_Y, topHalf * 1.02, 9),
    section(ROOF_Y + 14, topHalf * 0.55, 5),
    section(ROOF_Y + 24, topHalf * 0.3, 2.5),
  ]), m.stainless));
  group.add(cylinder(0.5, 2.6, JIN_MAO_HEIGHT - ROOF_Y - 20, m.stainless,
    0, (ROOF_Y + 20 + JIN_MAO_HEIGHT) / 2, 0, 12));
  group.add(mesh(new THREE.SphereGeometry(1.3, 12, 8), m.beacon, 0, JIN_MAO_HEIGHT + 1, 0));
  colliders.push(boxCollider(
    placement, 0, LANDMARK_BASE_Y + ROOF_Y + 10, 0, topHalf, 12, topHalf,
  ));

  // Podium (the real tower's hotel/office base), entrance, plaza.
  group.add(cylinder(42, 44, 1.2, m.plaza, 0, 0.6, 0, 4));
  group.children[group.children.length - 1].rotation.y = Math.PI / 4;
  group.add(box(56, 11, 16, m.jinMaoGlass, 0, 5.5, 30));
  group.add(box(22, 8, 1.5, m.entranceGlass, 0, 4, 38.4));
  group.add(box(28, 1.2, 8, m.stainless, 0, 10.4, 41));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.6, 0, 43, 0.6));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 5.5, 30, 28, 5.5, 8));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: JIN_MAO_HEIGHT + 2.3 };
}
