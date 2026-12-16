import { randomCode } from './multiplayer.mjs?v=7';

const PROFILE_KEY = 'face-quest-rank-player-v1';
const PUBLIC_ID_KEY = 'face-quest-rank-id-v1';
const NICKNAME_KEY = 'face-quest-rank-nickname-v1';
const PENDING_KEY = 'face-quest-rank-pending-v1';
const ROUTES = ['standard', 'demo'];
const PRIVATE_ID = /^[a-f0-9]{32}$/;
export const RANK_ID = /^[a-f0-9]{8}$/;
export const RANK_NAME = /^[\p{L}\p{N} _-]{0,12}$/u;

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

function pendingScore(route) {
  try { return JSON.parse(read(`${PENDING_KEY}-${route}`)); } catch { return null; }
}

export class Leaderboard {
  constructor(presenceEndpoint) {
    this.endpoint = presenceEndpoint ? new URL('/scores', presenceEndpoint) : null;
    if (!this.endpoint) return;
    const profile = read(PROFILE_KEY);
    this.token = PRIVATE_ID.test(profile ?? '') ? profile : randomCode(16);
    write(PROFILE_KEY, this.token);
    this.you = read(PUBLIC_ID_KEY);
    this.nickname = read(NICKNAME_KEY) ?? '';
    this.pending = new Map();
  }

  async request(route, submission) {
    const url = new URL(this.endpoint);
    url.searchParams.set('route', route);
    const response = await fetch(url, {
      ...submission, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Leaderboard unavailable');
    return await response.json();
  }

  async list(route) {
    const result = await this.request(route);
    if (!Array.isArray(result.scores)) throw new Error('Invalid leaderboard response');
    return result.scores;
  }

  async saveNickname(nickname) {
    const result = await this.request('standard', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ token: this.token, nickname }),
    });
    if (!RANK_ID.test(result.you ?? '') || typeof result.nickname !== 'string' || !RANK_NAME.test(result.nickname)) {
      throw new Error('Invalid profile response');
    }
    this.you = result.you;
    this.nickname = result.nickname;
    write(PUBLIC_ID_KEY, this.you);
    write(NICKNAME_KEY, this.nickname);
  }

  submit(entry) {
    if (!this.endpoint) return;
    const route = entry.demo ? 'demo' : 'standard';
    const { seconds, gems, rescued, retries, method, character } = entry;
    const score = { centiseconds: Math.round(seconds * 100), gems, rescued, retries, method, character };
    const previous = pendingScore(route) ?? this.pending.get(route);
    if (!previous || score.centiseconds < previous.centiseconds ||
        (score.centiseconds === previous.centiseconds && score.gems > previous.gems)) {
      this.pending.set(route, score);
      write(`${PENDING_KEY}-${route}`, JSON.stringify(score));
    }
    void this.flush();
  }

  async flush() {
    if (!this.endpoint) return;
    await Promise.allSettled(ROUTES.map(async route => {
      const score = pendingScore(route) ?? this.pending.get(route);
      if (!score) return;
      const submitted = JSON.stringify(score);
      const { you } = await this.request(route, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ token: this.token, score }),
        keepalive: true,
      });
      if (!RANK_ID.test(you ?? '')) return;
      this.you = you;
      write(PUBLIC_ID_KEY, you);
      if (JSON.stringify(this.pending.get(route)) === submitted) this.pending.delete(route);
      if (JSON.stringify(pendingScore(route)) === submitted) write(`${PENDING_KEY}-${route}`, 'null');
    }));
  }
}
