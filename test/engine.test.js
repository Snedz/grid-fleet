import test from 'node:test'; import assert from 'node:assert/strict';
import { SIZE, FLEET, newBoard, place, canPlace, randomFleet, fire, allSunk, createAI } from '../src/engine.js';
test('placement rejects out of bounds and overlap', () => {
  const b = newBoard();
  assert.equal(canPlace(b, 8, 0, 3, true), false);
  assert.ok(place(b, FLEET[0], 0, 0, true));
  assert.equal(canPlace(b, 2, 0, 2, false), false);
  assert.ok(canPlace(b, 0, 1, 5, true));
});
test('random fleet places every ship with 17 cells, no overlap', () => {
  for (let i = 0; i < 50; i++) {
    const b = randomFleet(); const cells = b.ships.flatMap(s => s.cells.map(c => c.join()));
    assert.equal(b.ships.length, FLEET.length); assert.equal(new Set(cells).size, 17);
  }
});
test('fire: miss, hit, sunk, repeat, invalid, and all sunk', () => {
  const b = newBoard(); place(b, FLEET[4], 0, 0, true);
  assert.equal(fire(b, 5, 5).result, 'miss'); assert.equal(fire(b, 5, 5).result, 'repeat');
  assert.equal(fire(b, 0, 0).result, 'hit'); assert.equal(allSunk(b), false);
  assert.deepEqual(fire(b, 1, 0), { result: 'sunk', ship: 'Skiff' }); assert.equal(allSunk(b), true);
  assert.equal(fire(b, -1, 0).result, 'invalid');
});
test('AI never repeats a shot and finishes a full game within 100 turns', () => {
  const b = randomFleet(), ai = createAI(); let turns = 0;
  while (!allSunk(b)) { const t = ai.pick(b); assert.ok(!b.shots.has(t.join())); ai.learn(t, fire(b, ...t).result); turns++; }
  assert.ok(turns <= SIZE * SIZE);
});
