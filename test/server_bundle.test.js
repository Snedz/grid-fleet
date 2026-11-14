import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const code = fs.readFileSync(new URL('server/build/index.js', root), 'utf8');
const client = fs.readFileSync(new URL('dist/client.js', root), 'utf8');

test('the Nakama bundle is ES5 and keeps global match handlers', () => {
  assert.equal(code.includes('=>'), false);
  assert.equal(/\b(const|let)\b/.test(code), false);
  assert.equal(code.includes('new Map'), false);
  assert.equal(code.includes('Array.from'), false);
  assert.match(code, /function InitModule\(ctx, logger, nk, initializer\)/);
  assert.match(code, /initializer\.registerMatch\("grid_fleet", \{/);
  assert.match(code, /initializer\.registerMatchmakerMatched\(matchmakerMatched\)/);
  for (const name of ['matchInit', 'matchJoinAttempt', 'matchJoin', 'matchLeave', 'matchLoop', 'matchTerminate', 'matchSignal', 'matchmakerMatched']) {
    assert.match(code, new RegExp('function ' + name + '\\('));
  }
  for (const name of ['matchInit', 'matchJoinAttempt', 'matchJoin', 'matchLeave', 'matchLoop', 'matchTerminate', 'matchSignal']) {
    assert.match(code, new RegExp(name + ': ' + name));
  }
  assert.match(client, /authenticateDevice/);
  assert.match(client, /addMatchmaker/);
  assert.match(client, /grid_fleet_wins/);
  assert.match(client, /Playing versus the AI/);
});

function boot() {
  const context = {
    console,
    TextEncoder,
    TextDecoder,
    Uint8Array,
  };
  vm.createContext(context);
  vm.runInContext(code, context, { filename: 'index.js' });
  const registered = {};
  const nk = {
    writes: [],
    created: null,
    createdMatch: null,
    leaderboardCreate(id, authoritative, sort, operator) {
      this.created = { id, authoritative, sort, operator };
    },
    leaderboardRecordWrite(id, owner, username, score, subscore, metadata) {
      this.writes.push({ id, owner, username, score, subscore, metadata });
    },
    matchCreate(module, params) {
      this.createdMatch = { module, params };
      return 'match-1';
    },
    binaryToString(data) {
      return new TextDecoder().decode(data);
    },
  };
  const logger = { info() {}, error() {} };
  const initializer = {
    registerMatch(name, handlers) {
      registered.name = name;
      registered.handlers = handlers;
    },
    registerMatchmakerMatched(fn) { registered.matched = fn; },
  };
  context.InitModule({}, logger, nk, initializer);
  return { context, registered, nk, logger };
}

function fleet(x0) {
  return [
    { id: 'carrier', x: x0, y: 0, horizontal: true },
    { id: 'cruiser', x: x0, y: 1, horizontal: true },
    { id: 'frigate', x: x0, y: 2, horizontal: true },
    { id: 'sub', x: x0, y: 3, horizontal: true },
    { id: 'patrol', x: x0, y: 4, horizontal: true },
  ];
}

function encode(value) {
  return new TextEncoder().encode(JSON.stringify(value));
}

test('InitModule registers the matchmaker, leaderboard, and an authoritative match', () => {
  const { context, registered, nk, logger } = boot();
  assert.equal(registered.name, 'grid_fleet');
  assert.equal(registered.handlers.matchLoop, context.matchLoop);
  assert.equal(nk.created.id, 'grid_fleet_wins');
  assert.equal(nk.created.authoritative, true);
  assert.equal(nk.created.sort, 'desc');
  assert.equal(nk.created.operator, 'incr');
  const matchId = registered.matched(null, logger, nk, [
    { presence: { userId: 'a', username: 'guest-a' } },
    { presence: { userId: 'b', username: 'guest-b' } },
  ]);
  assert.equal(matchId, 'match-1');
  assert.equal(nk.createdMatch.module, 'grid_fleet');
  assert.equal(nk.createdMatch.params.invited, 'a,b');
  assert.throws(() => registered.matched(null, logger, nk, [{ presence: { userId: 'a' } }]), /exactly 2/);
});

test('the bundled handlers play a match and write the winner once', () => {
  const { registered, nk, logger } = boot();
  const sent = [];
  const dispatcher = {
    broadcastMessage(op, data, presences) {
      sent.push({ op, body: JSON.parse(data), who: presences ? presences.map((presence) => presence.userId) : null });
    },
  };
  const presenceA = { userId: 'a', sessionId: 'sa', username: 'guest-a', node: 'nakama1' };
  const presenceB = { userId: 'b', sessionId: 'sb', username: 'guest-b', node: 'nakama1' };
  const handlers = registered.handlers;
  let pack = handlers.matchInit({}, logger, nk, { invited: 'a,b' });
  let state = pack.state;
  assert.equal(pack.tickRate, 1);
  assert.equal(pack.label, 'grid_fleet');
  const stranger = handlers.matchJoinAttempt({}, logger, nk, dispatcher, 0, state, { userId: 'c', sessionId: 'sc', username: 'c', node: 'nakama1' }, {});
  assert.equal(stranger.accept, false);
  state = handlers.matchJoin({}, logger, nk, dispatcher, 1, state, [presenceA]).state;
  state = handlers.matchJoin({}, logger, nk, dispatcher, 1, state, [presenceB]).state;
  const placed = sent.filter((message) => message.op === 10 && message.who && message.who[0] === 'b').pop();
  assert.equal(placed.body.phase, 'place');
  assert.equal(JSON.stringify(placed.body).includes('"cells"'), false);

  function loop(tick, messages) {
    const next = handlers.matchLoop({}, logger, nk, dispatcher, tick, state, messages);
    assert.ok(next);
    state = next.state;
  }
  loop(2, [
    { sender: presenceA, opCode: 1, data: encode({ ships: fleet(0) }) },
    { sender: presenceB, opCode: 1, data: encode({ ships: fleet(5) }) },
  ]);
  assert.equal(state.phase, 'battle');
  const rejected = sent.length;
  loop(3, [{ sender: presenceB, opCode: 2, data: encode({ x: 0, y: 0 }) }]);
  assert.equal(sent[rejected].op, 11);
  assert.equal(sent[rejected].body.error, 'not your turn');

  let guard = 0;
  while (state.phase !== 'over' && guard < 200) {
    const shooter = state.turn === 'a' ? presenceA : presenceB;
    const foe = state.turn === 'a' ? 'b' : 'a';
    const board = state.players[foe].board;
    let target = null;
    for (let s = 0; s < board.ships.length && !target; s++) {
      for (let c = 0; c < board.ships[s].cells.length; c++) {
        const cell = board.ships[s].cells[c];
        if (!board.shots.has(cell[0] + ',' + cell[1])) target = cell;
      }
    }
    loop(4 + guard, [{ sender: shooter, opCode: 2, data: encode({ x: target[0], y: target[1] }) }]);
    guard++;
  }
  assert.equal(state.phase, 'over');
  assert.equal(nk.writes.length, 1);
  assert.equal(nk.writes[0].id, 'grid_fleet_wins');
  assert.equal(nk.writes[0].owner, state.winner);
  assert.equal(nk.writes[0].score, 1);
  loop(4 + guard, []);
  assert.equal(nk.writes.length, 1);
  const loser = state.winner === 'a' ? 'b' : 'a';
  const shown = sent.filter((message) => message.op === 10 && message.who && message.who[0] === loser).pop();
  for (let i = 0; i < state.players[state.winner].board.ships.length; i++) {
    const cell = state.players[state.winner].board.ships[i].cells[0].join();
    assert.equal(JSON.stringify(shown.body.yourShips).includes(cell), false);
  }
});
