import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, cylinder, cylinderCollider, loftGeometry, mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Shanghai Tower (Gensler, 2015) — 632 m.
 * Recognizable features modelled: rounded-triangular plan with a V-notch
 * groove, 120-degree twist from base to crown, continuous taper, nine
 * stacked zones separated by belt bands, inner cylindrical tower visible
 * through the outer glass skin at the base, flat crown with parapet, and a
 * low podium with entrance canopy.
 */
export const SHANGHAI_TOWER_HEIGHT = 632;
const BASE_RADIUS = 38; // outer skin ~76 m across at ground
const TOP_RADIUS = 19;
const TWIST = (120 * Math.PI) / 180;
const ZONES = 9;

/** Rounded-triangle radius at angle theta, with the V-notch groove. */
function planRadius(theta, scale) {
  const triangle = 1 + 0.16 * Math.cos(3 * theta);
  const notch = 1 - 0.13 * Math.exp(-Math.pow(Math.atan2(Math.sin(theta), Math.cos(theta)) / 0.16, 2));
  return scale * triangle * notch;
}

function ringAt(t, segments = 60) {
  const y = t * SHANGHAI_TOWER_HEIGHT;
  // Taper is gentle low down, stronger near the crown.
  const scale = BASE_RADIUS + (TOP_RADIUS - BASE_RADIUS) * Math.pow(t, 1.25);
  const twist = TWIST * t;
  const points = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const r = planRadius(theta, scale);
    const a = theta + twist;
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return { y, points, scale };
}

export function createShanghaiTower(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];

  // Outer twisting glass skin, lofted in 72 height steps for a smooth twist.
  const rings = [];
  for (let i = 0; i <= 72; i++) rings.push(ringAt(i / 72));
  group.add(mesh(loftGeometry(rings), m.shanghaiGlass));

  // Inner cylindrical tower (the real building's stacked round floors),
  // slightly smaller, visible through the skin's notch and at the crown.
  const innerRings = [];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const r = 30 + (15.5 - 30) * Math.pow(t, 1.2);
    const points = [];
    for (let j = 0; j < 40; j++) {
      const a = (j / 40) * Math.PI * 2;
      points.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    innerRings.push({ y: t * (SHANGHAI_TOWER_HEIGHT - 14), points });
  }
  group.add(mesh(loftGeometry(innerRings), m.shanghaiInner));

  // Belt bands at the nine zone boundaries, following the twisted plan.
  for (let zone = 1; zone < ZONES; zone++) {
    const t = zone / ZONES;
    const lower = ringAt(t - 0.004);
    const upper = ringAt(t + 0.004);
    const grow = (ring) => ({
      y: ring.y,
      points: ring.points.map(([x, z]) => [x * 1.012, z * 1.012]),
    });
    group.add(mesh(loftGeometry([grow(lower), grow(upper)]), m.stainless));
  }

  // Crown parapet ring + recessed cap + beacon.
  const crown = ringAt(1);
  const parapet = {
    y: SHANGHAI_TOWER_HEIGHT + 2.2,
    points: crown.points.map(([x, z]) => [x * 0.99, z * 0.99]),
  };
  group.add(mesh(loftGeometry([crown, parapet]), m.stainless));
  group.add(cylinder(9, 11, 5, m.steelDark, 0, SHANGHAI_TOWER_HEIGHT + 1, 0, 24));
  group.add(mesh(new THREE.SphereGeometry(1.4, 12, 8), m.beacon, 0, SHANGHAI_TOWER_HEIGHT + 5, 0));

  // Podium, entrance canopy and plaza.
  group.add(cylinder(42, 44, 1.2, m.plaza, 0, 0.6, 0, 48));
  group.add(box(46, 9, 30, m.shanghaiInner, 0, 4.5, 26));
  group.add(box(26, 1.2, 8, m.stainless, 0, 8.6, 44));
  group.add(box(22, 7, 1.5, m.entranceGlass, 0, 3.5, 41.4));

  // Colliders: stacked cylinders following the taper (12 segments), plaza
  // slab, podium block. Radius uses the plan's widest reach per segment so
  // nothing can clip through the skin.
  const segments = 12;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const radius = ringAt(t0).scale * 1.16;
    colliders.push(cylinderCollider(
      placement, 0, LANDMARK_BASE_Y + ((t0 + t1) / 2) * SHANGHAI_TOWER_HEIGHT, 0,
      radius, ((t1 - t0) * SHANGHAI_TOWER_HEIGHT) / 2,
    ));
  }
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.6, 0, 43, 0.6));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 4.5, 26, 23, 4.5, 15));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: SHANGHAI_TOWER_HEIGHT + 6.4 };
}

