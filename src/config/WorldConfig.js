/**
 * ANANTA world configuration. Units are metres.
 */
export const WORLD = Object.freeze({
  gravity: -9.81,
  fixedTimeStep: 1 / 60,
  maxFrameDelta: 0.1,
  island: Object.freeze({ size: 2000, segments: 320, plateauHeight: 3, plateauRadius: 520, coastBaseRadius: 700 }),
  water: Object.freeze({ level: 0, radius: 7600 }),
  roads: Object.freeze({
    surfaceY: 3.06, thickness: 0.24, shoulderWidth: 3.2, shoulderY: 3.04,
    mainWidth: 14, secondaryWidth: 10, ringRadius: 350,
    mainHalfLength: 460, secondaryHalfLength: 360, sampleSpacing: 10,
  }),
  camera: Object.freeze({
    fov: 55, near: 0.8, far: 11000,
    startTarget: Object.freeze({ x: 0, y: 130, z: 0 }),
    startDistance: 1650, minDistance: 18, maxDistance: 1900,
  }),
});
