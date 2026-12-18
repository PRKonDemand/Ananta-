/**
 * Landmark coordinates in metres (x east, z south; plateau top y = 3).
 * Shanghai stays central; Tokyo occupies a distinct eastern district.
 */
export const LANDMARK_PLACEMENTS = Object.freeze([
  Object.freeze({ id: 'shanghai-tower', name: 'Shanghai Tower', city: 'Shanghai', phase: 1, x: -70, z: -70, rotationY: Math.PI / 6, height: 632, footprintRadius: 50 }),
  Object.freeze({ id: 'shanghai-world-financial-center', name: 'Shanghai World Financial Center', city: 'Shanghai', phase: 1, x: 70, z: -70, rotationY: 0, height: 492, footprintRadius: 49 }),
  Object.freeze({ id: 'jin-mao-tower', name: 'Jin Mao Tower', city: 'Shanghai', phase: 1, x: -70, z: 70, rotationY: 0, height: 420.5, footprintRadius: 48 }),
  Object.freeze({ id: 'oriental-pearl-tower', name: 'Oriental Pearl Tower', city: 'Shanghai', phase: 1, x: 70, z: 70, rotationY: Math.PI / 2, height: 468, footprintRadius: 44 }),
  Object.freeze({ id: 'the-bund', name: 'The Bund', city: 'Shanghai', phase: 1, x: 0, z: 232, rotationY: 0, height: 77, footprintRadius: 0,
    segments: Object.freeze([
      Object.freeze({ xMin: -98, xMax: -14, zMin: 217, zMax: 249 }),
      Object.freeze({ xMin: 14, xMax: 98, zMin: 217, zMax: 249 }),
    ]) }),
  Object.freeze({ id: 'tokyo-skytree', name: 'Tokyo Skytree', city: 'Tokyo', phase: 2, x: 390, z: -165, rotationY: 0.384, height: 634, footprintRadius: 44 }),
  Object.freeze({ id: 'tokyo-tower', name: 'Tokyo Tower', city: 'Tokyo', phase: 2, x: 390, z: 165, rotationY: Math.PI / 4, height: 333, footprintRadius: 44 }),
  Object.freeze({ id: 'louvre-pyramid', name: 'Louvre Pyramid', city: 'Paris', phase: 3, x: -390, z: -165, rotationY: 0, height: 21.6, footprintRadius: 25 }),
  Object.freeze({ id: 'arc-de-triomphe', name: 'Arc de Triomphe', city: 'Paris', phase: 3, x: -390, z: 165, rotationY: Math.PI / 2, height: 49.5, footprintRadius: 25 }),
]);
export function placementById(id) { return LANDMARK_PLACEMENTS.find((p) => p.id === id); }
export const LANDMARK_BASE_Y = 3;
