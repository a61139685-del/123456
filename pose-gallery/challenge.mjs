import { makeInvite, readInvite, Room } from "./room.mjs?v=puzzle1";
import { PuzzleDisplay } from "./puzzle.mjs";

const duration = 120000;
const countdown = 3000;
const bones = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 5], [4, 6]];
const neutral = [[.5, .25], [.43, .44], [.57, .44], [.38, .60], [.62, .60], [.36, .74], [.64, .74]];

export class Challenge {
  constructor(el, hooks, works) {
    this.el = el;
    this.hooks = hooks;
    this.works = new Map(works.map(art => [art.id, art]));
    this.puzzle = new PuzzleDisplay(el, this.works);
    this.context = el.opponentCanvas.getContext("2d");
    this.track = new Set();
    this.remoteScore = 0;
    this.finishTimer = null;
    this.kind = "";
    this.phase = "";
    el.soloChallenge.addEventListener("click", () => this.select("solo"));
    el.createRoom.addEventListener("click", () => this.select("duo"));
    el.createPuzzle.addEventListener("click", () => this.select("puzzle"));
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
    const invite = readInvite();
    if (invite) this.select(invite.puzzle ? "puzzle" : "duo", invite.key);
  }

  select(kind, key = null) {
    this.clear();
    this.kind = kind;
    this.phase = "lobby";
    const { el } = this;
    el.challengeBar.hidden = false;
    el.challengeMenu.hidden = true;
    el.challengeName.textContent = this.cooperative ? "雙人拼畫" : kind === "duo" ? "雙人兩分鐘挑戰" : "單人兩分鐘挑戰";
    el.scoreLabel.textContent = this.cooperative ? "共同得分" : "你的答對數";
    if (this.cooperative) el.score.textContent = "0 / 10";
    el.opponentStat.hidden = kind !== "duo";
    el.challengeState.textContent = kind === "solo" ? "準備好後開啟鏡頭，或用示範試玩。" : "正在連線到房間……";
    this.showClock(duration);
    if (kind !== "solo") {
      this.room = new Room(key, (state, latency) => this.receive(state, latency), message => this.disconnected(message), this.cooperative);
    }
    if (this.cooperative) this.puzzle.load();
  }

  get cooperative() { return this.kind === "puzzle"; }

  enterPlay() {
    if (!this.kind) return;
    const duo = this.kind !== "solo";
    this.el.gallery.toggleAttribute("data-room", duo);
    this.el.opponent.hidden = !duo;
    if (duo) this.renderRemote(null);
    if (this.cooperative) {
      this.el.gallery.setAttribute("data-puzzle", "");
      this.el.panel.hidden = true;
      this.puzzle.enter(this.room.host);
    }
  }

  async prepare() {
    if (!this.kind || this.phase !== "lobby") return;
    if (this.cooperative) {
      const room = this.room;
      await this.puzzle.load();
      if (this.room !== room || room.closed) return;
    }
    this.ready = true;
    if (this.kind === "solo") {
      this.start(countdown);
      return;
    }
    if (this.room) this.room.ready = true;
    this.el.challengeState.textContent = "你已準備好，等待對手。";
  }

  start(delay, memory = 0) {
    this.phase = "countdown";
    this.starts = performance.now() + delay;
    this.puzzleStart = this.starts + memory;
    this.deadline = this.puzzleStart + duration;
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
      if (this.cooperative) {
        this.phase = "memory";
        this.puzzle.showMemory(true);
        this.el.challengeState.textContent = "記憶時間";
      } else {
        this.phase = "running";
        this.el.challengeState.textContent = "每幅作品答對可得一分。";
        this.hooks.begin();
      }
    }
    if (this.phase === "memory") {
      this.showClock(this.puzzleStart - now);
      if (now < this.puzzleStart) return;
      this.phase = "running";
      this.puzzle.showMemory(false);
      this.el.challengeState.textContent = "每拼出一幅得一分。";
    }
    if (this.phase === "running") {
      this.showClock(this.deadline - now);
      if (now >= this.deadline) this.finish();
    }
  }

  canPlay() {
    if (!this.kind) return true;
    this.tick();
    return this.phase === "running" && !this.cooperative;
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
    const live = !this.cooperative || this.phase === "running";
    this.room.points = live && pose ? pose.map(([x, y]) => [Math.round(x / 12.8), Math.round(y / 7.2)]) : null;
    this.room.artwork = art?.id || null;
  }

  receive(state, latency) {
    const { el } = this;
    const rival = state.opponent;
    if (this.cooperative) {
      if (this.puzzle.update(state.completed, state.holding && this.phase === "running")) this.hooks.completed();
      el.score.textContent = this.puzzle.completed.length + " / 10";
    }
    this.remoteScore = rival?.score || 0;
    el.opponentScore.textContent = this.remoteScore;

    if (this.phase === "lobby") {
      if (this.room.host && !rival?.online) {
        el.inviteControls.hidden = false;
        el.inviteLink.value = makeInvite(this.room.key, this.cooperative);
      }
      if (state.starts && this.ready) {
        if (this.cooperative) {
          this.start(state.memoryAt - state.now - latency, state.starts - state.memoryAt);
        } else {
          this.start(Math.max(0, state.starts - state.now - latency));
        }
      } else if (rival?.online) {
        el.challengeState.textContent = this.ready ? "你已準備好，等待另一位玩家。" : "另一位玩家已上線。開啟鏡頭或示範來準備。";
      } else if (el.challengeState.textContent === "正在連線到房間……") {
        el.challengeState.textContent = "等對手開啟邀請連結。";
      }
    }

    if (this.phase === "finished") {
      this.renderResult();
      return;
    }
    if (!rival?.online || state.ended) {
      this.renderRemote(null);
      el.opponentStatus.textContent = rival ? "對手已離線。" : "等待對手連線。";
      if (["countdown", "memory", "running"].includes(this.phase)) this.finish("另一位玩家已離線，保留目前分數。");
      return;
    }
    this.renderRemote(rival.points?.map(p => p.map(n => n / 100)));
    const item = this.works.get(rival.artwork);
    const player = this.cooperative ? "隊友" : "對手";
    el.opponentStatus.textContent = item ? "正在看《" + item.title + "》"
      : this.phase === "running" ? "正在做姿勢。"
      : player + (rival.ready ? "已準備好。" : "已上線。");
  }

  renderRemote(points) {
    const drawing = this.context;
    drawing.fillStyle = "#263a31";
    drawing.fillRect(0, 0, 640, 360);
    const local = (points || neutral).map(([x, y]) => [x * 640, y * 360]);
    const primary = points ? "#e4cb91" : "#6b8173";
    drawing.fillStyle = primary;
    drawing.lineCap = "round";
    for (const [a, b] of bones) {
      const otherArm = this.cooperative && b >= 3 && (b - 3) % 2 === (this.room.host ? 0 : 1);
      drawing.strokeStyle = otherArm ? "#819386" : primary;
      drawing.lineWidth = otherArm ? 2 : 5;
      drawing.beginPath();
      drawing.moveTo(...local[a]);
      drawing.lineTo(...local[b]);
      drawing.stroke();
    }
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
    if (["countdown", "memory", "running"].includes(this.phase)) this.finish("連線已中斷，保留目前分數。");
  }

  finish(message = "時間到。") {
    if (this.phase === "finished") return;
    this.phase = "finished";
    clearInterval(this.ticker);
    if (this.cooperative) this.puzzle.showMemory(false);
    if (this.room) {
      this.room.points = this.room.artwork = null;
      this.finishTimer = setTimeout(() => this.room?.close(), 6000);
    }
    this.el.challengeState.textContent = message;
    this.renderResult();
    this.hooks.finish();
    this.el.resultTitle.focus({ preventScroll: !this.cooperative });
  }

  renderResult() {
    this.el.resultScore.textContent = this.cooperative
      ? "你們一起拼出了 " + this.puzzle.completed.length + " / 10 幅作品。"
      : "你答對了 " + this.track.size + " 幅作品。";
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
    this.puzzle.clear();
    const { el } = this;
    el.score.textContent = el.opponentScore.textContent = "0";
    el.challengeBar.hidden = el.opponent.hidden = el.inviteControls.hidden = el.results.hidden = true;
    el.challengeMenu.hidden = false;
    el.opponentTitle.textContent = "對手";
    el.gallery.removeAttribute("data-room");
  }
}
