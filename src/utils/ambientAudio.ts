import { AmbientMode } from "../types";

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let activeNodes: AudioNode[] = [];
let lfoTimer: number | null = null;

function ensureContext(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) ctx = new Ctx();
    }
    if (ctx && ctx.state === "suspended") {
      void ctx.resume();
    }
    return ctx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(audioCtx: AudioContext, type: "pink" | "brown"): AudioBuffer {
  const sampleRate = audioCtx.sampleRate;
  const length = sampleRate * 4;
  const buffer = audioCtx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (type === "pink") {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
  } else {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 0.42;
    }
  }
  return buffer;
}

export function stopAmbient() {
  if (lfoTimer !== null) {
    window.clearInterval(lfoTimer);
    lfoTimer = null;
  }
  for (const node of activeNodes) {
    try {
      if ("stop" in node && typeof (node as AudioScheduledSourceNode).stop === "function") {
        (node as AudioScheduledSourceNode).stop();
      }
      node.disconnect();
    } catch {
      // ignora ao parar nós já encerrados
    }
  }
  activeNodes = [];
  if (masterGain) {
    try {
      masterGain.disconnect();
    } catch {
      // ignora
    }
    masterGain = null;
  }
}

export function setAmbientVolume(volume: number) {
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)) * 0.5, ctx.currentTime, 0.08);
  }
}

export function startAmbient(mode: AmbientMode, volume: number) {
  stopAmbient();
  const audioCtx = ensureContext();
  if (!audioCtx) return;

  masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0, Math.min(1, volume)) * 0.5, audioCtx.currentTime);
  masterGain.connect(audioCtx.destination);

  if (mode === "rain" || mode === "brown" || mode === "arctic") {
    const src = audioCtx.createBufferSource();
    src.buffer = createNoiseBuffer(audioCtx, mode === "brown" ? "brown" : "pink");
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    if (mode === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 950;
      filter.Q.value = 0.55;
    } else if (mode === "brown") {
      filter.type = "lowpass";
      filter.frequency.value = 340;
      filter.Q.value = 0.7;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 520;
      filter.Q.value = 1.6;
      let phase = 0;
      lfoTimer = window.setInterval(() => {
        if (!ctx) return;
        phase += 0.12;
        const nextFreq = 440 + Math.sin(phase) * 200;
        filter.frequency.setTargetAtTime(nextFreq, ctx.currentTime, 0.25);
      }, 250);
    }

    src.connect(filter);
    filter.connect(masterGain);
    src.start();
    activeNodes.push(src, filter);
    return;
  }

  // Modo Lo-fi Pad: acorde Fmaj7 quente com leve movimento harmônico
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 620;
  filter.connect(masterGain);
  activeNodes.push(filter);

  const chordFreqs = [174.61, 220.0, 261.63, 329.63]; // F3, A3, C4, E4
  for (const f of chordFreqs) {
    const osc = audioCtx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = f;
    osc.detune.value = (Math.random() - 0.5) * 8;

    const oscGain = audioCtx.createGain();
    oscGain.gain.value = 0.11;

    osc.connect(oscGain);
    oscGain.connect(filter);
    osc.start();
    activeNodes.push(osc, oscGain);
  }
}
