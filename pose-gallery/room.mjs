const service = "https://pose-gallery-rooms.nimblealbatross1.chatgpt.site";
const roomKey = /^[a-f0-9]{32}$/;
const random = () => crypto.randomUUID().replaceAll("-", "");

export function readInvite() {
  const params = new URLSearchParams(location.hash.slice(1));
  const puzzle = params.has("puzzle");
  const key = params.get(puzzle ? "puzzle" : "room");
  return roomKey.test(key || "") ? { key, puzzle } : null;
}

export function makeInvite(key, puzzle = false) {
  const url = new URL(location.href);
  url.hash = new URLSearchParams({ [puzzle ? "puzzle" : "room"]: key });
  return url.href;
}

export class Room {
  constructor(key, receive, problem, puzzle = false) {
    this.endpoint = service + (puzzle ? "/puzzle" : "/room");
    this.host = !key;
    this.key = key || random();
    this.token = random();
    this.receive = receive;
    this.problem = problem;
    this.ready = false;
    this.points = this.artwork = null;
    this.scores = new Map();
    this.closed = false;
    this.joined = false;
    this.lastSuccess = performance.now();
    this.poll();
  }

  packet(extra = {}) {
    return {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify({
        id: this.key, token: this.token, ready: this.ready, points: this.points,
        artwork: this.artwork, scores: [...this.scores], ...extra,
      }),
    };
  }

  async poll() {
    const sent = performance.now();
    try {
      const result = await fetch(this.endpoint, {
        ...this.packet(this.joined ? {} : { create: this.host, join: !this.host }),
        signal: AbortSignal.timeout(4500),
      });
      if (this.closed) return;
      if (result.status === 404 || result.status === 409) {
        const label = result.status === 404 ? "找不到這個房間。請確認房主的頁面仍開著。" : "房間已有兩位玩家。";
        this.close();
        this.problem(label);
        return;
      }
      if (!result.ok) throw new Error("room unavailable");
      const state = await result.json();
      if (this.closed) return;
      this.joined = true;
      this.lastSuccess = performance.now();
      this.receive(state, (this.lastSuccess - sent) / 2);
    } catch {
      if (!this.closed && performance.now() - this.lastSuccess > 14000) {
        this.close();
        this.problem("房間連線中斷。");
      }
    } finally {
      if (!this.closed) this.timer = setTimeout(() => this.poll(), this.ready ? 430 : 700);
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    if (this.joined) fetch(this.endpoint, { ...this.packet({ leave: true }), keepalive: true }).catch(() => {});
  }
}
