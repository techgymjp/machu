// コース、障害物、当たり判定の計算。画面には触らない。s=道のり、lane=車線、y=道からの高さ
import { C, STAGES } from './run-config.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const DS = 0.5;
// 便は、1つ前の便を完走すると開く。一度完走した便は、ずっと開いている
export const isOpen = (stars, i) => i === 0 || !!stars[i - 1]?.[0] || !!stars[i]?.[0];
// 町の外を走る便のための、1メートルごとの細かい地形。町の地形と同じ使い方ができる
function hillside(site, route) {
  const M = 46, xs = route.map(p => p[0]), ys = route.map(p => p[1]), x0 = Math.floor(Math.min(...xs) - M), y0 = Math.floor(Math.min(...ys) - M), x1 = Math.ceil(Math.max(...xs) + M), y1 = Math.ceil(Math.max(...ys) + M), nx = x1 - x0 + 1, ny = y1 - y0 + 1, h = new Int32Array(nx * ny), L = Object.create(site);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i, y = y0 + j; let d = 1e9; for (let k = 0; k < route.length - 1; k++) { const [ax, ay] = route[k], bx = route[k + 1][0] - ax, by = route[k + 1][1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by)); d = Math.min(d, Math.hypot(ax + bx * t - x, ay + by * t - y)); } h[j * nx + i] = d < 60 ? Math.round((site.midH(x, y) + 430) * 50) : 0; }
  return Object.assign(L, { c: { x0, y0, nx, ny, h, m: new Uint8Array(nx * ny) }, x1, y1, d: { ...site.d, walls: [], houses: [], steps: [] } });
}
export class Course {
  constructor(site, stage = STAGES[0]) {
    this.stage = stage; const land = this.land = stage.far ? hillside(site, stage.route) : site; const P = stage.route, p = []; for (let i = 0; i < P.length - 1; i++) { const q = k => P[clamp(k, 0, P.length - 1)], [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; for (let k = 0; k < 60; k++) { const t = k / 60, f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); p.push([f(0), f(1)]); } } p.push(P[P.length - 1]);
    const o = [p[0]]; let l = 0; for (let i = 1; i < p.length; i++) { let [x, y] = p[i - 1]; const dx = p[i][0] - x, dy = p[i][1] - y, n = Math.hypot(dx, dy); let t = DS - l; while (t <= n) { o.push([x + dx * t / n, y + dy * t / n]); t += DS; } l = n - (t - DS); }
    this.p = o; this.n = o.length; this.len = (this.n - 1) * DS;
    let h = o.map(([x, y]) => land.cityH(x, y)); for (let r = 0; r < (stage.far ? 2000 : 700); r++) h = h.map((v, i) => (h[Math.max(0, i - 1)] + 2 * v + h[Math.min(h.length - 1, i + 1)]) / 4); this.h = h.map(v => v + 0.5); this.hs = this.h; this.ledges = [];
    const w = stage.show; if (w?.kind === 'terrace') {   // 手前を高くして、平らな段と段差を作る。hs はカメラ用のなだらかな高さ
      const a = w.s / DS, n = w.len / DS, ease = t => t * t * (3 - 2 * t), top = this.h[a] + w.rise, end = this.h[a + n], step = (top - end) / w.drops; this.drop = step; const up = this.h.map((v, i) => i <= a ? v + w.rise * ease(clamp((i - a) / 84 + 1)) : v);
      this.h = up.map((v, i) => i > a && i <= a + n ? top - step * (Math.floor((i - a - 1) * w.drops / n) + 1) : v); this.hs = up.map((v, i) => i > a && i <= a + n ? top + (end - top) * (i - a) / n : v); for (let k = 0; k < w.drops; k++) this.ledges.push(w.s + k * w.len / w.drops);
    } this.plan();
  }
  frame(s) { const a = clamp(s / DS, 0, this.n - 1.001), i = a | 0, t = a - i, p = this.p[i], q = this.p[i + 1], k0 = this.p[Math.max(0, i - 4)], k1 = this.p[Math.min(this.n - 1, i + 5)], L = Math.hypot(k1[0] - k0[0], k1[1] - k0[1]) || 1, fx = (k1[0] - k0[0]) / L, fy = (k1[1] - k0[1]) / L, ex = s < 0 ? s : s > this.len ? s - this.len : 0; return { x: p[0] + (q[0] - p[0]) * t + fx * ex, y: p[1] + (q[1] - p[1]) * t + fy * ex, h: this.h[i] + (this.h[i + 1] - this.h[i]) * t, fx, fy }; }
  soft(s) { const a = clamp(s / DS, 0, this.n - 1.001), i = a | 0; return this.hs[i] + (this.hs[i + 1] - this.hs[i]) * (a - i); }
  slope(s) { const w = this.stage.show; if (w?.kind === 'terrace' && s > w.s - 2.5 && s < w.s + w.len) return 0; return (this.frame(s + 2).h - this.frame(s - 2).h) / 4; }
  at(s, u, y = 0) { const f = this.frame(s); return [f.x + f.fy * u, f.y - f.fx * u, f.h + y]; }   // 右が正
  speed(s) { const v = this.stage.speed; return v[0] + (v[1] - v[0]) * clamp(s / this.len); }
  plan() {
    const PLAN = this.stage.plan, pace = this.stage.pace; this.things = []; this.coins = []; this.corn = []; let s = this.stage.speed[0] * C.lead, id = 0; const end = this.len - 24, line = (a, b, lane, arc = 0) => { for (let q = a; q <= b; q += 2.2) this.coins.push({ s: q, lane, y: 0.75 + arc * Math.sin(Math.PI * clamp((q - a) / (b - a))) }); };
    const show = this.stage.show; let shown = !show;
    for (let i = 0; s < end; i++) {
      // 見せ場の前後はあけて、ほかの障害物と重ねない
      if (!shown) { const [k, ...v] = PLAN[i % PLAN.length], room = k === 'corn' ? 24 : k === 'edge' ? v[1] + 8 : k === 'gap' || k === 'bridge' ? v[0] + 13 : 15; if (s + room > show.s - (show.kind === 'span' ? 14 : 4)) { this.scene(show, line, o => this.things.push({ id: id++, ...o })); shown = true; s = show.s + show.len + this.speed(show.s) * pace[0]; } }
      const [kind, ...v] = PLAN[i % PLAN.length], V = this.speed(s), add = o => this.things.push({ id: id++, s, kind, ...o });
      if (kind === 'corn') { this.corn.push({ s, lane: v[0] }); line(s + 4, s + 22, v[0]); s += 16; }
      else if (kind === 'coins') { line(s - 6, s + 7, v[0]); }
      else if (kind === 'gap' || kind === 'bridge') { if (s + v[0] + 9 > end) break; add({ len: v[0] }); line(s - 1.2, s + v[0] + 1.2, 0, 1.15); s += v[0]; }
      else if (kind === 'wall') { add({ len: 0.5 }); line(s - 3.6, s + 3.8, (i % 3 - 1), 1.15); }
      else if (kind === 'edge') { if (s + v[1] + 9 > end) break; add({ lane: v[0], len: v[1] }); line(s, s + v[1], -v[0] * (i % 2)); s += v[1]; }
      else { for (const l of v) add({ lane: l }); const free = [-1, 0, 1].filter(l => !v.includes(l)); line(s - 5, s + 5, free[i % free.length]); }
      s += V * (pace[0] + (pace[1] - pace[0]) * clamp(s / this.len));
    }
  }
  scene({ kind, s, len }, line, add) {
    this.more(this.stage.show, line, add); if (kind === 'gate') { add({ s, kind: 'post', lane: -1 }); add({ s, kind: 'post', lane: 1 }); line(s - 16, s + 12, 0); }
    if (kind === 'span') { add({ s, kind, len }); add({ s: s + len * 0.55, kind: 'gap', len: 3.4, hang: true }); line(s - 14, s + len * 0.55 - 5, 0); line(s + len * 0.55 - 1, s + len * 0.55 + 4.4, 0, 1.15); line(s + len * 0.55 + 8, s + len + 4, 0); }
    if (kind === 'water') { for (const [k, ...l] of [[0.3, -1, 0], [0.62, 1, 0], [0.93, -1, 1]]) for (const v of l) add({ s: s + len * k, kind: 'rock', lane: v }); line(s, s + len * 0.42, 1); line(s + len * 0.5, s + len * 0.74, -1); line(s + len * 0.84, s + len + 4, 0); }
  }
  more({ kind, s, len, drops }, line, add) {
    if (kind === 'terrace') { const L = len / drops, free = [1, -1, 0, 0]; line(s - 14, s - 1, free[0]); for (let k = 0; k < drops; k++) { const b = s + k * L, v = this.speed(b); for (let x = 1; x < 9.5; x += 2.1) { const t = x / v, y = this.drop + C.leap * t - C.gravity / 2 * t * t; if (y > 0) this.coins.push({ s: b + x, lane: free[k], y: y + 0.75 }); } if (k < 3) for (const l of [-1, 0, 1]) if (l !== free[k]) add({ s: b + L - 2.2, kind: 'rock', lane: l }); } }
    if (kind === 'tunnel') { add({ s: s + len * 0.42, kind: 'rock', lane: -1 }); add({ s: s + len * 0.42, kind: 'rock', lane: 0 }); add({ s: s + len * 0.86, kind: 'rock', lane: 1 }); line(s + 1, s + len * 0.56, 1); line(s + len * 0.7, s + len + 6, 0); }
    if (kind === 'stars') [[-1, 1], [1, 0], [-1, 1]].forEach(([l, f], k) => { add({ s: s + 6 + k * 20, kind: 'edge', lane: l, len: 12 }); line(s + 2 + k * 20, s + 18 + k * 20, f); });
    if (kind === 'slide') [[-1, 0], [1], [0, 1], [-1], [0, -1]].forEach((v, k) => { for (const l of v) add({ s: s + 3 + k * 14, kind: 'roll', lane: l, big: true }); line(s - 1 + k * 14, s + 7 + k * 14, [1, 0, -1, 0, 1][k]); });
  }
  wet(s) { const o = this.stage.show; return o?.kind === 'water' && s > o.s && s < o.s + o.len; }
  solid(s, lane) { for (const o of this.things) if (s >= o.s && s < o.s + (o.len || 0)) { if (o.kind === 'gap' || o.kind === 'bridge') return false; if (o.kind === 'span' && lane) return false; if (o.kind === 'edge' && o.lane === lane) return false; } return true; }
  // 道の下と両わきの地形をけずる
  dist(x, y) { let b = 1e9; for (let i = 0; i < this.n; i += 4) b = Math.min(b, Math.hypot(this.p[i][0] - x, this.p[i][1] - y)); return b; }
  carve() {
    const site = this.land, c = site.c, R = 13, best = new Map(); for (let i = -32; i < this.n + 36; i++) { const { x, y } = this.frame(i * DS); for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const a = Math.round(x - c.x0) + u, b = Math.round(y - c.y0) + v; if (a < 1 || b < 1 || a >= c.nx - 1 || b >= c.ny - 1) continue; const k = b * c.nx + a, d = Math.hypot(a + c.x0 - x, b + c.y0 - y), q = best.get(k); if (!q || d < q[0]) best.set(k, [d, i, a + c.x0, b + c.y0]); } }
    for (const [k, [d, i, x, y]] of best) {
      const s = i * DS, f = this.frame(s), u = (x - f.x) * f.fy - (y - f.y) * f.fx, w = clamp((R - d) / 7), old = c.h[k] / 50 + 2000 - 2430; const g = clamp(i, 0, this.n - 1), base = this.ledges.length ? Math.min(...[-2, -1, 0, 1, 2].map(k => this.h[clamp(g + k, 0, this.n - 1)])) : this.h[g]; let t = old + (base - 0.75 - old) * (w * w * (3 - 2 * w)); let deep = 0;
      for (const o of this.things) { if ((o.kind === 'gap' && !o.hang) || o.kind === 'bridge' || o.kind === 'span') { const e = o.kind === 'bridge' ? 4.5 : 0.4, q = Math.max(o.s - e - s, s - o.s - o.len - e); deep = Math.max(deep, (o.kind === 'span' ? 17 : 13) * clamp(1 - q / 1.6) * clamp((R - d) / 4)); } if (o.kind === 'edge') { const q = Math.max(o.s - s, s - o.s - o.len); deep = Math.max(deep, 11 * clamp(1 - q / 2) * clamp((u * o.lane - 0.9) / 1.2) * clamp((R - d) / 3)); } }
      c.h[k] = Math.round((t - deep + 430) * 50); if (d < 9 && c.m[k] !== 0) c.m[k] = 1;
    }
    const near = (x, y, r) => this.p.some(([a, b], i) => !(i % 2) && Math.hypot(a - x, b - y) < r);
    site.d.walls = site.d.walls.flatMap(w => { const o = [[]]; for (let i = 0; i < w.length - 1; i++) { const L = Math.hypot(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]), n = Math.max(1, Math.ceil(L / 2)); for (let k = i ? 1 : 0; k <= n; k++) { const x = w[i][0] + (w[i + 1][0] - w[i][0]) * k / n, y = w[i][1] + (w[i + 1][1] - w[i][1]) * k / n; if (near(x, y, 7.5)) { if (o.at(-1).length) o.push([]); } else o.at(-1).push([x, y]); } } return o.filter(q => q.length > 1); });
    site.d.houses = site.d.houses.filter(o => { const q = o.p.reduce((a, v) => [a[0] + v[0] / o.p.length, a[1] + v[1] / o.p.length], [0, 0]); return !near(...q, 4.5 + Math.max(...o.p.map(v => Math.hypot(v[0] - q[0], v[1] - q[1])))); });
    site.d.steps = site.d.steps.filter(w => !w.some(v => near(...v, 5)));
  }
}
export class Run {
  constructor(course) { Object.assign(this, { c: course, s: 0, lane: 0, u: 0, y: 0, vy: 0, air: false, cargo: C.cargo, coins: 0, safe: 0, slow: 1, t: 0, want: 0, state: 'run', ft: 0, hits: 0, chain: 0, boost: 0, parcel: null, last: null, near: 0, falls: 0, revived: 0, ev: [] }); this.eaten = new Set(); this.seen = new Set(); this.got = new Set(); this.gone = new Set(); this.roll = new Map(); }
  move(d) { if (this.state !== 'run') return; const l = clamp(this.lane + d, -1, 1); if (l !== this.lane) { this.last = { t: this.t, from: this.lane }; this.lane = l; this.ev.push(['side', d]); } }
  hop() { this.want = 0.16; }
  // 荷物を1つ取り戻して、なくした所から続ける（1回の配達で C.revive 回まで）
  get canRevive() { return this.state === 'lost' && this.revived < C.revive; }
  revive() {
    if (!this.canRevive) return false; const o = this.y < -0.5 ? this.pit : null; if (o) { this.s = o.s + o.len + 1.2; if (o.kind === 'edge' || o.kind === 'span') this.lane = 0; }
    Object.assign(this, { state: 'run', cargo: 1, revived: this.revived + 1, u: this.lane * C.lane, y: 1.2, vy: 0, air: true, ft: 0, want: 0, slow: 0.55, boost: 0, parcel: null, last: null, safe: C.safe + 1.5 }); this.ev.push(['back']); return true;
  }
  get stars() { return [this.state === 'goal', this.state === 'goal' && this.cargo === C.cargo, this.state === 'goal' && this.got.size >= Math.ceil(this.c.coins.length * C.share)]; }
  get v() { return this.c.speed(this.s) * this.slow * (this.boost > 0 ? C.dash : 1); }
  place(o) { return o.kind === 'roll' || o.kind === 'condor' ? o.s + (this.roll.get(o.id) ?? (o.kind === 'roll' ? 16 : 22)) : o.s; }   // 転がる石とコンドルは、近づくと前から来る
  hurt(o) { this.hits++; this.cargo--; this.safe = C.safe; this.slow = 0.55; this.chain = 0; this.ev.push(['hit', o]); if (this.cargo <= 0) { this.state = 'lost'; this.ev.push(['lost']); } else this.drop(); }
  drop() {   // 落とした荷物は、少し先で拾える
    for (let s = this.s + 44; s < this.c.len - 20; s += 2) { if (this.c.things.some(o => s > o.s - 7 && s < o.s + (o.len || 0) + 7)) continue; this.parcel = { s, lane: (Math.round(s) % 3) - 1 }; return; } }
  step(dt) {
    const c = this.c; this.t += dt; this.safe = Math.max(0, this.safe - dt); this.want = Math.max(0, this.want - dt);
    if (this.state === 'fall') { this.ft += dt; this.y -= (4 + this.ft * 16) * dt; this.s += dt * 2.5; if (this.ft > 0.95) { const o = this.pit; this.hurt(o); if (this.state !== 'lost') { this.state = 'run'; this.s = o.s + o.len + 1.2; this.lane = o.kind === 'edge' || o.kind === 'span' ? 0 : this.lane; this.u = this.lane * C.lane; this.y = 1.2; this.vy = 0; this.air = true; this.safe = C.safe + 0.5; this.ev.push(['back']); } } return; }
    if (this.state !== 'run') return;
    this.slow = Math.min(1, this.slow + dt * 0.5); if (this.boost > 0) { const b = this.boost - dt; this.boost = b > 0 || (this.air || [-1, 0, 1].every(l => c.solid(this.s, l) && c.solid(this.s + 7, l)) ? b > 0 : true) ? Math.max(0.01, b) : 0; if (!this.boost) { this.safe = Math.max(this.safe, 0.7); this.ev.push(['calm']); } } { const g = c.stage.show; if (this.boost > 0 && g?.kind === 'gate' && g.s > this.s && g.s - this.s < 20) this.lane = 0; } const from = this.s; this.s += this.v * dt; for (const b of c.ledges) if (this.s > b && from < b + DS) { if (!this.air) { this.air = true; this.vy = C.leap; this.y = 0; this.ev.push(['drop']); } this.y += c.frame(clamp(from, b, b + DS)).h - c.frame(clamp(this.s, b, b + DS)).h; } this.u += (this.lane * C.lane - this.u) * (1 - Math.exp(-dt * (c.stage.turn ?? C.turn)));
    if (this.want > 0 && !this.air) { this.vy = C.jump; this.air = true; this.want = 0; this.ev.push(['jump']); }
    if (this.air) { this.vy -= C.gravity * dt; this.y += this.vy * dt; if (this.y <= 0) { const ln = Math.round(this.u / C.lane); if (this.boost > 0 || c.solid(this.s, ln)) { this.y = 0; this.vy = 0; this.air = false; this.ev.push(['land']); } } }
    const ln = clamp(Math.round(this.u / C.lane), -1, 1);
    if (this.y <= 0 && !(this.boost > 0) && !c.solid(this.s, ln)) { const o = c.things.find(o => o.len && o.kind !== 'wall' && (o.kind !== 'span' || ln) && this.s >= o.s && this.s < o.s + o.len); if (this.safe > 0.2 && o.kind === 'edge') { this.lane = 0; } else { this.state = 'fall'; this.ft = 0; this.pit = o; this.falls++; this.ev.push(['fall']); return; } }
    for (const o of c.things) {
      if ((o.kind === 'roll' || o.kind === 'condor') && o.s - this.s < 30 && !this.gone.has(o.id)) { const q = this.roll.get(o.id) ?? (o.kind === 'roll' ? 16 : 22); this.roll.set(o.id, Math.max(-40, q - dt * c.speed(this.s) * (o.kind === 'roll' ? 0.62 : 0.8))); }
      if (this.gone.has(o.id) || o.kind === 'gap' || o.kind === 'bridge' || o.kind === 'edge' || o.kind === 'span') continue; const d = this.place(o) - this.s;
      if (d < -0.9 && !this.seen.has(o.id)) { this.seen.add(o.id); if (this.last && o.lane === this.last.from && this.t - this.last.t < C.close && this.safe <= 0) { this.near++; this.coins += C.bonus; this.ev.push(['near', o]); } }
      if (Math.abs(d) > 0.8 + (o.kind === 'friend' ? 0.35 : 0)) continue;
      if (o.kind !== 'wall' && Math.abs(this.u - o.lane * C.lane) > 0.95) continue; if (this.y > (o.kind === 'condor' ? 9 : o.kind === 'wall' ? 0.5 : o.kind === 'friend' ? 1.15 : 0.85)) continue; if (this.boost > 0 && o.kind === 'post') continue; if (this.boost > 0) { this.gone.add(o.id); this.ev.push(['smash', o]); continue; } if (this.safe > 0) continue; this.gone.add(o.id); this.hurt(o); if (this.state === 'lost') return;
    }
    c.coins.forEach((o, i) => { if (this.got.has(i) || Math.abs(o.s - this.s) > (this.boost > 0 ? 2.5 : 0.95) || (!(this.boost > 0) && (Math.abs(o.lane * C.lane - this.u) > 0.85 || Math.abs(o.y - 0.75 - this.y) > 0.95))) return; this.got.add(i); this.coins++; this.chain++; this.ev.push(['coin', i]); });
    c.corn.forEach((o, i) => { if (this.eaten.has(i) || Math.abs(o.s - this.s) > 0.9 || Math.abs(o.lane * C.lane - this.u) > 0.9 || this.y > 1.2) return; this.eaten.add(i); this.boost = C.boost; this.ev.push(['corn', i]); });
    const b = this.parcel; if (b) { if (Math.abs(b.s - this.s) < 0.9 && Math.abs(b.lane * C.lane - this.u) < 0.9 && this.y < 1.2) { this.parcel = null; this.cargo = Math.min(C.cargo, this.cargo + 1); this.ev.push(['parcel']); } else if (b.s < this.s - 6) this.parcel = null; }
    if (this.s >= c.len - 6) { this.state = 'goal'; this.ev.push(['goal']); }
  }
}
// お手本：先を見て、よける・跳ぶ
export function bot(r) {
  const c = r.c, v = r.v, bad = l => c.things.some(o => { const d = r.place(o) - r.s; if (o.kind === 'span') return l !== 0 && d < v * 0.9 && d + o.len > -0.5; if (o.kind === 'edge') return o.lane === l && d < v * 0.75 && d + o.len > -0.5; return o.lane !== undefined && o.lane === l && !r.gone.has(o.id) && d > -1.3 && d < (o.kind === 'roll' ? v * 1.1 : o.kind === 'condor' ? v * 1.25 : v * 0.75); });
  if (bad(r.lane)) { const k = [0, 1, -1].filter(l => !bad(l)).sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane))[0]; if (k !== undefined) r.move(Math.sign(k - r.lane)); }
  else { const k = c.coins.concat(c.corn).find((o, i) => !r.got.has(i) && o.s - r.s > v * 0.35 && o.s - r.s < v * 1.1); if (k && k.lane !== r.lane && !bad(r.lane + Math.sign(k.lane - r.lane)) && !bad(k.lane)) r.move(Math.sign(k.lane - r.lane)); }
  for (const o of c.things) { const d = o.s - r.s, air = 2 * C.jump / C.gravity * v; if (o.kind === 'wall' && d > 0 && d < air * 0.5) r.hop(); if ((o.kind === 'gap' || o.kind === 'bridge') && d > 0 && d < (air - o.len) * 0.5) r.hop(); }
}
