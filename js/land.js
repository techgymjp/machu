// 町ができる前の尾根、水の流れ、なぞった所の計算。画面には触らない
export const S = 2;   // 升の大きさ（メートル）
export function natural(h, nx, ny, r = 9) {   // 段をならした、もとの斜面
  let a = Float32Array.from(h), b = new Float32Array(a.length);
  const pass = (src, dst, n, m, st, sk) => { for (let j = 0; j < m; j++) { let s = 0; const at = i => src[j * sk + Math.min(n - 1, Math.max(0, i)) * st]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { dst[j * sk + i * st] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } };
  for (let k = 0; k < 3; k++) { pass(a, b, nx, ny, 1, nx); pass(b, a, ny, nx, nx, 1); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = Math.min(i, j, nx - 1 - i, ny - 1 - j), t = Math.min(1, e / 16), k = j * nx + i; a[k] = h[k] * (1 - t) + a[k] * t; }
  return a;
}
export class Land {
  // site=実測の町、reach=石垣や家からこの距離までが町の土地
  constructor(site, reach) {
    const c = site.c; this.site = site; this.x0 = c.x0; this.y0 = c.y0; this.fx = c.nx; this.fy = c.ny; this.nx = ((c.nx - 1) / S | 0) + 1; this.ny = ((c.ny - 1) / S | 0) + 1; const n = this.n = this.nx * this.ny;
    const h = new Float32Array(c.h.length); for (let j = 0; j < c.ny; j++) for (let i = 0; i < c.nx; i++) h[j * c.nx + i] = site.cityH(c.x0 + i, c.y0 + j);
    this.fine = natural(h, c.nx, c.ny); for (let k = 0; k < h.length; k++) { const i = k % c.nx, j = (k / c.nx) | 0, e = Math.min(1, Math.min(i, j, c.nx - 1 - i, c.ny - 1 - j) / 16); this.fine[k] += (site.n(i * 0.07 + 30, j * 0.07 + 30) - 0.5) * 2.2 * e; }
    this.h = new Float32Array(n); for (let k = 0; k < n; k++) this.h[k] = this.fine[((k / this.nx) | 0) * S * c.nx + (k % this.nx) * S];
    this.is = new Uint8Array(n); const mark = (x, y) => { const r = reach / S, ci = (x - this.x0) / S, cj = (y - this.y0) / S; for (let j = Math.max(2, Math.ceil(cj - r)); j <= Math.min(this.ny - 3, cj + r); j++) for (let i = Math.max(2, Math.ceil(ci - r)); i <= Math.min(this.nx - 3, ci + r); i++) if ((i - ci) ** 2 + (j - cj) ** 2 < r * r) this.is[j * this.nx + i] = 1; };
    site.d.walls.forEach(w => { for (let i = 0; i < w.length - 1; i++) { const L = Math.hypot(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]), m = Math.ceil(L / 5); for (let t = 0; t <= m; t++) mark(w[i][0] + (w[i + 1][0] - w[i][0]) * t / m, w[i][1] + (w[i + 1][1] - w[i][1]) * t / m); } });
    this.homes = site.d.houses.map(o => { const q = o.p.reduce((s, p) => [s[0] + p[0] / o.p.length, s[1] + p[1] / o.p.length], [0, 0]), r = Math.max(...o.p.map(p => Math.hypot(p[0] - q[0], p[1] - q[1]))); mark(...q); return { x: q[0], y: q[1], r }; }).filter(o => !(o.x > 150 && o.y < -120));
    this.want = new Float32Array(n); this.b = new Float32Array(n); this.mud = new Float32Array(n); this.g = new Float32Array(n); this.flow = this.water(); this.px = new Float32Array(n); this.py = new Float32Array(n); this.key = new Int32Array(n).fill(-1);
  }
  at(k) { return [this.x0 + (k % this.nx) * S, this.y0 + ((k / this.nx) | 0) * S]; }
  cell(x, y) { return Math.round((y - this.y0) / S) * this.nx + Math.round((x - this.x0) / S); }
  height(x, y) { const c = this, a = Math.min(c.fx - 1.001, Math.max(0, x - c.x0)), b = Math.min(c.fy - 1.001, Math.max(0, y - c.y0)), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * c.fx + i, h = c.fine; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + c.fx] * (1 - u) + h[k + c.fx + 1] * u) * v; }
  down(k) { let b = -1, d = 0; for (const [o, l] of [[1, 1], [-1, 1], [this.nx, 1], [-this.nx, 1], [this.nx + 1, 1.41], [this.nx - 1, 1.41], [-this.nx + 1, 1.41], [-this.nx - 1, 1.41]]) { const q = k + o; if (q < 0 || q >= this.n) continue; const s = (this.h[k] - this.h[q]) / l; if (s > d) { d = s; b = q; } } return b; }
  water() { const o = Array.from(this.h.keys()).sort((a, b) => this.h[b] - this.h[a]), a = new Float32Array(this.n).fill(1); for (const k of o) { const q = this.down(k); if (q >= 0) a[q] += a[k]; } return a.map(v => Math.min(1, Math.log2(v) / 9)); }
  // 目の位置から見える升と、画面での位置を決める。見えない升は、近くの見える升といっしょに動く
  see(eye, project) {
    const see = []; this.key.fill(-1); this.total = 0;
    for (let k = 0; k < this.n; k++) { if (!this.is[k]) continue; const [x, y] = this.at(k), z = this.h[k] + 1.5, [px, py, ok] = project(x, y, this.h[k]); this.px[k] = px; this.py[k] = py; if (!ok) continue; const L = Math.hypot(eye[0] - x, eye[1] - y), m = Math.min(60, L / 5 | 0); let v = true; for (let i = 1; i < m; i++) { const t = i / m, X = x + (eye[0] - x) * t, Y = y + (eye[1] - y) * t; if (X < this.x0 || Y < this.y0 || X > this.x0 + this.fx - 1 || Y > this.y0 + this.fy - 1) break; if (this.height(X, Y) > z + (eye[2] - z) * t) { v = false; break; } } if (v) { this.key[k] = k; see.push(k); } }
    let q = see.slice(); while (q.length) { const w = []; for (const k of q) for (const o of [1, -1, this.nx, -this.nx]) { const a = k + o; if (a >= 0 && a < this.n && this.is[a] && this.key[a] < 0) { this.key[a] = this.key[k]; w.push(a); } } q = w; }
    this.seen = see; this.kids = new Map(); for (let k = 0; k < this.n; k++) if (this.key[k] >= 0) { this.total++; const a = this.kids.get(this.key[k]); a ? a.push(k) : this.kids.set(this.key[k], [k]); }
  }
  // 画面の線 a→b をなぞる。stone=使える石。返すのは使った石と、新しく積んだ升
  draw(a, b, r, stone) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, hit = []; for (const k of this.seen) { if (this.want[k] || this.mud[k] > 0.6) continue; const t = Math.min(1, Math.max(0, ((this.px[k] - a[0]) * dx + (this.py[k] - a[1]) * dy) / L)), d = Math.hypot(this.px[k] - a[0] - dx * t, this.py[k] - a[1] - dy * t); if (d < r) hit.push([d, k]); }
    hit.sort((p, q) => p[0] - q[0]); let used = 0; const made = []; for (const [, k] of hit) { const kids = this.kids.get(k), c = kids.length / this.total; if (used + c > stone) break; used += c; for (const q of kids) if (this.mud[q] < 0.6) this.want[q] = 1; made.push(k); } return { used, made, dry: made.length < hit.length };
  }
  around(k, r, f) { const i = k % this.nx, j = (k / this.nx) | 0, m = Math.ceil(r / S); for (let v = -m; v <= m; v++) for (let u = -m; u <= m; u++) { const a = i + u, b = j + v, d = Math.hypot(u, v) * S; if (d <= r && a >= 0 && b >= 0 && a < this.nx && b < this.ny) f(b * this.nx + a, d); } }
  held(k, r) { let a = 0, n = 0; this.around(k, r, q => { if (this.is[q]) { n++; a += this.want[q]; } }); return n ? a / n : 1; }
  weak(rand, r, busy) {   // 水が集まり、石垣のない所をえらぶ
    let best = -1, s = 0; for (let i = 0; i < 260; i++) { const k = this.seen[rand() * this.seen.length | 0]; if (this.want[k] || this.mud[k] > 0.1 || this.held(k, r) > 0.45) continue; const [x, y] = this.at(k); if (busy.some(b => Math.hypot(b[0] - x, b[1] - y) < r * 3)) continue; const v = this.flow[k] + 0.35 * rand(); if (v > s) { s = v; best = k; } } return best;
  }
  path(k, len) {   // 勢いをつけて下る。小さなくぼみでは止まらない
    const [x0, y0] = this.at(k), o = [k]; let x = x0, y = y0, vx = 0, vy = 0; for (let d = 0; d < len; d += S) { const e = 7, gx = this.height(x - e, y) - this.height(x + e, y), gy = this.height(x, y - e) - this.height(x, y + e), g = Math.hypot(gx, gy) || 1; vx = vx * 0.6 + gx / g * 0.4; vy = vy * 0.6 + gy / g * 0.4; const v = Math.hypot(vx, vy) || 1; x += vx / v * S; y += vy / v * S; if (x < this.x0 + 4 || y < this.y0 + 4 || x > this.x0 + this.fx - 5 || y > this.y0 + this.fy - 5) break; o.push(this.cell(x, y)); } return o;
  }
  get share() { let a = 0; for (let k = 0; k < this.n; k++) if (this.key[k] >= 0) a += this.want[k]; return a / this.total; }
  standing(need) { return this.homes.filter(o => this.held(this.cell(o.x, o.y), o.r + 3) >= need); }
}
