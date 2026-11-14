// Browser-side decisions that do not touch Nakama or the DOM.
import { SIZE } from './engine.js';

const DEVICE_KEY = 'grid-fleet-device';

export function deviceId(storage, random) {
  let id = storage.getItem(DEVICE_KEY);
  if (!id) {
    id = random();
    storage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function fleetPayload(board) {
  const ships = [];
  for (let i = 0; i < board.ships.length; i++) {
    const ship = board.ships[i];
    const x = ship.cells[0][0];
    const y = ship.cells[0][1];
    const horizontal = ship.cells.length < 2 || ship.cells[1][1] === y;
    ships.push({ id: ship.id, x: x, y: y, horizontal: horizontal });
  }
  return { ships: ships };
}

export function decodeMatchData(data) {
  if (typeof data === 'string') return JSON.parse(data);
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function fallbackReason(error) {
  const message = error && error.message ? error.message : 'server unavailable';
  return 'Online play is unavailable (' + message + '). Playing versus the AI.';
}

export function statusFromView(view) {
  if (!view) return 'Connecting to the match.';
  if (view.phase === 'lobby') return 'Waiting for an opponent.';
  if (view.phase === 'place') {
    const left = view.secondsLeft == null ? '' : ' ' + view.secondsLeft + 's left.';
    if (view.youReady) return 'Fleet sent. Waiting for the opponent.' + left;
    return 'Place your fleet. The server hides both oceans.' + left;
  }
  if (view.phase === 'over') {
    if (view.winner && view.winner === view.you) return 'Victory. ' + (view.reason || 'Match over.');
    if (view.winner) return 'Defeat. ' + (view.reason || 'Match over.');
    return 'Match ended. ' + (view.reason || '');
  }
  const left = view.secondsLeft == null ? '' : ' ' + view.secondsLeft + 's.';
  if (!view.opponentConnected) return 'Opponent disconnected. They forfeit if they stay away.' + left;
  if (view.yourTurn) return 'Your turn. Fire on enemy waters.' + left;
  return (view.opponentName || 'Opponent') + ' is aiming.' + left;
}

export function paintFromView(view) {
  const shipCells = Object.create(null);
  const ships = view && view.yourShips ? view.yourShips : [];
  for (let s = 0; s < ships.length; s++) {
    const cells = ships[s].cells || [];
    for (let c = 0; c < cells.length; c++) shipCells[cells[c][0] + ',' + cells[c][1]] = true;
  }
  const incoming = Object.create(null);
  const shotsIn = view && view.yourIncoming ? view.yourIncoming : [];
  for (let i = 0; i < shotsIn.length; i++) incoming[shotsIn[i].x + ',' + shotsIn[i].y] = shotsIn[i].result;
  const outgoing = Object.create(null);
  const shotsOut = view && view.enemyShots ? view.enemyShots : [];
  for (let i = 0; i < shotsOut.length; i++) outgoing[shotsOut[i].x + ',' + shotsOut[i].y] = shotsOut[i].result;
  const mine = [];
  const enemy = [];
  const aiming = !!(view && view.phase === 'battle' && view.yourTurn);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const key = x + ',' + y;
      mine.push({ x: x, y: y, ship: !!shipCells[key], shot: incoming[key] || null });
      enemy.push({ x: x, y: y, shot: outgoing[key] || null, aim: aiming && !outgoing[key] });
    }
  }
  return { mine: mine, enemy: enemy };
}

export function leaderboardLines(records) {
  const lines = [];
  const rows = records || [];
  for (let i = 0; i < rows.length; i++) {
    lines.push({
      rank: rows[i].rank,
      username: rows[i].username || 'guest',
      score: Number(rows[i].score || 0),
    });
  }
  return lines;
}
