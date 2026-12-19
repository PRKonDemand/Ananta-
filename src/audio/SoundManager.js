/**
 * Procedural game audio (WebAudio, no audio assets to download):
 * engine note tied to rpm/gear, wind with speed, tyre scrub in corners,
 * soft ambient breeze, and small UI/enter/jump sounds. Starts only after
 * a user gesture (the Yes start button / first tap), per browser rules.
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.windGain = null;
    this.tyreGain = null;
    this.started = false;
    this._muted = false;
  }

  /** Mute state, wired to the master gain so it applies immediately. */
  get muted() { return this._muted; }

  set muted(value) {
    this._muted = Boolean(value);
    if (this.master && this.ctx) {
      const target = this._muted ? 0 : 0.55;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (this.started) {
      this.ctx?.resume?.();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this._muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned oscillators through a lowpass, pitch = rpm.
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.5;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Wind + tyre noise from one looping noise buffer, different filters.
    const noise = this.#noiseSource();
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter).connect(this.windGain).connect(this.master);

    const tyreNoise = this.#noiseSource();
    const tyreFilter = this.ctx.createBiquadFilter();
    tyreFilter.type = 'highpass';
    tyreFilter.frequency.value = 1800;
    this.tyreGain = this.ctx.createGain();
    this.tyreGain.gain.value = 0;
    tyreNoise.connect(tyreFilter).connect(this.tyreGain).connect(this.master);

    // Brake squeal: narrow high band, gain driven by hard braking.
    const brakeNoise = this.#noiseSource();
    const brakeFilter = this.ctx.createBiquadFilter();
    brakeFilter.type = 'bandpass';
    brakeFilter.frequency.value = 3400;
    brakeFilter.Q.value = 9;
    this.brakeGain = this.ctx.createGain();
    this.brakeGain.gain.value = 0;
    brakeNoise.connect(brakeFilter).connect(this.brakeGain).connect(this.master);

    // Gentle ambient breeze, always very quiet.
    const ambient = this.#noiseSource();
    const ambientFilter = this.ctx.createBiquadFilter();
    ambientFilter.type = 'lowpass';
    ambientFilter.frequency.value = 320;
    const ambientGain = this.ctx.createGain();
    ambientGain.gain.value = 0.012;
    ambient.connect(ambientFilter).connect(ambientGain).connect(this.master);

    this.started = true;
  }

  #noiseSource() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  /**
   * Per-frame update.
   * state: { inVehicle, rpm, speed, throttle, lateralSlip }
   */
  update(state) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const smooth = 0.08;
    if (state.inVehicle) {
      const rpm = Math.max(700, state.rpm || 900);
      // Bike engine sits much higher and raspier than the car.
      const pitchFactor = state.kind === 'bike' ? 1.9 : 1;
      const baseFreq = (28 + rpm * 0.016) * pitchFactor;
      this.engineOsc.frequency.setTargetAtTime(baseFreq, now, smooth);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5 + 2, now, smooth);
      this.engineFilter.frequency.setTargetAtTime(
        500 + rpm * 0.35 + (state.throttle || 0) * 900, now, smooth);
      this.engineGain.gain.setTargetAtTime(
        0.05 + (state.throttle || 0) * 0.075, now, smooth);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.15);
    }
    const speed = Math.abs(state.speed || 0);
    this.windGain.gain.setTargetAtTime(
      Math.min(0.14, speed * speed * 0.00008), now, 0.2);
    const slip = Math.min(1, Math.abs(state.lateralSlip || 0));
    this.tyreGain.gain.setTargetAtTime(
      speed > 6 ? slip * 0.06 : 0, now, 0.06);
    this.brakeGain?.gain.setTargetAtTime(
      state.braking && speed > 7 ? 0.045 : 0, now, 0.05);
  }

  /** Distant people talking: soft filtered voice-like murmurs. */
  chatter() {
    if (!this.ctx || this._muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = 110 + Math.random() * 90;
      osc.frequency.setValueAtTime(base, t + i * 0.16);
      osc.frequency.linearRampToValueAtTime(base * (0.85 + Math.random() * 0.4), t + i * 0.16 + 0.13);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 500 + Math.random() * 500; filter.Q.value = 2.5;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, t + i * 0.16);
      gain.gain.linearRampToValueAtTime(0.018, t + i * 0.16 + 0.04);
      gain.gain.linearRampToValueAtTime(0, t + i * 0.16 + 0.15);
      osc.connect(filter).connect(gain).connect(this.master);
      osc.start(t + i * 0.16); osc.stop(t + i * 0.16 + 0.17);
    }
  }

  /** Soft footstep tap. */
  footstep() {
    if (!this.ctx || this._muted) return;
    const t = this.ctx.currentTime;
    const src = this.#noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(filter).connect(gain).connect(this.master);
    setTimeout(() => { try { src.stop(); } catch {} }, 140);
  }

  /** Short UI blip (enter/exit vehicle, button taps). */
  blip(frequency = 660) {
    if (!this.started) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.14);
    osc.connect(gain).connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  }

  jump() {
    this.blip(440);
  }

  /** Collision thud: low sine drop + noise burst, scaled by impact. */
  crash(intensity = 0.5) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    gain.gain.setValueAtTime(Math.min(0.5, 0.15 + intensity * 0.4), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.35);
  }
}
