import { BackgroundMusic } from './music.mjs';

const sounds = {
  select: [[72, 0, .055], [79, .045, .085]],
  count: [[52, 0, .09]], go: [[60, 0, .12], [67, .09, .18]],
  jump: [[60, 0, .07], [69, .035, .10]], gem: [[79, 0, .07], [86, .045, .11]],
  skill: [[60, 0, .13], [72, .055, .15], [79, .09, .17]],
  ultimate: [[48, 0, .31], [60, 0, .23], [67, .08, .27], [72, .16, .31], [76, .23, .33], [84, .33, .46]],
  hurt: [[49, 0, .12], [39, .07, .19]], checkpoint: [[60, 0, .12], [64, .08, .13], [67, .16, .20]],
  clear: [[67, 0, .12], [71, .08, .13], [76, .16, .20]],
  boss: [[51, 0, .23], [46, .12, .28], [41, .25, .35]],
  rescue: [[67, 0, .13], [72, .06, .14], [76, .12, .16], [79, .18, .23]],
  shield: [[75, 0, .08], [68, .055, .17]],
  spring: [[55, 0, .06], [67, .035, .08], [79, .075, .14]],
  crack: [[48, 0, .07], [43, .04, .08]],
  chest: [[72, 0, .10], [76, .06, .11], [79, .12, .13], [84, .185, .21]],
  victory: [[60, 0, .20], [64, .14, .16], [67, .26, .16], [72, .38, .33], [76, .52, .35]],
};

const EFFECTS_KEY = 'face-quest-audio';
const MUSIC_KEY = 'face-quest-music';

function readPreference(key) {
  try { return localStorage.getItem(key) !== 'off'; }
  catch { return true; }
}

function savePreference(key, enabled) {
  try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
}

export class Sound {
  constructor() {
    this.enabled = readPreference(EFFECTS_KEY);
    this.musicEnabled = readPreference(MUSIC_KEY);
    this.music = new BackgroundMusic();
  }

  unlock() {
    if ((!this.enabled && !this.musicEnabled) || !window.AudioContext) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
    } catch {
      this.context = null;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    savePreference(EFFECTS_KEY, this.enabled);
    if (this.enabled) this.unlock();
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    savePreference(MUSIC_KEY, this.musicEnabled);
    if (this.musicEnabled) this.unlock();
    else this.music.stop();
  }

  updateMusic(track) {
    this.music.update(this.context, this.musicEnabled ? track : null);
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
