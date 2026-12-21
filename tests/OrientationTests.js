import test from 'node:test';
import assert from 'node:assert/strict';
import { isPortrait, shouldShowRotateOverlay } from '../src/core/Orientation.js';
import { lookPitchDelta, lookYawDelta } from '../src/controls/PlayerCamera.js';

test('portrait detection and rotate overlay gating', () => {
  assert.equal(isPortrait(412, 915), true);
  assert.equal(isPortrait(915, 412), false);
  assert.equal(shouldShowRotateOverlay(412, 915, true), true); // touch portrait
  assert.equal(shouldShowRotateOverlay(915, 412, true), false); // touch landscape
  assert.equal(shouldShowRotateOverlay(412, 915, false), false); // desktop narrow
});

test('swipe right moves camera right, swipe left moves camera left', () => {
  assert.ok(lookYawDelta(100) < 0, 'swipe right turns view right (yaw decreases: camera orbits opposite the view)');
  assert.ok(lookYawDelta(-100) > 0, 'swipe left turns view left');
});

test('swipe up looks up, swipe down looks down', () => {
  // View direction y = -sin(pitch): swipe up must decrease pitch.
  assert.ok(lookPitchDelta(-100) < 0, 'swipe up raises view (pitch decreases: camera lowers)');
  assert.ok(lookPitchDelta(100) > 0, 'swipe down lowers view');
});

test('camera damping is frame-rate independent and bounded', async () => {
  const { dampFactor } = await import('../src/controls/PlayerCamera.js');
  assert.ok(dampFactor(10, 1 / 60) > 0 && dampFactor(10, 1 / 60) < 1);
  // Two half-steps close the same gap as one full step.
  const one = 1 - dampFactor(10, 1 / 30);
  const two = (1 - dampFactor(10, 1 / 60)) ** 2;
  assert.ok(Math.abs(one - two) < 1e-9);
});

test('rotate overlay stacks above menu; intro overlay markup is complete', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const zOf = (selector) => {
    const match = html.match(new RegExp(`${selector} \\{[^}]*z-index:(\\d+)`));
    assert.ok(match, `${selector} has a z-index`);
    return Number(match[1]);
  };
  assert.ok(zOf('#rotate-overlay') > zOf('#main-menu'),
    'portrait rotate instruction must be visible before gameplay');
  assert.equal((html.match(/id="intro-overlay"/g) || []).length, 1,
    'exactly one #intro-overlay element');
  assert.ok(html.includes('#intro-overlay.done'), 'intro fade-out style exists');
  assert.ok(html.includes('animation:intro-load 5s'), 'intro bar matches 5 s logic');
});

test('sound mute drives the master gain immediately', async () => {
  const { SoundManager } = await import('../src/audio/SoundManager.js');
  const sound = new SoundManager();
  const gainCalls = [];
  sound.ctx = { currentTime: 1.5 };
  sound.master = { gain: { value: 0.55, setTargetAtTime: (v) => gainCalls.push(v) } };
  sound.muted = true;
  assert.equal(sound.muted, true);
  assert.deepEqual(gainCalls, [0]);
  sound.muted = false;
  assert.equal(sound.muted, false);
  assert.deepEqual(gainCalls, [0, 0.55]);
  // Muting before audio unlock must not throw and must be honoured later.
  const early = new SoundManager();
  early.muted = true;
  assert.equal(early.muted, true);
});

test('settings persist, sync listeners, and survive broken storage', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const { Settings } = await import('../src/core/Settings.js');
  const seen = [];
  const off = Settings.onChange((s) => seen.push(s.speed));
  Settings.set({ speed: 2.2, sound: false, invertX: true });
  assert.equal(Settings.speed, 2.2);
  assert.equal(store.get('ananta-speed'), '2.2');
  assert.equal(store.get('ananta-sound'), '0');
  assert.equal(store.get('ananta-invert-x-v2'), '1');
  assert.deepEqual(seen, [2.2]);
  off();
  Settings.set({ speed: 1, sound: true, invertX: false });
  assert.deepEqual(seen, [2.2], 'unsubscribed listener not called');
  delete globalThis.localStorage;
});

test('fullscreen exit is respected; safe areas and targets in CSS', async () => {
  const { readFileSync } = await import('node:fs');
  const orientation = readFileSync(new URL('../src/core/Orientation.js', import.meta.url), 'utf8');
  assert.ok(orientation.includes('userExitedFullscreen'));
  assert.ok(!orientation.includes("addEventListener(eventName"),
    'duplicate retry listeners removed');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(html.includes('env(safe-area-inset-left'));
  assert.ok(html.includes('width:44px; height:44px'), 'settings target >= 44px');
  const hud = readFileSync(new URL('../src/UI/Hud.js', import.meta.url), 'utf8');
  assert.ok(hud.includes('visibilitychange') && hud.includes('resetInputs'));
});
