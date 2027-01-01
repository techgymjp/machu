// 石を積む音、雨、土の流れる音。すべて計算で作る
let c, out, rain, noise; const env = (g, t, a, v, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + a + d); };
export const snd = {
  get c() { return c; },
  start() { if (c) { c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; c = new A(); c.resume(); out = c.createDynamicsCompressor(); out.connect(c.destination); noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.4; rain = c.createGain(); rain.gain.value = 0; s.connect(f).connect(rain).connect(out); s.start(); },
  rain(v) { if (c) rain.gain.setTargetAtTime(v * 0.10, c.currentTime, 0.6); },
  hit(type, f, q, v, d, a = 0.002) { if (!c) return; const t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; env(g, t, a, v, d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + a + d + 0.05); },
  stone() { const f = 500 + Math.random() * 900; this.hit('bandpass', f, 7, 0.9, 0.07); this.hit('bandpass', f * 2.7, 9, 0.35, 0.04); },
  slide() { this.hit('lowpass', 190, 0.6, 0.8, 1.5, 0.25); },
  tone(f, v, d, w = 0) { if (!c) return; const t = c.currentTime + w, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; env(g, t, 0.02, v, d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.1); },
  saved() { this.tone(587, 0.10, 0.7); this.tone(880, 0.07, 0.9, 0.08); },
  done() { [220, 293.7, 440, 587.3, 740, 880].forEach((f, i) => this.tone(f, 0.09, 4, i * 0.16)); },
};
