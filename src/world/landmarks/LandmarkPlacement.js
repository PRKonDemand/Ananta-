/**
 * Landmark placement plan for the whole international landmark district.
 *
 * Coordinates are metres in world space (x east, z south, plateau top y = 3).
 * The existing map was inspected before placing anything:
 *  - flat city plateau radius 270 m, coastline ~370 m, sea level y = 0;
 *  - main roads on x = 0 / z = 0 (12 m wide), secondary roads on
 *    x = +/-140 / z = +/-140 (9 m wide), ring road radius 190 m (9 m wide);
 *  - four large central blocks centred on (+/-70, +/-70), each ~128 m square
 *    between road edges — these take the four Shanghai towers, echoing the
 *    real Lujiazui cluster;
 *  - the southern plateau edge (z ~ 232) takes The Bund as a waterfront row
 *    facing the sea, split by Main Street so the road stays open;
 *  - east/west outer sectors beyond the ring road are reserved for Tokyo
 *    (east) and Paris (west). Their footprints are polygons, not circles:
 *    Phase 2/3 must validate the actual leg/base polygons against the ring
 *    road and use foundation platforms where a corner reaches the gentle
 *    plateau-edge slope. No road, terrain or existing feature moves.
 *
 * Heights and footprints are real-world metres (1 unit = 1 m). Two honest
 * compressions, documented in docs/LANDMARKS_PLAN.md: the Oriental Pearl
 * plaza (real diameter 158 m would swallow the block and roads) and The
 * Bund's length (1.5 km of frontage compressed to a 196 m district row;
 * building heights/depths stay realistic).
 */
export const LANDMARK_PLACEMENTS = Object.freeze([
  Object.freeze({
    id: 'shanghai-tower', name: 'Shanghai Tower', city: 'Shanghai', phase: 1,
    x: -70, z: -70, rotationY: Math.PI / 6, height: 632, footprintRadius: 50,
  }),
  Object.freeze({
    id: 'shanghai-world-financial-center', name: 'Shanghai World Financial Center', city: 'Shanghai', phase: 1,
    x: 70, z: -70, rotationY: 0, height: 492, footprintRadius: 49,
  }),
  Object.freeze({
    id: 'jin-mao-tower', name: 'Jin Mao Tower', city: 'Shanghai', phase: 1,
    x: -70, z: 70, rotationY: 0, height: 420.5, footprintRadius: 48,
  }),
  Object.freeze({
    id: 'oriental-pearl-tower', name: 'Oriental Pearl Tower', city: 'Shanghai', phase: 1,
    x: 70, z: 70, rotationY: Math.PI / 2, height: 468, footprintRadius: 44,
  }),
  Object.freeze({
    id: 'the-bund', name: 'The Bund', city: 'Shanghai', phase: 1,
    // District row, not a point: two segments either side of Main Street.
    x: 0, z: 232, rotationY: 0, height: 77, footprintRadius: 0,
    segments: Object.freeze([
      Object.freeze({ xMin: -98, xMax: -14, zMin: 217, zMax: 249 }),
      Object.freeze({ xMin: 14, xMax: 98, zMin: 217, zMax: 249 }),
    ]),
  }),
  Object.freeze({
    id: 'tokyo-skytree', name: 'Tokyo Skytree', city: 'Tokyo', phase: 2,
    x: 215, z: -85, rotationY: Math.PI, height: 634, footprintRadius: 39,
  }),
  Object.freeze({
    id: 'tokyo-tower', name: 'Tokyo Tower', city: 'Tokyo', phase: 2,
    x: 222, z: 88, rotationY: Math.PI / 4, height: 333, footprintRadius: 40,
  }),
  Object.freeze({
    id: 'louvre-pyramid', name: 'Louvre Pyramid', city: 'Paris', phase: 3,
    x: -215, z: -85, rotationY: 0, height: 21.6, footprintRadius: 25,
  }),
  Object.freeze({
    id: 'arc-de-triomphe', name: 'Arc de Triomphe', city: 'Paris', phase: 3,
    x: -215, z: 85, rotationY: Math.PI / 2, height: 49.5, footprintRadius: 25,
  }),
]);

export function placementById(id) {
  return LANDMARK_PLACEMENTS.find((p) => p.id === id);
}

/** Plateau top height: every Phase 1 landmark foundation sits exactly here. */
export const LANDMARK_BASE_Y = 3;
