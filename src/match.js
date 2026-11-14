// Authoritative Grid Fleet match. The Nakama adapter calls this; clients never
// apply a hit themselves. Ship cells leave a player's view only.
import { FLEET, newBoard, place, fire, allSunk } from './engine.js';
import {
  OP_PLACE_FLEET,
  OP_FIRE,
  OP_STATE,
  OP_REJECT,
  OP_GAME_OVER,
  LEADERBOARD_ID,
  MATCH_NAME,
} from './opcodes.js';

export {
  OP_PLACE_FLEET,
  OP_FIRE,
  OP_STATE,
  OP_REJECT,
  OP_GAME_OVER,
  LEADERBOARD_ID,
  MATCH_NAME,
};

export const TICK_RATE = 1;
export const LIMITS = {
  SEATS: 2,
  PLACE_SECONDS: 120,
  TURN_SECONDS: 30,
  DISCONNECT_GRACE_SECONDS: 20,
  LOBBY_SECONDS: 60,
  EMPTY_END_SECONDS: 30,
  OVER_HOLD_SECONDS: 15,
};

function isArray(value) {
  return Object.prototype.toString.call(value) === '[object Array]';
}

function isInt(value) {
  return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
}

function fleetById(id) {
  for (let i = 0; i < FLEET.length; i++) if (FLEET[i].id === id) return FLEET[i];
  return null;
}

function opponentId(state, userId) {
  for (let i = 0; i < state.order.length; i++) {
    if (state.order[i] !== userId) return state.order[i];
  }
  return null;
}

function countConnected(state) {
  let n = 0;
  for (let i = 0; i < state.order.length; i++) {
    if (state.players[state.order[i]].connected) n++;
  }
  return n;
}

function finish(state, winner, reason) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.winner = winner;
  state.reason = reason;
  state.turn = null;
  state.pending.push({ type: 'game_over', winner: winner, reason: reason });
}

export function createMatch(invited) {
  return {
    phase: 'lobby',
    players: Object.create(null),
    order: [],
    invited: invited || null,
    turn: null,
    turnStartTick: 0,
    placeStartTick: 0,
    createdTick: 0,
    winner: null,
    reason: null,
    emptySince: null,
    overTick: null,
    scoreWritten: false,
    pending: [],
  };
}

export function joinAttempt(state, userId) {
  if (state.phase === 'over') return { accept: false, rejectMessage: 'match over' };
  if (state.players[userId]) return { accept: true };
  if (state.invited && state.invited.indexOf(userId) < 0) return { accept: false, rejectMessage: 'not invited' };
  if (state.order.length >= LIMITS.SEATS) return { accept: false, rejectMessage: 'match full' };
  return { accept: true };
}

function openPlacement(state, tick) {
  if (state.phase === 'lobby' && state.order.length === LIMITS.SEATS) {
    state.phase = 'place';
    state.placeStartTick = tick;
  }
}

export function onJoin(state, userId, username, presence, tick) {
  if (!state.players[userId]) {
    const decision = joinAttempt(state, userId);
    if (!decision.accept) return { ok: false, error: decision.rejectMessage || 'rejected' };
    state.players[userId] = {
      userId: userId,
      username: username || '',
      presence: null,
      connected: false,
      disconnectedAt: null,
      board: newBoard(),
      ready: false,
    };
    state.order.push(userId);
  }
  const player = state.players[userId];
  player.connected = true;
  player.disconnectedAt = null;
  player.presence = presence || null;
  if (username) player.username = username;
  openPlacement(state, tick);
  return { ok: true };
}

export function onLeave(state, userId, tick) {
  const player = state.players[userId];
  if (!player) return;
  player.connected = false;
  player.presence = null;
  if (player.disconnectedAt == null) player.disconnectedAt = tick;
}

export function placeFleet(state, userId, ships, tick) {
  if (state.phase !== 'place') return { ok: false, error: 'not placing' };
  const player = state.players[userId];
  if (!player) return { ok: false, error: 'not in match' };
  if (player.ready) return { ok: false, error: 'fleet already placed' };
  if (!isArray(ships) || ships.length !== FLEET.length) return { ok: false, error: 'fleet must contain 5 ships' };
  const board = newBoard();
  const seen = Object.create(null);
  for (let i = 0; i < ships.length; i++) {
    const spec = ships[i];
    if (!spec || typeof spec.id !== 'string') return { ok: false, error: 'bad ship' };
    if (seen[spec.id]) return { ok: false, error: 'duplicate ship' };
    const def = fleetById(spec.id);
    if (!def) return { ok: false, error: 'unknown ship' };
    if (!isInt(spec.x) || !isInt(spec.y) || spec.horizontal !== true && spec.horizontal !== false) {
      return { ok: false, error: 'bad coordinates' };
    }
    if (!place(board, def, spec.x, spec.y, spec.horizontal === true)) return { ok: false, error: 'illegal placement' };
    seen[spec.id] = true;
  }
  player.board = board;
  player.ready = true;
  if (state.order.length === LIMITS.SEATS && state.order.every(id => state.players[id].ready)) {
    state.phase = 'battle';
    state.turn = state.order[0];
    state.turnStartTick = tick;
  }
  return { ok: true };
}

export function fireAt(state, userId, x, y, tick) {
  if (state.phase !== 'battle') return { ok: false, error: 'not in battle' };
  if (state.turn !== userId) return { ok: false, error: 'not your turn' };
  const foeId = opponentId(state, userId);
  const foe = foeId ? state.players[foeId] : null;
  if (!foe || !foe.ready) return { ok: false, error: 'opponent not ready' };
  if (!isInt(x) || !isInt(y)) return { ok: false, error: 'bad coordinates' };
  const result = fire(foe.board, x, y);
  if (result.result === 'invalid' || result.result === 'repeat') return { ok: false, error: result.result };
  if (allSunk(foe.board)) {
    finish(state, userId, 'fleet destroyed');
    return { ok: true, result: result };
  }
  state.turn = foeId;
  state.turnStartTick = tick;
  return { ok: true, result: result };
}

export function applyMessage(state, userId, op, payload, tick) {
  if (!state.players[userId]) return { ok: false, error: 'not in match' };
  if (op === OP_PLACE_FLEET) return placeFleet(state, userId, payload && payload.ships, tick);
  if (op === OP_FIRE) {
    if (!payload) return { ok: false, error: 'bad fire' };
    return fireAt(state, userId, payload.x, payload.y, tick);
  }
  return { ok: false, error: 'unknown op' };
}

export function advance(state, tick) {
  if (state.phase !== 'over') {
    for (let i = 0; i < state.order.length; i++) {
      const id = state.order[i];
      const player = state.players[id];
      if (!player.connected && player.disconnectedAt != null && tick - player.disconnectedAt >= LIMITS.DISCONNECT_GRACE_SECONDS) {
        const opp = opponentId(state, id);
        if (opp && state.players[opp].connected) {
          finish(state, opp, 'opponent disconnected');
          break;
        }
      }
    }
    if (state.phase === 'lobby' && tick - state.createdTick >= LIMITS.LOBBY_SECONDS && state.order.length < LIMITS.SEATS) {
      return { end: true };
    }
    if (state.phase === 'place' && tick - state.placeStartTick >= LIMITS.PLACE_SECONDS) {
      const ready = [];
      for (let i = 0; i < state.order.length; i++) {
        if (state.players[state.order[i]].ready) ready.push(state.order[i]);
      }
      if (ready.length === 1) finish(state, ready[0], 'opponent timed out while placing');
      else finish(state, null, 'placement timed out');
    } else if (state.phase === 'battle' && tick - state.turnStartTick >= LIMITS.TURN_SECONDS) {
      finish(state, opponentId(state, state.turn), 'turn timer');
    }
  }

  let end = false;
  if (state.phase === 'over') {
    if (state.overTick == null) state.overTick = tick;
    else if (tick - state.overTick >= LIMITS.OVER_HOLD_SECONDS) end = true;
  } else if (state.order.length > 0 && countConnected(state) === 0) {
    if (state.emptySince == null) state.emptySince = tick;
    else if (tick - state.emptySince >= LIMITS.EMPTY_END_SECONDS) end = true;
  } else {
    state.emptySince = null;
  }
  return { end: end };
}

function shipAt(board, x, y) {
  for (let i = 0; i < board.ships.length; i++) {
    const ship = board.ships[i];
    for (let c = 0; c < ship.cells.length; c++) {
      if (ship.cells[c][0] === x && ship.cells[c][1] === y) return ship;
    }
  }
  return null;
}

function shotsPublic(board) {
  const out = [];
  const keys = board.shots.keys();
  for (let i = 0; i < keys.length; i++) {
    const parts = keys[i].split(',');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const result = board.shots.get(keys[i]);
    const shot = { x: x, y: y, result: result };
    if (result === 'hit') {
      const ship = shipAt(board, x, y);
      if (ship && ship.hits === ship.len) shot.ship = ship.name;
    }
    out.push(shot);
  }
  return out;
}

function shipsPublic(board) {
  const out = [];
  for (let i = 0; i < board.ships.length; i++) {
    const ship = board.ships[i];
    out.push({
      id: ship.id,
      name: ship.name,
      len: ship.len,
      hits: ship.hits,
      cells: ship.cells,
    });
  }
  return out;
}

function secondsLeft(state, tick) {
  if (state.phase === 'place') return Math.max(0, state.placeStartTick + LIMITS.PLACE_SECONDS - tick);
  if (state.phase === 'battle') return Math.max(0, state.turnStartTick + LIMITS.TURN_SECONDS - tick);
  return null;
}

export function viewFor(state, userId, tick) {
  const me = state.players[userId] || null;
  const foeId = opponentId(state, userId);
  const foe = foeId ? state.players[foeId] : null;
  return {
    phase: state.phase,
    you: userId,
    yourTurn: state.turn === userId,
    turn: state.turn,
    winner: state.winner,
    reason: state.reason,
    secondsLeft: secondsLeft(state, tick),
    youReady: !!(me && me.ready),
    opponentReady: !!(foe && foe.ready),
    opponentConnected: !!(foe && foe.connected),
    opponentName: foe && foe.username ? foe.username : '',
    yourShips: me ? shipsPublic(me.board) : [],
    yourIncoming: me ? shotsPublic(me.board) : [],
    enemyShots: foe ? shotsPublic(foe.board) : [],
  };
}

export function takeAnnouncements(state) {
  const notes = state.pending;
  state.pending = [];
  return notes;
}

export function scoreWrite(state) {
  if (state.phase !== 'over' || !state.winner || state.scoreWritten) return null;
  state.scoreWritten = true;
  const player = state.players[state.winner];
  return {
    userId: state.winner,
    username: player && player.username ? player.username : 'guest',
    score: 1,
  };
}
