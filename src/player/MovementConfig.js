export const PLAYER_WALK_SPEED = 3.2;
export const PLAYER_RUN_SPEED = 6.2;
export const SPEED_MULTIPLIER_MIN = 1;
export const SPEED_MULTIPLIER_MAX = 3;
export function clampSpeedMultiplier(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return SPEED_MULTIPLIER_MIN;
  return Math.max(SPEED_MULTIPLIER_MIN, Math.min(SPEED_MULTIPLIER_MAX, numeric));
}
export function getPlayerSpeed(running, multiplier = 1) {
  return (running ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED) * clampSpeedMultiplier(multiplier);
}
