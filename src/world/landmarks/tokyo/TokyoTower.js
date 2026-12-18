import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, braceCollider, cylinder, cylinderBetween, cylinderCollider,
  mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Tokyo Tower (1958) — 333 m.
 * Eiffel-inspired steel lattice in international orange and white bands,
 * four legs arching together, FootTown base building, Main Deck at 150 m,
 * Top Deck at 250 m, antenna mast to 333 m. Legs sit on the cardinal
 * points (placement rotation 45 degrees) so the west leg clears the ring
 * road; the foundation platform clears every road edge.
 */
export const TOKYO_TOWER_HEIGHT = 333;
const LEG_RADIUS = 40; // legs on a square of ~80 m diagonal

/** Half-width of the lattice square at height y (leg centre offset). */
function halfWidthAt(y) {
  const stops = [
    [0, 28.3], [40, 24], [80, 18.5], [120, 13.5], [150, 11.3],
    [200, 8.5], [250, 6.4], [285, 3.6], [310, 1.8], [333, 0.4],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [y0, w0] = stops[i];
    const [y1, w1] = stops[i + 1];
    if (y <= y1) return w0 + (w1 - w0) * ((y - y0) / (y1 - y0));
  }
  return 0.4;
}

function legPoint(y, sx, sz) {
  const w = halfWidthAt(y);
  return [sx * w, y, sz * w];
}

export function createTokyoTower(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];
  const bandMaterial = (y) => (Math.floor(y / 55) % 2 === 0 ? m.latticeOrange : m.latticeWhite);

  // Foundation platform + FootTown base building between the legs.
  group.add(cylinder(41, 43, 2.6, m.plaza, 0, -0.1, 0, 48));
  group.add(box(46, 15, 46, m.limestone, 0, 7.5, 0));
  group.add(box(50, 1.6, 50, m.latticeOrange, 0, 15.8, 0));
  group.add(box(20, 9, 1.5, m.entranceGlass, 0, 4.5, 23.4));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.2, 0, 41, 1.3));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 7.5, 0, 23, 7.5, 23));

  // Lattice: four legs (twin chords), ring beams and X-braces per level.
  const levels = [];
  for (let y = 0; y < 285; y += 23.75) levels.push(y);
  levels.push(285);
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let l = 0; l < levels.length - 1; l++) {
    const y0 = levels[l];
    const y1 = levels[l + 1];
    const material = bandMaterial(y0);
    const tube = y0 < 100 ? 1.05 : y0 < 200 ? 0.8 : 0.6;
    for (let i = 0; i < 4; i++) {
      const [sx, sz] = corners[i];
      const [nx, nz] = corners[(i + 1) % 4];
      // Leg chord + inner chord.
      group.add(cylinderBetween(legPoint(y0, sx, sz), legPoint(y1, sx, sz), tube, material, 8));
      const inner0 = legPoint(y0, sx * 0.82, sz * 0.82);
      const inner1 = legPoint(y1, sx * 0.82, sz * 0.82);
      group.add(cylinderBetween(inner0, inner1, tube * 0.7, material, 6));
      // Ring beam + X braces on each face.
      group.add(cylinderBetween(legPoint(y0, sx, sz), legPoint(y0, nx, nz), tube * 0.75, material, 6));
      group.add(cylinderBetween(legPoint(y0, sx, sz), legPoint(y1, nx, nz), tube * 0.55, material, 6));
      group.add(cylinderBetween(legPoint(y0, nx, nz), legPoint(y1, sx, sz), tube * 0.55, material, 6));
    }
  }
  // Leg colliders in coarse segments + foot pads.
  for (const [sx, sz] of corners) {
    let prev = legPoint(0, sx, sz);
    for (const y of [50, 100, 150, 200, 250]) {
      const next = legPoint(y, sx, sz);
      colliders.push(braceCollider(
        placement,
        [prev[0], LANDMARK_BASE_Y + prev[1], prev[2]],
        [next[0], LANDMARK_BASE_Y + next[1], next[2]],
        1.6,
      ));
      prev = next;
    }
    const foot = legPoint(0, sx, sz);
    group.add(cylinder(3, 3.8, 4, m.concreteDark, foot[0], 2, foot[2], 14));
  }
  // Arch braces between leg pairs low down (the Eiffel-like arch).
  for (let i = 0; i < 4; i++) {
    const [sx, sz] = corners[i];
    const [nx, nz] = corners[(i + 1) % 4];
    const a = legPoint(6, sx, sz);
    const b = legPoint(6, nx, nz);
    const mid = [(a[0] + b[0]) / 2, 42, (a[2] + b[2]) / 2];
    group.add(cylinderBetween(a, mid, 0.9, m.latticeOrange, 8));
    group.add(cylinderBetween(mid, b, 0.9, m.latticeOrange, 8));
  }

  // Main Deck (150 m) and Top Deck (250 m).
  group.add(box(30, 11, 30, m.latticeWhite, 0, 150, 0));
  group.add(box(31, 5, 31, m.deckGlass, 0, 150, 0));
  group.add(box(33, 1.6, 33, m.latticeOrange, 0, 156.3, 0));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 150, 0, 15.5, 6.5, 15.5));
  group.add(box(16, 9, 16, m.latticeWhite, 0, 250, 0));
  group.add(box(17, 4, 17, m.deckGlass, 0, 250, 0));
  group.add(box(18, 1.4, 18, m.latticeOrange, 0, 255.2, 0));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 250, 0, 8.5, 5.5, 8.5));

  // Antenna mast 255 -> 333 m.
  group.add(cylinder(0.3, 2.4, TOKYO_TOWER_HEIGHT - 255, m.latticeOrange,
    0, (255 + TOKYO_TOWER_HEIGHT) / 2, 0, 12));
  for (const y of [282, 306]) {
    group.add(cylinder(1.7, 1.7, 2, m.latticeWhite, 0, y, 0, 12));
  }
  group.add(mesh(new THREE.SphereGeometry(1.4, 12, 8), m.beacon, 0, TOKYO_TOWER_HEIGHT + 1, 0));
  colliders.push(cylinderCollider(
    placement, 0, LANDMARK_BASE_Y + (250 + TOKYO_TOWER_HEIGHT) / 2, 0,
    2.6, (TOKYO_TOWER_HEIGHT - 250) / 2,
  ));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: TOKYO_TOWER_HEIGHT + 2.4 };
}
