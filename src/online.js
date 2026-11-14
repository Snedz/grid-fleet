import { Client } from '@heroiclabs/nakama-js';
import { deviceId } from './client_state.js';
import {
  GAME_PROPERTY,
  LEADERBOARD_ID,
  MATCHMAKER_MAX,
  MATCHMAKER_MIN,
  MATCHMAKER_QUERY,
  OP_FIRE,
  OP_PLACE_FLEET,
} from './opcodes.js';

const SERVER_KEY = 'defaultkey';
const PORT = '7350';

export function nakamaHost() {
  if (typeof location !== 'undefined' && location.hostname) return location.hostname;
  return '127.0.0.1';
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((value) => {
      clearTimeout(timer);
      resolve(value);
    }, (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

export async function connectGuest(storage, timeoutMs) {
  const client = new Client(SERVER_KEY, nakamaHost(), PORT, false);
  const id = deviceId(storage, () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'guest-' + Math.random().toString(16).slice(2)));
  const session = await withTimeout(client.authenticateDevice(id, true, 'guest'), timeoutMs);
  const socket = client.createSocket(false, false);
  await withTimeout(socket.connect(session, true), timeoutMs);
  return { client, session, socket, device: id };
}

export function searchMatch(socket) {
  return socket.addMatchmaker(MATCHMAKER_QUERY, MATCHMAKER_MIN, MATCHMAKER_MAX, { game: GAME_PROPERTY });
}

export function cancelSearch(socket, ticket) {
  if (!ticket) return Promise.resolve();
  return socket.removeMatchmaker(ticket);
}

export function sendPlace(socket, matchId, ships) {
  return socket.sendMatchState(matchId, OP_PLACE_FLEET, JSON.stringify({ ships }));
}

export function sendFire(socket, matchId, x, y) {
  return socket.sendMatchState(matchId, OP_FIRE, JSON.stringify({ x, y }));
}

export function leaveMatch(socket, matchId) {
  if (!matchId) return Promise.resolve();
  return socket.leaveMatch(matchId);
}

export async function readLeaderboard(client, session) {
  const page = await client.listLeaderboardRecords(session, LEADERBOARD_ID, [], 10);
  return page.records || [];
}
