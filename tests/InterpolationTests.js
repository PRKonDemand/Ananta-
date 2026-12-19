import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolateTransform, lerp, lerpAngle } from '../src/core/Interpolation.js';

test('interpolation blends physics states by alpha', () => {
  assert.equal(lerp(0, 10, 0.25), 2.5);
  const mid = interpolateTransform(
    { x: 0, y: 0, z: 0, yaw: 0 }, { x: 2, y: 1, z: -4, yaw: 0.6 }, 0.5);
  assert.deepEqual(mid, { x: 1, y: 0.5, z: -2, yaw: 0.3 });
});

test('angle interpolation takes the shortest wrap-around path', () => {
  const a = Math.PI - 0.1;
  const b = -Math.PI + 0.1;
  const mid = lerpAngle(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-9, `mid ${mid}`);
});
