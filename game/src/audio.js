// Teluk Senja Grand Prix — sound: a WebAudio engine hum that follows speed,
// skid and boost whooshes, countdown beeps, lap chimes and a winner fanfare.
// No audio files: every sound is synthesized, so the game stays offline.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let unlocked = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 500;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch { ctx = null; }
    return ctx;
  }

  function beep(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure() || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  return {
    unlock() {
      if (!ensure() || unlocked) return;
      unlocked = true;
      if (ctx.state === 'suspended') ctx.resume();
    },
    engine(speedPct, boosting, offRoad) {
      if (!ensure() || muted || !unlocked) {
        if (engineGain) engineGain.gain.value = 0;
        return;
      }
      const target = 0.05 + speedPct * 0.09 + (boosting ? 0.03 : 0);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedPct * 165 + (boosting ? 40 : 0), ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(400 + speedPct * 1400, ctx.currentTime, 0.1);
      if (offRoad && speedPct > 0.3) noiseBurst(0.08, 0.05, 300);
    },
    engineOff() {
      if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    countBeep(go) {
      beep(go ? 880 : 440, go ? 0.4 : 0.18, 'square', 0.16);
    },
    lapBeep() {
      beep(660, 0.12, 'sine', 0.2);
      beep(880, 0.2, 'sine', 0.2, 0.12);
    },
    bump() {
      noiseBurst(0.12, 0.25, 180);
      beep(90, 0.12, 'sine', 0.25);
    },
    boost() {
      noiseBurst(0.5, 0.2, 2400);
      beep(220, 0.4, 'sawtooth', 0.1);
    },
    overtake() {
      beep(990, 0.1, 'sine', 0.14);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.28, 'triangle', 0.2, i * 0.16));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return !muted;
    },
    get soundOn() { return !muted; },
  };
}
