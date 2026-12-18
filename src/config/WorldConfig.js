/**
 * ANANTA world configuration.
 *
 * Units are metres everywhere (1 world unit = 1 metre). This module is the
 * single source of truth for dimensions shared by rendering and physics, so
 * visual geometry and colliders can never silently drift apart.
 */
export const WORLD = Object.freeze({
  gravity: -9.81, // m/s^2, Earth gravity
  fixedTimeStep: 1 / 60, // physics runs at a fixed 60 Hz
  maxFrameDelta: 0.1, // clamp huge tab-switch deltas before stepping physics

  island: Object.freeze({
    size: 1400, // terrain plane 1400 m x 1400 m (seabed extends well past the coast)
    segments: 280, // 5 m grid cells; visual mesh and heightfield share these samples
    plateauHeight: 3, // flat city plateau, metres above water level
    plateauRadius: 270, // terrain is exactly flat inside this radius
    coastBaseRadius: 370, // mean coastline radius (varies with angle, see TerrainHeight)
  }),

  water: Object.freeze({
    level: 0, // sea level; the V1 surface sits exactly here
    radius: 2600,
  }),

  roads: Object.freeze({
    // The asphalt surface is 6 cm above the plateau: a low kerb step that a
    // character controller / vehicle can mount, with no z-fighting.
    surfaceY: 3.06,
    thickness: 0.24, // collider box thickness (embedded into the plateau)
    shoulderWidth: 1.6, // extra paved shoulder on each side
    shoulderY: 3.04, // shoulder top, 2 cm below the asphalt
    mainWidth: 12,
    secondaryWidth: 9,
    ringRadius: 190,
    mainHalfLength: 250, // main roads end on the plateau, before the beach slope
    secondaryHalfLength: 190, // secondary roads end on the ring road centreline
    sampleSpacing: 10, // collider/marking segment length along a road
  }),

  camera: Object.freeze({
    fov: 55,
    // Near/far ratio is kept tight (1733:1) so the 2 cm asphalt/shoulder
    // height step does not z-fight when the whole island is in frame.
    // (Review fix: at near=0.5/far=6000 the roads showed patchy z-fighting
    // from the starting camera, worst on mobile.)
    near: 3,
    far: 5200,
    startTarget: Object.freeze({ x: 0, y: 120, z: 0 }), // raised for landmark skyline
    startDistance: 1450, // island + 632 m Shanghai Tower in frame on load
    minDistance: 18,
    maxDistance: 1600,
  }),
});
