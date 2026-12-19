import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';

/**
 * Green Island Airport: a north-south runway with markings and edge
 * lights, taxiway, small terminal, control tower, and four parked
 * display planes (not drivable yet). The runway area is flattened in
 * the island height function so the strip sits level with the terrain.
 */
export const AIRPORT = Object.freeze({
  runwayX: 1240,
  runwayHalfWidth: 15,
  runwayHalfLength: 215,
  groundY: 6.0,
});

const MAT = {
  asphalt: new THREE.MeshStandardMaterial({
    color: 0x2f3338, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2,
  }),
  concrete: new THREE.MeshStandardMaterial({
    color: 0x9aa0a4, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1,
  }),
  marking: new THREE.MeshBasicMaterial({ color: 0xf5f5f0 }),
  yellow: new THREE.MeshBasicMaterial({ color: 0xf7c948 }),
  building: new THREE.MeshStandardMaterial({ color: 0xe8edf0, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x7fc4de, metalness: 0.3, roughness: 0.15 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x2a6db0, metalness: 0.4, roughness: 0.45 }),
  edgeLight: new THREE.MeshBasicMaterial({ color: 0xffe9a0 }),
};

function box(group, material, sx, sy, sz, x, y, z, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createPlane(color) {
  const plane = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xf4f7f9, metalness: 0.35, roughness: 0.3 });
  const accent = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.6 });
  // Fuselage along +Z, nose at -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 30, 18), paint);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 3.4;
  plane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.9, 18, 12), paint);
  nose.scale.set(1, 1, 1.7);
  nose.position.set(0, 3.4, -15.5);
  plane.add(nose);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 7, 14), paint);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 4.1, 18);
  plane.add(tailCone);
  // Cockpit + window stripe + accent cheatline.
  box(plane, dark, 2.6, 1.0, 2.4, 0, 4.3, -14.6);
  box(plane, dark, 3.84, 0.55, 24, 0, 4.05, -1);
  box(plane, accent, 3.86, 0.5, 27, 0, 2.9, 0);
  // Wings + engines.
  const wing = box(plane, paint, 30, 0.35, 4.6, 0, 3.1, 1.5);
  wing.rotation.z = 0.03;
  for (const dx of [-8.5, 8.5]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3.6, 14), accent);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(dx, 1.9, -0.6);
    plane.add(engine);
  }
  // Tail fin + stabilisers.
  const fin = box(plane, accent, 0.35, 6.4, 4.8, 0, 8.2, 19.5);
  fin.rotation.x = -0.22;
  box(plane, paint, 11, 0.3, 3.0, 0, 5.4, 20.5);
  // Landing gear.
  for (const [dx, dz] of [[0, -12], [-2.2, 2.5], [2.2, 2.5]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.8, 8), dark);
    leg.position.set(dx, 0.95, dz);
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(dx, 0.55, dz);
    plane.add(wheel);
  }
  plane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return plane;
}

export function createAirport(scene, physics) {
  const group = new THREE.Group();
  group.name = 'GreenIslandAirport';
  const { runwayX, runwayHalfWidth, runwayHalfLength, groundY } = AIRPORT;

  // Runway strip + threshold markings + centreline dashes + edge lights.
  box(group, MAT.asphalt, runwayHalfWidth * 2, 0.18, runwayHalfLength * 2,
    runwayX, groundY + 0.09, 0);
  for (let z = -runwayHalfLength + 18; z < runwayHalfLength; z += 30) {
    box(group, MAT.marking, 0.7, 0.04, 12, runwayX, groundY + 0.2, z);
  }
  for (const endZ of [-runwayHalfLength + 8, runwayHalfLength - 8]) {
    for (let i = -3; i <= 3; i++) {
      box(group, MAT.marking, 1.8, 0.04, 9, runwayX + i * 3.6, groundY + 0.2, endZ);
    }
  }
  for (let z = -runwayHalfLength; z <= runwayHalfLength; z += 36) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), MAT.edgeLight);
      lamp.position.set(runwayX + side * (runwayHalfWidth + 1.2), groundY + 0.45, z);
      group.add(lamp);
    }
  }
  // Apron + taxiway west of the runway.
  box(group, MAT.concrete, 78, 0.14, 300, runwayX - 58, groundY + 0.07, 0);
  box(group, MAT.asphalt, 26, 0.12, 12, runwayX - 28, groundY + 0.08, -60);
  box(group, MAT.asphalt, 26, 0.12, 12, runwayX - 28, groundY + 0.08, 60);
  box(group, MAT.yellow, 70, 0.04, 0.5, runwayX - 58, groundY + 0.16, 0);

  // Terminal + control tower.
  box(group, MAT.building, 46, 9, 20, runwayX - 78, groundY + 4.5, -95);
  box(group, MAT.glass, 46.4, 4.5, 20.4, runwayX - 78, groundY + 3.2, -95);
  box(group, MAT.roof, 50, 1.0, 24, runwayX - 78, groundY + 9.5, -95);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 26, 14), MAT.building);
  tower.position.set(runwayX - 78, groundY + 13, -55);
  tower.castShadow = true;
  group.add(tower);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.4, 4.4, 14), MAT.glass);
  cab.position.set(runwayX - 78, groundY + 28, -55);
  group.add(cab);
  box(group, MAT.roof, 11, 0.7, 11, runwayX - 78, groundY + 30.5, -55);

  // Four parked display planes on the apron, nose toward terminal.
  const planeColors = [0x1f6fd6, 0xd61f2c, 0xf07d18, 0x1faa59];
  const planeSpots = [
    [runwayX - 52, -118, Math.PI], [runwayX - 52, -38, Math.PI],
    [runwayX - 52, 42, Math.PI], [runwayX - 52, 122, Math.PI],
  ];
  planeSpots.forEach(([x, z, rotY], i) => {
    const plane = createPlane(planeColors[i]);
    plane.position.set(x, groundY + 0.15, z);
    plane.rotation.y = rotY;
    group.add(plane);
    // Fuselage collider so player/vehicles cannot walk through planes.
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(2.1, 2.4, 17)
        .setTranslation(x, groundY + 3.4, z)
        .setCollisionGroups(Groups.world),
    );
  });

  // Terminal / tower colliders.
  physics.world.createCollider(
    RAPIER.ColliderDesc.cuboid(23, 4.5, 10)
      .setTranslation(runwayX - 78, groundY + 4.5, -95)
      .setCollisionGroups(Groups.world),
  );
  physics.world.createCollider(
    RAPIER.ColliderDesc.cylinder(13, 4.2)
      .setTranslation(runwayX - 78, groundY + 13, -55)
      .setCollisionGroups(Groups.world),
  );

  scene.add(group);
  return group;
}
