import * as THREE from 'three';

/** Full day/night cycle: sky, sun, building window glow, headlights. */
export class DayNight {
  constructor(scene, lighting) {
    this.scene = scene;
    this.lighting = lighting;
    this.time = 0.32; // start mid-morning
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
    this.dayHorizon = new THREE.Color(0xe3edf2);
    this.nightTop = new THREE.Color(0x050a1e);
    this.nightMid = new THREE.Color(0x101c3a);
    this.nightHorizon = new THREE.Color(0x2a3350);
    this.duskHorizon = new THREE.Color(0xf2a65a);
    this.tmp = new THREE.Color();
  }

  update(delta) {
    this.time = (this.time + delta / 240) % 1; // 4-minute full cycle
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
    }
    if (this.skySun) {
      this.skySun.position.set(Math.cos(sunAngle) * 1600, elevation * 1400 + 60, -900);
      this.skySun.material.color.setHex(elevation < 0.12 ? 0xf5f0dc : 0xfff1cf);
    }
    // Windows and landmark glass glow warm at night.
    for (const glow of this.glowMaterials) {
      glow.material.emissiveIntensity = glow.baseIntensity + this.nightFactor * 0.5;
      glow.material.emissive.copy(glow.baseColor)
        .lerp(this.tmp.setHex(0xffb45e), this.nightFactor * 0.28);
    }
    return this.nightFactor;
  }
}
