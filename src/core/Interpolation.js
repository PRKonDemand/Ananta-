/**
 * Render interpolation between fixed 60 Hz physics states.
 * Physics steps at a fixed rate; rendering happens whenever the display
 * is ready. Interpolating visuals between the previous and current
 * physics transforms (alpha in [0,1)) removes jitter/stutter when the
 * frame rate is not an exact multiple of 60.
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpAngle(a, b, t) {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function interpolateTransform(prev, current, alpha) {
  return {
    x: lerp(prev.x, current.x, alpha),
    y: lerp(prev.y, current.y, alpha),
    z: lerp(prev.z, current.z, alpha),
    yaw: lerpAngle(prev.yaw, current.yaw, alpha),
  };
}
