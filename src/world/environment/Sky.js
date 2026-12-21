import * as THREE from 'three';

/**
 * Gradient sky dome with a low-cost instanced cloud layer.
 * Dome radius must stay inside the camera far plane (6500 m): the old
 * 9800 m dome was clipped entirely once far was trimmed from 11000 m,
 * leaving only the flat pale background — the white-fog look. The dome
 * mesh follows the world focus (see WorldManager.update), so the
 * farthest dome surface is ~6000 m + camera boom (~12 m) from the
 * camera wherever the player is, including Fairyland.
 */
export const SKY_DOME_RADIUS = 6000;
export const SKY_HORIZON_COLOR = 0x9fcbe8;
export function createSky() {
  const geometry = new THREE.SphereGeometry(SKY_DOME_RADIUS, 48, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2866a8) },
      midColor: { value: new THREE.Color(0x83b9dc) },
      horizonColor: { value: new THREE.Color(SKY_HORIZON_COLOR) },
      offset: { value: 55 }, exponent: { value: 0.72 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = clamp(normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y, 0.0, 1.0);
        vec3 lower = mix(horizonColor, midColor, smoothstep(0.0, 0.42, h));
        gl_FragColor = vec4(mix(lower, topColor, pow(h, exponent)), 1.0);
      }
    `,
  });
  const sky = new THREE.Group();
  sky.name = 'Sky';
  const dome = new THREE.Mesh(geometry, material);
  dome.name = 'SkyGradient';
  sky.add(dome);

  const cloudGeometry = new THREE.SphereGeometry(1, 10, 8);
  const cloudMaterial = new THREE.MeshStandardMaterial({
    color: 0xf4f8fb, roughness: 1, metalness: 0, transparent: true, opacity: 0.82, depthWrite: false,
  });
  const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, 42);
  clouds.name = 'ProceduralCloudLayer';
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  for (let i = 0; i < 42; i++) {
    const angle = i * 2.399963229728653;
    const radius = 520 + (i % 6) * 74;
    position.set(Math.cos(angle) * radius, 300 + (i % 5) * 34, Math.sin(angle) * radius);
    quaternion.identity();
    const spread = 34 + (i % 4) * 10;
    scale.set(spread * (1.3 + (i % 3) * 0.25), 8 + (i % 3) * 3, spread);
    matrix.compose(position, quaternion, scale);
    clouds.setMatrixAt(i, matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  clouds.frustumCulled = false;
  sky.add(clouds);

  const sun = new THREE.Mesh(new THREE.SphereGeometry(34, 20, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff1cf }));
  sun.name = 'SkySun';
  sun.position.set(-1250, 980, -1550);
  sky.add(sun);
  return sky;
}
