import * as THREE from 'three';
import { WORLD } from '../../config/WorldConfig.js';

/**
 * V1 water surface: a transparent sea plane at exactly sea level (y = 0),
 * with a slowly drifting procedural ripple texture.
 *
 * This is deliberately only the visual surface. Water physics (buoyancy,
 * drag, swimming, boat interaction) is a V2 system with its own module and a
 * sensor volume on the WATER collision layer — see CollisionManager. Nothing
 * here pretends to be that system; the surface stays at the configured level
 * so the future physics volume can align with it exactly.
 */
export class Water {
  constructor() {
    const texture = this.#createRippleTexture();
    const geometry = new THREE.CircleGeometry(WORLD.water.radius, 96);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      color: 0x2a7fae,
      transparent: true,
      opacity: 0.88,
      roughness: 0.18,
      metalness: 0.05,
      map: texture,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'Water';
    this.mesh.position.y = WORLD.water.level;
    this.texture = texture;
  }

  #createRippleTexture() {
    if (typeof document === 'undefined') return null; // headless tests
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    // Soft random blotches read as gentle surface variation when tiled.
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 4 + Math.random() * 18;
      const shade = 225 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(220, 220);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  update(elapsedSeconds) {
    if (this.texture) {
      this.texture.offset.set(elapsedSeconds * 0.004, elapsedSeconds * 0.0026);
    }
  }
}
