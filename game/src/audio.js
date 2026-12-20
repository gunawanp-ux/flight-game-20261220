// audio.js — every sound is synthesised here: prop engine, wind, ring chime.
// One clear job: make noise the pilot can mute. No audio files, no network.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = "sawtooth";
      const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const wf = ctx.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 700;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      wind.connect(wf).connect(windGain).connect(ctx.destination);
      wind.start();
      return true;
    } catch { return false; }
  }
  function tone(freq, t0, dur, vol, type = "sine") {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.05);
  }
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(throttle, speed, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.06, speed / 2400) : 0, t, 0.15);
    },
    ring() { tone(880, 0, 0.28, 0.12); tone(1318, 0.09, 0.36, 0.1); },
    stall() { tone(196, 0, 0.16, 0.07, "square"); },
    thud() { tone(64, 0, 0.5, 0.22, "triangle"); tone(48, 0.05, 0.7, 0.18, "sine"); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.42, 0.11)); },
  };
}
