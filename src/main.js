import { SIZE, FLEET, newBoard, place, canPlace, randomFleet, fire, allSunk, createAI, cellsFor } from './engine.js';
import { OP_GAME_OVER, OP_REJECT, OP_STATE } from './opcodes.js';
import { decodeMatchData, fallbackReason, fleetPayload, leaderboardLines, paintFromView, statusFromView } from './client_state.js';
import { cancelSearch, connectGuest, leaveMatch, readLeaderboard, searchMatch, sendFire, sendPlace } from './online.js';
import {
  buildHarborBattleBuffs,
  fireWithHarborArmor,
  harborBattleStartNotes,
  pickSonarReveal,
} from './harbor/battle_buffs.js';
import { formatHarborStatus, getActiveHarborUpgrades, onLocalMatchEnd } from './harbor_bridge.js';

const $ = (selector) => document.querySelector(selector);
let mode = 'menu';
let horizontal = true;
let local = null;
let link = null;
let matchId = null;
let ticket = null;
let view = null;
let staging = null;
let stagingIndex = 0;
let fleetSent = false;

function grid(el, onClick, onHover) {
  el.innerHTML = '';
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = document.createElement('button');
      cell.className = 'cell';
      cell.type = 'button';
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.onclick = () => onClick && onClick(x, y);
      cell.onmouseenter = () => onHover && onHover(x, y);
      el.appendChild(cell);
    }
  }
}

const cellAt = (el, x, y) => el.children[y * SIZE + x];
const setStatus = (text) => { $('#status').textContent = text; };
const setTimer = (text) => { $('#timer').textContent = text || ''; };

function paintModel(model) {
  for (let i = 0; i < model.mine.length; i++) {
    const mine = model.mine[i];
    const enemy = model.enemy[i];
    const mineName = 'cell' + (mine.ship ? ' ship' : '') + (mine.shot ? ' ' + mine.shot : '');
    const enemyName = 'cell' + (enemy.shot ? ' ' + enemy.shot : '') + (enemy.aim ? ' aim' : '');
    cellAt($('#mine'), mine.x, mine.y).className = mineName;
    cellAt($('#enemy'), enemy.x, enemy.y).className = enemyName;
  }
}

function paintLocal() {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const key = x + ',' + y;
      const mine = cellAt($('#mine'), x, y);
      const enemy = cellAt($('#enemy'), x, y);
      const ship = local.me.ships.some((entry) => entry.cells.some((cell) => cell[0] === x && cell[1] === y));
      mine.className = 'cell' + (ship ? ' ship' : '') + (local.me.shots.get(key) ? ' ' + local.me.shots.get(key) : '');
      const sonarPing =
        local.sonarPing &&
        local.sonarPing[0] === x &&
        local.sonarPing[1] === y &&
        !local.foe.shots.has(key);
      enemy.className =
        'cell' +
        (local.foe.shots.get(key) ? ' ' + local.foe.shots.get(key) : '') +
        (local.phase === 'battle' && !local.foe.shots.has(key) ? ' aim' : '') +
        (sonarPing ? ' sonar' : '');
    }
  }
}

function showLeaders(records) {
  const list = $('#leaders');
  list.innerHTML = '';
  const lines = leaderboardLines(records);
  if (!lines.length) {
    const item = document.createElement('li');
    item.textContent = 'No wins yet.';
    list.appendChild(item);
    return;
  }
  for (let i = 0; i < lines.length; i++) {
    const item = document.createElement('li');
    item.textContent = (lines[i].rank || i + 1) + '. ' + lines[i].username + ': ' + lines[i].score;
    list.appendChild(item);
  }
}

async function refreshBoard() {
  if (!link) return;
  try {
    showLeaders(await readLeaderboard(link.client, link.session));
  } catch (error) {
    showLeaders([]);
  }
}

function startLocal(lead) {
  mode = 'local';
  view = null;
  staging = null;
  local = { me: newBoard(), foe: randomFleet(), ai: createAI(), phase: 'place', idx: 0 };
  grid($('#mine'), placeLocal, previewLocal);
  grid($('#enemy'), shootLocal);
  paintLocal();
  setTimer('');
  const place = 'Place ' + FLEET[0].name + ' (' + FLEET[0].len + '). R rotates. Solo match.';
  setStatus(lead ? lead + ' ' + place : place);
}

function previewLocal(x, y) {
  if (!local || local.phase !== 'place') return;
  paintLocal();
  const ship = FLEET[local.idx];
  const ok = canPlace(local.me, x, y, ship.len, horizontal);
  const cells = cellsFor(x, y, ship.len, horizontal);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i][0] < SIZE && cells[i][1] < SIZE) cellAt($('#mine'), cells[i][0], cells[i][1]).classList.add(ok ? 'ghost' : 'bad');
  }
}

function placeLocal(x, y) {
  if (!local || local.phase !== 'place' || !place(local.me, FLEET[local.idx], x, y, horizontal)) return;
  local.idx += 1;
  if (local.idx === FLEET.length) {
    local.harborBuffs = buildHarborBattleBuffs(getActiveHarborUpgrades());
    local.sonarPing = local.harborBuffs.sonar ? pickSonarReveal(local.foe) : null;
    local.phase = 'battle';
    const notes = harborBattleStartNotes(local.harborBuffs);
    setStatus(
      'Fleet ready. Fire on the enemy grid.' + (notes.length ? ' ' + notes.join(' ') : ''),
    );
  } else {
    setStatus('Place ' + FLEET[local.idx].name + ' (' + FLEET[local.idx].len + '). R rotates.');
  }
  paintLocal();
}

function shootLocal(x, y) {
  if (!local || local.phase !== 'battle') return;
  const shot = fire(local.foe, x, y);
  if (shot.result === 'repeat' || shot.result === 'invalid') return;
  let message = shot.result === 'sunk' ? 'You sank the ' + shot.ship + '!' : shot.result === 'hit' ? 'Hit!' : 'Miss.';
  if (allSunk(local.foe)) {
    local.phase = 'over';
    paintLocal();
    const harbor = onLocalMatchEnd(local);
    setStatus('Victory. ' + (harbor ? formatHarborStatus(harbor) : 'Dock at the harbor between matches.'));
    return;
  }
  const target = local.ai.pick(local.me);
  const defended = fireWithHarborArmor(local.me, target[0], target[1], local.harborBuffs);
  const reply = defended.outcome;
  local.ai.learn(target, reply.result);
  message += defended.armorTriggered
    ? ' Armour plate absorbed the hit on your carrier.'
    : reply.result === 'sunk'
      ? ' They sank your ' + reply.ship + '.'
      : reply.result === 'hit'
        ? ' They hit you.'
        : ' They missed.';
  if (allSunk(local.me)) {
    local.phase = 'over';
    const harbor = onLocalMatchEnd(local);
    message = 'Defeat. Your fleet is gone. ' + (harbor ? formatHarborStatus(harbor) : '');
  }
  paintLocal();
  setStatus(message);
}

function paintStaging() {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const ship = staging.ships.some((entry) => entry.cells.some((cell) => cell[0] === x && cell[1] === y));
      cellAt($('#mine'), x, y).className = 'cell' + (ship ? ' ship' : '');
      cellAt($('#enemy'), x, y).className = 'cell';
    }
  }
}

function previewOnline(x, y) {
  if (mode !== 'online' || !view || view.phase !== 'place' || view.youReady || stagingIndex >= FLEET.length) return;
  paintStaging();
  const ship = FLEET[stagingIndex];
  const ok = canPlace(staging, x, y, ship.len, horizontal);
  const cells = cellsFor(x, y, ship.len, horizontal);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i][0] < SIZE && cells[i][1] < SIZE) cellAt($('#mine'), cells[i][0], cells[i][1]).classList.add(ok ? 'ghost' : 'bad');
  }
}

async function sendStaging() {
  if (!link || !matchId) {
    setStatus('Waiting for an opponent before the fleet can be sent.');
    return;
  }
  try {
    await sendPlace(link.socket, matchId, fleetPayload(staging).ships);
  } catch (error) {
    startLocal(fallbackReason(error));
  }
}

function placeOnline(x, y) {
  if (mode !== 'online' || !view || view.phase !== 'place' || view.youReady) return;
  if (stagingIndex >= FLEET.length) return;
  if (!place(staging, FLEET[stagingIndex], x, y, horizontal)) return;
  stagingIndex += 1;
  paintStaging();
  if (stagingIndex === FLEET.length) {
    setStatus(matchId ? 'Sending the fleet to the server…' : 'Fleet ready. It will be sent when the opponent arrives.');
    if (matchId) {
      fleetSent = true;
      sendStaging();
    }
  } else {
    setStatus('Place ' + FLEET[stagingIndex].name + ' (' + FLEET[stagingIndex].len + '). R rotates.');
  }
}

function shootOnline(x, y) {
  if (mode !== 'online' || !view || !view.yourTurn || !link || !matchId) return;
  sendFire(link.socket, matchId, x, y).catch((error) => {
    startLocal(fallbackReason(error));
  });
}

function renderOnline() {
  setStatus(statusFromView(view));
  setTimer(view && view.secondsLeft != null ? String(view.secondsLeft) + 's' : '');
  if (view && view.phase === 'place' && !view.youReady) {
    paintStaging();
    if (!fleetSent && stagingIndex === FLEET.length && matchId) {
      fleetSent = true;
      sendStaging();
    }
    return;
  }
  paintModel(paintFromView(view));
}

function onMatchData(message) {
  let body;
  try {
    body = decodeMatchData(message.data);
  } catch (error) {
    setStatus('The server sent a message the client could not read.');
    return;
  }
  if (message.op_code === OP_REJECT) {
    setStatus(body.error || 'The server rejected that move.');
    if (view && view.phase === 'place' && !view.youReady) {
      staging = newBoard();
      stagingIndex = 0;
      fleetSent = false;
      paintStaging();
    }
    return;
  }
  if (message.op_code === OP_STATE) {
    view = body;
    renderOnline();
  }
  if (message.op_code === OP_GAME_OVER) refreshBoard();
}

async function closeLink() {
  if (!link) return;
  const current = link;
  const currentMatch = matchId;
  const currentTicket = ticket;
  link = null;
  matchId = null;
  ticket = null;
  try { await cancelSearch(current.socket, currentTicket); } catch (error) { /* already left the queue */ }
  try { await leaveMatch(current.socket, currentMatch); } catch (error) { /* match may already be over */ }
  current.socket.disconnect(false);
}

async function startOnline() {
  await closeLink();
  mode = 'online';
  local = null;
  view = null;
  staging = newBoard();
  stagingIndex = 0;
  fleetSent = false;
  grid($('#mine'), placeOnline, previewOnline);
  grid($('#enemy'), shootOnline);
  paintStaging();
  setTimer('');
  setStatus('Signing in as a guest and searching for an opponent…');
  try {
    link = await connectGuest(window.localStorage, 2500);
    link.socket.ondisconnect = () => {
      if (mode !== 'online') return;
      if (!view) {
        startLocal(fallbackReason(new Error('socket closed')));
      } else {
        setStatus('Connection lost. A dropped player forfeits after the grace period.');
      }
    };
    link.socket.onmatchdata = onMatchData;
    link.socket.onmatchmakermatched = async (matched) => {
      try {
        const match = await link.socket.joinMatch(matched.match_id, matched.token);
        matchId = match.match_id;
        setStatus('Opponent found. The server is dealing the match.');
        if (view && view.phase === 'place' && !view.youReady && stagingIndex === FLEET.length) renderOnline();
      } catch (error) {
        startLocal(fallbackReason(error));
      }
    };
    const found = await searchMatch(link.socket);
    ticket = found.ticket;
    setStatus('Searching for an opponent…');
    refreshBoard();
  } catch (error) {
    startLocal(fallbackReason(error));
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'r') horizontal = !horizontal;
});
$('#rotate').onclick = () => { horizontal = !horizontal; };
$('#auto').onclick = () => {
  if (mode === 'local' && local && local.phase === 'place') {
    local.me = randomFleet();
    local.idx = FLEET.length;
    local.phase = 'battle';
    paintLocal();
    setStatus('Fleet ready. Fire on the enemy grid.');
    return;
  }
  if (mode === 'online' && (!view || (view.phase === 'place' && !view.youReady))) {
    staging = randomFleet();
    stagingIndex = FLEET.length;
    fleetSent = false;
    paintStaging();
    if (view && view.phase === 'place' && matchId) {
      fleetSent = true;
      sendStaging();
    }
  }
};
$('#new').onclick = async () => {
  await closeLink();
  startLocal();
};
$('#online').onclick = () => { startOnline(); };
$('#cancel').onclick = async () => {
  await closeLink();
  mode = 'menu';
  local = null;
  view = null;
  grid($('#mine'));
  grid($('#enemy'));
  setTimer('');
  setStatus('Search cancelled. Find an opponent, or play versus the AI.');
};

grid($('#mine'));
grid($('#enemy'));
setStatus('Find an opponent, or play versus the AI. Online play uses a local Nakama server.');
