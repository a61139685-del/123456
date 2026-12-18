const notes = {
  tick: [[79, 0, .13]],
  match: [[67, 0, .24], [72, .10, .34], [76, .21, .50]],
  correct: [[72, 0, .20], [76, .08, .24], [79, .16, .34], [84, .26, .46]],
  reveal: [[67, 0, .26], [64, .13, .42]],
  next: [[60, 0, .16], [65, .08, .25]],
};

function enabled(key) {
  try { return localStorage.getItem("pose-gallery-" + key) !== "off"; }
  catch { return true; }
}

function remember(key, value) {
  try { localStorage.setItem("pose-gallery-" + key, value ? "on" : "off"); }
  catch { /* The session still works without storage. */ }
}

export function galleryAudio(musicButton, effectsButton) {
  let musicOn = enabled("music");
  let effectsOn = enabled("effects");
  let active = false;
  let music, context, effectsGain;

  function sync() {
    musicButton.setAttribute("aria-pressed", String(musicOn));
    effectsButton.setAttribute("aria-pressed", String(effectsOn));
  }

  function updateMusic() {
    if (active && musicOn && !document.hidden) {
      if (!music) {
        music = new Audio(new URL("./assets/bach-prelude-bwv846.mp3", import.meta.url));
        music.loop = true;
      }
      music.play().catch(() => { /* A later click can unlock playback. */ });
    } else {
      music?.pause();
    }
  }

  function unlockEffects() {
    if (!effectsOn) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!context) {
      try {
        context = new AudioContext();
        effectsGain = context.createGain();
        effectsGain.gain.value = 1;
        effectsGain.connect(context.destination);
      } catch { return; }
    }
    if (context.state !== "running") context.resume().catch(() => {});
  }

  function play(name) {
    if (!effectsOn || !active || document.hidden || context?.state !== "running" || !effectsGain) return;
    const now = context.currentTime;
    for (const [midi, delay, duration] of notes[name]) {
      const start = now + delay;
      const frequency = 440 * 2 ** ((midi - 69) / 12);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(name === "correct" ? .072 : .054, start + .018);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      envelope.connect(effectsGain);
      for (const [ratio, level] of [[1, 1], [2, .18]]) {
        const oscillator = context.createOscillator();
        const harmonic = context.createGain();
        oscillator.frequency.value = frequency * ratio;
        harmonic.gain.value = level;
        oscillator.connect(harmonic).connect(envelope);
        oscillator.onended = () => {
          oscillator.disconnect();
          harmonic.disconnect();
          if (ratio === 2) envelope.disconnect();
        };
        oscillator.start(start);
        oscillator.stop(start + duration);
      }
    }
  }

  musicButton.addEventListener("click", () => {
    musicOn = !musicOn;
    remember("music", musicOn);
    sync();
    updateMusic();
  });
  effectsButton.addEventListener("click", () => {
    effectsOn = !effectsOn;
    remember("effects", effectsOn);
    sync();
    if (effectsGain) effectsGain.gain.value = Number(active && effectsOn);
    unlockEffects();
  });
  document.addEventListener("visibilitychange", updateMusic);
  sync();
  return {
    start() {
      active = true;
      updateMusic();
      unlockEffects();
      if (effectsGain) effectsGain.gain.value = Number(effectsOn);
    },
    stop() {
      active = false;
      updateMusic();
      if (effectsGain) effectsGain.gain.value = 0;
    },
    play,
  };
}
