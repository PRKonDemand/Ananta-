import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampSpeedMultiplier, getPlayerSpeed, PLAYER_WALK_SPEED, PLAYER_RUN_SPEED } from '../src/player/MovementConfig.js';

test('speed multiplier defaults to 1 and clamps between 1 and 3', () => {
  assert.equal(clampSpeedMultiplier(undefined), 1);
  assert.equal(clampSpeedMultiplier(0), 1);
  assert.equal(clampSpeedMultiplier(1), 1);
  assert.equal(clampSpeedMultiplier(2.4), 2.4);
  assert.equal(clampSpeedMultiplier(3), 3);
  assert.equal(clampSpeedMultiplier(4), 3);
  assert.equal(clampSpeedMultiplier('not-a-number'), 1);
});

test('walk and run speeds scale by the selected multiplier', () => {
  assert.equal(getPlayerSpeed(false, 1), PLAYER_WALK_SPEED);
  assert.equal(getPlayerSpeed(true, 1), PLAYER_RUN_SPEED);
  assert.equal(getPlayerSpeed(false, 3), PLAYER_WALK_SPEED * 3);
  assert.equal(getPlayerSpeed(true, 3), PLAYER_RUN_SPEED * 3);
});
