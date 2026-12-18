import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  ballCollider, box, braceCollider, cylinder, cylinderBetween, cylinderCollider,
  mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Oriental Pearl Radio & TV Tower (1994) — 468 m.
 * Three 9 m concrete columns in a triangle, three inclined braces meeting
 * the ground at ~60 degrees, and eleven spheres: 50 m lower sphere (centre
 * 93 m), five 12 m spheres strung between, 45 m upper sphere (centre
 * 272.5 m), 16 m space module (centre 342 m), then the antenna mast.
 * The real 158 m plaza is compressed to fit the block (see plan doc);
 * tower, columns, braces and spheres are real size.
 */
export const ORIENTAL_PEARL_HEIGHT = 468;
const COLUMN_RADIUS = 4.5;
const COLUMN_RING = 11; // columns on a triangle of this radius

function columnPositions() {
  return [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(a) * COLUMN_RING, Math.sin(a) * COLUMN_RING];
  });
}

function sphere(group, material, ringMaterial, radius, y, x = 0, z = 0) {
  const s = mesh(new THREE.SphereGeometry(radius, 40, 28), material, x, y, z);
  group.add(s);
  // Equator + latitude rings read as the sphere's panel structure.
  for (const [dy, rr] of [[0, radius], [radius * 0.55, radius * 0.835], [-radius * 0.55, radius * 0.835]]) {
    const ring = mesh(new THREE.TorusGeometry(rr + 0.15, 0.35, 8, 48),
      ringMaterial, x, y + dy, z);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  }
  return s;
}
export function createOrientalPearlTower(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];
  const columns = columnPositions();

  // Plaza (compressed), entrance podium and museum base.
  group.add(cylinder(41, 43, 1.2, m.plaza, 0, 0.6, 0, 48));
  group.add(cylinder(26, 30, 9, m.concrete, 0, 4.5, 0, 36));
  group.add(box(26, 7, 1.5, m.entranceGlass, 0, 3.5, 29.5));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.6, 0, 43, 0.6));
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 4.5, 0, 28, 4.5));

  // Three vertical columns, ground to space module.
  for (const [x, z] of columns) {
    group.add(cylinder(COLUMN_RADIUS, COLUMN_RADIUS, 350, m.concrete, x, 175, z, 20));
    colliders.push(cylinderCollider(placement, x, LANDMARK_BASE_Y + 175, z, COLUMN_RADIUS, 175));
  }
  // Cross beams tying the columns between the spheres.
  for (const y of [130, 160, 190, 220, 310]) {
    for (let i = 0; i < 3; i++) {
      const a = columns[i];
      const b = columns[(i + 1) % 3];
      group.add(cylinderBetween([a[0], y, a[1]], [b[0], y, b[1]], 1.1, m.concreteDark, 10));
    }
  }

  // Three inclined braces from the plaza to the lower sphere.
  for (const [x, z] of columns) {
    const foot = [x * 3.4, 3, z * 3.4];
    const top = [x * 1.15, 82, z * 1.15];
    group.add(cylinderBetween(foot, top, 3.5, m.concrete, 18));
    group.add(cylinder(6, 7, 3, m.concreteDark, foot[0], 1.5, foot[2], 18));
    colliders.push(braceCollider(
      placement,
      [foot[0], LANDMARK_BASE_Y + foot[1], foot[2]],
      [top[0], LANDMARK_BASE_Y + top[1], top[2]],
      3.5,
    ));
  }

  // The eleven spheres.
  sphere(group, m.pearl, m.stainless, 25, 93); // 50 m lower sphere
  colliders.push(ballCollider(placement, 0, LANDMARK_BASE_Y + 93, 0, 25));
  for (let i = 0; i < 5; i++) {
    const y = 132 + i * 19;
    const a = (i / 5) * Math.PI * 2;
    const x = Math.cos(a) * 9;
    const z = Math.sin(a) * 9;
    sphere(group, m.pearlSmall, m.stainless, 6, y, x, z); // five 12 m spheres
    colliders.push(ballCollider(placement, x, LANDMARK_BASE_Y + y, z, 6));
  }
  sphere(group, m.pearl, m.stainless, 22.5, 272.5); // 45 m upper sphere
  colliders.push(ballCollider(placement, 0, LANDMARK_BASE_Y + 272.5, 0, 22.5));
  // Glass observation band on the upper sphere.
  const band = mesh(new THREE.CylinderGeometry(22.7, 22.7, 5, 40, 1, true),
    m.entranceGlass, 0, 266, 0);
  group.add(band);
  sphere(group, m.pearl, m.stainless, 8, 342); // 16 m space module
  colliders.push(ballCollider(placement, 0, LANDMARK_BASE_Y + 342, 0, 8));

  // Antenna mast 350 -> 468 m with collar rings and beacon.
  group.add(cylinder(0.4, 3.2, ORIENTAL_PEARL_HEIGHT - 348, m.stainless,
    0, (348 + ORIENTAL_PEARL_HEIGHT) / 2, 0, 14));
  for (const y of [368, 398, 428]) {
    group.add(cylinder(2.6 - (y - 368) * 0.02, 2.6 - (y - 368) * 0.02, 2.4,
      m.steelDark, 0, y, 0, 14));
  }
  group.add(mesh(new THREE.SphereGeometry(1.5, 12, 8), m.beacon, 0, ORIENTAL_PEARL_HEIGHT + 1, 0));
  colliders.push(cylinderCollider(
    placement, 0, LANDMARK_BASE_Y + (348 + ORIENTAL_PEARL_HEIGHT) / 2, 0,
    2.2, (ORIENTAL_PEARL_HEIGHT - 348) / 2,
  ));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: ORIENTAL_PEARL_HEIGHT + 2.5 };
}
