// The original musical patterns below are dedicated to the public domain under CC0 1.0.
// https://creativecommons.org/publicdomain/zero/1.0/
const THEMES = {
  meadow: {
    bpm: 112,
    bass: [48, 53, 45, 55],
    lead: [
      [72, 76, 79, 0, 76, 74, 72, 0],
      [69, 72, 77, 0, 76, 72, 69, 0],
      [72, 76, 81, 79, 76, 0, 74, 72],
      [71, 74, 79, 0, 77, 74, 71, 0],
    ],
  },
  forest: {
    bpm: 98,
    bass: [50, 46, 41, 48],
    lead: [
      [69, 0, 65, 0, 64, 65, 62, 0],
      [65, 0, 70, 0, 69, 65, 62, 0],
      [60, 0, 65, 69, 72, 0, 69, 0],
      [67, 0, 64, 62, 60, 0, 64, 0],
    ],
  },
  castle: {
    bpm: 124,
    bass: [45, 41, 50, 40],
    lead: [
      [69, 0, 72, 74, 76, 0, 72, 69],
      [65, 0, 69, 72, 77, 0, 76, 72],
      [74, 0, 77, 81, 79, 77, 74, 0],
      [71, 0, 76, 74, 71, 68, 64, 0],
    ],
  },
  boss: {
    bpm: 146,
    bass: [40, 48, 43, 47],
    lead: [
      [64, 64, 67, 0, 71, 67, 69, 0],
      [72, 0, 76, 74, 72, 67, 72, 0],
      [67, 67, 71, 74, 79, 77, 74, 71],
      [66, 69, 71, 0, 75, 71, 69, 0],
    ],
  },
};

const STEPS_PER_BAR = 8;
const LOOKAHEAD = .13;

export class BackgroundMusic {
  update(context, track) {
    const theme = THEMES[track];
    if (!theme || context?.state !== 'running') {
      this.stop();
      return;
    }

    const now = context.currentTime;
    if (this.track !== track) {
      this.stop();
      this.context = context;
      this.track = track;
      this.step = 0;
      this.nextNote = now + .035;
      this.bus = context.createGain();
      this.bus.gain.setValueAtTime(0, now);
      this.bus.gain.linearRampToValueAtTime(.72, now + .12);
      this.bus.connect(context.destination);
    }

    const interval = 30 / theme.bpm;
    if (this.nextNote < now) this.nextNote = now + .012;
    while (this.nextNote < now + LOOKAHEAD) {
      const beat = this.step % STEPS_PER_BAR;
      const bar = Math.floor(this.step / STEPS_PER_BAR);
      const bass = theme.bass[bar];
      const melody = theme.lead[bar][beat];
      if (melody) this.note(melody, this.nextNote, interval * .85, .055, 'triangle');
      if (beat === 0 || beat === 4) this.note(bass, this.nextNote, interval * 1.75, .045, 'sine');
      if (beat === 2 || beat === 6) this.note(bass + 19, this.nextNote, interval * .58, .020, 'sine');
      if (track === 'boss' && beat % 2 === 0) this.note(beat % 4 === 0 ? 31 : 37, this.nextNote, .07, .035, 'triangle');
      this.step = (this.step + 1) % (theme.lead.length * STEPS_PER_BAR);
      this.nextNote += interval;
    }
  }

  note(midi, time, duration, level, type) {
    const tone = this.context.createOscillator();
    const envelope = this.context.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), time);
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.linearRampToValueAtTime(level, time + .016);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + duration);
    tone.connect(envelope).connect(this.bus);
    tone.onended = () => {
      tone.disconnect();
      envelope.disconnect();
    };
    tone.start(time);
    tone.stop(time + duration + .015);
  }

  stop() {
    if (!this.bus) return;
    const bus = this.bus;
    const time = this.context.currentTime;
    bus.gain.cancelScheduledValues(time);
    bus.gain.setTargetAtTime(0, time, .018);
    setTimeout(() => bus.disconnect(), 110);
    this.bus = null;
    this.track = null;
  }
}
