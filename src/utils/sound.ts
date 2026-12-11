let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq: number, startOffset: number, duration: number, gainPeak = 0.08, type: OscillatorType = "sine") {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPomodoroBell() {
  playTone(784, 0, 0.45, 0.09, "sine");
  playTone(1046.5, 0.16, 0.55, 0.09, "sine");
  playTone(1318.5, 0.34, 0.7, 0.07, "triangle");
}

export function playReminderChime() {
  playTone(880, 0, 0.3, 0.08, "sine");
  playTone(1174.66, 0.15, 0.45, 0.08, "sine");
}

export function playAgentDoneChime() {
  playTone(659.25, 0, 0.25, 0.06, "sine");
  playTone(987.77, 0.12, 0.38, 0.07, "sine");
}
