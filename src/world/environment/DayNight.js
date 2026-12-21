import * as THREE from 'three';

/** Full day/night cycle: sky, sun, building window glow, headlights.
 * Timing: the game starts mid-morning (time 0.32) and sunset (time
 * 0.75) lands 10 minutes after start, so the cycle is
 * 600 / (0.75 - 0.32) ~= 1395 s. Dusk colours begin a little before
 * that; full night follows sunset. */
export const DAY_CYCLE_SECONDS = 1395;
export const START_TIME = 0.32;
export const SUNSET_TIME = 0.75;
export class DayNight {
  constructor(scene, lighting) {
    this.scene = scene;
    this.lighting = lighting;
    this.time = START_TIME; // start mid-morning
    this.nightFactor = 0;
    this.skyDome = scene.getObjectByName('SkyGradient');
    this.skySun = scene.getObjectByName('SkySun');
    this.sun = lighting?.userData?.sun;
    this.hemi = lighting?.children.find((c) => c.isHemisphereLight);
    this.glowMaterials = [];
    scene.traverse((o) => {
      if (o.isMesh && o.material?.emissive) {
        this.glowMaterials.push({
          material: o.material,
          baseIntensity: o.material.emissiveIntensity ?? 1,
          baseColor: o.material.emissive.clone(),
        });
      }
    });
    this.dayTop = new THREE.Color(0x2866a8);
    this.dayMid = new THREE.Color(0x83b9dc);
    this.dayHorizon = new THREE.Color(0x9fcbe8);
    this.nightTop = new THREE.Color(0x050a1e);
    this.nightMid = new THREE.Color(0x101c3a);
    this.nightHorizon = new THREE.Color(0x2a3350);
    this.duskHorizon = new THREE.Color(0xf2a65a);
    this.tmp = new THREE.Color();
    // Stars, visible only at night.
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI * 0.48 + 0.05;
      const r = 4200;
      starPos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false,
    }));
    scene.add(this.stars);
    // Coloured landmark floodlights for the night skyline.
    const flood = (color, x, y, z, dist) => {
      const light = new THREE.PointLight(color, 0, dist, 1.1);
      light.position.set(x, y, z);
      scene.add(light);
      return light;
    };
    this.floods = [
      flood(0xff4fa3, 70, 300, 70, 900),      // Oriental Pearl pink
      flood(0x37c8e8, -70, 480, -70, 1000),   // Shanghai Tower cyan
      flood(0xff8c42, 390, 240, 165, 800),    // Tokyo Tower orange
      flood(0x9b6bff, 390, 460, -165, 900),   // Skytree purple
      flood(0xffd166, 70, 120, -70, 700),     // SWFC gold
      flood(0x4f8cff, 720, 60, 0, 700),       // Tower Bridge blue
    ];
    // Glowing orbs on the Pearl spheres / tower crowns.
    this.orbs = [];
    const orb = (color, x, y, z, r) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0 }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      this.orbs.push(mesh);
    };
    orb(0xff4fa3, 70, 268, 70, 17);   // Pearl upper sphere glow
    orb(0xff77bb, 70, 112, 70, 24);   // Pearl lower sphere glow
    orb(0x37c8e8, -70, 636, -70, 10); // Shanghai Tower crown
    orb(0xff8c42, 390, 333, 165, 8);  // Tokyo Tower top
    orb(0x9b6bff, 390, 634, -165, 9); // Skytree top
  }

  update(delta) {
    this.time = (this.time + delta / DAY_CYCLE_SECONDS) % 1;
    const sunAngle = (this.time - 0.25) * Math.PI * 2;
    const elevation = Math.sin(sunAngle);
    const day = THREE.MathUtils.clamp(elevation * 2.2 + 0.25, 0, 1);
    this.nightFactor = 1 - day;
    const dusk = Math.max(0, 1 - Math.abs(elevation) * 4) * (elevation > -0.25 ? 1 : 0);
    if (this.sun) this.sun.intensity = 0.12 + day * 2.25;
    if (this.hemi) this.hemi.intensity = 0.22 + day * 1.1;
    const u = this.skyDome?.material?.uniforms;
    if (u) {
      u.topColor.value.copy(this.nightTop).lerp(this.dayTop, day);
      u.midColor.value.copy(this.nightMid).lerp(this.dayMid, day);
      u.horizonColor.value.copy(this.nightHorizon).lerp(this.dayHorizon, day)
        .lerp(this.duskHorizon, dusk * 0.65);
      // Fog/background follow the horizon colour: a fixed pale daytime
      // fog colour left a white haze over the dusk/night scene.
      if (this.scene.fog) this.scene.fog.color.copy(u.horizonColor.value);
      if (this.scene.background?.isColor) {
        this.scene.background.copy(u.horizonColor.value);
      }
    }
    if (this.skySun) {
      this.skySun.position.set(Math.cos(sunAngle) * 1600, elevation * 1400 + 60, -900);
      this.skySun.material.color.setHex(elevation < 0.12 ? 0xf5f0dc : 0xfff1cf);
    }
    // Windows and landmark glass glow warm at night.
    for (const glow of this.glowMaterials) {
      glow.material.emissiveIntensity = glow.baseIntensity + this.nightFactor * 0.32;
      glow.material.emissive.copy(glow.baseColor)
        .lerp(this.tmp.setHex(0xffb45e), this.nightFactor * 0.12);
    }
    if (this.stars) this.stars.material.opacity = this.nightFactor * 0.95;
    for (const light of this.floods || []) light.intensity = this.nightFactor * 6500;
    for (const orb of this.orbs || []) orb.material.opacity = this.nightFactor * 0.55;
    return this.nightFactor;
  }
}
