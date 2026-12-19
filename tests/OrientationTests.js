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
  assert.ok(lookYawDelta(100) < 0, 'swipe right decreases yaw (camera right)');
  assert.ok(lookYawDelta(-100) > 0, 'swipe left increases yaw (camera left)');
});

test('swipe up looks up, swipe down looks down', () => {
  // View direction y = -sin(pitch): swipe up must decrease pitch.
  assert.ok(lookPitchDelta(-100) < 0, 'swipe up decreases pitch (view rises)');
  assert.ok(lookPitchDelta(100) > 0, 'swipe down increases pitch (view lowers)');
});

test('camera damping is frame-rate independent and bounded', async () => {
  const { dampFactor } = await import('../src/controls/PlayerCamera.js');
  assert.ok(dampFactor(10, 1 / 60) > 0 && dampFactor(10, 1 / 60) < 1);
  // Two half-steps close the same gap as one full step.
  const one = 1 - dampFactor(10, 1 / 30);
  const two = (1 - dampFactor(10, 1 / 60)) ** 2;
  assert.ok(Math.abs(one - two) < 1e-9);
});
