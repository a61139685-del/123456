import { model, studio } from "./figure.mjs?v=atelier1";
import { makeInvite, readInvite, Room } from "./room.mjs?v=puzzle1";
import { PuzzleDisplay } from "./puzzle.mjs?v=atelier1";

const duration = 120000;
const countdown = 3000;
const neutral = [
  [0.5, 0.25],
  [0.43, 0.44],
  [0.57, 0.44],
  [0.38, 0.6],
  [0.62, 0.6],
  [0.36, 0.74],
  [0.64, 0.74],
];

export class Challenge {
  constructor(el, hooks, works) {
    this.el = el;
    this.hooks = hooks;
    this.works = new Map(works.map((art) => [art.id, art]));
    this.puzzle = new PuzzleDisplay(el, this.works);
    this.context = el.opponentCanvas.getContext("2d");
    this.scene = studio(el.opponentCanvas);
    this.track = new Set();
    this.remoteScore = 0;
    this.finishTimer = null;
    this.kind = "";
    this.phase = "";
    this.home = [el.kicker, el.description, el.entryStatus].map((node) => node.textContent);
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
    el.gallery.dataset.kind = kind;
    el.collection.hidden = true;
    el.handsOn.hidden = !this.cooperative;
    el.kicker.textContent = this.cooperative
      ? "Cooperative Gallery"
      : kind === "solo"
        ? "Solo Challenge"
        : "Gallery Duel";
    el.description.textContent = this.cooperative
      ? "先用 20 秒記住 10 幅畫，再用 2 分鐘各擺一側手臂。一起定格一秒，拼出一幅得一分。"
      : "兩分鐘內，擺姿勢配對名畫，用一隻手比 1、2、3 或點選作答。每幅畫只計一次。";
    el.entryStatus.textContent = this.cooperative
      ? "沒有鏡頭可拖曳手臂。示範會自動拼畫。"
      : "鏡頭畫面只在你的裝置上處理。";
    el.challengeBar.hidden = false;
    el.challengeMenu.hidden = true;
    el.challengeName.textContent = this.cooperative
      ? "雙人拼畫"
      : kind === "duo"
        ? "雙人兩分鐘挑戰"
        : "單人兩分鐘挑戰";
    el.scoreLabel.textContent = this.cooperative ? "共同得分" : "你的答對數";
    if (this.cooperative) el.score.textContent = "0 / 10";
    el.opponentStat.hidden = kind !== "duo";
    el.challengeState.textContent = kind === "solo" ? "準備好後開啟鏡頭，或用示範試玩。" : "正在連線到房間……";
    this.showClock(duration);
    if (kind !== "solo") {
      this.room = new Room(
        key,
        (state, latency) => this.receive(state, latency),
        (message) => this.disconnected(message),
        this.cooperative,
      );
    }
    if (this.cooperative) this.puzzle.load();
    window.scrollTo(0, 0);
    if (this.room?.host) this.shareCode(this.room);
  }

  async shareCode(room) {
    try {
      const { default: qr } = await import("./vendor/qr.mjs");
      if (room !== this.room) return;
      const code = qr(0, "M");
      code.addData(makeInvite(room.key, this.cooperative));
      code.make();
      const n = code.getModuleCount();
      const {
        el: { qr: canvas },
      } = this;
      canvas.width = canvas.height = (n + 8) * 6;
      const c = canvas.getContext("2d");
      c.fillStyle = "white";
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "#132f28";
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) if (code.isDark(j, i)) c.fillRect((i + 4) * 6, (j + 4) * 6, 6, 6);
      canvas.hidden = false;
    } catch {
      /* The text link still works. */
    }
  }

  get cooperative() {
    return this.kind === "puzzle";
  }

  enterPlay(mode) {
    this.input = mode;
    if (!this.kind) return;
    const duo = this.kind !== "solo";
    this.el.gallery.toggleAttribute("data-room", duo);
    this.el.opponent.hidden = !duo;
    if (duo) this.renderRemote(null);
    if (this.cooperative) {
      this.el.gallery.setAttribute("data-puzzle", "");
      this.el.panel.hidden = true;
      this.puzzle.enter(this.room.host, mode === "manual");
    }
  }

  async prepare() {
    if (!this.kind || this.phase !== "lobby") return;
    if (this.cooperative) {
      const room = this.room;
      await this.puzzle.load();
      if (this.room !== room || room.closed) return;
    }
    if (!this.kind || this.phase !== "lobby") return;
    this.ready = true;
    if (this.kind === "solo") {
      this.start(countdown);
      return;
    }
    if (this.room) this.room.ready = true;
    this.el.challengeState.textContent = "你已準備好，等待另一位玩家。";
  }

  start(delay, memory = 0) {
    this.phase = "countdown";
    this.starts = performance.now() + delay;
    this.puzzleStart = this.starts + memory;
    this.deadline = this.puzzleStart + duration;
    this.el.challengeState.textContent = "即將開始。";
    window.scrollTo(0, 0);
    this.el.inviteControls.hidden = true;
    this.ticker = setInterval(() => this.tick(), 80);
    this.tick();
  }

  tick(now = performance.now()) {
    if (this.phase === "countdown") {
      if (now < this.starts) {
        const beat = Math.ceil((this.starts - now) / 1000);
        if (this.beat !== beat) {
          this.beat = beat;
          this.el.challengeState.textContent = beat + " 秒後開始";
          this.hooks.tick();
        }
        return;
      }
      if (this.cooperative) {
        this.phase = "memory";
        this.puzzle.showMemory(true);
        this.el.challengeState.textContent = "看金色手臂";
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
      this.hooks.tick();
      this.el.challengeState.textContent = "每幅畫只計一次。";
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
      const remote = rival?.points?.map(([x, y]) => [x * 12.8, y * 7.2]);
      if (this.puzzle.update(state.completed, state.holding && this.phase === "running", remote))
        this.hooks.completed(state.completed);
      if (state.completed.length === 10 && this.phase === "running") this.finish("全部拼出來了！");
      el.score.textContent = this.puzzle.completed.length + " / 10";
    }
    this.remoteScore = rival?.score || 0;
    el.opponentScore.textContent = this.remoteScore;

    if (this.phase === "lobby") {
      el.inviteControls.hidden = !this.room.host || !!rival?.online;
      if (this.room.host && !rival?.online) {
        el.inviteControls.hidden = false;
        el.inviteLink.value = makeInvite(this.room.key, this.cooperative);
      }
      if (state.starts && this.ready) {
        if (this.cooperative) {
          this.start(state.memoryAt - state.now - latency, state.starts - state.memoryAt);
        } else {
          this.start(state.starts - state.now - latency);
        }
      } else if (rival?.online) {
        el.challengeState.textContent = this.ready
          ? "你已準備好，等待另一位玩家。"
          : "另一位玩家已上線。開啟鏡頭或示範來準備。";
      } else if (this.room.host && !this.ready && !el.challengeState.textContent.includes("複製")) {
        el.challengeState.textContent = "等待好友加入。";
      }
    }

    if (this.phase === "finished") {
      this.renderResult();
      return;
    }
    if (!rival?.online || state.ended) {
      this.renderRemote(null);
      el.opponentStatus.textContent = rival ? "另一位玩家已離線。" : "等待好友連線。";
      if (["countdown", "memory", "running"].includes(this.phase))
        this.finish("另一位玩家已離線，保留目前分數。");
      return;
    }
    this.renderRemote(rival.points?.map((p) => p.map((n) => n / 100)));
    const item = this.works.get(rival.artwork);
    const player = this.cooperative ? "隊友" : "對手";
    el.opponentStatus.textContent = item
      ? "正在看《" + item.title + "》"
      : this.phase === "running"
        ? rival.points
          ? "正在做姿勢。"
          : "等待姿勢入鏡。"
        : player + (rival.ready ? "已準備好。" : "已上線。");
  }

  renderRemote(points) {
    const drawing = this.context;
    drawing.drawImage(this.scene, 0, 0);
    const local = (points || neutral).map(([x, y]) => [x * 640, y * 360]);
    drawing.globalAlpha = points ? 1 : 0.42;
    model(
      drawing,
      local,
      this.cooperative ? Number(this.room.host) : null,
      this.cooperative ? "#8ddfca" : "#e4cb91",
    );
    drawing.globalAlpha = 1;
  }

  showClock(ms) {
    const seconds = Math.ceil(Math.max(0, ms) / 1000);
    if (seconds === this.lastSeconds) return;
    this.lastSeconds = seconds;
    if (seconds <= 5 && seconds > 0) this.hooks.tick();
    this.el.countdown.textContent =
      Math.floor(seconds / 60)
        .toString()
        .padStart(2, "0") +
      ":" +
      String(seconds % 60).padStart(2, "0");
    this.el.countdown.toggleAttribute("data-low", seconds <= 15);
  }

  disconnected(message) {
    if (this.phase === "finished") return;
    if (this.phase === "lobby") return this.hooks.problem(message);
    this.el.opponentStatus.textContent = "另一位玩家已離線。";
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
    this.el.armControls.hidden = true;
    this.el.challengeState.textContent = message;
    this.el.gallery.setAttribute("data-finished", "");
    this.el.resultTitle.textContent =
      this.cooperative && this.puzzle.completed.length === 10 ? "十幅全收錄" : "挑戰結束";
    this.renderResult();
    this.hooks.finish();
    this.el.resultTitle.focus({ preventScroll: true });
  }

  renderResult() {
    this.el.resultScore.textContent = this.cooperative
      ? "你們一起拼出了 " + this.puzzle.completed.length + " / 10 幅作品。"
      : "你答對了 " + this.track.size + " 幅作品。";
    const score = this.cooperative ? this.puzzle.completed.length : this.track.size;
    if (this.resultCount !== score) {
      this.resultCount = score;
      this.hooks.results(
        this.cooperative ? this.puzzle.works : [...this.track].map((id) => this.works.get(id)),
        new Set(this.cooperative ? this.puzzle.completed : this.track),
      );
      this.el.best.textContent = "";
      if (this.kind === "solo" && this.input === "camera")
        try {
          const key = "pose-gallery-best";
          const best = Math.max(score, Number(localStorage.getItem(key)) || 0);
          localStorage.setItem(key, String(best));
          this.el.best.textContent = "本機最佳紀錄　" + best + " 分";
        } catch {}
    }
    this.el.resultOpponent.hidden = this.kind !== "duo";
    this.el.resultOpponent.textContent = "對手答對了 " + this.remoteScore + " 幅作品。";
  }

  clear() {
    clearInterval(this.ticker);
    clearTimeout(this.finishTimer);
    this.room?.close();
    this.room = null;
    this.kind = this.phase = "";
    this.beat = this.resultCount = this.lastSeconds = undefined;
    this.ready = false;
    this.track.clear();
    this.remoteScore = 0;
    this.puzzle.clear();
    const { el } = this;
    el.gallery.removeAttribute("data-kind");
    el.gallery.removeAttribute("data-finished");
    el.qr.hidden = el.handsOn.hidden = true;
    el.collection.hidden = false;
    [el.kicker.textContent, el.description.textContent, el.entryStatus.textContent] = this.home;
    el.resultWorks.replaceChildren();
    el.score.textContent = el.opponentScore.textContent = "0";
    el.challengeBar.hidden = el.opponent.hidden = el.inviteControls.hidden = el.results.hidden = true;
    el.challengeMenu.hidden = false;
    el.opponentTitle.textContent = "對手";
    el.gallery.removeAttribute("data-room");
  }
}
