// MediaPipe joints in order from each knuckle to its fingertip.
const fingers = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const minus = (a, b) => a.map((v, i) => v - b[i]);
const magnitude = p => Math.hypot(...p);
const distance = (a, b) => magnitude(minus(a, b));

function cosine(a, b) {
  const denominator = magnitude(a) * magnitude(b);
  return denominator > .000001 ? a.reduce((sum, n, i) => sum + n * b[i], 0) / denominator : 0;
}

export function handNumber(landmarks) {
  if (landmarks?.length !== 21) return null;
  const points = landmarks.map(({ x, y, z }) => [x, y, z]);
  const wrist = points[0];
  const palm = distance(wrist, points[9]);
  if (palm < .000001) return null;

  const states = fingers.map(ids => {
    const [base, pip, dip, tip] = ids.map(i => points[i]);
    const straight = cosine(minus(pip, base), minus(tip, pip));
    const distal = cosine(minus(dip, pip), minus(tip, dip));
    const reach = (distance(wrist, tip) - distance(wrist, pip)) / palm;
    if (straight > .78 && distal > .65 && reach > .17) return true;
    if (straight < .42 || distal < .25 || reach < .035) return false;
    return null;
  });
  if (states.includes(null)) return null;

  const [index, middle, ring, pinky] = states;
  if (index && middle && ring && !pinky) return 3;
  if (!index && middle && ring && pinky) return 3;
  if (!index || ring || pinky) return null;

  // A wide, straight thumb with index and middle is another common way to show 3.
  const thumbStraight = cosine(minus(points[3], points[2]), minus(points[4], points[3]));
  const thumbSpread = distance(points[4], points[17]) / palm;
  const thumbRaised = thumbStraight > .77 && thumbSpread > .92;
  if (middle) return thumbRaised ? 3 : 2;
  return thumbRaised ? null : 1;
}

export class AnswerHold {
  constructor() { this.reset(); }

  reset() {
    this.armed = false;
    this.clearSince = null;
    this.number = null;
    this.since = 0;
    this.samples = 0;
    this.last = -Infinity;
  }

  update(number, now) {
    if (now - this.last > 320) {
      this.number = null;
      this.clearSince = null;
    }
    this.last = now;
    if (number === null) {
      this.number = null;
      if (this.clearSince === null) this.clearSince = now;
      if (now - this.clearSince >= 230) this.armed = true;
      return { number: null, progress: 0 };
    }
    this.clearSince = null;
    if (!this.armed) return { number: null, progress: 0 };
    if (number !== this.number) {
      this.number = number;
      this.since = now;
      this.samples = 0;
    }
    this.samples++;
    const progress = Math.min(1, (now - this.since) / 650);
    const submit = progress === 1 && this.samples >= 5;
    if (submit) this.reset();
    return { number, progress, submit };
  }
}
