const FEATURES = [
  'browInnerUp', 'browDownLeft', 'browDownRight', 'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeWideLeft', 'eyeWideRight', 'cheekPuff', 'noseSneerLeft', 'noseSneerRight',
  'jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPucker', 'mouthFunnel',
  'mouthLeft', 'mouthRight', 'mouthPressLeft', 'mouthPressRight',
];
const SETTLE = .4;
const SAMPLE = .65;
const RELEASE = .18;
const HOLD = .7;
const BLINK_HOLD = .85;
const REGULAR_CONTROLS = new Set(['jawOpen', 'mouthSmileLeft', 'mouthSmileRight']);
const controlIndices = FEATURES.flatMap((feature, index) => REGULAR_CONTROLS.has(feature) ? [index] : []);

function median(values) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

export class UltimateGesture {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'neutral';
    this.neutral = null;
    this.profile = null;
    this.disarm();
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
    else if (['pose', 'different', 'conflict'].includes(this.state)) this.state = 'recording-pose';
    this.cancelSample();
  }

  disarm() {
    this.armed = false;
    this.active = false;
    this.held = 0;
    this.relaxed = 0;
  }

  loseFace() {
    this.disarm();
    this.cancelSample();
  }

  observe(scores, dt, canTrigger) {
    if (!this.state.startsWith('recording-') && !this.profile) return;
    const sample = FEATURES.map(feature => scores[feature] ?? 0);
    if (this.state.startsWith('recording-')) {
      this.elapsed += dt;
      if (this.elapsed >= SETTLE) this.samples.push(sample);
      if (this.elapsed >= SETTLE + SAMPLE) this.finishSample();
      return;
    }
    if (!canTrigger) {
      this.disarm();
      return;
    }
    this.active = false;
    const { cues, controlLimits, hold } = this.profile;
    if (!this.armed) {
      const released = cues.every(({ index, start, change }) => sample[index] <= start + change * .42);
      this.relaxed = released ? this.relaxed + dt : 0;
      this.armed = this.relaxed >= RELEASE;
      return;
    }
    const match = cues.every(({ index, threshold }) => sample[index] >= threshold) &&
      controlLimits.every(({ index, max }) => sample[index] <= max);
    this.held = match ? this.held + dt : 0;
    if (this.held >= hold) {
      this.disarm();
      this.active = true;
    }
  }

  finishSample() {
    const typical = FEATURES.map((_, index) => median(this.samples.map(sample => sample[index])));
    const spread = FEATURES.map((_, index) => median(this.samples.map(sample => Math.abs(sample[index] - typical[index]))));
    this.cancelSample();
    if (this.state === 'recording-neutral') {
      this.neutral = typical;
      this.state = 'pose';
      return;
    }
    const strongestControl = Math.max(...controlIndices.map(index => typical[index] - this.neutral[index]));
    const candidates = typical.map((target, index) => ({ start: this.neutral[index], index, change: target - this.neutral[index] }))
      .filter(({ index, change }) => !REGULAR_CONTROLS.has(FEATURES[index]) && change >= Math.max(.18, spread[index] * 3))
      .sort((a, b) => b.change - a.change);
    const strongest = candidates[0]?.change ?? 0;
    if (strongest < .18 || (strongestControl >= .24 && strongest < .26)) {
      this.state = strongestControl >= .18 ? 'conflict' : 'different';
      return;
    }

    const cues = candidates.filter(({ change }) => change >= strongest * .6).slice(0, 3)
      .map(cue => ({ ...cue, threshold: cue.start + Math.max(cue.change * .68, cue.change - .19) }));
    const controlLimits = controlIndices.map(index => ({
      index, max: Math.max(typical[index] + .18, this.neutral[index] + .24),
    }));
    const usesBlink = cues.some(({ index }) => FEATURES[index].startsWith('eyeBlink'));
    this.profile = { cues, controlLimits, hold: usesBlink ? BLINK_HOLD : HOLD };
    this.state = 'ready';
  }
}
