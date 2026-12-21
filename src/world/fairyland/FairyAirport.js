import * as THREE from 'three';
import { RAPIER } from '../../physics/PhysicsWorld.js';
import { Groups } from '../../physics/CollisionManager.js';
import { FAIRYLAND } from './Fairyland.js';

/** Fairyland Airport: runway, terminal, tower — the Fairyland end of the
 *  Green Island ↔ Fairyland flight route. */
export const FAIRY_AIRPORT = Object.freeze({
  runwayX: 335, runwayHalfWidth: 16, runwayHalfLength: 230,
  groundY: FAIRYLAND.plateauHeight,
});

export function createFairyAirport(scene, physics) {
  const group = new THREE.Group();
  const { runwayX, runwayHalfWidth, runwayHalfLength, groundY } = FAIRY_AIRPORT;
  const cz = FAIRYLAND.centerZ;
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0x33373d, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  const marking = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(runwayHalfWidth * 2, 0.14, runwayHalfLength * 2), asphalt);
  runway.position.set(runwayX, groundY + 0.05, cz);
  runway.receiveShadow = true;
  group.add(runway);
  for (let z = -runwayHalfLength + 18; z < runwayHalfLength; z += 36) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 14), marking);
    dash.position.set(runwayX, groundY + 0.14, cz + z);
    group.add(dash);
  }
  // Edge lights.
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), 44);
  const m4 = new THREE.Matrix4();
  let li = 0;
  for (let i = 0; i < 22; i++) {
    const z = cz - runwayHalfLength + i * (runwayHalfLength * 2 / 21);
    m4.makeTranslation(runwayX - runwayHalfWidth - 1.5, groundY + 0.6, z);
    lights.setMatrixAt(li++, m4);
    m4.makeTranslation(runwayX + runwayHalfWidth + 1.5, groundY + 0.6, z);
    lights.setMatrixAt(li++, m4);
  }
  group.add(lights);
  // Apron + terminal + tower.
  const concrete = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.9 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(70, 0.12, 130), concrete);
  apron.position.set(runwayX + 55, groundY + 0.04, cz);
  apron.receiveShadow = true;
  group.add(apron);
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(26, 11, 64),
    new THREE.MeshStandardMaterial({ color: 0xfff2f7, roughness: 0.7 }));
  terminal.position.set(runwayX + 105, groundY + 5.5, cz);
  terminal.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(24, 8, 4),
    new THREE.MeshStandardMaterial({ color: 0xff5d8f, roughness: 0.6 }));
  roof.position.set(runwayX + 105, groundY + 15, cz);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 1.9;
  roof.castShadow = true;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 34, 14),
    new THREE.MeshStandardMaterial({ color: 0xe8edf0, roughness: 0.7 }));
  tower.position.set(runwayX + 78, groundY + 17, cz - 95);
  tower.castShadow = true;
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.2, 5, 14),
    new THREE.MeshStandardMaterial({ color: 0x7fc4de, metalness: 0.3, roughness: 0.15 }));
  cab.position.set(runwayX + 78, groundY + 36.5, cz - 95);
  group.add(terminal, roof, tower, cab);
  for (const [x, z, hx, hz, h] of [
    [runwayX + 105, cz, 13, 32, 5.5],
    [runwayX + 78, cz - 95, 4.4, 4.4, 17],
  ]) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, h, hz)
      .setCollisionGroups(Groups.world).setTranslation(x, groundY + h, z);
    physics.world.createCollider(desc);
  }
  scene.add(group);
}
