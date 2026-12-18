import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, cylinder, cylinderCollider, loftGeometry, mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * Shanghai World Financial Center (KPF, 2008) — 492 m.
 * A 58 m square prism cut by two sweeping arcs: from one-third height the
 * plan narrows in one axis to a slim rectangle at the top. The trapezoidal
 * aperture near the crown is a real through-opening (wind passes through),
 * with the observation skywalk spanning its top edge at 474 m.
 */
export const SWFC_HEIGHT = 492;
const HALF = 29; // 58 m square base
const APERTURE_BOTTOM = 438;
const APERTURE_TOP = 474; // skywalk level
const APERTURE_HALF_BOTTOM = 11;
const APERTURE_HALF_TOP = 16;

/** Half-depth at height y: full square low down, arc-cut narrowing above. */
function halfDepthAt(y) {
  const t = y / SWFC_HEIGHT;
  if (t < 0.33) return HALF;
  const k = (t - 0.33) / 0.67;
  return HALF + (5.5 - HALF) * Math.pow(k, 1.6);
}

function sectionAt(y) {
  const hz = halfDepthAt(y);
  const chamfer = Math.min(9, hz * 0.55);
  const hx = HALF;
  return {
    y,
    points: [
      [-hx + chamfer, -hz], [hx - chamfer, -hz], [hx, -hz + chamfer],
      [hx, hz - chamfer], [hx - chamfer, hz], [-hx + chamfer, hz],
      [-hx, hz - chamfer], [-hx, -hz + chamfer],
    ],
  };
}

export function createShanghaiWorldFinancialCenter(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];

  // Main prism up to the aperture sill.
  const rings = [];
  for (let i = 0; i <= 44; i++) rings.push(sectionAt((i / 44) * APERTURE_BOTTOM));
  group.add(mesh(loftGeometry(rings), m.swfcGlass));

  // Aperture side pillars: lofted wedges whose inner faces slope outward
  // going up, forming the trapezoid. Depth keeps narrowing with the arcs.
  for (const side of [-1, 1]) {
    const pillarRings = [];
    for (let i = 0; i <= 8; i++) {
      const y = APERTURE_BOTTOM + (i / 8) * (SWFC_HEIGHT - APERTURE_BOTTOM);
      const hz = halfDepthAt(y);
      const inner = APERTURE_HALF_BOTTOM
        + (APERTURE_HALF_TOP - APERTURE_HALF_BOTTOM)
        * Math.min(1, (y - APERTURE_BOTTOM) / (APERTURE_TOP - APERTURE_BOTTOM));
      const x0 = side * inner;
      const x1 = side * HALF;
      pillarRings.push({
        y,
        points: side > 0
          ? [[x0, -hz], [x1, -hz], [x1, hz], [x0, hz]]
          : [[x1, -hz], [x0, -hz], [x0, hz], [x1, hz]],
      });
    }
    group.add(mesh(loftGeometry(pillarRings), m.swfcGlass));
    // Pillar collider (the aperture itself stays open).
    colliders.push(boxCollider(
      placement, side * (APERTURE_HALF_TOP + HALF) / 2,
      LANDMARK_BASE_Y + (APERTURE_BOTTOM + SWFC_HEIGHT) / 2, 0,
      (HALF - APERTURE_HALF_BOTTOM) / 2, (SWFC_HEIGHT - APERTURE_BOTTOM) / 2, 7,
    ));
  }

  // Crown bridge above the aperture + glass skywalk band at 474 m.
  const bridgeDepth = halfDepthAt(SWFC_HEIGHT) * 2;
  group.add(box(HALF * 2, SWFC_HEIGHT - APERTURE_TOP, bridgeDepth + 3,
    m.swfcGlass, 0, (APERTURE_TOP + SWFC_HEIGHT) / 2, 0));
  group.add(box(APERTURE_HALF_TOP * 2 + 4, 3.2, bridgeDepth + 4.5,
    m.entranceGlass, 0, APERTURE_TOP + 1.6, 0));
  colliders.push(boxCollider(
    placement, 0, LANDMARK_BASE_Y + (APERTURE_TOP + SWFC_HEIGHT) / 2, 0,
    HALF, (SWFC_HEIGHT - APERTURE_TOP) / 2, bridgeDepth / 2 + 2,
  ));

  // Mechanical-floor bands and corner mega-columns for facade rhythm.
  for (const y of [110, 220, 330, 423]) {
    const hz = halfDepthAt(y);
    group.add(box(HALF * 2 + 0.8, 2.4, hz * 2 + 0.8, m.stainless, 0, y, 0));
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      group.add(box(2.2, 300, 2.2, m.stainless, sx * (HALF - 1), 150, sz * (HALF - 1)));
    }
  }

  // Podium, entrance, plaza.
  group.add(cylinder(43, 45, 1.2, m.plaza, 0, 0.6, 0, 4));
  group.children[group.children.length - 1].rotation.y = Math.PI / 4;
  group.add(box(60, 10, 16, m.swfcGlass, 0, 5, 32));
  group.add(box(26, 8, 1.5, m.entranceGlass, 0, 4, 40.4));
  group.add(box(30, 1.2, 8, m.stainless, 0, 9.4, 43));

  // Colliders: stacked boxes following the narrowing depth.
  const segments = 10;
  for (let i = 0; i < segments; i++) {
    const y0 = (i / segments) * APERTURE_BOTTOM;
    const y1 = ((i + 1) / segments) * APERTURE_BOTTOM;
    colliders.push(boxCollider(
      placement, 0, LANDMARK_BASE_Y + (y0 + y1) / 2, 0,
      HALF, (y1 - y0) / 2, halfDepthAt(y0),
    ));
  }
  colliders.push(cylinderCollider(placement, 0, LANDMARK_BASE_Y + 0.6, 0, 44, 0.6));
  colliders.push(boxCollider(placement, 0, LANDMARK_BASE_Y + 5, 32, 30, 5, 8));

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: SWFC_HEIGHT };
}
