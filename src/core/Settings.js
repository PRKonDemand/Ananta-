/**
 * Shared, persisted game settings: movement speed, sound, camera invert.
 * Menu and in-game HUD both read/write through here so they can never
 * desync, and values survive reloads. localStorage access is guarded —
 * private-mode browsers that throw must not break the game.
 */
const KEYS = {
  speed: 'ananta-speed',
  sound: 'ananta-sound',
  invertX: 'ananta-invert-x-v2',
  invertY: 'ananta-invert-y-v2',
};

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}

const listeners = new Set();

export const Settings = {
  speed: Math.min(3, Math.max(1, Number(read(KEYS.speed)) || 1)),
  sound: read(KEYS.sound) !== '0',
  invertX: read(KEYS.invertX) === '1',
  invertY: read(KEYS.invertY) === '1',

  set(patch) {
    Object.assign(this, patch);
    if ('speed' in patch) write(KEYS.speed, String(this.speed));
    if ('sound' in patch) write(KEYS.sound, this.sound ? '1' : '0');
    if ('invertX' in patch) write(KEYS.invertX, this.invertX ? '1' : '0');
    if ('invertY' in patch) write(KEYS.invertY, this.invertY ? '1' : '0');
    for (const listener of listeners) listener(this);
  },

  /** Subscribe to changes; returns an unsubscribe function. */
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
