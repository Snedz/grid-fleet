import test from 'node:test';
import assert from 'node:assert/strict';
import { FLEET, newBoard, place } from '../src/engine.js';
import {
  LIMITS,
  advance,
  applyMessage,
  createMatch,
  fireAt,
  joinAttempt,
  onJoin,
  onLeave,
  placeFleet,
  scoreWrite,
  viewFor,
} from '../src/match.js';
import { OP_FIRE, OP_PLACE_FLEET } from '../src/opcodes.js';

function fleet(x0) {
  return [
    { id: 'carrier', x: x0, y: 0, horizontal: true },
    { id: 'cruiser', x: x0, y: 1, horizontal: true },
    { id: 'frigate', x: x0, y: 2, horizontal: true },
    { id: 'sub', x: x0, y: 3, horizontal: true },
    { id: 'patrol', x: x0, y: 4, horizontal: true },
  ];
}

function seated() {
  const state = createMatch(['a', 'b']);
  assert.equal(onJoin(state, 'a', 'Ada', { userId: 'a' }, 1).ok, true);
  assert.equal(onJoin(state, 'b', 'Bea', { userId: 'b' }, 1).ok, true);
  assert.equal(state.phase, 'place');
  return state;
}

function battle() {
  const state = seated();
  assert.equal(placeFleet(state, 'a', fleet(0), 2).ok, true);
  assert.equal(state.phase, 'place');
  assert.equal(placeFleet(state, 'b', fleet(5), 2).ok, true);
  assert.equal(state.phase, 'battle');
  assert.equal(state.turn, 'a');
  return state;
}

function cellsOf(view) {
  const cells = [];
  for (let i = 0; i < view.yourShips.length; i++) {
    for (let c = 0; c < view.yourShips[i].cells.length; c++) cells.push(view.yourShips[i].cells[c].join());
  }
  return cells;
}

test('matchmaker seats are invite-only and capped at two', () => {
  const state = createMatch(['a', 'b']);
  assert.equal(joinAttempt(state, 'c').rejectMessage, 'not invited');
  assert.equal(joinAttempt(state, 'a').accept, true);
  onJoin(state, 'a', 'Ada', null, 0);
  onJoin(state, 'b', 'Bea', null, 0);
  assert.equal(joinAttempt(state, 'a').accept, true);
  const open = createMatch(null);
  onJoin(open, 'a', 'Ada', null, 0);
  onJoin(open, 'b', 'Bea', null, 0);
  assert.equal(joinAttempt(open, 'c').rejectMessage, 'match full');
});

test('placement is server-checked and hidden from the opponent', () => {
  const state = seated();
  assert.equal(placeFleet(state, 'a', fleet(0).slice(0, 4), 2).error, 'fleet must contain 5 ships');
  const dup = fleet(0);
  dup[4] = { id: 'carrier', x: 0, y: 6, horizontal: true };
  assert.equal(placeFleet(state, 'a', dup, 2).error, 'duplicate ship');
  const overlap = fleet(0);
  overlap[4] = { id: 'patrol', x: 0, y: 0, horizontal: true };
  assert.equal(placeFleet(state, 'a', overlap, 2).error, 'illegal placement');
  assert.equal(placeFleet(state, 'a', [{ id: 'nope', x: 0, y: 0, horizontal: true }], 2).error, 'fleet must contain 5 ships');
  const bad = fleet(0);
  bad[0] = { id: 'carrier', x: 0.5, y: 0, horizontal: true };
  assert.equal(placeFleet(state, 'a', bad, 2).error, 'bad coordinates');
  assert.equal(placeFleet(state, 'a', fleet(8), 2).error, 'illegal placement');
  assert.equal(placeFleet(state, 'a', fleet(0), 2).ok, true);
  assert.equal(placeFleet(state, 'a', fleet(0), 2).error, 'fleet already placed');
  const hidden = viewFor(state, 'b', 2);
  assert.equal(hidden.youReady, false);
  assert.equal(hidden.opponentReady, true);
  assert.deepEqual(hidden.yourShips, []);
  assert.equal(JSON.stringify(hidden).includes('"cells"'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(hidden, 'enemyShips'), false);
});

test('only the player to move can fire, and a win records one score', () => {
  const state = battle();
  const opening = viewFor(state, 'b', 2);
  assert.ok(cellsOf(opening).length === 17);
  assert.ok(cellsOf(opening).every((cell) => Number(cell.split(',')[0]) >= 5));
  assert.equal(cellsOf(opening).some((cell) => cell.startsWith('0,')), false);
  assert.equal(fireAt(state, 'b', 0, 0, 3).error, 'not your turn');
  assert.equal(fireAt(state, 'a', 1.5, 0, 3).error, 'bad coordinates');
  assert.equal(fireAt(state, 'a', -1, 0, 3).error, 'invalid');
  assert.equal(state.turn, 'a');
  assert.equal(applyMessage(state, 'a', OP_FIRE, { x: 9, y: 9 }, 3).ok, true);
  assert.equal(state.turn, 'b');
  assert.equal(applyMessage(state, 'a', OP_FIRE, { x: 8, y: 8 }, 4).error, 'not your turn');
  assert.equal(applyMessage(state, 'b', OP_FIRE, { x: 0, y: 0 }, 4).ok, true);
  assert.equal(state.turn, 'a');
  assert.equal(applyMessage(state, 'a', OP_FIRE, { x: 9, y: 9 }, 5).error, 'repeat');
  assert.equal(state.turn, 'a');
  let guard = 0;
  while (state.phase !== 'over' && guard < 200) {
    const shooter = state.turn;
    const foe = state.order.filter((id) => id !== shooter)[0];
    const board = state.players[foe].board;
    let target = null;
    for (let s = 0; s < board.ships.length && !target; s++) {
      for (let c = 0; c < board.ships[s].cells.length; c++) {
        const cell = board.ships[s].cells[c];
        if (!board.shots.has(cell[0] + ',' + cell[1])) { target = cell; break; }
      }
    }
    const shot = fireAt(state, shooter, target[0], target[1], 5 + guard);
    assert.equal(shot.ok, true);
    guard++;
  }
  assert.equal(state.phase, 'over');
  assert.equal(state.reason, 'fleet destroyed');
  assert.ok(state.winner === 'a' || state.winner === 'b');
  const view = viewFor(state, state.winner === 'a' ? 'b' : 'a', 50);
  assert.equal(view.winner, state.winner);
  const sunk = view.yourIncoming.filter((shot) => shot.ship);
  assert.ok(sunk.length >= 1);
  assert.ok(FLEET.some((ship) => ship.name === sunk[0].ship));
  const score = scoreWrite(state);
  assert.equal(score.userId, state.winner);
  assert.equal(score.score, 1);
  assert.equal(scoreWrite(state), null);
  assert.equal(applyMessage(state, 'a', 99, {}, 9).error, 'unknown op');
});

test('placement timer, turn timer, and disconnect grace forfeit', () => {
  const placing = seated();
  assert.equal(placeFleet(placing, 'a', fleet(0), 2).ok, true);
  advance(placing, 1 + LIMITS.PLACE_SECONDS);
  assert.equal(placing.winner, 'a');
  assert.equal(placing.reason, 'opponent timed out while placing');

  const neither = seated();
  advance(neither, 1 + LIMITS.PLACE_SECONDS);
  assert.equal(neither.winner, null);
  assert.equal(neither.reason, 'placement timed out');

  const timed = battle();
  advance(timed, timed.turnStartTick + LIMITS.TURN_SECONDS);
  assert.equal(timed.winner, 'b');
  assert.equal(timed.reason, 'turn timer');
  assert.equal(advance(timed, timed.overTick + LIMITS.OVER_HOLD_SECONDS - 1).end, false);
  assert.equal(advance(timed, timed.overTick + LIMITS.OVER_HOLD_SECONDS).end, true);

  const dropped = battle();
  onLeave(dropped, 'a', 5);
  advance(dropped, 5 + LIMITS.DISCONNECT_GRACE_SECONDS - 1);
  assert.equal(dropped.phase, 'battle');
  advance(dropped, 5 + LIMITS.DISCONNECT_GRACE_SECONDS);
  assert.equal(dropped.winner, 'b');
  assert.equal(dropped.reason, 'opponent disconnected');

  const back = battle();
  onLeave(back, 'a', 5);
  onJoin(back, 'a', 'Ada', { userId: 'a' }, 10);
  advance(back, 5 + LIMITS.DISCONNECT_GRACE_SECONDS);
  assert.equal(back.phase, 'battle');
  assert.equal(back.winner, null);
});

test('a lobby that never fills ends, and a placed fleet message is the same op the client sends', () => {
  const state = createMatch(null);
  onJoin(state, 'a', 'Ada', null, 0);
  assert.equal(advance(state, LIMITS.LOBBY_SECONDS - 1).end, false);
  assert.equal(advance(state, LIMITS.LOBBY_SECONDS).end, true);
  const live = seated();
  assert.equal(applyMessage(live, 'a', OP_PLACE_FLEET, { ships: fleet(0) }, 2).ok, true);
  assert.equal(applyMessage(live, 'a', OP_FIRE, { x: 0, y: 0 }, 2).error, 'not in battle');
});
