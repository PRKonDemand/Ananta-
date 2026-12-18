/**
 * Minimal V1 HUD: title, controls help, live stats and buttons for the
 * collision test rig / physics debug view. Styled in index.html.
 */
export class Hud {
  constructor({ onDropTestBody, onResetCamera, onToggleDebug }) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="hud-title">ANANTA <span>V1 · Shanghai + Tokyo Landmarks</span></div>
      <div class="hud-help">
        Drag to orbit · Right-drag to pan · Scroll / pinch to zoom<br>
        WASD move focus · Q/E down/up · <b>B</b> drop test body · <b>F</b> physics debug · <b>R</b> reset camera
      </div>
      <div class="hud-buttons">
        <button type="button" data-action="drop">Drop test body (B)</button>
        <button type="button" data-action="debug">Physics debug (F)</button>
        <button type="button" data-action="reset">Reset camera (R)</button>
      </div>
      <div class="hud-stats" data-stats>Loading…</div>
    `;
    document.body.appendChild(this.root);
    this.statsEl = this.root.querySelector('[data-stats]');
    this.root.querySelector('[data-action="drop"]').addEventListener('click', onDropTestBody);
    this.root.querySelector('[data-action="debug"]').addEventListener('click', onToggleDebug);
    this.root.querySelector('[data-action="reset"]').addEventListener('click', onResetCamera);
  }

  setStats({ fps, bodies, colliders, groundHeight }) {
    const ground = groundHeight === null ? '—' : `${groundHeight.toFixed(2)} m`;
    this.statsEl.textContent =
      `${fps} FPS · ${bodies} bodies · ${colliders} colliders · ground under focus: ${ground}`;
  }

  showError(message) {
    this.statsEl.textContent = message;
    this.statsEl.classList.add('hud-error');
  }
}
