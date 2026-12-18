# ANANTA World Environment Upgrade

## Scope
This branch expands the V1 island and city environment without changing the Three.js, Rapier, Vite, camera-control, or physics architecture.

## World layout
- Terrain plane expanded from 1,400 m to 2,000 m.
- Flat urban plateau radius expanded from 270 m to 520 m.
- Mean coastline radius expanded from 370 m to 700 m.
- Terrain grid increased to 320 segments.
- Tokyo landmarks moved east into a distinct district; Paris locations remain reserved.

## Roads
- Main avenues extended to 460 m half-length.
- Secondary cross streets moved outward to +/-260 m and extended to 360 m half-length.
- Ring road expanded to 350 m radius.
- Main road width increased to 14 m, secondary road width to 10 m, and paved shoulder width to 2.2 m.
- Visual road ribbons and Rapier colliders continue to share centreline definitions.

## Buildings
- Added deterministic, instanced procedural city blocks.
- Lots avoid road reserves, landmark footprints, and the central landmark plaza.
- Buildings have varied footprints, heights, facade colours, roof caps, and instanced glazing bands.
- Procedural buildings are decorative in V1 and do not yet have Rapier colliders.

## Environment
- Sky gradient has a deeper upper atmosphere and softer horizon transition.
- Added 42 low-cost instanced cloud forms and a sun disc.
- Expanded directional-light shadow coverage for the larger urban footprint.

## Verification
Run npm test and npm run build in a local Node.js environment. Visual inspection on a mobile device is still required; this branch has not been deployed.
