const sounds = {
  count: [[52, 0, .09]], go: [[60, 0, .12], [67, .09, .18]],
  jump: [[60, 0, .07], [69, .035, .10]], gem: [[79, 0, .07], [86, .045, .11]],
  skill: [[60, 0, .13], [72, .055, .15], [79, .09, .17]],
  hurt: [[49, 0, .12], [39, .07, .19]], checkpoint: [[60, 0, .12], [64, .08, .13], [67, .16, .20]],
  clear: [[67, 0, .12], [71, .08, .13], [76, .16, .20]],
  boss: [[51, 0, .23], [46, .12, .28], [41, .25, .35]],
  rescue: [[67, 0, .13], [72, .06, .14], [76, .12, .16], [79, .18, .23]],
  shield: [[75, 0, .08], [68, .055, .17]],
  victory: [[60, 0, .20], [64, .14, .16], [67, .26, .16], [72, .38, .33], [76, .52, .35]],
};

export class Sound {
  constructor() {
    try { this.enabled = localStorage.getItem('face-quest-audio') !== 'off'; }
    catch { this.enabled = true; }
  }

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    try {
      this.context ??= new AudioContext();
      this.context.resume().catch(() => {});
    } catch {
      this.context = null;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('face-quest-audio', this.enabled ? 'on' : 'off'); } catch {}
    if (this.enabled) this.unlock();
    else this.context?.suspend().catch(() => {});
  }

  play(name, combo) {
    if (!this.enabled || this.context?.state !== 'running' || !sounds[name]) return;
    const context = this.context;
    for (const [note, offset, duration] of sounds[name]) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      const time = context.currentTime + offset;
      tone.type = name === 'hurt' || name === 'boss' ? 'triangle' : 'sine';
      const pitch = name === 'gem' && combo ? [0, 2, 4, 5, 7, 9, 11, 12][Math.min(combo - 1, 7)] : 0;
      tone.frequency.value = 440 * Math.pow(2, (note + pitch - 69) / 12);
      volume.gain.setValueAtTime(.001, time);
      volume.gain.exponentialRampToValueAtTime(.12, time + .018);
      volume.gain.exponentialRampToValueAtTime(.001, time + duration);
      tone.connect(volume).connect(context.destination);
      tone.start(time);
      tone.stop(time + duration + .015);
    }
  }
}
