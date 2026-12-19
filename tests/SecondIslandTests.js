import test from 'node:test';
import assert from 'node:assert/strict';
import { SECOND_ISLAND, secondIslandHeightAt } from '../src/world/second-island/SecondIsland.js';
import { BRIDGE, bridgeDeckYAt } from '../src/world/second-island/TowerBridge.js';

test('second island is green land above water with a coastline', () => {
  assert.ok(secondIslandHeightAt(SECOND_ISLAND.centerX, 0) > 3);
  assert.ok(secondIslandHeightAt(SECOND_ISLAND.centerX + 500, 0) < 0); // sea beyond coast
  assert.ok(secondIslandHeightAt(1000, 0) > 4); // bridge landing on land
});

test('bridge deck profile connects road height to island landing', () => {
  assert.equal(bridgeDeckYAt(BRIDGE.startX), 3.06);
  assert.equal(bridgeDeckYAt(720), BRIDGE.deckY);
  assert.ok(Math.abs(bridgeDeckYAt(BRIDGE.endX) - 6.2) < 0.01);
  // No step anywhere along the profile (smooth for vehicles).
  let prev = bridgeDeckYAt(BRIDGE.startX);
  for (let x = BRIDGE.startX + 2; x <= BRIDGE.endX; x += 2) {
    const y = bridgeDeckYAt(x);
    assert.ok(Math.abs(y - prev) < 0.2, `step at x=${x}`);
    prev = y;
  }
  // Ramps are drivable grades (< 8%).
  const upGrade = (BRIDGE.deckY - 3.06) / (BRIDGE.flatStartX - BRIDGE.startX);
  const downGrade = (BRIDGE.deckY - 6.2) / (BRIDGE.endX - BRIDGE.flatEndX);
  assert.ok(upGrade < 0.08 && downGrade < 0.08);
});
