// Small WebAudio synth: chimes, sword whoosh, bell, hits and a toggleable ambient pad.
// Audio is only created after the first user gesture; every call is guarded.

export function createAudio() {
  let ctx = null;
  let ambientOn = false;
  let ambientNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = 0, delay = 0) {
    const c = ensure();
    if (!c) return;
    try {
      if (c.state === 'suspended') c.resume().catch(() => {});
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* audio unavailable */ }
  }

  function noiseBurst(dur, vol = 0.08, cutoff = 1400) {
    const c = ensure();
    if (!c) return;
    try {
      const n = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, n, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filt = c.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = cutoff;
      const gain = c.createGain();
      gain.gain.value = vol;
      src.connect(filt).connect(gain).connect(c.destination);
      src.start();
    } catch { /* audio unavailable */ }
  }

  function stopAmbient() {
    if (!ambientNodes) return;
    try {
      const { oscs, gain } = ambientNodes;
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      setTimeout(() => {
        for (const o of oscs) { try { o.stop(); } catch { /* already stopped */ } }
      }, 600);
    } catch { /* ignore */ }
    ambientNodes = null;
  }

  function startAmbient() {
    const c = ensure();
    if (!c) return;
    try {
      if (c.state === 'suspended') c.resume().catch(() => {});
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(gain).connect(c.destination);
      const oscs = [];
      for (const f of [110, 164.81, 220, 246.94]) {
        const o = c.createOscillator();
        o.type = f < 150 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 10;
        o.connect(filter);
        o.start();
        oscs.push(o);
      }
      gain.gain.setTargetAtTime(0.028, c.currentTime, 0.5);
      ambientNodes = { oscs, gain };
    } catch { ambientNodes = null; }
  }

  return {
    unlock() { ensure(); },
    isAmbientOn() { return ambientOn; },
    toggleAmbient() {
      ambientOn = !ambientOn;
      if (ambientOn) startAmbient(); else stopAmbient();
      return ambientOn;
    },
    pickup() {
      tone(660, 0.13, 'sine', 0.11);
      tone(990, 0.20, 'sine', 0.09, 0, 0.08);
      tone(1320, 0.26, 'triangle', 0.05, 0, 0.16);
    },
    sword() {
      noiseBurst(0.16, 0.09, 2200);
      tone(340, 0.14, 'sawtooth', 0.04, 130);
    },
    hit() {
      tone(190, 0.16, 'square', 0.07, 70);
      noiseBurst(0.09, 0.06, 900);
    },
    hurt() {
      tone(220, 0.22, 'sawtooth', 0.09, 90);
    },
    quest() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, 0.30, 'triangle', 0.09, 0, i * 0.11));
    },
    bell() {
      tone(220, 1.8, 'sine', 0.16, 218);
      tone(440, 1.6, 'sine', 0.09, 436, 0.02);
      tone(659.25, 1.2, 'triangle', 0.05, 655, 0.04);
      tone(880, 0.9, 'sine', 0.03, 875, 0.06);
    },
    fire() {
      noiseBurst(0.35, 0.07, 1600);
      tone(320, 0.25, 'triangle', 0.06, 620);
    },
    step() {
      noiseBurst(0.05, 0.025, 600);
    },
  };
}
