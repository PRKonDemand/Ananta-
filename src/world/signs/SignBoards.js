import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';

/**
 * Directional sign boards at key road points, pointing to the landmarks,
 * districts and the Tower Bridge / second island. Text is drawn on
 * canvas textures (no assets), boards are double-sided with posts and
 * small colliders so vehicles cannot drive through them.
 */
const SIGNS = [
  {
    x: 9, z: -118, rotY: Math.PI, title: 'ANANTA CITY',
    lines: ['← Shanghai Tower · Lift', '→ Tokyo Skytree', '→ Tower Bridge · Green Island', '↑ The Bund'],
  },
  {
    x: 11, z: 11, rotY: Math.PI * 0.75, title: 'CITY CENTRE',
    lines: ['↖ Shanghai Tower 632 m', '↗ Oriental Pearl 468 m', '→ Tokyo District', '→ Tower Bridge · Green Island'],
  },
  {
    x: -11, z: -11, rotY: -Math.PI * 0.25, title: 'SHANGHAI DISTRICT',
    lines: ['Shanghai Tower · Glass Lift ↑', 'SWFC · Jin Mao Tower', 'Oriental Pearl Tower', 'The Bund →'],
  },
  {
    x: 210, z: 10, rotY: Math.PI, title: 'EAST ROAD',
    lines: ['Tokyo Skytree 634 m →', 'Tokyo Tower 333 m →', 'Tower Bridge →', 'Green Island →'],
  },
  {
    x: 395, z: 10, rotY: Math.PI, title: 'TOWER BRIDGE',
    lines: ['Green Island →', 'Pedestrians · Cars · Bikes', 'Welcome to the crossing'],
  },
  {
    x: 1010, z: 12, rotY: Math.PI, title: 'GREEN ISLAND',
    lines: ['Welcome 🌿', '← Tower Bridge', '← ANANTA City'],
  },
  {
    x: -210, z: 10, rotY: 0, title: 'WEST ROAD',
    lines: ['← Paris District', 'Louvre Pyramid · Coming Soon', 'Arc de Triomphe · Coming Soon'],
  },
  {
    x: 10, z: 205, rotY: Math.PI / 2, title: 'THE BUND',
    lines: ['Historic Waterfront →', 'Peace Hotel · Customs House', '← City Centre'],
  },
  {
    x: 10, z: -265, rotY: -Math.PI / 2, title: 'NORTH ROAD',
    lines: ['← Shanghai District', '→ Tokyo District', 'City Centre ↓'],
  },
];

function signTexture(title, lines) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, 640, 400);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 612, 372);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px Arial, sans-serif';
  ctx.fillText(title, 320, 78);
  ctx.fillRect(60, 100, 520, 5);
  ctx.font = 'bold 37px Arial, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, 320, 168 + i * 58);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createSignBoards(scene, physics) {
  const group = new THREE.Group();
  group.name = 'SignBoards';
  const postMaterial = new THREE.MeshStandardMaterial({
    color: 0x6b7280, metalness: 0.7, roughness: 0.4,
  });
  const backMaterial = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.8 });

  for (const sign of SIGNS) {
    const board = new THREE.Group();
    const texture = signTexture(sign.title, sign.lines);
    const faceMaterial = new THREE.MeshStandardMaterial({
      map: texture, roughness: 0.6,
    });
    // Double-sided board: textured faces front and back.
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.5, 0.18),
      [backMaterial, backMaterial, backMaterial, backMaterial, faceMaterial, faceMaterial],
    );
    panel.position.y = 4.6;
    panel.castShadow = true;
    board.add(panel);
    for (const dx of [-2.6, 2.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.6, 10), postMaterial);
      post.position.set(dx, 2.3, 0);
      post.castShadow = true;
      board.add(post);
    }
    const baseY = sign.x > 900 ? 6.2 : 3.06;
    board.position.set(sign.x, baseY, sign.z);
    board.rotation.y = sign.rotY;
    group.add(board);

    // Post colliders.
    for (const dx of [-2.6, 2.6]) {
      const wx = sign.x + Math.cos(sign.rotY) * dx;
      const wz = sign.z - Math.sin(sign.rotY) * dx;
      physics.world.createCollider(
        RAPIER.ColliderDesc.cylinder(2.3, 0.2)
          .setTranslation(wx, baseY + 2.3, wz)
          .setCollisionGroups(Groups.world),
      );
    }
  }
  scene.add(group);
  return group;
}

export { SIGNS };
