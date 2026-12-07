// Tiny synthesised sounds, no audio files: a short blip for a scan, a two-note chime for a
// sale, a low thud for a hit, a rising arpeggio for the win. Created lazily on the first user
// gesture (browsers block audio before one) and silent when that fails.
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, gain, when = 0) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const oscillator = ctx.createOscillator();
      const amp = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      amp.gain.setValueAtTime(gain, ctx.currentTime + when);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
      oscillator.connect(amp);
      amp.connect(ctx.destination);
      oscillator.start(ctx.currentTime + when);
      oscillator.stop(ctx.currentTime + when + duration);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    scan() {
      tone(880, 0.12, 'sine', 0.12);
      tone(1320, 0.18, 'sine', 0.1, 0.1);
    },
    sell() {
      tone(660, 0.1, 'triangle', 0.12);
      tone(990, 0.16, 'triangle', 0.12, 0.09);
    },
    hit() {
      tone(110, 0.25, 'sawtooth', 0.16);
    },
    win() {
      tone(523, 0.16, 'sine', 0.12);
      tone(659, 0.16, 'sine', 0.12, 0.14);
      tone(784, 0.3, 'sine', 0.12, 0.28);
    },
    pod() {
      tone(740, 0.08, 'square', 0.08);
      tone(1180, 0.12, 'sine', 0.09, 0.07);
    },
    buy() {
      tone(440, 0.09, 'triangle', 0.12);
      tone(660, 0.09, 'triangle', 0.12, 0.08);
      tone(880, 0.18, 'triangle', 0.12, 0.16);
    },
    deny() {
      tone(196, 0.16, 'sawtooth', 0.1);
    },
    warn() {
      tone(330, 0.14, 'square', 0.1);
      tone(262, 0.2, 'square', 0.1, 0.16);
    },
  };
}
