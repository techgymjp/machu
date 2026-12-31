// 音はすべてその場で合成する（録音や既存の曲は使わない）
export class Sound {
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(); c.resume();
    this.out = c.createGain(); this.out.connect(c.destination);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.windF = this.loop('bandpass', 420, 1.6); this.windF2 = this.loop('bandpass', 1300, 9);
    this.rubF = this.loop('bandpass', 2600, 0.8);
  }
  loop(type, freq, q) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out); s.start(0, Math.random() * 2); return { f, g };
  }
  // 光の合計に合わせた風。すき間が細いほど、笛のように高くなる
  wind(flux) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, w = 0.8 + 0.2 * Math.sin(t * 1.7) * Math.sin(t * 0.63);
    const set = (p, v) => p.setTargetAtTime(v, t, 0.05);
    set(this.windF.g.gain, flux > 0 ? (0.03 + 0.12 * flux) * w : 0); set(this.windF.f.frequency, 620 - 280 * flux);
    set(this.windF2.g.gain, flux > 0 ? 0.05 * (1 - flux) * w : 0); set(this.windF2.f.frequency, 1500 - 600 * flux);
  }
  hush() {   // 光が消えた瞬間に、すべて止める
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const l of [this.windF, this.windF2, this.rubF]) { l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.006); }
    this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.008);
  }
  unhush() { if (this.ctx) { const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(1, t, 0.05); } }
  rub(speed, white) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rubF.g.gain.setTargetAtTime(Math.min(1, speed) * (white ? 0.32 : 0.12), t, 0.012);
    this.rubF.f.frequency.setTargetAtTime((white ? 2300 : 900) + 1500 * Math.min(1, speed), t, 0.02);
  }
  hit(freq, vol, len, grit) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), n = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = grit;
    n.gain.setValueAtTime(vol * 0.7, t); n.gain.exponentialRampToValueAtTime(0.001, t + len * 0.5); s.connect(f).connect(n).connect(this.out); s.start(t, Math.random() * 2, len);
  }
  thud() { this.hit(105, 0.8, 0.3, 700); setTimeout(() => this.hit(80, 0.35, 0.2, 500), 85); }   // ゴトッ
  dawn() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    [196, 293.7, 440].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), a = t + i * 0.35; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.07, a + 1); g.gain.linearRampToValueAtTime(0, a + 4); o.connect(g).connect(this.out); o.start(a); o.stop(a + 4.1); });
  }
}
