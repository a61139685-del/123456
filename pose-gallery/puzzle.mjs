import { puzzleWorks } from "./puzzle-works.mjs";

const gold = "#ffcf79",
  jade = "#8ddfca";
const direction = ([x, y], angle, r) => [x + r * Math.cos(angle), y + r * Math.sin(angle)];
const angle = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);

// Use segment directions, independent of the players' different distances to the lens.
function arm(points, side, root, r) {
  if (!points) return [root, [root[0], root[1] + r], [root[0], root[1] + 2 * r]];
  const elbow = direction(root, angle(points[1 + side], points[3 + side]), r * 0.84);
  return [root, elbow, direction(elbow, angle(points[3 + side], points[5 + side]), r)];
}

function portrait(canvas, left, right, own) {
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, 360, 240);
  c.lineCap = c.lineJoin = "round";
  function stroke(color, width, ...path) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(...path[0]);
    for (const p of path.slice(1)) c.lineTo(...p);
    c.stroke();
  }
  const circle = (p, r, color) => {
    c.beginPath();
    c.arc(...p, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  const base = "#b2bfae";
  circle([180, 75], 23, base);
  stroke(base, 8, [138, 118], [222, 118]);
  stroke("#bec7ac55", 5, [138, 118], [151, 218], [209, 218], [222, 118]);
  for (const [side, points] of [left, right].entries()) {
    const line = arm(points, side, [138 + side * 84, 118], 52);
    const color = points ? (side === own ? gold : jade) : "#75867e";
    stroke("#12281f", 17, ...line);
    stroke(color, 10, ...line);
    for (const p of line) {
      circle(p, 10, color);
      if (p !== line[2]) circle(p, 4, "#16382d");
    }
  }
}

export class PuzzleDisplay {
  constructor(el, works) {
    this.el = el;
    this.works = puzzleWorks.map((id) => works.get(id));
    this.art = works;
    this.completed = [];
    this.poses = [null, null];
    for (const slider of [el.upper, el.lower]) {
      slider.addEventListener("input", () => {
        this.adjusted = true;
      });
    }
    el.canvas.addEventListener("pointerdown", (event) => {
      if (!this.manual || !el.gallery.hasAttribute("data-active")) return;
      const [x, y] = this.xy(event);
      const [, elbow, wrist] = this.joints();
      this.drag = Math.hypot(x - elbow[0], y - elbow[1]) < Math.hypot(x - wrist[0], y - wrist[1]) ? 0 : 1;
      el.canvas.setPointerCapture(event.pointerId);
      this.move(event);
    });
    el.canvas.addEventListener("pointermove", (e) => {
      if (el.canvas.hasPointerCapture(e.pointerId)) this.move(e);
    });
  }

  xy(e) {
    const rect = this.el.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    return [
      (e.clientX - rect.left - rect.width / 2) / scale + 640,
      (e.clientY - rect.top - rect.height / 2) / scale + 360,
    ];
  }
  move(e) {
    this.adjusted = true;
    const theta = angle(this.joints()[this.drag], this.xy(e));
    (this.drag ? this.el.lower : this.el.upper).value = Math.round((theta * 180) / Math.PI);
  }
  joints() {
    const root = [this.own ? 750 : 530, 360];
    const elbow = direction(root, (this.el.upper.value * Math.PI) / 180, 146);
    return [root, elbow, direction(elbow, (this.el.lower.value * Math.PI) / 180, 146)];
  }
  manualPose() {
    const pose = [
      [640, 205],
      [530, 360],
      [750, 360],
      [480, 491],
      [800, 491],
      [435, 635],
      [845, 635],
    ];
    this.joints().forEach((p, i) => (pose[1 + this.own + 2 * i] = p));
    return pose;
  }

  load() {
    if (this.loading) return this.loading;
    this.loading = Promise.all(
      this.works.map(async (art, i) => {
        const card = document.createElement("figure");
        const image = new Image();
        image.alt = art.title;
        const caption = document.createElement("figcaption");
        caption.textContent = i + 1 + " · " + art.title;
        const guide = document.createElement("canvas");
        guide.width = 360;
        guide.height = 240;
        guide.setAttribute("aria-hidden", "true");
        card.append(image, guide, caption);
        this.el.memoryWorks.append(card);
        image.src = "./assets/thumb/" + art.id + ".webp";
        try {
          await image.decode();
        } catch {
          image.src = "./assets/" + art.id + ".webp";
          try {
            await image.decode();
          } catch {
            image.hidden = true;
          }
        }
      }),
    );
    return this.loading;
  }

  enter(left, manual) {
    this.own = left ? 0 : 1;
    this.side = left ? "左" : "右";
    this.other = left ? "右" : "左";
    this.manual = manual;
    this.adjusted = false;
    const { el } = this;
    el.armControls.hidden = true;
    el.upper.value = left ? 120 : 60;
    el.lower.value = left ? 100 : 80;
    el.gallery.toggleAttribute("data-manual", manual);
    el.opponentTitle.textContent = "隊友・" + this.other + "側";
    el.memoryTip.textContent =
      "記住金色手臂的方向。你負責畫面" + this.side + "側，隊友負責" + this.other + "側。";
    el.memoryWorks.querySelectorAll("canvas").forEach((canvas, i) => {
      const points = this.works[i].pixels;
      portrait(canvas, points, points, this.own);
    });
    el.puzzleCompleted.replaceChildren(
      ...this.works.map((art, i) => {
        const slot = document.createElement("li");
        slot.textContent = String(i + 1).padStart(2, "0");
        return slot;
      }),
    );
  }

  showMemory(active) {
    const { el } = this;
    el.gallery.toggleAttribute("data-memory", active);
    el.gallery.toggleAttribute("data-active", !active);
    el.puzzleMemory.hidden = !active;
    el.stage.hidden = el.opponent.hidden = active;
    el.puzzleProgress.hidden = active;
    el.armControls.hidden = active || !this.manual;
    el.timeLabel.textContent = active ? "記憶時間" : "剩餘時間";
    window.scrollTo(0, 0);
  }

  draw(pose, now) {
    this.poses[this.own] = pose;
    if (now - this.lastDraw < 40) return;
    this.lastDraw = now;
    portrait(this.el.combined, ...this.poses, this.own);
  }

  update(completed, holding, remote) {
    const changed = completed.length > this.completed.length;
    if (this.own !== undefined) this.poses[1 - this.own] = remote;
    if (changed) {
      for (const id of completed.slice(this.completed.length)) {
        const art = this.art.get(id);
        const slot = this.el.puzzleCompleted.children[this.works.indexOf(art)];
        if (!slot) continue;
        const image = new Image();
        image.alt = slot.title = art.title;
        image.src = "./assets/thumb/" + id + ".webp";
        slot.replaceChildren(image);
        slot.className = "unlocked";
      }
      this.completed = completed;
      this.lastPoint = performance.now();
      const latest = this.art.get(completed.at(-1));
      if (latest && !this.el.puzzleProgress.hidden) {
        this.el.rewardImg.src = "./assets/thumb/" + latest.id + ".webp";
        this.el.rewardTitle.textContent = latest.title;
        this.el.reward.hidden = false;
        clearTimeout(this.rewardTimer);
        this.rewardTimer = setTimeout(() => (this.el.reward.hidden = true), 1700);
      }
    }
    const recent = this.art.get(this.completed.at(-1));
    const message =
      this.completed.length === 10
        ? "10 幅全數拼出！"
        : holding
          ? "對上了！一起保持一秒。"
          : recent && performance.now() - this.lastPoint < 2500
            ? "＋1　《" + recent.title + "》"
            : this.manual && !this.adjusted
              ? "移動金色手臂，開始一起拼畫。"
              : !remote
                ? "等待隊友的姿勢…"
                : !this.poses[this.own]
                  ? "讓金色手臂入鏡。"
                  : "金色是你，青色是隊友。試著拼出同一幅畫。";
    this.el.combined.classList.toggle("holding", !!holding);
    if (this.el.puzzleLive.textContent !== message) this.el.puzzleLive.textContent = message;
    return changed;
  }

  nextDemo() {
    return this.works.find((art) => !this.completed.includes(art.id)) || this.works.at(-1);
  }
  clear() {
    this.completed = [];
    this.poses = [null, null];
    this.manual = false;
    const { el } = this;
    for (const name of ["puzzle", "memory", "active", "manual"]) el.gallery.removeAttribute("data-" + name);
    clearTimeout(this.rewardTimer);
    el.reward.hidden = el.puzzleMemory.hidden = el.puzzleProgress.hidden = el.armControls.hidden = true;
    el.puzzleCompleted.replaceChildren();
    el.puzzleLive.textContent = "等兩人一起擺好姿勢。";
    el.timeLabel.textContent = "剩餘時間";
  }
}
