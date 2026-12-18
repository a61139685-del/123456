const swap = [0, 2, 1, 4, 3, 6, 5];
const weights = [1, 1, 1.2, 1.2, .65];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const length = ([x, y]) => Math.hypot(x, y);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const angle = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b)) * 180 / Math.PI;
export const ease = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
export const mirroredPoints = points => swap.map(i => [1 - points[i][0], points[i][1]]);

function signature([nose, ls, rs, le, re, lw, rw]) {
  const center = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  const across = sub(rs, ls);
  const down = [-across[1], across[0]];
  const width2 = dot(across, across);
  return {
    angles: [Math.abs(angle(sub(ls, le), sub(lw, le))),
      Math.abs(angle(sub(rs, re), sub(rw, re))), angle(down, sub(le, ls)),
      angle(down, sub(re, rs)), angle([across[1], -across[0]], sub(nose, center))],
    wrists: [lw, rw].map(w => [dot(sub(w, center), across) / width2, dot(sub(w, center), down) / width2]),
  };
}

export function prepare(works) {
  return works.map(art => {
    const xy = Array.from({ length: 7 }, (_, i) => art.points.slice(i * 2, i * 2 + 2).map(n => n / 1000));
    const scaled = points => points.map(([x, y]) => [x * art.pointSize[0], y * art.pointSize[1]]);
    const pixels = scaled(xy);
    return { ...art, xy, pixels, codes: [signature(pixels), signature(scaled(mirroredPoints(xy)))] };
  });
}

export function bestMatch(points, works) {
  const { angles, wrists } = signature(points);
  let best = { score: Infinity };
  for (const art of works) {
    art.codes.forEach((ref, i) => {
      const angular = angles.reduce((sum, value, j) =>
        sum + weights[j] * Math.abs((value - ref.angles[j] + 540) % 360 - 180), 0) / 5.05;
      const hand = wrists.reduce((sum, wrist, j) => sum + length(sub(wrist, ref.wrists[j])), 0) / 2;
      const score = .82 * angular + Math.min(20, 15 * hand);
      if (score < best.score) best = { art, mirrored: !!i, score };
    });
  }
  return best;
}

function normalize(pose) {
  if (!pose) return null;
  const width = length(sub(pose[2], pose[1]));
  if (width < 26) return null;
  const center = [(pose[1][0] + pose[2][0]) / 2, (pose[1][1] + pose[2][1]) / 2];
  return pose.map(point => sub(point, center).map(n => n / width));
}

function distance(a, b) {
  return Math.max(...a.slice(3).map((p, i) => length(sub(p, b[i + 3]))));
}

export class Round {
  constructor(pose, demo = false) {
    this.start = normalize(pose);
    this.moved = demo;
    this.anchor = null;
    this.frames = [];
    this.since = 0;
    this.match = null;
  }

  update(pose, time, works) {
    const point = normalize(pose);
    if (time-this.lastSample>360) this.anchor=null;
    this.lastSample=time;
    if (!point) {
      this.anchor = null;
      this.frames.length = 0;
      return 0;
    }
    if (!this.start) {
      this.start = point;
      this.moved ||= Math.min(point[5][1], point[6][1]) < .55;
    }
    if (!this.moved) this.moved = distance(point, this.start) > .22;
    if (!this.moved) return 0;

    if (!this.anchor || distance(point, this.anchor) > .19) {
      this.anchor = point;
      this.since = time;
      this.frames.length = 0;
    }
    this.frames.push(point);
    if (this.frames.length > 60) this.frames.shift();
    const progress = Math.min(1, (time - this.since) / 1000);
    if (progress >= 1 && this.frames.length >= 3) {
      const average = point.map((_, i) => [0, 1].map(j =>
        this.frames.reduce((sum, p) => sum + p[i][j], 0) / this.frames.length));
      this.match = bestMatch(average, works);
    }
    return progress;
  }
}

export function demoPose(art, time, canvas) {
  const center = [(art.pixels[1][0] + art.pixels[2][0]) / 2, (art.pixels[1][1] + art.pixels[2][1]) / 2];
  const shifted = art.pixels.map(p => sub(p, center));
  const scale = Math.min(230 / length(sub(shifted[2], shifted[1])),
    510 / Math.max(1, ...shifted.map(p => Math.abs(p[0]))),
    310 / Math.max(1, ...shifted.map(p => Math.abs(p[1]))));
  return shifted.map(([x, y], i) => {
    const target = canvas.height / 2 + y * scale;
    const rest = i < 3 ? target : Math.max(target, canvas.height * (i < 5 ? .72 : .91));
    return [canvas.width / 2 + x * scale, rest + (target - rest) * ease(time / 850)];
  });
}
