// Sundown Circuit's sounds, all synthesized with WebAudio — no audio files, no network.
// An engine hum that follows the player's speed, a chime when a lap completes, a whoosh on
// a boost pad and a short fanfare at the finish. Everything is silent until the player
// presses a key or clicks (browsers block audio before a gesture), and M mutes it.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, seconds, type, volume, when = 0) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      const start = ctx.currentTime + when;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Call on the first user gesture so the browser allows audio. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine pitch follows speed: 0 (idle) to 1 (flat out). */
    engine(ratio) {
      if (!ctx || muted || !engine) return;
      try {
        engine.frequency.value = 55 + ratio * 165;
        engineGain.gain.value = 0.028 + ratio * 0.03;
      } catch {
        // Ignore.
      }
    },
    lap() {
      tone(660, 0.16, 'sine', 0.16);
      tone(990, 0.24, 'sine', 0.16, 0.12);
    },
    boost() {
      tone(320, 0.3, 'triangle', 0.12);
      tone(640, 0.3, 'triangle', 0.1, 0.08);
    },
    bump() {
      tone(140, 0.12, 'square', 0.1);
    },
    finish() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.35, 'sine', 0.18, i * 0.14));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
