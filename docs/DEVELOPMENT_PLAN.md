# ANANTA — Development Plan & Decision Log

Master principle: **physics first, graphics second.** Graphics may be simple
in early versions; physics is never intentionally compromised for convenience.
1 world unit = 1 metre. Every major feature is its own module; the game is
never built inside one HTML file.

Development is collaborative: ChatGPT helps with architecture, planning,
debugging and technical decisions; Muse builds and tests the game.

## Versions

### V1 — World Foundation ✅ (this milestone)
Island environment, terrain, road network with intersections, road–terrain
alignment, physics foundation, collision testing.
**Not in V1:** player, vehicles, buildings, swimming, NPCs.

### V2 — Interactive World
Player character, movement and jumping, buildings, climbing and interactions,
waterways, swimming (buoyancy/drag), basic cars and boats. The player must
not pass through walls, floors, rooftops, vehicles or boats, and must be able
to stand on supported surfaces; moving platforms must carry the player.

### V3 — Advanced Simulation
Vehicle physics, boat physics, traffic, NPCs, weather, day/night cycle,
advanced environmental interactions.

### V4 — Visual Upgrade
Detailed buildings, realistic textures, advanced lighting, better water,
high-quality vehicles, environmental details, performance optimisation.

Never sacrifice V1 physics quality to rush into advanced graphics.

## Physics requirements (all versions)

- Realistic gravity (9.81 m/s²), friction, restitution, mass/density.
- Fixed-timestep simulation (60 Hz) with render interpolation.
- Continuous collision detection for fast bodies.
- Collision layers/filtering (world / dynamic / player / vehicle / water).
- Visual geometry and collision geometry aligned from shared source data.
- Water is a physical system (buoyancy, drag, swimming, boat interaction),
  never just a decorative blue plane claimed as finished.

## Decision log

1. **Three.js version.** The original brief named Three.js r128. r128 is from
   2021: it predates current colour management, the modern examples layout
   and years of performance/security fixes, and starting a new long-lived
   project on it would force a painful migration later. V1 therefore pins a
   current Three.js (0.187.0). The API surface used is small and isolated
   (Renderer/Lighting/materials), so this is easy to revisit if the team
   decides otherwise.
2. **Rapier build.** `@dimforge/rapier3d-compat` inlines its WASM, so Vite
   and Vercel need no WASM plugin. Cost: a larger JS bundle (~4.9 MB,
   ~1.8 MB gzip). Revisit in V4 optimisation.
3. **Terrain collider = heightfield, same samples as the mesh.** Verified
   empirically against Rapier 0.21: heights are indexed
   `heights[ix * (segments + 1) + iz]`, scale x/z are the full plane size,
   and cells triangulate along the (ix, iz+1) → (ix+1, iz) diagonal. The
   visual mesh mirrors all three, so both surfaces are identical.
4. **Heightfield raycast edge case.** Rapier 0.21 raycasts can miss when a
   vertical ray falls exactly on a heightfield grid edge. `Raycast.castDown`
   retries with sub-millimetre offsets. (Collision itself is unaffected.)
5. **Roads on a flat plateau.** All V1 roads sit on the exactly-flat city
   plateau, so road–terrain alignment is exact by construction; hills are
   masked away from roads. Sloped roads (with pitched colliders) can be
   added later without changing the segment-box approach.
6. **Road colliders are overlapping segment boxes** with a wider, lower
   shoulder box and cylinder end caps. Junctions are the union of crossing
   boxes at one flat height — no bumps, no holes.
7. **No stub modules.** Reserved folders (player, vehicles, buildings,
   nature) are empty. `CharacterPhysics`/`Buoyancy` are created in V2 with
   real implementations, not placeholders.
8. **V1 test rig instead of a player.** Droppable spheres/crates + collider
   wireframes prove the physics foundation before V2 builds on it.

## V1 verification checklist

- [x] Island renders; coastline continuous; water surrounds it (tests + browser).
- [x] Terrain collider matches terrain (raycast tests vs height function).
- [x] Roads render; colliders match asphalt height at every segment centre.
- [x] All 21 intersections solid at their centres.
- [x] No holes/gaps: chained segments, overlapping colliders, seabed present.
- [x] Physics stable: 30 s multi-body test, CCD anti-tunnelling test.
- [x] Production build succeeds; game runs in a browser.
