// コース、障害物、当たり判定の計算。画面には触らない。s=道のり、lane=車線、y=道からの高さ
import { C, PLAN } from './run-config.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const DS = 0.5;
export class Course {
  constructor(site, mirror = false) {
    const P = C.route, p = []; for (let i = 0; i < P.length - 1; i++) { const q = k => P[clamp(k, 0, P.length - 1)], [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; for (let k = 0; k < 60; k++) { const t = k / 60, f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); p.push([f(0), f(1)]); } } p.push(P[P.length - 1]);
    const o = [p[0]]; let l = 0; for (let i = 1; i < p.length; i++) { let [x, y] = p[i - 1]; const dx = p[i][0] - x, dy = p[i][1] - y, n = Math.hypot(dx, dy); let t = DS - l; while (t <= n) { o.push([x + dx * t / n, y + dy * t / n]); t += DS; } l = n - (t - DS); }
    this.p = o; this.n = o.length; this.len = (this.n - 1) * DS;
    let h = o.map(([x, y]) => site.cityH(x, y)); for (let r = 0; r < 700; r++) h = h.map((v, i) => (h[Math.max(0, i - 1)] + 2 * v + h[Math.min(h.length - 1, i + 1)]) / 4); this.h = h.map(v => v + 0.5); this.mirror = mirror; this.plan();
  }
  frame(s) { const a = clamp(s / DS, 0, this.n - 1.001), i = a | 0, t = a - i, p = this.p[i], q = this.p[i + 1], k0 = this.p[Math.max(0, i - 4)], k1 = this.p[Math.min(this.n - 1, i + 5)], L = Math.hypot(k1[0] - k0[0], k1[1] - k0[1]) || 1, fx = (k1[0] - k0[0]) / L, fy = (k1[1] - k0[1]) / L, ex = s < 0 ? s : s > this.len ? s - this.len : 0; return { x: p[0] + (q[0] - p[0]) * t + fx * ex, y: p[1] + (q[1] - p[1]) * t + fy * ex, h: this.h[i] + (this.h[i + 1] - this.h[i]) * t, fx, fy }; }
  slope(s) { return (this.frame(s + 2).h - this.frame(s - 2).h) / 4; }
  at(s, u, y = 0) { const f = this.frame(s); return [f.x + f.fy * u, f.y - f.fx * u, f.h + y]; }   // 右が正
  speed(s) { return C.speed[0] + (C.speed[1] - C.speed[0]) * clamp(s / this.len); }
  plan() {
    const m = this.mirror ? -1 : 1; this.things = []; this.coins = []; let s = C.speed[0] * C.lead, id = 0; const end = this.len - 24, line = (a, b, lane, arc = 0) => { for (let q = a; q <= b; q += 1.7) this.coins.push({ s: q, lane, y: 0.75 + arc * Math.sin(Math.PI * clamp((q - a) / (b - a))) }); };
    for (let i = 0; s < end; i++) {
      const [kind, ...v] = PLAN[i % PLAN.length], V = this.speed(s), add = o => this.things.push({ id: id++, s, kind, ...o });
      if (kind === 'coins') { line(s - 4, s + 5, v[0] * m); }
      else if (kind === 'gap' || kind === 'bridge') { if (s + v[0] + 9 > end) break; add({ len: v[0] }); line(s - 1.2, s + v[0] + 1.2, 0, 1.15); s += v[0]; }
      else if (kind === 'wall') { add({ len: 0.5 }); line(s - 2.4, s + 2.6, (i % 3 - 1) * m, 1.15); }
      else if (kind === 'edge') { if (s + v[1] + 9 > end) break; add({ lane: v[0] * m, len: v[1] }); line(s, s + v[1], -v[0] * m * (i % 2)); s += v[1]; }
      else { for (const l of v) add({ lane: l * m }); const free = [-1, 0, 1].filter(l => !v.includes(l * m)); line(s - 3.5, s + 3.5, free[i % free.length]); }
      s += V * (C.pace[0] + (C.pace[1] - C.pace[0]) * clamp(s / this.len));
    }
  }
  solid(s, lane) { for (const o of this.things) if (s >= o.s && s < o.s + (o.len || 0)) { if (o.kind === 'gap' || o.kind === 'bridge') return false; if (o.kind === 'edge' && o.lane === lane) return false; } return true; }
  // 道の下と両わきの地形をけずる
  carve(site) {
    const c = site.c, R = 13, best = new Map(); for (let i = 0; i < this.n; i++) { const [x, y] = this.p[i]; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const a = Math.round(x - c.x0) + u, b = Math.round(y - c.y0) + v; if (a < 1 || b < 1 || a >= c.nx - 1 || b >= c.ny - 1) continue; const k = b * c.nx + a, d = Math.hypot(a + c.x0 - x, b + c.y0 - y), q = best.get(k); if (!q || d < q[0]) best.set(k, [d, i, a + c.x0, b + c.y0]); } }
    for (const [k, [d, i, x, y]] of best) {
      const s = i * DS, f = this.frame(s), u = (x - f.x) * f.fy - (y - f.y) * f.fx, w = clamp((R - d) / 7), old = c.h[k] / 50 + 2000 - 2430; let t = old + (this.h[i] - 0.75 - old) * (w * w * (3 - 2 * w)); let deep = 0;
      for (const o of this.things) { if (o.kind === 'gap' || o.kind === 'bridge') { const e = o.kind === 'bridge' ? 4.5 : 0.4, q = Math.max(o.s - e - s, s - o.s - o.len - e); deep = Math.max(deep, 13 * clamp(1 - q / 1.6) * clamp((R - d) / 4)); } if (o.kind === 'edge') { const q = Math.max(o.s - s, s - o.s - o.len); deep = Math.max(deep, 11 * clamp(1 - q / 2) * clamp((u * o.lane - 0.9) / 1.2) * clamp((R - d) / 3)); } }
      c.h[k] = Math.round((t - deep + 430) * 50); if (d < 9 && c.m[k] !== 0) c.m[k] = 1;
    }
    const near = (x, y, r) => this.p.some(([a, b], i) => !(i % 2) && Math.hypot(a - x, b - y) < r);
    site.d.walls = site.d.walls.flatMap(w => { const o = [[]]; for (let i = 0; i < w.length - 1; i++) { const L = Math.hypot(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]), n = Math.max(1, Math.ceil(L / 2)); for (let k = i ? 1 : 0; k <= n; k++) { const x = w[i][0] + (w[i + 1][0] - w[i][0]) * k / n, y = w[i][1] + (w[i + 1][1] - w[i][1]) * k / n; if (near(x, y, 7.5)) { if (o.at(-1).length) o.push([]); } else o.at(-1).push([x, y]); } } return o.filter(q => q.length > 1); });
    site.d.houses = site.d.houses.filter(o => { const q = o.p.reduce((a, v) => [a[0] + v[0] / o.p.length, a[1] + v[1] / o.p.length], [0, 0]); return !near(...q, 4.5 + Math.max(...o.p.map(v => Math.hypot(v[0] - q[0], v[1] - q[1])))); });
    site.d.steps = site.d.steps.filter(w => !w.some(v => near(...v, 5)));
  }
}
export class Run {
  constructor(course) { Object.assign(this, { c: course, s: 0, lane: 0, u: 0, y: 0, vy: 0, air: false, cargo: C.cargo, coins: 0, safe: 0, slow: 1, t: 0, want: 0, state: 'run', ft: 0, hits: 0, chain: 0, ev: [] }); this.got = new Set(); this.gone = new Set(); this.roll = new Map(); }
  move(d) { if (this.state !== 'run') return; const l = clamp(this.lane + d, -1, 1); if (l !== this.lane) { this.lane = l; this.ev.push(['side', d]); } }
  hop() { this.want = 0.16; }
  get v() { return this.c.speed(this.s) * this.slow; }
  place(o) { return o.kind === 'roll' ? o.s + (this.roll.get(o.id) ?? 16) : o.s; }   // 転がる石は、近づくと前から来る
  hurt(o) { this.hits++; this.cargo--; this.safe = C.safe; this.slow = 0.55; this.chain = 0; this.ev.push(['hit', o]); if (this.cargo <= 0) { this.state = 'lost'; this.ev.push(['lost']); } }
  step(dt) {
    const c = this.c; this.t += dt; this.safe = Math.max(0, this.safe - dt); this.want = Math.max(0, this.want - dt);
    if (this.state === 'fall') { this.ft += dt; this.y -= (4 + this.ft * 16) * dt; this.s += dt * 2.5; if (this.ft > 0.95) { const o = this.pit; this.hurt(o); if (this.state !== 'lost') { this.state = 'run'; this.s = o.s + o.len + 1.2; this.lane = o.kind === 'edge' ? 0 : this.lane; this.u = this.lane * C.lane; this.y = 1.2; this.vy = 0; this.air = true; this.safe = C.safe + 0.5; this.ev.push(['back']); } } return; }
    if (this.state !== 'run') return;
    this.slow = Math.min(1, this.slow + dt * 0.5); this.s += this.v * dt; this.u += (this.lane * C.lane - this.u) * (1 - Math.exp(-dt * C.turn));
    if (this.want > 0 && !this.air) { this.vy = C.jump; this.air = true; this.want = 0; this.ev.push(['jump']); }
    if (this.air) { this.vy -= C.gravity * dt; this.y += this.vy * dt; if (this.y <= 0) { const ln = Math.round(this.u / C.lane); if (c.solid(this.s, ln)) { this.y = 0; this.vy = 0; this.air = false; this.ev.push(['land']); } } }
    const ln = clamp(Math.round(this.u / C.lane), -1, 1);
    if (this.y <= 0 && !c.solid(this.s, ln)) { const o = c.things.find(o => o.len && o.kind !== 'wall' && this.s >= o.s && this.s < o.s + o.len); if (this.safe > 0.2 && o.kind === 'edge') { this.lane = 0; } else { this.state = 'fall'; this.ft = 0; this.pit = o; this.ev.push(['fall']); return; } }
    for (const o of c.things) {
      if (o.kind === 'roll' && o.s - this.s < 26 && !this.gone.has(o.id)) { const q = this.roll.get(o.id) ?? 16; this.roll.set(o.id, Math.max(-30, q - dt * this.v * 0.62)); }
      if (this.gone.has(o.id) || o.kind === 'gap' || o.kind === 'bridge' || o.kind === 'edge') continue; const d = this.place(o) - this.s; if (Math.abs(d) > 0.8 + (o.kind === 'friend' ? 0.35 : 0)) continue;
      if (o.kind !== 'wall' && Math.abs(this.u - o.lane * C.lane) > 0.95) continue; if (this.y > (o.kind === 'wall' ? 0.5 : o.kind === 'friend' ? 1.15 : 0.85)) continue; if (this.safe > 0) continue; this.gone.add(o.id); this.hurt(o); if (this.state === 'lost') return;
    }
    c.coins.forEach((o, i) => { if (this.got.has(i) || Math.abs(o.s - this.s) > 0.95 || Math.abs(o.lane * C.lane - this.u) > 0.85 || Math.abs(o.y - 0.75 - this.y) > 0.95) return; this.got.add(i); this.coins++; this.chain++; this.ev.push(['coin', i]); });
    if (this.s >= c.len - 6) { this.state = 'goal'; this.ev.push(['goal']); }
  }
}
// お手本：先を見て、よける・跳ぶ
export function bot(r) {
  const c = r.c, v = r.v, bad = l => c.things.some(o => { const d = r.place(o) - r.s; if (o.kind === 'edge') return o.lane === l && d < v * 0.75 && d + o.len > -0.5; return o.lane !== undefined && o.lane === l && !r.gone.has(o.id) && d > -1.3 && d < (o.kind === 'roll' ? v * 1.1 : v * 0.75); });
  if (bad(r.lane)) { const k = [0, 1, -1].filter(l => !bad(l)).sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane))[0]; if (k !== undefined) r.move(Math.sign(k - r.lane)); }
  for (const o of c.things) { const d = o.s - r.s, air = 2 * C.jump / C.gravity * v; if (o.kind === 'wall' && d > 0 && d < air * 0.5) r.hop(); if ((o.kind === 'gap' || o.kind === 'bridge') && d > 0 && d < (air - o.len) * 0.5) r.hop(); }
}
