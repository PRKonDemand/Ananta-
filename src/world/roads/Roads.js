import * as THREE from 'three';
import { WORLD } from '../../config/WorldConfig.js';
import { ROADS, sampleRoad } from './RoadSegments.js';
import { getIntersections } from './Intersections.js';

/**
 * Visual road network, built from the same centreline definitions as the
 * colliders (RoadSegments.js):
 *  - asphalt ribbon per road at exactly WORLD.roads.surfaceY,
 *  - a wider, slightly lower shoulder ribbon matching the shoulder collider,
 *  - round end caps matching the cylinder cap colliders,
 *  - merged centre dashes and edge lines, broken before junctions.
 *
 * Overlapping ribbons at junctions share the same height; polygon offset on
 * the asphalt material prevents z-fighting without lifting the surface away
 * from its collider.
 */

function createAsphaltTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#30363c';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 91731;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 14500; i++) {
    const shade = 37 + Math.floor(random() * 30);
    const size = 0.6 + random() * 2.2;
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    ctx.fillRect(random() * 512, random() * 512, size, size);
  }
  for (let i = 0; i < 34; i++) {
    const x = random() * 512, y = random() * 512, radius = 8 + random() * 28;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(12,16,20,0.12)');
    gradient.addColorStop(1, 'rgba(12,16,20,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
/** Flat ribbon along a centreline: points -> triangle strip of given width. */
function ribbonGeometry(points, width, y, closed) {
  const count = points.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  let distance = 0;

  for (let i = 0; i < count; i++) {
    const p = points[i];
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    // Direction from neighbours gives smooth joins on the ring curve.
    let dx = closed || (i > 0 && i < count - 1) ? next.x - prev.x : i === 0 ? next.x - p.x : p.x - prev.x;
    let dz = closed || (i > 0 && i < count - 1) ? next.z - prev.z : i === 0 ? next.z - p.z : p.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    if (i > 0) distance += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);

    const nx = -dz;
    const nz = dx;
    const hw = width / 2;
    positions.set([p.x + nx * hw, y, p.z + nz * hw], i * 6);
    positions.set([p.x - nx * hw, y, p.z - nz * hw], i * 6 + 3);
    uvs.set([0, distance / 8], i * 4);
    uvs.set([width / 8, distance / 8], i * 4 + 2);
  }

  const segmentCount = closed ? count : count - 1;
  const indices = new Uint32Array(segmentCount * 6);
  let k = 0;
  for (let i = 0; i < segmentCount; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = ((i + 1) % count) * 2;
    const d = c + 1;
    indices[k++] = a;
    indices[k++] = c;
    indices[k++] = b;
    indices[k++] = b;
    indices[k++] = c;
    indices[k++] = d;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Accumulates flat quads (markings) into one merged geometry. */
class QuadBatch {
  constructor() {
    this.positions = [];
    this.indices = [];
  }

  quad(cx, cz, angle, length, width, y) {
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const nx = -dz;
    const nz = dx;
    const hl = length / 2;
    const hw = width / 2;
    const base = this.positions.length / 3;
    for (const [lx, lz] of [
      [-hl, -hw],
      [-hl, hw],
      [hl, -hw],
      [hl, hw],
    ]) {
      this.positions.push(cx + dx * lx + nx * lz, y, cz + dz * lx + nz * lz);
    }
    this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  build(material, name) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2; // paint draws after asphalt
    return mesh;
  }
}

function buildMarkings(intersections) {
  const { surfaceY } = WORLD.roads;
  const y = surfaceY + 0.015; // paint layer, 1.5 cm above asphalt
  const dashes = new QuadBatch();
  const edges = new QuadBatch();

  const nearJunction = (x, z) =>
    intersections.some((j) => Math.hypot(x - j.x, z - j.z) < j.clearance);

  for (const road of ROADS) {
    const points = sampleRoad(road, 3); // 3 m steps: dash 3 m, gap 3 m
    const count = road.closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (nearJunction(mid.x, mid.z)) continue;

      if (i % 2 === 0) dashes.quad(mid.x, mid.z, angle, length * 0.92, 0.18, y);

      const nx = -Math.sin(angle);
      const nz = Math.cos(angle);
      const edgeOffset = road.width / 2 - 0.45;
      edges.quad(mid.x + nx * edgeOffset, mid.z + nz * edgeOffset, angle, length * 1.02, 0.15, y);
      edges.quad(mid.x - nx * edgeOffset, mid.z - nz * edgeOffset, angle, length * 1.02, 0.15, y);
    }
  }

  const paint = new THREE.MeshStandardMaterial({
    color: 0xf2f2ea,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -20,
    polygonOffsetUnits: -20,
  });
  return [dashes.build(paint, 'CentreMarkings'), edges.build(paint, 'EdgeMarkings')];
}

export function createRoadMeshes() {
  const { surfaceY, shoulderWidth, shoulderY } = WORLD.roads;
  const group = new THREE.Group();
  group.name = 'Roads';

  const asphaltMaterial = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture(),
    color: 0xe8ecef, // near-white multiplier so the asphalt texture reads mid-grey
    roughness: 0.94,
    // Per-road polygon offsets are applied on clones below: crossing
    // ribbons share one height, so without offsets they z-fight at
    // junctions (found in V1 review). Markings use a stronger offset.
  });
  const shoulderMaterial = new THREE.MeshStandardMaterial({ color: 0xd9dde1, roughness: 0.55 }); // marble pedestrian walkway

  ROADS.forEach((road, roadIndex) => {
    const points = sampleRoad(road, road.closed ? undefined : 10);
    // Stagger depth by road so overlapping ribbons at junctions resolve
    // deterministically instead of z-fighting. Asphalt sits above every
    // shoulder; markings (offset -20) sit above every asphalt.
    const roadShoulderMaterial = shoulderMaterial.clone();
    roadShoulderMaterial.polygonOffset = true;
    roadShoulderMaterial.polygonOffsetFactor = -(roadIndex + 1);
    roadShoulderMaterial.polygonOffsetUnits = -(roadIndex + 1);
    const roadAsphaltMaterial = asphaltMaterial.clone();
    roadAsphaltMaterial.polygonOffset = true;
    roadAsphaltMaterial.polygonOffsetFactor = -(roadIndex + 10);
    roadAsphaltMaterial.polygonOffsetUnits = -(roadIndex + 10);

    const shoulder = new THREE.Mesh(
      ribbonGeometry(points, road.width + shoulderWidth * 2, shoulderY, road.closed),
      roadShoulderMaterial,
    );
    shoulder.name = `${road.id}-shoulder`;
    shoulder.receiveShadow = true;
    group.add(shoulder);

    const asphalt = new THREE.Mesh(ribbonGeometry(points, road.width, surfaceY, road.closed), roadAsphaltMaterial);
    asphalt.name = road.id;
    asphalt.receiveShadow = true;
    group.add(asphalt);

    if (!road.closed) {
      for (const end of road.points) {
        const cap = new THREE.Mesh(new THREE.CircleGeometry(road.width / 2, 28), roadAsphaltMaterial);
        cap.geometry.rotateX(-Math.PI / 2);
        cap.position.set(end.x, surfaceY, end.z);
        cap.name = `${road.id}-end-cap`;
        cap.receiveShadow = true;
        group.add(cap);
      }
    }
  });

  for (const markings of buildMarkings(getIntersections())) group.add(markings);
  return group;
}
