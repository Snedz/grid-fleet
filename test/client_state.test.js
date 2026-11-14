import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET, newBoard, place } from '../src/engine.js';
import { decodeMatchData, deviceId, fallbackReason, fleetPayload, leaderboardLines, paintFromView, statusFromView } from '../src/client_state.js';
import { GAME_PROPERTY, MATCHMAKER_MAX, MATCHMAKER_MIN, MATCHMAKER_QUERY } from '../src/opcodes.js';

function memory() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, value); },
  };
}

test('guest device id is created once and reused', () => {
  const storage = memory();
  let n = 0;
  assert.equal(deviceId(storage, () => 'device-' + (++n)), 'device-1');
  assert.equal(deviceId(storage, () => 'device-' + (++n)), 'device-1');
  assert.equal(n, 1);
});

test('a staged fleet is the place-fleet payload', () => {
  const board = newBoard();
  const specs = [
    ['carrier', 0, 0, true],
    ['cruiser', 0, 1, true],
    ['frigate', 0, 2, true],
    ['sub', 0, 3, false],
    ['patrol', 4, 3, true],
  ];
  for (let i = 0; i < specs.length; i++) {
    const ship = FLEET.filter((entry) => entry.id === specs[i][0])[0];
    assert.equal(place(board, ship, specs[i][1], specs[i][2], specs[i][3]), true);
  }
  const payload = fleetPayload(board);
  assert.equal(payload.ships.length, 5);
  assert.deepEqual(payload.ships[3], { id: 'sub', x: 0, y: 3, horizontal: false });
  assert.equal(payload.ships[0].horizontal, true);
});

test('match data decodes from text or bytes, and the fallback explains a dead server', () => {
  assert.deepEqual(decodeMatchData('{"ok":true}'), { ok: true });
  assert.deepEqual(decodeMatchData(new TextEncoder().encode('{"x":4}')), { x: 4 });
  assert.match(fallbackReason(new Error('timeout')), /Playing versus the AI/);
  assert.match(fallbackReason(null), /server unavailable/);
});

test('online paint shows your ships only and aims empty enemy water on your turn', () => {
  const painted = paintFromView({
    phase: 'battle',
    yourTurn: true,
    yourShips: [{ cells: [[0, 0], [1, 0]] }],
    yourIncoming: [{ x: 1, y: 1, result: 'miss' }],
    enemyShots: [{ x: 2, y: 2, result: 'hit' }],
  });
  assert.equal(painted.mine[0].ship, true);
  assert.equal(painted.mine[1].ship, true);
  assert.equal(painted.mine[11].shot, 'miss');
  assert.equal(painted.enemy[22].shot, 'hit');
  assert.equal(painted.enemy[22].aim, false);
  assert.equal(painted.enemy[0].aim, true);
  assert.equal(painted.enemy[0].ship, undefined);
  assert.match(statusFromView({ phase: 'battle', yourTurn: true, secondsLeft: 12, opponentConnected: true }), /Your turn/);
  assert.match(statusFromView({ phase: 'over', winner: 'me', you: 'me', reason: 'turn timer' }), /Victory/);
  assert.deepEqual(leaderboardLines([{ username: '', score: '3', rank: 1 }]), [{ rank: 1, username: 'guest', score: 3 }]);
});

test('matchmaking asks Nakama for exactly two Grid Fleet players', () => {
  assert.equal(MATCHMAKER_MIN, 2);
  assert.equal(MATCHMAKER_MAX, 2);
  assert.equal(MATCHMAKER_QUERY, '+properties.game:' + GAME_PROPERTY);
});
