import { getCharacter } from './characters.mjs?v=7';

const SERVICE = 'https://face-quest-multiplayer.nimblealbatross1.chatgpt.site/presence';
const PUBLIC_GAME = 'https://a61139685-del.github.io';
const ROOM_CODE = /^[a-f0-9]{20}$/;
const PUBLIC_ID = /^[a-f0-9]{16}$/;
const MOVE_STATES = new Set(['countdown', 'run', 'pause', 'between', 'boss', 'finish', 'retry']);
const MOTION_MS = 430;

export const PLAYER_COLORS = [
  { main: '#9fc4ff', light: '#dfebff', scarf: '#666ce7' },
  { main: '#ffd18f', light: '#fff1bb', scarf: '#c66d4f' },
  { main: '#f6a9d7', light: '#ffd9f0', scarf: '#b259aa' },
  { main: '#c9adfb', light: '#f0dfff', scarf: '#875acf' },
];

export function randomCode(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), value => value.toString(16).padStart(2, '0')).join('');
}

function positionAt(peer, now) {
  const weight = Math.max(0, Math.min(1, (now - peer.receivedAt) / MOTION_MS));
  return {
    x: peer.initialX + (peer.x - peer.initialX) * weight,
    y: peer.initialY + (peer.y - peer.initialY) * weight,
  };
}

function isPeer(player) {
  return player && PUBLIC_ID.test(player.id) &&
    Number.isInteger(player.stage) && player.stage >= 0 && player.stage < 3 &&
    Number.isInteger(player.progress) && player.progress >= 0 && player.progress <= 100 &&
    Number.isFinite(player.x) && Number.isFinite(player.y) &&
    typeof player.demo === 'boolean' && MOVE_STATES.has(player.state);
}

export class OnlineRoom {
  constructor(endpoint = location.origin === PUBLIC_GAME ? SERVICE : null) {
    const room = new URLSearchParams(location.search).get('room');
    this.endpoint = endpoint;
    this.room = ROOM_CODE.test(room ?? '') ? room : 'lobby';
    this.peers = new Map();
    this.status = endpoint ? 'connecting' : 'local';
    this.resetConnection();
  }

  resetConnection() {
    this.token = this.endpoint ? randomCode(16) : '';
    this.seq = 0;
    this.you = null;
    this.pending = null;
    this.failures = 0;
    this.nextAt = 0;
    this.posted = false;
    this.more = false;
    this.peers.clear();
  }

  url() {
    const target = new URL(this.endpoint);
    target.searchParams.set('room', this.room);
    return target;
  }

  message(player) {
    return {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ token: this.token, seq: ++this.seq, player }),
    };
  }

  move(room) {
    if (!this.endpoint || room === this.room) return;
    this.leave();
    this.room = room;
    this.resetConnection();
    this.status = 'connecting';
  }

  leave() {
    if (!this.endpoint || !this.posted) return;
    this.posted = false;
    this.nextAt = 0;
    fetch(this.url(), { ...this.message(null), keepalive: true, credentials: 'omit' }).catch(() => {});
  }

  tick(now, player) {
    if (!this.endpoint || this.pending || now < this.nextAt) return;
    const update = player !== null || this.posted ? this.message(player) : null;
    const token = this.token;
    const target = this.url();
    this.posted = player !== null;
    this.nextAt = now + (player === null ? 1650 : 500);

    const request = fetch(target, {
      ...update,
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(4200),
    }).then(response => {
      if (!response.ok) throw new Error('Room temporarily unavailable');
      return response.json();
    }).then(data => {
      if (this.token !== token) return;
      if (!Array.isArray(data.players)) throw new Error('Invalid room response');
      this.you = data.you || this.you;
      this.receive(data.players, performance.now());
      this.more = data.more === true;
      this.failures = 0;
      this.status = 'ready';
    }).catch(() => {
      if (this.token !== token) return;
      this.peers.clear();
      this.more = false;
      this.status = 'offline';
      this.nextAt = performance.now() + Math.min(8000, 1600 * 2 ** this.failures++);
    }).finally(() => {
      if (this.pending === request) this.pending = null;
    });
    this.pending = request;
  }

  receive(players, now) {
    const next = new Map();
    for (const player of players.slice(0, 48).filter(isPeer).sort((a, b) => a.id.localeCompare(b.id))) {
      if (player.id === this.you) continue;
      const previous = this.peers.get(player.id);
      const nearby = previous && previous.stage === player.stage && previous.demo === player.demo &&
        Math.abs(previous.x - player.x) < 440;
      const start = nearby ? positionAt(previous, now) : player;
      next.set(player.id, {
        ...player, receivedAt: now,
        character: getCharacter(player.character).id,
        initialX: start.x, initialY: start.y,
        label: player.id.slice(0, 4).toUpperCase(),
        colors: PLAYER_COLORS[parseInt(player.id.slice(-2), 16) % PLAYER_COLORS.length],
      });
    }
    this.peers = next;
  }

  nearby(now, stage, demo, x) {
    return [...this.peers.values()]
      .filter(peer => peer.stage === stage && peer.demo === demo && Math.abs(peer.x - x) < 780)
      .map(peer => ({ ...peer, ...positionAt(peer, now) }));
  }
}
