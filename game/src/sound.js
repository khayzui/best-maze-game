// Synthesised WebAudio sounds — no audio files. A soft two-note motif for
// pickups, a chime arpeggio for keys and the gate, a low thud for guardian
// touches, and a short fanfare for a cleared chamber. Everything is lazy:
// the context is created on the first user gesture.

export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, at, dur, type = 'sine', gain = 0.16, slideTo = null) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    const start = ac.currentTime + at;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    coin() { tone(988, 0, 0.09, 'sine', 0.12); tone(1319, 0.06, 0.14, 'sine', 0.12); },
    key() { tone(659, 0, 0.12, 'triangle', 0.16); tone(880, 0.09, 0.12, 'triangle', 0.16); tone(1175, 0.18, 0.2, 'triangle', 0.16); },
    lantern() { tone(523, 0, 0.16, 'sine', 0.13, 784); },
    gateOpen() { tone(392, 0, 0.3, 'triangle', 0.15); tone(523, 0.12, 0.3, 'triangle', 0.15); tone(784, 0.24, 0.42, 'triangle', 0.16); },
    hit() { tone(160, 0, 0.22, 'sawtooth', 0.14, 70); },
    step() { tone(190 + Math.random() * 30, 0, 0.04, 'sine', 0.025); },
    win() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, 'triangle', 0.16));
      tone(1319, 0.7, 0.5, 'sine', 0.14);
    },
    lose() { tone(330, 0, 0.3, 'triangle', 0.15, 220); tone(220, 0.25, 0.5, 'triangle', 0.15, 110); },
    click() { tone(700, 0, 0.06, 'sine', 0.08); },
  };
}
