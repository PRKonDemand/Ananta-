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
  sand: new THREE.Color(0xd8cfc0),
  grass: new THREE.Color(0xb9bec4), // polished grey marble plaza
  dryGrass: new THREE.Color(0xcdd2d8), // lighter marble tile
  rock: new THREE.Color(0x8b9096),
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
    // Marble tile checker (8 m slabs) like a Shanghai/Shenzhen plaza.
    const tile = (Math.floor(x / 8) + Math.floor(z / 8)) % 2 === 0;
    target.copy(tile ? COLORS.grass : COLORS.dryGrass);
  }
  if (slope > 0.32) {
    target.lerp(COLORS.rock, THREE.MathUtils.clamp((slope - 0.32) / 0.35, 0, 1));
  }
  return target;
}

const CHUNKS_PER_SIDE = 4;

/**
 * Terrain as a 4x4 grid of chunk meshes sharing the exact same height
 * samples and cell diagonal as the Rapier heightfield collider. Chunking
 * lets frustum culling skip off-screen terrain (previously one 2000 m
 * mesh, ~205k triangles, was always drawn in full). Normals come from
 * the analytic height function, not per-chunk geometry, so chunk borders
 * shade seamlessly with no visible seams.
 */
export function createIslandMesh() {
  const { size, segments } = WORLD.island;
  const heights = sampleHeightGrid();
  const vertsPerSide = segments + 1;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const group = new THREE.Group();
  group.name = 'IslandTerrain';
  const color = new THREE.Color();
  const chunkSegments = segments / CHUNKS_PER_SIDE;

  for (let cx = 0; cx < CHUNKS_PER_SIDE; cx++) {
    for (let cz = 0; cz < CHUNKS_PER_SIDE; cz++) {
      const verts = chunkSegments + 1;
      const positions = new Float32Array(verts * verts * 3);
      const colors = new Float32Array(verts * verts * 3);
      const normals = new Float32Array(verts * verts * 3);
      for (let ix = 0; ix < verts; ix++) {
        const gx = cx * chunkSegments + ix;
        const x = -size / 2 + (gx / segments) * size;
        for (let iz = 0; iz < verts; iz++) {
          const gz = cz * chunkSegments + iz;
          const z = -size / 2 + (gz / segments) * size;
          const height = heights[gx * vertsPerSide + gz];
          const i = ix * verts + iz;
          positions.set([x, height, z], i * 3);
          vertexColor(x, z, height, color);
          colors.set([color.r, color.g, color.b], i * 3);
          const e = 2;
          const dhx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
          const dhz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
          const inv = 1 / Math.hypot(dhx, 1, dhz);
          normals.set([-dhx * inv, inv, -dhz * inv], i * 3);
        }
      }
      // Same diagonal as Rapier's heightfield: (ix, iz+1) -> (ix+1, iz).
      const indices = new Uint32Array(chunkSegments * chunkSegments * 6);
      let k = 0;
      for (let ix = 0; ix < chunkSegments; ix++) {
        for (let iz = 0; iz < chunkSegments; iz++) {
          const a = ix * verts + iz;
          const b = (ix + 1) * verts + iz;
          const c = ix * verts + (iz + 1);
          const d = (ix + 1) * verts + (iz + 1);
          indices.set([a, c, b, c, d, b], k);
          k += 6;
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `IslandTerrainChunk-${cx}-${cz}`;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      group.add(mesh);
    }
  }
  return group;
}
