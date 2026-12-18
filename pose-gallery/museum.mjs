const symbols = {
  museum: "M2 8l10-6 10 6v1H2z M3 19h18M1 22h22 M5 11v6m4-6v6m6-6v6m4-6v6M11 6h2",
  music:
    "M9 18V5l12-3v13M9 9l12-3M9 18a3.5 2.8 0 1 1-7 0a3.5 2.8 0 1 1 7 0 M21 15a3.5 2.8 0 1 1-7 0a3.5 2.8 0 1 1 7 0",
  volume: "M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14",
  frames: "M2 5q5-2 10 1q5-3 10-1v14q-5-2-10 1q-5-3-10-1z M12 6v14",
  clock: "M21 14a9 9 0 1 1-18 0a9 9 0 1 1 18 0M9 1h6m-3 0v4m7 2 2-2M12 8v6l4 2",
  duo: "M13 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0M2 20a7 6 0 0 1 14 0M16 4a4 4 0 0 1 0 8m1 2q5 1 5 6",
  puzzle: "M3 3h7v2a2 2 0 1 0 4 0V3h7v7h-2a2 2 0 1 0 0 4h2v7h-7v-2a2 2 0 1 0-4 0v2H3v-7h2a2 2 0 1 0 0-4H3z",
  camera: "M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0a4 4 0 1 1 8 0",
  play: "M6 3v18l14-9z",
  back: "M21 12H3m7-7-7 7 7 7",
  forward: "M3 12h18m-7-7 7 7-7 7",
  expand: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  close: "M5 5l14 14M19 5 5 19",
  hand: "M7 14V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6q-4 0-6-3l-5-7q1-3 5 2",
};
export function source(art) {
  return art.url.startsWith("https:")
    ? "https://www.metmuseum.org/art/collection/search/12127"
    : "https://commons.wikimedia.org/wiki/File:" + art.url.split("/").pop();
}
export function museum(el, works) {
  for (const node of document.querySelectorAll("[data-icon]")) {
    node.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + symbols[node.dataset.icon] + '"/></svg>';
  }
  const pieces = [...works].sort((a, b) => Number(b.id === "swing") - Number(a.id === "swing"));
  let index = 0;
  function turn(offset) {
    index = (index + pieces.length + offset) % pieces.length;
    const art = pieces[index];
    el.plateNumber.textContent = String(index + 1).padStart(2, "0");
    el.coverTitle.textContent = el.featured.alt = art.title;
    el.coverCredit.textContent = art.credit;
    el.featured.src = "./assets/" + art.id + ".webp";
    el.featured.style.objectPosition = art.id === "swing" ? "50% 56%" : "50% 34%";
  }
  el.prevWork.onclick = () => turn(-1);
  el.nextWork.onclick = () => turn(1);
  const key = "pose-gallery-album-v1";
  function read() {
    try {
      return new Set(JSON.parse(localStorage.getItem(key) || "[]"));
    } catch {
      return new Set();
    }
  }
  const saved = read();
  function collect(ids) {
    for (const id of [...read(), ...ids]) saved.add(id);
    el.total.textContent = saved.size + " / 20";
    if (ids.length)
      try {
        localStorage.setItem(key, JSON.stringify([...saved]));
      } catch {}
  }
  collect([]);
  function show(art, back = false) {
    el.shelf.hidden = true;
    el.detail.hidden = false;
    el.backAlbum.hidden = !back;
    el.museumTitle.textContent = el.large.alt = art.title;
    el.large.src = "./assets/" + art.id + ".webp";
    el.artist.textContent = art.credit;
    el.origin.href = source(art);
    if (!el.museum.open) el.museum.showModal();
    el.museum.scrollTop = 0;
    el.dismiss.focus({ preventScroll: true });
  }
  function cards(grid, list, completed) {
    grid.replaceChildren();
    for (const art of list) {
      const card = document.createElement("button");
      card.type = "button";
      const img = new Image();
      img.src = "./assets/thumb/" + art.id + ".webp";
      img.alt = "";
      card.append(img, document.createTextNode(art.title));
      if (completed.has(art.id)) {
        const stamp = document.createElement("span");
        stamp.textContent = grid === el.album ? "藏" : "成";
        card.append(stamp);
      }
      card.onclick = () => show(art, grid === el.album);
      grid.append(card);
    }
  }
  el.collection.onclick = el.backAlbum.onclick = () => {
    collect([]);
    el.museumTitle.textContent = "我的畫冊 · " + el.total.textContent;
    el.shelf.hidden = false;
    el.detail.hidden = true;
    cards(el.album, pieces, saved);
    if (!el.museum.open) el.museum.showModal();
    el.museum.scrollTop = 0;
  };
  el.inspect.onclick = () => show(pieces[index]);
  el.dismiss.onclick = () => el.museum.close();
  return { show, collect, cards };
}
