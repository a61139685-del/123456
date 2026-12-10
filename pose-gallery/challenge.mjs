import { makeInvite, readInvite, Room } from "./room.mjs";

const duration = 120000;
const countdown = 3000;
const bones = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 5], [4, 6]];
const neutral = [[.5, .25], [.43, .44], [.57, .44], [.38, .60], [.62, .60], [.36, .74], [.64, .74]];

export class Challenge {
  constructor(el, hooks, works) {
    this.el = el;
    this.hooks = hooks;
    this.works = new Map(works.map(art => [art.id, art]));
    this.context = el.opponentCanvas.getContext("2d");
    this.track = new Set();
    this.remoteScore = 0;
    this.finishTimer = null;
    this.kind = "";
    this.phase = "";
    el.soloChallenge.addEventListener("click", () => this.select("solo"));
    el.createRoom.addEventListener("click", () => this.select("duo"));
    el.leaveChallenge.addEventListener("click", () => hooks.exit());
    el.restartChallenge.addEventListener("click", () => hooks.exit());
    el.copyInvite.addEventListener("click", async () => {
      el.inviteLink.select();
      try {
        await navigator.clipboard.writeText(el.inviteLink.value);
        el.challengeState.textContent = "連結已複製。";
      } catch {
        el.challengeState.textContent = "邀請連結已選取，你可以手動複製。";
      }
    });
    const key = readInvite();
    if (key) this.select("duo", key);
  }

  select(kind, key = null) {
    this.clear();
    this.kind = kind;
    this.phase = "lobby";
    const { el } = this;
    el.challengeBar.hidden = false;
    el.challengeMenu.hidden = true;
    el.challengeName.textContent = kind === "duo" ? "雙人兩分鐘挑戰" : "單人兩分鐘挑戰";
    el.opponentStat.hidden = kind !== "duo";
    el.challengeState.textContent = kind === "duo" ? "正在連線到房間……" : "準備好後開啟鏡頭，或用示範試玩。";
    this.showClock(duration);
    if (kind === "duo") {
      this.room = new Room(key, (state, latency) => this.receive(state, latency), message => this.disconnected(message));
    }
  }

  enterPlay() {
    if (!this.kind) return;
    const duo = this.kind === "duo";
    this.el.gallery.toggleAttribute("data-room", duo);
    this.el.opponent.hidden = !duo;
    if (duo) this.renderRemote(null);
  }

  prepare() {
    if (!this.kind || this.phase !== "lobby") return;
    this.ready = true;
    if (this.kind === "solo") {
      this.start(countdown);
      return;
    }
    if (this.room) this.room.ready = true;
    this.el.challengeState.textContent = "你已準備好，等待對手。";
  }

  start(delay) {
    this.phase = "countdown";
    this.starts = performance.now() + delay;
    this.deadline = this.starts + duration;
    this.el.challengeState.textContent = "即將開始。";
    this.el.inviteControls.hidden = true;
    this.tick();
    this.ticker = setInterval(() => this.tick(), 80);
  }

  tick(now = performance.now()) {
    if (this.phase === "countdown") {
      if (now < this.starts) {
        this.el.challengeState.textContent = Math.ceil((this.starts - now) / 1000) + " 秒後開始";
        return;
      }
      this.phase = "running";
      this.el.challengeState.textContent = "每幅作品答對可得一分。";
      this.hooks.begin();
    }
    if (this.phase === "running") {
      this.showClock(this.deadline - now);
      if (now >= this.deadline) this.finish();
    }
  }

  canPlay() {
    if (!this.kind) return true;
    this.tick();
    return this.phase === "running";
  }

  score(art, index) {
    if (!this.kind || this.track.has(art.id)) return false;
    this.track.add(art.id);
    this.el.score.textContent = this.track.size;
    this.room?.scores.set(art.id, index);
    return true;
  }

  update(pose, art) {
    if (!this.room || this.phase === "finished") return;
    this.room.points = pose?.map(([x, y]) => [Math.round(x / 12.8), Math.round(y / 7.2)]) || null;
    this.room.artwork = art?.id || null;
  }

  receive(state, latency) {
    const { el } = this;
    const rival = state.opponent;
    this.remoteScore = rival?.score || 0;
    el.opponentScore.textContent = this.remoteScore;

    if (this.phase === "lobby") {
      if (this.room.host && !rival?.online) {
        el.inviteControls.hidden = false;
        el.inviteLink.value = makeInvite(this.room.key);
      }
      if (state.starts && this.ready) this.start(Math.max(0, state.starts - state.now - latency));
      else if (rival?.online) {
        el.challengeState.textContent = this.ready ? "你已準備好，等待對手。" : "對手已上線。準備好後就可以開始。";
      } else if (el.challengeState.textContent === "正在連線到房間……") {
        el.challengeState.textContent = "等對手開啟邀請連結。";
      }
    }

    if (this.phase === "finished") {
      this.renderResult();
      return;
    }
    if (!rival?.online) {
      this.renderRemote(null);
      el.opponentStatus.textContent = rival ? "對手已離線。" : "等待對手連線。";
      if (this.phase === "countdown" || this.phase === "running") this.finish("對手已離線，保留目前分數。");
      return;
    }
    this.renderRemote(rival.points?.map(p => p.map(n => n / 100)));
    const item = this.works.get(rival.artwork);
    el.opponentStatus.textContent = item ? "正在看《" + item.title + "》"
      : this.phase === "running" ? "正在做姿勢。"
      : rival.ready ? "對手已準備好。" : "對手已上線。";
  }

  renderRemote(points) {
    const drawing = this.context;
    drawing.fillStyle = "#263a31";
    drawing.fillRect(0, 0, 640, 360);
    const local = (points || neutral).map(([x, y]) => [x * 640, y * 360]);
    drawing.strokeStyle = points ? "#e4cb91" : "#6b8173";
    drawing.fillStyle = drawing.strokeStyle;
    drawing.lineWidth = 5;
    drawing.lineCap = "round";
    drawing.beginPath();
    for (const [a, b] of bones) {
      drawing.moveTo(...local[a]);
      drawing.lineTo(...local[b]);
    }
    drawing.stroke();
    for (const point of local) {
      drawing.beginPath();
      drawing.arc(...point, 5, 0, Math.PI * 2);
      drawing.fill();
    }
  }

  showClock(ms) {
    const seconds = Math.ceil(Math.max(0, ms) / 1000);
    this.el.countdown.textContent = Math.floor(seconds / 60).toString().padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
    this.el.countdown.toggleAttribute("data-low", seconds <= 15);
  }

  disconnected(message) {
    this.el.opponentStatus.textContent = "對手已離線。";
    this.el.challengeState.textContent = message;
    this.el.inviteControls.hidden = true;
    if (this.phase === "running" || this.phase === "countdown") this.finish("連線已中斷，保留目前分數。");
  }

  finish(message = "時間到。") {
    if (this.phase === "finished") return;
    this.phase = "finished";
    clearInterval(this.ticker);
    if (this.room) {
      this.room.points = this.room.artwork = null;
      this.finishTimer = setTimeout(() => this.room?.close(), 6000);
    }
    this.el.challengeState.textContent = message;
    this.renderResult();
    this.hooks.finish();
    this.el.resultTitle.focus({ preventScroll: true });
  }

  renderResult() {
    this.el.resultScore.textContent = "你答對了 " + this.track.size + " 幅作品。";
    this.el.resultOpponent.hidden = this.kind !== "duo";
    this.el.resultOpponent.textContent = "對手答對了 " + this.remoteScore + " 幅作品。";
  }

  clear() {
    clearInterval(this.ticker);
    clearTimeout(this.finishTimer);
    this.room?.close();
    this.room = null;
    this.kind = this.phase = "";
    this.ready = false;
    this.track.clear();
    this.remoteScore = 0;
    const { el } = this;
    el.score.textContent = el.opponentScore.textContent = "0";
    el.challengeBar.hidden = el.opponent.hidden = el.inviteControls.hidden = el.results.hidden = true;
    el.challengeMenu.hidden = false;
    el.gallery.removeAttribute("data-room");
  }
}
