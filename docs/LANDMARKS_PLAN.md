# ANANTA — International Landmark District Plan

Status: **Phase 1 (Shanghai) implemented locally, uncommitted.** Tokyo and
Paris plots are reserved and validated at plan level; their models are
Phase 2/3. Nothing here is deployed.

## Existing map (inspected before placement)

- Flat city plateau radius 270 m at y = 3 m; coastline ~370 m; sea y = 0.
- Main roads x = 0 / z = 0 (12 m), secondary roads x = ±140 / z = ±140
  (9 m), ring road radius 190 m (9 m). 21 intersections.
- Four central blocks (~128 m square between road edges) centred on
  (±70, ±70); southern plateau edge free; east/west outer sectors beyond
  the ring road free. No existing buildings or landmarks.
- No road, terrain or feature was moved or deleted for landmarks.

## Placement plan (all nine, reserved before modelling)

| Landmark | Centre (x, z) | Real height | Footprint | Clearance notes |
| --- | --- | ---: | --- | --- |
| Shanghai Tower | (-70, -70) | 632 m | r 50 m incl. podium | ≥12 m beyond footprint to nearest road edge |
| Shanghai World Financial Center | (70, -70) | 492 m | 58×58 m + podium | ≥13 m |
| Jin Mao Tower | (-70, 70) | 420.5 m | 55.5×55.5 m + podium | ≥14 m |
| Oriental Pearl Tower | (70, 70) | 468 m | supports r ~38 m, plaza r 43 m | ≥18 m |
| The Bund | row z 217–249, x -98…-14 & 14…98 | up to 77 m | district row | split by Main Street; ≥6.4 m from shoulder edge; max corner radius 267.6 m (on plateau) |
| Tokyo Skytree (Phase 2) | (215, -85) | 634 m | triangle side 68 m | polygon-validated in Phase 2; flat side to ring road; foundation platform at plateau edge |
| Tokyo Tower (Phase 2) | (222, 88) | 333 m | legs ~80 m square, rotated 45° | leg-level validation in Phase 2; foundation platform at plateau edge |
| Louvre Pyramid (Phase 3) | (-215, -85) | 21.6 m | 35×35 m | ≥10 m |
| Arc de Triomphe (Phase 3) | (-215, 85) | 49.5 m | 45×22 m | ≥10 m |

Pairwise gaps between Phase 1 tower footprints are ≥41 m. Relative heights
are real (1 unit = 1 m), so Shanghai Tower and Tokyo Skytree will dominate
the island exactly as their real proportions dictate.

### Honest compressions

- **Oriental Pearl plaza:** the real base/plaza is ~158 m in diameter,
  which would swallow the block and overlap roads. The tower, columns,
  braces and spheres are real size; the plaza is compressed to r 43 m.
- **The Bund length:** 1.5 km of frontage compressed to a 196 m district
  row of 10 representative buildings. Heights (28–77 m), depths and styles
  are realistic; it is a district evocation, not all 52 buildings.
- Everything else Phase 1 is modelled at real height and footprint.

## Architectural references used (Phase 1)

- Shanghai Tower — Gensler design: 632 m, 120° twist, rounded-triangular
  tapering plan with V-notch, nine stacked zones, double glass skin.
  Sources: Gensler project material via case studies; CTBUH figures.
  https://www.memberofarchitecture.com/blog/6aea3ef7729709d85b49-shanghai-tower-case-study-gensler
  https://en.wikipedia.org/wiki/Shanghai_Tower
- Oriental Pearl Tower — 468 m; three 9 m columns; three inclined braces;
  spheres 50 m (centre ~93 m), five 12 m, 45 m (centre ~272.5 m), 16 m
  space module (~342 m); 118 m antenna.
  https://structurae.net/en/structures/oriental-pearl-radio-television-tower
  https://orientalpearltowershanghai.com/oriental-pearl-tower-facts-and-figures/
- Shanghai World Financial Center — KPF: 492 m, 58 m square prism cut by
  two arcs to a narrow top, trapezoidal aperture near the top, observation
  levels 423/439/474 m.
  https://kids.britannica.com/scholars/article/Shanghai-World-Financial-Center/571053
  https://shanghaistorymap.com/people/kohn-pedersen-fox/
- Jin Mao Tower — SOM/Adrian Smith: 420.5 m, 55.5 m square plan, 16 pagoda
  tiers stepping back with flared eaves, octagonal core, 35 m spire.
  https://www.britannica.com/print/article/1586652
  https://en.wikipedia.org/wiki/Jin_Mao_Building
- The Bund — 52 buildings, 1843–1937, Gothic/Baroque/Neoclassical/
  Romanesque/Renaissance/Art Deco; signature buildings modelled in spirit:
  HSBC dome, Customs House clock tower, Peace Hotel green pyramid roof,
  Bank of China stepped roof.
  https://en.wikipedia.org/wiki/The_Bund_(Shanghai)
  https://www.shanghaiatlas.com/articles/the-bund

Phase 2/3 references gathered for the plan: Tokyo Skytree 634 m, triangular
68 m base rounding to a circle by ~320 m, decks at 350/450 m; Tokyo Tower
333 m orange/white lattice, decks 150/250 m; Louvre Pyramid 21.6 m on a
~35 m base, 603 rhombic + 70 triangular panes; Arc de Triomphe
49.5×44.8×22.2 m, main vault 29.19×14.62 m.

No copyrighted photographs are embedded; all geometry and textures are
original/procedural.

## Physics & performance approach

- Simplified static colliders per landmark (stacked cylinders/boxes/spheres
  following the silhouette), registered on the WORLD collision layer.
  The SWFC aperture and Oriental Pearl open structure stay genuinely open.
- Shared materials and procedural canvas facade textures; instancing for
  Bund columns, lamps and railing posts; no per-frame allocation in the
  landmark update (accent-light pulse only).
- Night illumination is emissive/accent-based (the game has no day/night
  cycle yet); a small number of point lights, no shadow-casting lights added.
