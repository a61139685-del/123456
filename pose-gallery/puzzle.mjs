import { puzzleWorks } from "./puzzle-works.mjs";

export class PuzzleDisplay {
  constructor(el, works) {
    this.el = el;
    this.works = puzzleWorks.map(id => works.get(id));
    this.art = works;
    this.completed = [];
  }

  load() {
    if (this.loading) return this.loading;
    this.loading = Promise.all(this.works.map(art => {
      const card = document.createElement("figure");
      const image = new Image();
      image.alt = art.title;
      const caption = document.createElement("figcaption");
      caption.textContent = art.title;
      card.append(image, caption);
      this.el.memoryWorks.append(card);
      image.src = "./assets/" + art.id + ".webp";
      return image.decode().catch(() => {});
    }));
    return this.loading;
  }

  enter(left) {
    this.side = left ? "左" : "右";
    this.other = left ? "右" : "左";
    this.el.opponentTitle.textContent = "隊友・" + this.other + "半";
    this.el.memoryTip.textContent = "你負責畫面" + this.side + "側的手臂，隊友負責另一側。記憶時間結束後，兩人一起把姿勢拼起來。";
  }

  showMemory(active) {
    const { el } = this;
    el.gallery.toggleAttribute("data-memory", active);
    el.puzzleMemory.hidden = !active;
    el.stage.hidden = el.opponent.hidden = active;
    el.puzzleProgress.hidden = active;
  }

  update(completed, holding) {
    const changed = completed.length > this.completed.length;
    if (changed) {
      for (const id of completed.slice(this.completed.length)) {
        const art = this.art.get(id);
        if (!art) continue;
        const item = document.createElement("li");
        const image = new Image();
        image.alt = "";
        image.src = "./assets/" + id + ".webp";
        const title = document.createElement("span");
        title.textContent = art.title;
        item.append(image, title);
        this.el.puzzleCompleted.append(item);
      }
      this.completed = completed;
    }

    const recent = this.art.get(this.completed.at(-1));
    const label = this.completed.length === this.works.length ? "10 幅全數拼出！"
      : holding ? "兩邊對上了！一起保持姿勢。"
      : recent ? "已完成《" + recent.title + "》。換一幅試試。"
      : "和隊友一起做出同一幅畫的左右姿勢。";
    if (this.el.puzzleLive.textContent !== label) this.el.puzzleLive.textContent = label;
    return changed;
  }

  nextDemo() {
    return this.works.find(art => !this.completed.includes(art.id)) || this.works.at(-1);
  }

  clear() {
    this.completed = [];
    this.el.gallery.removeAttribute("data-puzzle");
    this.el.gallery.removeAttribute("data-memory");
    this.el.puzzleMemory.hidden = this.el.puzzleProgress.hidden = true;
    this.el.puzzleCompleted.replaceChildren();
    this.el.puzzleLive.textContent = "等兩人一起擺好姿勢。";
  }
}
