import * as THREE from 'three';

/**
 * Shared landmark materials. Facades use original procedural canvas textures
 * (window grids, stone courses) — no copyrighted photographs. In Node tests
 * there is no canvas, so textures degrade to flat colours with the same
 * material parameters; geometry and placement logic stay testable headlessly.
 */
function canvasTexture(draw, repeatX = 1, repeatY = 1) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  draw(canvas.getContext('2d'), 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Curtain-wall glass: fine mullion grid with subtle per-pane variation. */
function glassTexture(base, pane, repeatX, repeatY) {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const cols = 8;
    const rows = 8;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const shade = 0.82 + ((i * 7 + j * 13) % 5) * 0.07;
        ctx.fillStyle = pane;
        ctx.globalAlpha = shade;
        ctx.fillRect((i * w) / cols + 1, (j * h) / rows + 1, w / cols - 2, h / rows - 2);
      }
    }
    ctx.globalAlpha = 1;
  }, repeatX, repeatY);
}

/** Historic stone facade: ashlar courses + arched windows with lit panes. */
function stoneTexture(base, trim, repeatX, repeatY, arched = true) {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    for (let y = 0; y <= h; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const cols = 4;
    const rows = 4;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = (i * w) / cols + 14;
        const y = (j * h) / rows + 10;
        const ww = w / cols - 28;
        const hh = h / rows - 18;
        ctx.fillStyle = trim;
        ctx.fillRect(x - 3, y - 3, ww + 6, hh + 6);
        ctx.fillStyle = (i + j) % 4 === 0 ? '#ffd98a' : '#4a6070';
        ctx.beginPath();
        if (arched) {
          ctx.moveTo(x, y + hh);
          ctx.lineTo(x, y + ww / 2);
          ctx.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0);
          ctx.lineTo(x + ww, y + hh);
        } else {
          ctx.rect(x, y, ww, hh);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.moveTo(x + ww / 2, y); ctx.lineTo(x + ww / 2, y + hh);
        ctx.stroke();
      }
    }
  }, repeatX, repeatY);
}

function standard(options) {
  return new THREE.MeshStandardMaterial(options);
}

let cache = null;

/** All shared materials, created once. */
export function landmarkMaterials() {
  if (cache) return cache;
  cache = {
    // Shanghai Tower: pale blue-green double glass skin.
    shanghaiGlass: standard({
      color: 0xc4e2e8, map: glassTexture('#a8c8d2', '#e8f6f9', 10, 42),
      metalness: 0.18, roughness: 0.32,
    }),
    shanghaiInner: standard({
      color: 0x9dbec9, map: glassTexture('#87aeba', '#d2e9ef', 8, 36),
      metalness: 0.15, roughness: 0.4,
    }),
    // SWFC: blue-grey glass with silver framing.
    swfcGlass: standard({
      color: 0xb4cddd, map: glassTexture('#8fb0c4', '#dceef7', 7, 34),
      metalness: 0.2, roughness: 0.3,
    }),
    // Jin Mao: stainless steel + glass pagoda tiers.
    jinMaoGlass: standard({
      color: 0xc9d8dc, map: glassTexture('#a9bfc5', '#eef6f7', 6, 30),
      metalness: 0.25, roughness: 0.35,
    }),
    stainless: standard({ color: 0xc9d2d6, metalness: 0.85, roughness: 0.32 }),
    steelDark: standard({ color: 0x4a545c, metalness: 0.8, roughness: 0.42 }),
    // Oriental Pearl: pink-magenta sphere cladding, pale concrete columns.
    pearl: standard({
      color: 0xd77fa8, map: glassTexture('#b95d8c', '#f2c3da', 12, 6),
      metalness: 0.45, roughness: 0.3, emissive: 0x571b38, emissiveIntensity: 0.35,
    }),
    pearlSmall: standard({
      color: 0xe2a3c2, metalness: 0.4, roughness: 0.32,
      emissive: 0x571b38, emissiveIntensity: 0.3,
    }),
    concrete: standard({ color: 0xd8d4c8, metalness: 0.05, roughness: 0.85 }),
    concreteDark: standard({ color: 0x9a968c, metalness: 0.05, roughness: 0.9 }),
    plaza: standard({ color: 0xb9b4a6, metalness: 0.02, roughness: 0.95 }),
    promenade: standard({ color: 0xa8a294, metalness: 0.02, roughness: 0.95 }),
    // Bund stone palette.
    granite: standard({
      color: 0xcbbfa8, map: stoneTexture('#cdbfa6', '#e6dcc4', 1, 2),
      metalness: 0.05, roughness: 0.8,
    }),
    limestone: standard({
      color: 0xd9cdb2, map: stoneTexture('#ddcfb2', '#f0e6cc', 1, 2),
      metalness: 0.05, roughness: 0.82,
    }),
    sandstone: standard({
      color: 0xc4a888, map: stoneTexture('#c8ab84', '#e2cda6', 1, 2),
      metalness: 0.05, roughness: 0.85,
    }),
    brickRed: standard({
      color: 0xa9705c, map: stoneTexture('#ac7260', '#d9b48f', 1, 2, false),
      metalness: 0.03, roughness: 0.88,
    }),
    decoStone: standard({
      color: 0xcfc4ae, map: stoneTexture('#d2c5aa', '#eee2c4', 1, 3, false),
      metalness: 0.08, roughness: 0.75,
    }),
    trimWhite: standard({ color: 0xf2ecdc, metalness: 0.05, roughness: 0.7 }),
    roofDark: standard({ color: 0x3d444a, metalness: 0.3, roughness: 0.7 }),
    roofGreen: standard({ color: 0x3f7d63, metalness: 0.45, roughness: 0.45 }), // Peace Hotel copper
    copperDome: standard({ color: 0x5d8a74, metalness: 0.55, roughness: 0.4 }),
    gold: standard({ color: 0xc9a227, metalness: 0.9, roughness: 0.3 }),
    clockFace: standard({
      color: 0xf6efdc, emissive: 0xffedb8, emissiveIntensity: 0.55, roughness: 0.5,
    }),
    lampGlow: standard({
      color: 0xffe2a8, emissive: 0xffc46b, emissiveIntensity: 1.6, roughness: 0.4,
    }),
    beacon: standard({
      color: 0xff5544, emissive: 0xff2211, emissiveIntensity: 2.2, roughness: 0.4,
    }),
    skytreeWhite: standard({ color: 0xe8eef2, metalness: 0.35, roughness: 0.42 }),
    latticeOrange: standard({ color: 0xe85d1f, metalness: 0.3, roughness: 0.5 }),
    latticeWhite: standard({ color: 0xf4f1ea, metalness: 0.25, roughness: 0.5 }),
    deckGlass: standard({
      color: 0x7fb2c9, map: glassTexture('#5f93ad', '#cfe9f4', 10, 2),
      metalness: 0.25, roughness: 0.28, emissive: 0xffd9a0, emissiveIntensity: 0.18,
    }),
    entranceGlass: standard({
      color: 0x39525e, metalness: 0.7, roughness: 0.15,
      emissive: 0xffd9a0, emissiveIntensity: 0.25,
    }),
  };
  return cache;
}
