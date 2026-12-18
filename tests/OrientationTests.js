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

test('swipe right turns view right, swipe left turns left', () => {
  assert.ok(lookYawDelta(100) > 0, 'swipe right increases yaw (turns right)');
  assert.ok(lookYawDelta(-100) < 0, 'swipe left decreases yaw (turns left)');
});

test('swipe up moves camera up, swipe down moves camera down', () => {
  // Pitch is camera height angle: higher pitch = camera higher.
  assert.ok(lookPitchDelta(-100) > 0, 'swipe up increases pitch (camera up)');
  assert.ok(lookPitchDelta(100) < 0, 'swipe down decreases pitch (camera down)');
});
