import { Settings } from '../core/Settings.js';
/**
 * Elegant main menu in the style of premium anime RPG title screens:
 * serif gold lettering, thin rules, diamond ornaments, drifting light
 * particles over a live cinematic view of the city. No emoji anywhere.
 */
export class MainMenu {
  constructor(engine) {
    this.engine = engine;
    this.root = document.createElement('div');
    this.root.id = 'main-menu';
    this.root.innerHTML = `
      <div class="menu-vignette"></div>
      <div class="menu-particles" aria-hidden="true">${'<i></i>'.repeat(26)}</div>
      <div class="menu-content">
        <div class="menu-rule"><span class="menu-diamond"></span></div>
        <h1 class="menu-title">ANANTA</h1>
        <p class="menu-subtitle">A PHYSICS-FIRST OPEN WORLD</p>
        <div class="menu-rule"><span class="menu-diamond"></span></div>
        <nav class="menu-buttons">
          <button class="menu-button menu-play" data-play>
            <span class="menu-button-diamond"></span>PLAY
          </button>
          <button class="menu-button" data-settings>
            <span class="menu-button-diamond"></span>SETTINGS
          </button>
        </nav>
        <p class="menu-places">Shanghai &nbsp;·&nbsp; Tokyo &nbsp;·&nbsp; Tower Bridge &nbsp;·&nbsp; Green Island</p>
      </div>
      <div class="menu-settings" data-settings-panel hidden>
        <h2>SETTINGS</h2>
        <div class="menu-rule small"><span class="menu-diamond"></span></div>
        <label>Movement speed <strong data-speed-label>1.0×</strong>
          <input type="range" min="1" max="3" step="0.1" value="1" data-speed>
        </label>
        <label class="menu-toggle">Invert camera X
          <input type="checkbox" data-invert-x>
        </label>
        <label class="menu-toggle">Invert camera Y
          <input type="checkbox" data-invert-y>
        </label>
        <label class="menu-toggle">Sound
          <input type="checkbox" data-sound checked>
        </label>
        <div class="menu-help">
          Move — left joystick &nbsp;·&nbsp; Look — swipe right side<br>
          Vehicle — arrow buttons &nbsp;·&nbsp; Enter / Exit — action button
        </div>
        <button class="menu-button menu-back" data-back>
          <span class="menu-button-diamond"></span>BACK
        </button>
      </div>
      <div class="menu-version">ANANTA · Version 1</div>
    `;
    document.body.appendChild(this.root);
    // Randomise particle positions/timing.
    this.root.querySelectorAll('.menu-particles i').forEach((dot) => {
      dot.style.left = `${Math.random() * 100}%`;
      dot.style.animationDuration = `${7 + Math.random() * 9}s`;
      dot.style.animationDelay = `${-Math.random() * 12}s`;
      const size = 2 + Math.random() * 3;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
    });

    const panel = this.root.querySelector('[data-settings-panel]');
    const content = this.root.querySelector('.menu-content');
    this.root.querySelector('[data-settings]').addEventListener('click', () => {
      panel.hidden = false;
      content.style.visibility = 'hidden';
    });
    this.root.querySelector('[data-back]').addEventListener('click', () => {
      panel.hidden = true;
      content.style.visibility = '';
    });
    this.root.querySelector('[data-play]').addEventListener('click', () => this.#play());

    const slider = this.root.querySelector('[data-speed]');
    const label = this.root.querySelector('[data-speed-label]');
    const invertX = this.root.querySelector('[data-invert-x]');
    const invertY = this.root.querySelector('[data-invert-y]');
    const sound = this.root.querySelector('[data-sound]');
    const syncFromSettings = () => {
      slider.value = Settings.speed;
      label.textContent = `${Settings.speed.toFixed(1)}×`;
      invertX.checked = Settings.invertX;
      invertY.checked = Settings.invertY;
      sound.checked = Settings.sound;
      engine.hud.speedMultiplier = Settings.speed;
      engine.playerCamera.invertX = Settings.invertX;
      engine.playerCamera.invertY = Settings.invertY;
      engine.sound.muted = !Settings.sound;
    };
    syncFromSettings();
    Settings.onChange(syncFromSettings);
    slider.addEventListener('input', () => {
      Settings.set({ speed: Math.round(Number(slider.value) * 10) / 10 });
    });
    invertX.addEventListener('change', () => Settings.set({ invertX: invertX.checked }));
    invertY.addEventListener('change', () => Settings.set({ invertY: invertY.checked }));
    sound.addEventListener('change', () => Settings.set({ sound: sound.checked }));
  }

  #play() {
    this.root.classList.add('menu-leaving');
    this.engine.startGame();
    setTimeout(() => this.root.remove(), 900);
  }
}
