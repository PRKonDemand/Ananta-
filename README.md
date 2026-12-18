# ANANTA

A physics-first, browser-based 3D open-world game. **Physics first, graphics
second:** every surface you can see is a surface physics collides with, built
from the same source data.

**Current milestone: V1 — Island & Roads (complete) + International Landmark
District Phases 1-2 — Shanghai + Tokyo.**
No player or vehicles yet; those are V2. Paris landmarks are Phase 3
with reserved plots — see `docs/LANDMARKS_PLAN.md`.

## What V1 contains

- **Island** — a 1400 m terrain with a flat circular city plateau (radius
  270 m, 3 m above sea level), a beach slope, a smooth organic coastline,
  seabed, and three hills outside the road network.
- **Road network** — Main Avenue + Main Street (12 m wide), four secondary
  roads and a 190 m-radius ring road (9 m wide), 21 intersections, centre
  dashes and edge lines that break before junctions, paved shoulders and
  round end caps.
- **Water** — sea surface at exactly y = 0 surrounding the island. Visual
  only in V1; buoyancy/swimming/boat physics is a V2 system (the collision
  layer for it is already reserved).
- **Physics (Rapier 3D)** — fixed 60 Hz timestep with render interpolation,
  Earth gravity, collision layers, per-surface friction/restitution, CCD on
  dynamic bodies so fast objects cannot tunnel through roads or terrain.
- **Collision test rig** — press **B** (or the HUD button) to drop spheres
  and crates onto the central junction, ring road, grass, road end, hill,
  beach and a secondary junction. Press **F** for collider wireframes.

- **Tokyo landmarks (Phase 2)** — Tokyo Skytree (634 m, triangle-to-circle
  lattice, Tembo Deck/Galleria) and Tokyo Tower (333 m, orange/white lattice,
  FootTown, Main/Top Decks) in the east sector.
- **Shanghai landmarks (Phase 1)** — Shanghai Tower (632 m, 120° twist),
  Shanghai World Financial Center (492 m, trapezoidal aperture), Jin Mao
  Tower (420.5 m, 16 pagoda tiers), Oriental Pearl Tower (468 m, eleven
  spheres) and The Bund historic waterfront row, at real relative heights
  with simplified static colliders. Placement, clearances, references and
  the two documented compressions (Pearl plaza, Bund length) are in
  `docs/LANDMARKS_PLAN.md`.

Terrain mesh and terrain collider sample the *same* height grid with the
*same* cell diagonal; road ribbons and road collider boxes sample the *same*
centreline definitions. Visual/physical alignment is structural, not tuned.

## Controls (V1 inspection camera)

| Input | Action |
| --- | --- |
| Drag | Orbit |
| Right-drag / two-finger drag | Pan |
| Scroll / pinch | Zoom |
| WASD / arrows | Move focus point |
| Q / E | Focus down / up |
| B | Drop a test body |
| F | Toggle physics debug wireframes |
| R | Reset camera |

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 33 physics, collision, world and landmark tests (node:test)
npm run build    # production build into dist/
npm run preview  # serve the production build
```

Requires Node 20+. Deploy the `dist/` output (or connect the repo) on
Vercel; `vercel.json` pins the Vite build settings.

## Architecture

Every feature is its own ES module. Rendering and physics are separate;
shared dimensions live in `src/config/WorldConfig.js` (1 unit = 1 metre).

```
index.html                  entry page + HUD styles only
src/
  main.js                   bootstrap
  config/WorldConfig.js     all shared dimensions/constants
  core/                     Engine, Scene, Camera, Renderer, GameLoop, WorldManager
  physics/                  PhysicsWorld (fixed-step), CollisionManager (layers),
                            RigidBodyFactory, Raycast, GroundDetection, PhysicsMaterials
  world/
    island/                 TerrainHeight (source of truth), Island (mesh),
                            IslandColliders (heightfield)
    roads/                  RoadSegments (network definition), Roads (meshes/markings),
                            RoadColliders (segment boxes), Intersections
    waterways/Water.js      V1 sea surface
    environment/            Sky, Lighting
    buildings/ nature/      reserved for V2 (empty on purpose)
  controls/CameraControls.js
  UI/Hud.js
  systems/                  CollisionTestRig, PhysicsDebugRenderer
  player/ vehicles/         reserved for V2/V3 (empty on purpose)
tests/                      PhysicsTests, CollisionTests, WorldTests
docs/DEVELOPMENT_PLAN.md    version roadmap + decision log
```

Reserved directories are intentionally empty rather than filled with stub
modules that pretend a system exists. `CharacterPhysics` and `Buoyancy`
arrive with V2, when there is a character and water physics to implement.

## Tests

`npm test` runs 22 tests covering: plateau flatness under every road,
coastline continuity and water surrounding the island, segment chaining with
no gaps, all 21 intersections, terrain-collider vs height-function agreement,
asphalt height at every road segment and junction centre, shoulder/grass
steps, road end caps, seabed collision, bodies resting on asphalt/grass/
hills, CCD anti-tunnelling from 80 m at 35 m/s, 30 s stability, and
fixed-timestep determinism across frame rates.

## Known V1 limitations (honest list)

- No player character, vehicles, buildings, NPCs or water physics (V2/V3).
- Water is a visual surface only; bodies dropped in the sea rest on the
  seabed collider. This is expected until V2 buoyancy.
- Production JS bundle is ~4.9 MB (~1.8 MB gzip), mostly Rapier's inlined
  WASM (compat build). Switching to the non-compat Rapier build with a WASM
  Vite plugin is a planned optimisation.
- Sun shadows cover the central 600 m; hills/coast outside that are unshadowed.
- Road markings are simple paint quads; no kerb geometry beyond the shoulder
  step, no street furniture.

## Roadmap

- **V1 — World Foundation** ✅ island, roads, intersections, physics, tests.
- **V2 — Interactive World**: player character + movement/jumping, buildings,
  climbing/interactions, waterways, swimming, basic cars and boats.
- **V3 — Advanced Simulation**: vehicle/boat physics, traffic, NPCs, weather,
  day/night.
- **V4 — Visual Upgrade**: detailed buildings/textures/lighting/water,
  performance optimisation.

See `docs/DEVELOPMENT_PLAN.md` for the full plan and decision log.

## Player exploration controls

ANANTA includes a mobile two-thumb exploration HUD: left joystick for movement, RUN toggle, right-side camera swipe, JUMP, and nearby vehicle entry. A car and motorbike can be driven with the joystick plus GAS/BRAKE controls. Settings expose a movement multiplier from 1x (default) to 3x. See [Player Controls](docs/PLAYER_CONTROLS.md) for the control map and implementation notes.
