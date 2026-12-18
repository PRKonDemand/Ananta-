import { Engine } from './core/Engine.js';

/** ANANTA entry point. All game systems live in their own modules. */
const canvas = document.getElementById('game-canvas');
const loading = document.getElementById('loading');

try {
  const engine = await new Engine(canvas).init();
  loading?.remove();
  // Exposed for debugging in the browser console (not a gameplay API).
  window.ANANTA = engine;
} catch (error) {
  console.error('ANANTA failed to start:', error);
  if (loading) {
    loading.textContent = `ANANTA failed to start: ${error.message}`;
    loading.classList.add('loading-error');
  }
}
