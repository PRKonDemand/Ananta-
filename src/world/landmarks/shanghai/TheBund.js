import * as THREE from 'three';
import { landmarkMaterials } from '../LandmarkMaterials.js';
import {
  box, boxCollider, cylinder, loftGeometry, mesh, mergeStaticGroup, placeGroup,
} from '../LandmarkGeometry.js';
import { LANDMARK_BASE_Y } from '../LandmarkPlacement.js';

/**
 * The Bund — historic waterfront district, not a single building.
 * Ten representative buildings in the real row's styles (Neoclassical,
 * Baroque, Gothic, Romanesque, Renaissance, Art Deco), including signature
 * silhouettes in spirit: HSBC dome, Customs House clock tower, Peace Hotel
 * green pyramid roof, Bank of China stepped roof. Facades face the sea
 * promenade (+z), split by Main Street so the road stays open.
 * Frontage is compressed from 1.5 km to 196 m; heights/depths are realistic.
 */
const BUILDING_Z = -5; // local z of building centres (world z = 227)
const DEPTH = 20;

const BUILDINGS = [
  { x: -90, w: 15, h: 34, style: 'neoclassical', material: 'limestone', roof: 'dome-small' },
  { x: -73, w: 16, h: 30, style: 'baroque', material: 'sandstone', roof: 'pediment' },
  { x: -56, w: 17, h: 36, style: 'neoclassical', material: 'granite', roof: 'dome' },
  { x: -39, w: 16, h: 38, style: 'neoclassical', material: 'granite', roof: 'clock-tower' },
  { x: -22, w: 15, h: 44, style: 'art-deco', material: 'decoStone', roof: 'pyramid-green' },
  { x: 22, w: 15, h: 48, style: 'art-deco', material: 'limestone', roof: 'stepped' },
  { x: 39, w: 16, h: 34, style: 'gothic', material: 'brickRed', roof: 'gable' },
  { x: 56, w: 16, h: 32, style: 'renaissance', material: 'sandstone', roof: 'mansard' },
  { x: 73, w: 16, h: 52, style: 'art-deco', material: 'decoStone', roof: 'setback' },
  { x: 90, w: 15, h: 28, style: 'romanesque', material: 'brickRed', roof: 'turret' },
];

/** Triangular prism (pediment/gable) spanning width w, height h, depth d. */
function prism(w, h, d, material) {
  const hw = w / 2;
  const hd = d / 2;
  const geometry = new THREE.BufferGeometry();
  const v = [
    -hw, 0, -hd, hw, 0, -hd, 0, h, -hd,
    -hw, 0, hd, 0, h, hd, hw, 0, hd,
    -hw, 0, -hd, 0, h, -hd, 0, h, hd, -hw, 0, -hd, 0, h, hd, -hw, 0, hd,
    hw, 0, -hd, hw, 0, hd, 0, h, hd, hw, 0, -hd, 0, h, hd, 0, h, -hd,
    -hw, 0, -hd, -hw, 0, hd, hw, 0, hd, -hw, 0, -hd, hw, 0, hd, hw, 0, -hd,
  ];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geometry.computeVertexNormals();
  return mesh(geometry, material);
}

function addRoof(group, m, b) {
  const top = b.h;
  const z = BUILDING_Z;
  switch (b.roof) {
    case 'dome':
    case 'dome-small': {
      const r = b.roof === 'dome' ? 7 : 5;
      group.add(cylinder(r, r + 0.6, 4, m.trimWhite, b.x, top + 2, z, 24));
      const dome = mesh(new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        m.copperDome, b.x, top + 4, z);
      group.add(dome);
      group.add(cylinder(0.3, 1.2, 4, m.gold, b.x, top + 4 + r + 1.5, z, 10));
      break;
    }
    case 'clock-tower': {
      group.add(box(9, 20, 9, m.granite, b.x, top + 10, z));
      for (const [dx, dz, ry] of [[0, 4.6, 0], [0, -4.6, Math.PI], [4.6, 0, Math.PI / 2], [-4.6, 0, -Math.PI / 2]]) {
        const face = cylinder(2.6, 2.6, 0.4, m.clockFace, b.x + dx, top + 15, z + dz, 24);
        face.rotation.x = Math.PI / 2;
        face.rotation.z = ry;
        group.add(face);
      }
      const spire = mesh(new THREE.ConeGeometry(6.4, 10, 4), m.roofDark, b.x, top + 25, z);
      spire.rotation.y = Math.PI / 4;
      group.add(spire);
      break;
    }
    case 'pyramid-green': {
      group.add(box(11, 8, 11, m.decoStone, b.x, top + 4, z));
      const pyramid = mesh(new THREE.ConeGeometry(8.6, 20, 4), m.roofGreen, b.x, top + 18, z);
      pyramid.rotation.y = Math.PI / 4;
      group.add(pyramid);
      group.add(cylinder(0.25, 0.9, 5, m.gold, b.x, top + 30.5, z, 8));
      break;
    }
    case 'stepped': {
      group.add(box(b.w * 0.8, 6, DEPTH * 0.8, m.limestone, b.x, top + 3, z));
      group.add(box(b.w * 0.55, 6, DEPTH * 0.6, m.limestone, b.x, top + 9, z));
      group.add(box(b.w * 0.3, 5, DEPTH * 0.4, m.roofGreen, b.x, top + 14.5, z));
      break;
    }
    case 'setback': {
      group.add(box(b.w * 0.75, 7, DEPTH * 0.75, m.decoStone, b.x, top + 3.5, z));
      group.add(box(b.w * 0.45, 7, DEPTH * 0.5, m.decoStone, b.x, top + 10.5, z));
      group.add(cylinder(0.3, 1, 6, m.gold, b.x, top + 17, z, 8));
      break;
    }
    case 'pediment': {
      const p = prism(b.w, 5, DEPTH, m.trimWhite);
      p.position.set(b.x, top, z);
      group.add(p);
      break;
    }
    case 'gable': {
      const g = prism(b.w * 0.9, 9, DEPTH * 0.9, m.roofDark);
      g.position.set(b.x, top, z);
      group.add(g);
      group.add(cylinder(0.25, 0.8, 5, m.gold, b.x, top + 10.5, z, 8));
      break;
    }
    case 'mansard': {
      const hw = b.w / 2;
      const hd = DEPTH / 2;
      group.add(mesh(loftGeometry([
        { y: top, points: [[b.x - hw, z - hd], [b.x + hw, z - hd], [b.x + hw, z + hd], [b.x - hw, z + hd]] },
        { y: top + 6, points: [[b.x - hw * 0.55, z - hd * 0.55], [b.x + hw * 0.55, z - hd * 0.55], [b.x + hw * 0.55, z + hd * 0.55], [b.x - hw * 0.55, z + hd * 0.55]] },
      ]), m.roofDark));
      break;
    }
    case 'turret': {
      group.add(cylinder(3.4, 3.8, b.h + 8, m.brickRed, b.x - b.w / 2 + 2, (b.h + 8) / 2, z + DEPTH / 2 - 2, 16));
      group.add(mesh(new THREE.ConeGeometry(4.4, 8, 16), m.roofDark,
        b.x - b.w / 2 + 2, b.h + 12, z + DEPTH / 2 - 2));
      const p = prism(b.w, 4, DEPTH, m.trimWhite);
      p.position.set(b.x, top, z);
      group.add(p);
      break;
    }
    default:
      break;
  }
}

export function createTheBund(placement) {
  const m = landmarkMaterials();
  const group = new THREE.Group();
  const colliders = [];
  const columnTransforms = [];

  for (const b of BUILDINGS) {
    const material = m[b.material];
    // Main block, rusticated ground floor, cornice and parapet.
    group.add(box(b.w, b.h, DEPTH, material, b.x, b.h / 2, BUILDING_Z));
    group.add(box(b.w + 0.6, 6, DEPTH + 0.6, m.concreteDark, b.x, 3, BUILDING_Z));
    group.add(box(b.w + 1.2, 1.4, DEPTH + 1.2, m.trimWhite, b.x, b.h - 0.7, BUILDING_Z));
    group.add(box(b.w + 0.8, 1, DEPTH + 0.8, m.trimWhite, b.x, 6.4, BUILDING_Z));
    // Entrance facing the promenade.
    group.add(box(5, 5.4, 0.8, m.entranceGlass, b.x, 2.7, BUILDING_Z + DEPTH / 2 + 0.4));
    // Portico columns for classical styles (instanced below).
    if (b.style === 'neoclassical' || b.style === 'baroque') {
      const count = 5;
      for (let i = 0; i < count; i++) {
        columnTransforms.push([
          b.x - b.w / 2 + 2 + (i * (b.w - 4)) / (count - 1),
          BUILDING_Z + DEPTH / 2 + 1.6,
          Math.min(b.h - 8, 22),
        ]);
      }
      group.add(box(b.w, 1.6, 4.4, m.trimWhite, b.x,
        Math.min(b.h - 8, 22) + 6.8, BUILDING_Z + DEPTH / 2 + 1.6));
    }
    // Art Deco vertical fins.
    if (b.style === 'art-deco') {
      for (let i = -2; i <= 2; i++) {
        group.add(box(0.9, b.h - 6, 0.9, m.trimWhite,
          b.x + i * (b.w / 5), (b.h - 6) / 2 + 6, BUILDING_Z + DEPTH / 2 + 0.5));
      }
    }
    addRoof(group, m, b);
    colliders.push(boxCollider(
      placement, b.x, LANDMARK_BASE_Y + b.h / 2, BUILDING_Z, b.w / 2, b.h / 2, DEPTH / 2,
    ));
  }

  // Instanced portico columns.
  const columnGeometry = new THREE.CylinderGeometry(0.65, 0.75, 1, 12);
  const columns = new THREE.InstancedMesh(columnGeometry, m.trimWhite, columnTransforms.length);
  const matrix = new THREE.Matrix4();
  columnTransforms.forEach(([x, z, h], i) => {
    matrix.makeScale(1, h, 1).setPosition(x, 6 + h / 2, z);
    columns.setMatrixAt(i, matrix);
  });
  columns.castShadow = true;
  group.add(columns);

  // Promenade: raised slab, railing and lamps along the sea edge, both
  // segments, with the Main Street gap kept open.
  const lampTransforms = [];
  const postTransforms = [];
  for (const segment of placement.segments) {
    const width = segment.xMax - segment.xMin;
    const cx = (segment.xMin + segment.xMax) / 2;
    const slab = box(width, 1, 12, m.promenade, cx, 0.5, 11);
    group.add(slab);
    colliders.push(boxCollider(
      placement, cx, LANDMARK_BASE_Y + 0.5, 11, width / 2, 0.5, 6,
    ));
    group.add(box(width, 0.35, 0.35, m.steelDark, cx, 2.1, 16.6));
    for (let x = segment.xMin + 2; x <= segment.xMax - 2; x += 4) {
      postTransforms.push([x, 16.6]);
    }
    for (let x = segment.xMin + 8; x <= segment.xMax - 4; x += 16) {
      lampTransforms.push([x, 13.5]);
    }
  }
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), m.steelDark, postTransforms.length,
  );
  postTransforms.forEach(([x, z], i) => {
    matrix.identity().setPosition(x, 1.55, z);
    posts.setMatrixAt(i, matrix);
  });
  group.add(posts);

  const lampPoles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.2, 5.4, 8), m.steelDark, lampTransforms.length,
  );
  const lampGlobes = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.55, 14, 10), m.lampGlow, lampTransforms.length,
  );
  lampTransforms.forEach(([x, z], i) => {
    matrix.identity().setPosition(x, 3.7, z);
    lampPoles.setMatrixAt(i, matrix);
    matrix.identity().setPosition(x, 6.7, z);
    lampGlobes.setMatrixAt(i, matrix);
  });
  lampPoles.castShadow = true;
  group.add(lampPoles, lampGlobes);

  mergeStaticGroup(group);
  placeGroup(group, placement, LANDMARK_BASE_Y);
  return { group, colliders, height: 77, buildings: BUILDINGS.length };
}
