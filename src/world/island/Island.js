import * as THREE from 'three';
import { WORLD } from '../../config/WorldConfig.js';
import { sampleHeightGrid, heightAt } from './TerrainHeight.js';

/**
 * Visual island terrain.
 *
 * The mesh is built from the same height samples as the Rapier heightfield
 * collider, with the same cell diagonal, so the rendered ground and the
 * physical ground are one and the same surface. Vertex colours give V1 its
 * simple readable look: sand at the shore, grass on the plateau, rock on
 * steep hill slopes, dark seabed under water.
 */

const COLORS = {
  seabed: new THREE.Color(0x2e5f6e), // deep blue-green, blends with the sea
  sand: new THREE.Color(0xe3d29b),
  grass: new THREE.Color(0x5da24a),
  dryGrass: new THREE.Color(0x86b45a),
  rock: new THREE.Color(0x7d7a72),
};

function vertexColor(x, z, height, target) {
  // Slope from finite differences of the same height function.
  const e = 2;
  const slope =
    Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);

  if (height < 0.25) {
    target.copy(COLORS.seabed).lerp(COLORS.sand, THREE.MathUtils.clamp((height + 1.6) / 1.85, 0, 1));
  } else if (height < 1.05) {
    target.copy(COLORS.sand).lerp(COLORS.grass, THREE.MathUtils.clamp((height - 0.65) / 0.4, 0, 1));
  } else {
    // Gentle large-scale variation so the plateau is not one flat colour.
    const variation = 0.5 + 0.5 * Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.017 - 0.6);
    target.copy(COLORS.grass).lerp(COLORS.dryGrass, variation * 0.55);
  }
  if (slope > 0.32) {
    target.lerp(COLORS.rock, THREE.MathUtils.clamp((slope - 0.32) / 0.35, 0, 1));
  }
  return target;
}

export function createIslandMesh() {
  const { size, segments } = WORLD.island;
  const heights = sampleHeightGrid();
  const vertsPerSide = segments + 1;

  const positions = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const colors = new Float32Array(vertsPerSide * vertsPerSide * 3);
  const color = new THREE.Color();

  for (let ix = 0; ix <= segments; ix++) {
    const x = -size / 2 + (ix / segments) * size;
    for (let iz = 0; iz <= segments; iz++) {
      const z = -size / 2 + (iz / segments) * size;
      const i = ix * vertsPerSide + iz;
      const height = heights[i];
      positions[i * 3] = x;
      positions[i * 3 + 1] = height;
      positions[i * 3 + 2] = z;
      vertexColor(x, z, height, color);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
  }

  // Same diagonal as Rapier's heightfield: (ix, iz+1) -> (ix+1, iz).
  const indices = new Uint32Array(segments * segments * 6);
  let k = 0;
  for (let ix = 0; ix < segments; ix++) {
    for (let iz = 0; iz < segments; iz++) {
      const a = ix * vertsPerSide + iz;
      const b = (ix + 1) * vertsPerSide + iz;
      const c = ix * vertsPerSide + (iz + 1);
      const d = (ix + 1) * vertsPerSide + (iz + 1);
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
      indices[k++] = b;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'IslandTerrain';
  mesh.receiveShadow = true;
  return mesh;
}
