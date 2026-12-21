import { Settings } from '../core/Settings.js';

/**
 * Mobile-first exploration HUD inspired by the two-thumb movement layout.
 * Left thumb moves/steers; right side is reserved for camera look.
 */
export class Hud {
  constructor() {
    this.input = {
      moveX: 0, moveY: 0, sprint: false, jump: false,
      accelerator: false, brake: false, interactPressed: false,
      steerLeft: false, steerRight: false,
    };
    this.speedMultiplier = Settings.speed;
    this.joystickPointer = null;
    this.root = document.createElement('div');
    this.root.id = 'game-hud';
    this.root.innerHTML = `
      <div class="game-brand">ANANTA <span>OPEN WORLD</span></div>
      <div class="game-stats" data-stats>Loading world…</div>
      <canvas class="minimap" data-minimap width="132" height="132"></canvas>
      <canvas class="speedometer" data-speedometer width="170" height="170" hidden></canvas>
      <div class="move-stick" data-stick aria-label="Movement joystick">
        <div class="stick-ring"></div><div class="stick-knob" data-knob></div>
        <span class="stick-caption">MOVE</span>
      </div>
      <button class="hud-pill run-button" data-run>RUN</button>
      <div class="steer-controls" data-steer-controls>
        <button class="action-button steer-left" data-steer-left>◀</button>
        <button class="action-button steer-right" data-steer-right>▶</button>
      </div>
      <div class="right-controls">
        <button class="action-button" data-jump>JUMP</button>
        <button class="action-button interact-button" data-action>ENTER</button>
        <div class="vehicle-controls" data-vehicle-controls>
          <button class="action-button gas-button" data-gas>▲<br>GAS</button>
          <button class="action-button brake-button" data-brake>▼<br>BRAKE</button>
          <button class="action-button exit-button" data-exit>EXIT</button>
        </div>
      </div>
      <button class="settings-button" data-settings aria-label="Settings">⚙</button>
      <div class="settings-panel" data-panel hidden>
        <div class="settings-heading">GAME SETTINGS <button data-close>×</button></div>
        <label for="speed-range">Movement speed <strong data-speed-label>1.0×</strong></label>
        <input id="speed-range" data-speed type="range" min="1" max="3" step="0.1" value="1">
        <div class="settings-scale"><span>1× Default</span><span>3× Maximum</span></div>
        <p>Applies to walking, running and vehicle speed.</p>
        <label>Sound <input type="checkbox" data-sound></label>
        <label>Invert camera X <input type="checkbox" data-invert-x></label>
        <label>Invert camera Y <input type="checkbox" data-invert-y></label>
        <div class="settings-help">Move: left joystick · Look: swipe right side<br>Run: tap RUN · Jump: JUMP · Vehicle: ENTER / EXIT</div>
      </div>
    `;
    document.body.appendChild(this.root);
    this.stats = this.root.querySelector('[data-stats]');
    this.minimap = this.root.querySelector('[data-minimap]');
    this.speedometer = this.root.querySelector('[data-speedometer]');
    this.knob = this.root.querySelector('[data-knob]');
    this.stick = this.root.querySelector('[data-stick]');
    this.actionButton = this.root.querySelector('[data-action]');
    this.vehicleControls = this.root.querySelector('[data-vehicle-controls]');
    this.jumpButton = this.root.querySelector('[data-jump]');
    this.runButton = this.root.querySelector('[data-run]');
    this.#bindJoystick();
    this.#bindHold(this.jumpButton, 'jump');
    this.#bindHold(this.root.querySelector('[data-gas]'), 'accelerator');
    this.#bindHold(this.root.querySelector('[data-brake]'), 'brake');
    this.#bindHold(this.root.querySelector('[data-steer-left]'), 'steerLeft');
    this.#bindHold(this.root.querySelector('[data-steer-right]'), 'steerRight');
    this.steerControls = this.root.querySelector('[data-steer-controls]');
    this.runButton.addEventListener('click', () => {
      this.input.sprint = !this.input.sprint;
      this.runButton.classList.toggle('active', this.input.sprint);
    });
    this.actionButton.addEventListener('click', () => { this.input.interactPressed = true; });
    this.root.querySelector('[data-exit]').addEventListener('click', () => { this.input.interactPressed = true; });
    const panel = this.root.querySelector('[data-panel]');
    this.root.querySelector('[data-settings]').addEventListener('click', () => { panel.hidden = !panel.hidden; });
    this.root.querySelector('[data-close]').addEventListener('click', () => { panel.hidden = true; });
    const slider = this.root.querySelector('[data-speed]');
    const label = this.root.querySelector('[data-speed-label]');
    const soundBox = this.root.querySelector('[data-sound]');
    const invertXBox = this.root.querySelector('[data-invert-x]');
    const invertYBox = this.root.querySelector('[data-invert-y]');
    const syncFromSettings = () => {
      this.speedMultiplier = Settings.speed;
      slider.value = Settings.speed;
      label.textContent = `${Settings.speed.toFixed(1)}×`;
      soundBox.checked = Settings.sound;
      invertXBox.checked = Settings.invertX;
      invertYBox.checked = Settings.invertY;
    };
    syncFromSettings();
    Settings.onChange(syncFromSettings);
    slider.addEventListener('input', () => {
      Settings.set({ speed: Math.round(Number(slider.value) * 10) / 10 });
    });
    soundBox.addEventListener('change', () => Settings.set({ sound: soundBox.checked }));
    invertXBox.addEventListener('change', () => Settings.set({ invertX: invertXBox.checked }));
    invertYBox.addEventListener('change', () => Settings.set({ invertY: invertYBox.checked }));
    window.addEventListener('keydown', (event) => this.#key(event, true));
    window.addEventListener('keyup', (event) => this.#key(event, false));
    // Stuck-input guard: any interruption (app switch, tab hide, blur,
    // page hide) releases every held control so nothing stays pressed.
    const resetInputs = () => this.resetInputs();
    window.addEventListener('blur', resetInputs);
    window.addEventListener('pagehide', resetInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetInputs();
    });
  }

  /** Release every held input (blur / app switch / interrupted touch). */
  resetInputs() {
    this.input.moveX = 0; this.input.moveY = 0;
    this.input.sprint = false; this.input.jump = false;
    this.input.accelerator = false; this.input.brake = false;
    this.input.steerLeft = false; this.input.steerRight = false;
    this.joystickPointer = null;
    this.runButton?.classList.remove('active');
    this.#resetStick();
  }

  #key(event, down) {
    const key = event.code;
    if (['KeyW', 'ArrowUp'].includes(key)) this.input.moveY = down ? 1 : 0;
    if (['KeyS', 'ArrowDown'].includes(key)) this.input.moveY = down ? -1 : 0;
    if (['KeyA', 'ArrowLeft'].includes(key)) this.input.moveX = down ? -1 : 0;
    if (['KeyD', 'ArrowRight'].includes(key)) this.input.moveX = down ? 1 : 0;
    if (key === 'ShiftLeft' || key === 'ShiftRight') this.input.sprint = down;
    if (key === 'Space') { this.input.jump = down; event.preventDefault(); }
    if (key === 'KeyE' && down && !event.repeat) this.input.interactPressed = true;
    if (key === 'KeyW' && this.vehicleMode) this.input.accelerator = down;
    if (key === 'Space' && this.vehicleMode) this.input.brake = down;
  }

  #bindHold(button, property) {
    const down = (event) => { event.preventDefault(); this.input[property] = true; button.setPointerCapture?.(event.pointerId); };
    const up = () => { this.input[property] = false; };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
  }

  #bindJoystick() {
    const update = (event) => {
      const rect = this.stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      const dx = event.clientX - cx, dy = event.clientY - cy;
      const radius = rect.width * 0.34;
      const length = Math.hypot(dx, dy);
      const scale = length > radius ? radius / length : 1;
      const px = dx * scale, py = dy * scale;
      this.input.moveX = Math.abs(px / radius) < 0.08 ? 0 : px / radius;
      this.input.moveY = Math.abs(py / radius) < 0.08 ? 0 : -py / radius;
      this.knob.style.transform = `translate(${px}px, ${py}px)`;
    };
    this.stick.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.joystickPointer = event.pointerId;
      this.stick.setPointerCapture(event.pointerId);
      update(event);
    });
    this.stick.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.joystickPointer) update(event);
    });
    const release = (event) => {
      if (event.pointerId !== this.joystickPointer) return;
      this.joystickPointer = null;
      this.input.moveX = 0; this.input.moveY = 0;
      this.#resetStick();
    };
    this.stick.addEventListener('pointerup', release);
    this.stick.addEventListener('pointercancel', release);
    this.stick.addEventListener('lostpointercapture', release);
  }

  #resetStick() { this.knob.style.transform = 'translate(0px, 0px)'; }

  getInput() {
    const value = { ...this.input };
    // Arrow steering buttons override joystick X while driving.
    if (value.steerLeft || value.steerRight) {
      value.moveX = (value.steerRight ? 1 : 0) - (value.steerLeft ? 1 : 0);
    }
    this.input.interactPressed = false;
    return value;
  }

  setNearbyVehicle(vehicle) {
    if (this.vehicleMode) return;
    this.actionButton.hidden = !vehicle;
    if (vehicle) this.actionButton.textContent = `ENTER ${vehicle.kind.toUpperCase()}`;
  }

  setActionLabel(label) {
    if (this.vehicleMode) return;
    this.actionButton.hidden = !label;
    if (label) this.actionButton.textContent = label;
  }

  setVehicleMode(vehicle) {
    this.vehicleMode = !!vehicle;
    this.actionButton.hidden = true;
    this.vehicleControls.classList.toggle('visible', this.vehicleMode);
    this.steerControls?.classList.toggle('visible', this.vehicleMode);
    if (!this.vehicleMode) this.hideSpeedometer();
    this.stick.style.display = this.vehicleMode ? 'none' : '';
    this.jumpButton.hidden = this.vehicleMode;
    this.runButton.hidden = this.vehicleMode;
    if (!this.vehicleMode) {
      this.input.accelerator = false; this.input.brake = false;
      this.input.sprint = false; this.runButton.classList.remove('active');
    }
  }


  /** Circular minimap: roads, landmarks, player arrow. */
  drawMinimap(px, pz, yaw) {
    const ctx = this.minimap?.getContext('2d');
    if (!ctx) return;
    const S = 132, C = S / 2, range = 520, scale = C / range;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, C - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(10,26,42,0.82)'; ctx.fillRect(0, 0, S, S);
    const X = (wx) => C + (wx - px) * scale;
    const Y = (wz) => C + (wz - pz) * scale;
    ctx.strokeStyle = 'rgba(220,232,242,0.75)'; ctx.lineWidth = 3;
    for (const v of [-260, 0, 260]) {
      ctx.beginPath(); ctx.moveTo(X(v), Y(-460)); ctx.lineTo(X(v), Y(460)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(-460), Y(v)); ctx.lineTo(X(460), Y(v)); ctx.stroke();
    }
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(X(0), Y(0), 350 * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(430), Y(0)); ctx.lineTo(X(1240), Y(0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(0), Y(430)); ctx.lineTo(X(0), Y(4720)); ctx.stroke();
    const dots = [[-70,-70,'#ffd166'],[70,70,'#ff6b9d'],[390,-165,'#7fd0ff'],[390,165,'#ff8c42'],[1240,0,'#9dff70'],[0,5000,'#ff5d8f']];
    for (const [wx, wz, color] of dots) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(X(wx), Y(wz), 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.translate(C, C); ctx.rotate(-yaw);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(201,168,106,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(C, C, C - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f3e9d2'; ctx.font = 'bold 10px Georgia';
    ctx.textAlign = 'center'; ctx.fillText('N', C, 13);
  }

  /** Racing speedometer: dial, needle, km/h, gear, RPM arc. */
  drawSpeedometer(speedMs, gear, rpm) {
    const canvas = this.speedometer;
    if (!canvas) return;
    canvas.hidden = false;
    const ctx = canvas.getContext('2d');
    const S = 170, C = S / 2;
    const kmh = Math.abs(speedMs) * 3.6;
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(C, C, C - 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5,7,8,0.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
    // RPM arc
    const rpmFrac = Math.min(1, Math.max(0, (rpm - 900) / 6200));
    ctx.beginPath();
    ctx.arc(C, C, C - 14, start, start + sweep * rpmFrac);
    ctx.strokeStyle = rpmFrac > 0.82 ? '#ff2a2a' : '#ffc400';
    ctx.lineWidth = 5; ctx.stroke();
    // Ticks + numbers
    ctx.fillStyle = '#dfe9f2'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let v = 0; v <= 240; v += 20) {
      const a = start + sweep * (v / 240);
      const r1 = C - 24, r2 = C - (v % 40 === 0 ? 34 : 29);
      ctx.strokeStyle = 'rgba(223,233,242,0.8)'; ctx.lineWidth = v % 40 === 0 ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
      ctx.lineTo(C + Math.cos(a) * r2, C + Math.sin(a) * r2);
      ctx.stroke();
      if (v % 40 === 0) ctx.fillText(String(v), C + Math.cos(a) * (C - 46), C + Math.sin(a) * (C - 46));
    }
    // Needle
    const na = start + sweep * Math.min(1, kmh / 240);
    ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(C, C);
    ctx.lineTo(C + Math.cos(na) * (C - 30), C + Math.sin(na) * (C - 30)); ctx.stroke();
    ctx.beginPath(); ctx.arc(C, C, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f3e9d2'; ctx.fill();
    // Digital readouts
    ctx.fillStyle = '#ffffff'; ctx.font = 'italic 900 32px Arial';
    ctx.fillText(String(Math.round(kmh)), C, C + 34);
    ctx.font = '700 10px system-ui'; ctx.fillStyle = '#19b7e8';
    ctx.fillText('KM/H', C, C + 52);
    ctx.font = 'italic 900 19px Arial'; ctx.fillStyle = '#ffc400';
    ctx.fillText(gear === 0 ? 'N' : gear < 0 ? 'R' : String(gear), C, C - 30);
  }

  hideSpeedometer() { if (this.speedometer) this.speedometer.hidden = true; }

  setStats({ fps, bodies, colliders }) {
    this.stats.textContent = `${fps} FPS · ${bodies} bodies · ${colliders} colliders`;
  }
}
