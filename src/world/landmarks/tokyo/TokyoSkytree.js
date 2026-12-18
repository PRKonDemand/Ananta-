import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, braceCollider, cylinder, cylinderBetween, cylinderCollider,
  mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Tokyo Skytree (Nikken Sekkei, 2012) — 634 m.
 * Equilateral-triangle base (68 m sides) whose cross-section gradually
 * rounds to a circle by ~320 m, steel-tube lattice in pale "Skytree White",
 * central concrete core, Tembo Deck at 350 m, Tembo Galleria at 450 m and
 * the broadcast antenna to 634 m. The sori/mukuri silhouette curves are in
 * the radius profile.
 */
export const SKYTREE_HEIGHT = 634;
const LATTICE_TOP = 495;
const SIDES = 16; // lattice columns around the section

/** Mean section radius + triangularity (1 = full triangle, 0 = circle). */
function profileAt(y) {
  const stops = [
    [0, 30.5, 0.30], [60, 27, 0.27], [125, 24, 0.22], [200, 20.5, 0.15],
    [270, 17.5, 0.07], [320, 15.5, 0.0], [350, 14.5, 0], [420, 11.5, 0],
    [455, 9.5, 0], [495, 7, 0],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [y0, r0, t0] = stops[i];
    const [y1, r1, t1] = stops[i + 1];
    if (y <= y1) {
      const k = (y - y0) / (y1 - y0);
      return { radius: r0 + (r1 - r0) * k, triangularity: t0 + (t1 - t0) * k };
    }
  }
  return { radius: 7, triangularity: 0 };
}

function sectionPoint(y, angle) {
  const { radius, triangularity } = profileAt(y);
  const r = radius * (1 + triangularity * Math.cos(3 * angle));
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

export function createTokyoSkytree(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];

  // Foundation platform (disc clears the ring road by ~1 m) + entrance base.
  group.add(cylinder(34, 36, 2.6, m.plaza, 0, -0.1, 0, 48));
  group.add(box(34, 12, 22, m.deckGlass, 0, 6, 20));
  group.add(box(38, 1.4, 26, m.skytreeWhite, 0, 12.6, 20));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.2, 0, 34, 1.3));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 6, 20, 17, 6, 11));

  // Central concrete core (shinbashira-inspired pillar) to 375 m.
  group.add(cylinder(5.5, 7, 375, m.concrete, 0, 187.5, 0, 24));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 187.5, 0, 7.5, 187.5));

  // Steel lattice: columns, ring beams and diagonals, merged by material.
  const levels = [];
  for (let y = 0; y < LATTICE_TOP; y += 27.5) levels.push(y);
  levels.push(LATTICE_TOP);
  const angles = Array.from({ length: SIDES }, (_, i) => (i / SIDES) * Math.PI * 2);
  for (let l = 0; l < levels.length - 1; l++) {
    const y0 = levels[l];
    const y1 = levels[l + 1];
    const tube = y0 < 150 ? 1.15 : y0 < 320 ? 0.9 : 0.65;
    for (let i = 0; i < SIDES; i++) {
      const a = angles[i];
      const b = angles[(i + 1) % SIDES];
      group.add(cylinderBetween(sectionPoint(y0, a), sectionPoint(y1, a), tube, m.skytreeWhite, 6));
      group.add(cylinderBetween(sectionPoint(y0, a), sectionPoint(y0, b), tube * 0.8, m.skytreeWhite, 6));
      group.add(cylinderBetween(sectionPoint(y0, a), sectionPoint(y1, b), tube * 0.62, m.skytreeWhite, 6));
      group.add(cylinderBetween(sectionPoint(y0, b), sectionPoint(y1, a), tube * 0.62, m.skytreeWhite, 6));
    }
  }
  // Three main legs emphasised at the triangle vertices.
  for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
    let prev = sectionPoint(0, a);
    for (const y of [55, 110, 165, 220, 275, 320]) {
      const next = sectionPoint(y, a);
      group.add(cylinderBetween(prev, next, 1.7, m.skytreeWhite, 10));
      colliders.push(braceCollider(
        placement,
        [prev[0], LANDMARK_BASE_Y + prev[1], prev[2]],
        [next[0], LANDMARK_BASE_Y + next[1], next[2]],
        1.7,
      ));
      prev = next;
    }
    const foot = sectionPoint(0, a);
    group.add(cylinder(3.2, 4, 4, m.concreteDark, foot[0], 2, foot[2], 16));
  }

  // Tembo Deck (340-355 m): glazed drum with roof disc.
  group.add(cylinder(19.5, 18, 15, m.deckGlass, 0, 347.5, 0, 40));
  group.add(cylinder(21, 19.5, 3, m.skytreeWhite, 0, 356.5, 0, 40));
  group.add(cylinder(17, 15, 3, m.skytreeWhite, 0, 338.5, 0, 40));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 347.5, 0, 18.5, 9));

  // Tembo Galleria (440-455 m): slimmer drum + spiral skywalk tube.
  group.add(cylinder(10.5, 9.5, 13, m.deckGlass, 0, 447.5, 0, 32));
  group.add(cylinder(11.5, 10.5, 2.6, m.skytreeWhite, 0, 455, 0, 32));
  const spiral = mesh(new THREE.TorusGeometry(11.8, 1.1, 8, 40), m.deckGlass, 0, 447, 0);
  spiral.rotation.x = Math.PI / 2 - 0.16;
  group.add(spiral);
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 447.5, 0, 10.5, 8));

  // Gain tower + broadcast antenna to 634 m.
  group.add(cylinder(4.2, 6, 42, m.skytreeWhite, 0, 476, 0, 20));
  group.add(cylinder(0.35, 2.6, SKYTREE_HEIGHT - 495, m.skytreeWhite,
    0, (495 + SKYTREE_HEIGHT) / 2, 0, 12));
  for (const y of [525, 565, 605]) {
    group.add(cylinder(1.9 - (y - 525) * 0.008, 1.9 - (y - 525) * 0.008, 2.2,
      m.steelDark, 0, y, 0, 12));
  }
  group.add(mesh(new THREE.SphereGeometry(1.5, 12, 8), m.beacon, 0, SKYTREE_HEIGHT + 1, 0));
  colliders.push(cylinderCollider(
    placement, 0, LANDMARK_BASE_Y + (455 + SKYTREE_HEIGHT) / 2, 0,
    3.4, (SKYTREE_HEIGHT - 455) / 2,
  ));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: SKYTREE_HEIGHT + 2.5 };
}
