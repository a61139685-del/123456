const FEATURES = [
  'browInnerUp', 'browDownLeft', 'browDownRight', 'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeWideLeft', 'eyeWideRight', 'cheekPuff', 'noseSneerLeft', 'noseSneerRight',
  'jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPucker', 'mouthFunnel',
  'mouthLeft', 'mouthRight', 'mouthPressLeft', 'mouthPressRight',
];
const SETTLE = .4;
const SAMPLE = .65;
const HOLD = .55;

export class UltimateGesture {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'neutral';
    this.neutral = null;
    this.profile = null;
    this.held = 0;
    this.active = false;
    this.cancelSample();
  }

  cancelSample() {
    this.elapsed = 0;
    this.samples = [];
  }

  get progress() {
    return Math.min(1, this.elapsed / (SETTLE + SAMPLE));
  }

  record() {
    if (this.state === 'neutral') this.state = 'recording-neutral';
    else if (this.state === 'pose' || this.state === 'different') this.state = 'recording-pose';
    this.cancelSample();
  }

  loseFace() {
    this.active = false;
    this.held = 0;
    this.cancelSample();
  }

  observe(scores, dt) {
    if (!this.state.startsWith('recording-') && !this.profile) return;
    const sample = FEATURES.map(feature => scores[feature] ?? 0);
    if (this.state.startsWith('recording-')) {
      this.elapsed += dt;
      if (this.elapsed >= SETTLE) this.samples.push(sample);
      if (this.elapsed >= SETTLE + SAMPLE) this.finishSample();
    } else {
      const match = this.profile.every(({ index, target, tolerance, change }) => {
        const current = sample[index];
        return Math.abs(target - current) <= tolerance &&
          (current - this.neutral[index]) / change >= (this.active ? .42 : .62);
      });
      this.held = match ? this.held + dt : 0;
      this.active = this.held >= HOLD;
    }
  }

  finishSample() {
    const average = FEATURES.map((_, index) =>
      this.samples.reduce((sum, sample) => sum + sample[index], 0) / this.samples.length);
    this.cancelSample();
    if (this.state === 'recording-neutral') {
      this.neutral = average;
      this.state = 'pose';
      return;
    }
    const candidates = average.map((target, index) => ({ target, index, change: target - this.neutral[index] }))
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
    const strongest = Math.abs(candidates[0].change);
    if (strongest < .17) {
      this.state = 'different';
      return;
    }
    this.profile = candidates.filter(({ change }) => Math.abs(change) >= Math.max(.13, strongest * .45))
      .slice(0, 3).map(feature => ({ ...feature, tolerance: Math.max(.16, Math.abs(feature.change) * .5) }));
    this.state = 'ready';
  }
}
