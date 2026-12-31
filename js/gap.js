// すき間の計算。画面には触らない。
// lower[k] = 下の面の高さ、bottom[k] = 石の底の高さ。同じ格子の表で持つ。
import { CFG } from './config.js';
const EPS = 1e-4;

export function noise2(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
}

// 手前のふちのすき間の形。広い1本の光が、2回目から分かれていき、いちばん高い山が最後の1本になる
const PROFILE = [[0, 4.6], [0.15, 6.3], [0.31, 1.4], [0.45, 5.6], [0.56, 2.6], [0.72, 7.8], [0.9, 2.9], [1, 4.2]];
function profile(u) {
  let i = 0;
  while (i < PROFILE.length - 2 && u > PROFILE[i + 1][0]) i++;
  const [a, p] = PROFILE[i], [b, q] = PROFILE[i + 1];
  const t = Math.min(1, Math.max(0, (u - a) / (b - a)));
  return p + (q - p) * (t * t * (3 - 2 * t));
}

export class Joint {
  constructor(cfg = CFG) {
    this.cfg = cfg;
    this.nx = Math.round(cfg.width / cfg.cell) + 1;
    this.nz = Math.round(cfg.depth / cfg.cell) + 1;
    const n = this.nx * this.nz;
    this.lower = new Float32Array(n);
    this.bottom = new Float32Array(n);
    this.start = new Float32Array(n);
    this.gap = new Float32Array(n);    // 下ろした時の、各場所のすき間
    this.mark = new Float32Array(n);   // 白い所に残っている厚み
    this.colMax = new Float32Array(this.nx);
    this.markStart = 0;
    this.build();
  }
  // j=0 が奥、j=nz-1 が手前
  build() {
    const { nx, nz, cfg } = this, no = noise2(cfg.seed);
    let lo = Infinity, hi = -Infinity;
    const c = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1), v = 1 - j / (nz - 1), k = j * nx + i;
      this.lower[k] = (no(u * 3 + 9, v * 2.5 + 4) - 0.5) * 7 + (no(u * 7, v * 6) - 0.5) * 1.2;
      const n = Math.min(1, Math.max(0, (no(u * 4.5 + 2, v * 4 + 7) - 0.3) * 1.75));
      const d = Math.min(1, v / 0.35);
      const e = d * d * (3 - 2 * d), warp = (no(u * 2 + 5, v * 5 + 3) - 0.5) * 0.34 * e;
      // 奥のすき間は、いつも手前のふち以下にする。こうすると、見える光の太さ＝その列のいちばん広いすき間になる
      c[k] = Math.min(profile(u), profile(Math.min(1, Math.max(0, u + warp)))) * (1 - e * (0.05 + 0.95 * n));
      lo = Math.min(lo, c[k]); hi = Math.max(hi, c[k]);
    }
    for (let k = 0; k < c.length; k++) this.bottom[k] = this.lower[k] + (c[k] - lo) * cfg.startMaxGap / (hi - lo);
    this.start.set(this.bottom);
    this.mark.fill(0); this.markStart = 0;
    this.measure();
  }
  // 1点が当たるまで下ろした時の、石の高さとすき間
  measure() {
    const { nx, gap, lower, bottom, colMax } = this;
    let y = -Infinity, max = 0;
    for (let k = 0; k < gap.length; k++) y = Math.max(y, lower[k] - bottom[k]);
    colMax.fill(0);
    for (let k = 0; k < gap.length; k++) {
      const g = gap[k] = bottom[k] + y - lower[k];
      const i = k % nx;
      if (g > colMax[i]) colMax[i] = g;
      if (g > max) max = g;
    }
    this.seatY = y; this.maxGap = max;
    return max;
  }
  // 下ろす。当たった所を白くする
  seat() {
    this.measure();
    const d = this.cfg.markDepth;
    this.markStart = 0;
    for (let k = 0; k < this.gap.length; k++) {
      const m = d - this.gap[k];
      this.mark[k] = m > EPS ? m : 0;
      if (m > EPS) this.markStart++;
    }
    return this.maxGap;
  }
  get closed() { return this.maxGap <= this.cfg.lightOff + EPS; }
  // 石の底の座標（ミリ、中心が0、zは手前がプラス）で、指を dist ミリ動かした分こする
  rub(x, z, dist) {
    const { nx, nz, mark, bottom, cfg } = this, r = cfg.brushRadius, c = cfg.cell;
    const ci = (x + cfg.width / 2) / c, cj = (z + cfg.depth / 2) / c, rc = r / c;
    let white = 0, bare = 0;
    for (let j = Math.max(0, Math.ceil(cj - rc)); j <= Math.min(nz - 1, cj + rc); j++)
      for (let i = Math.max(0, Math.ceil(ci - rc)); i <= Math.min(nx - 1, ci + rc); i++) {
        const q = ((i - ci) ** 2 + (j - cj) ** 2) / (rc * rc);
        if (q >= 1) continue;
        const w = (1 - q * q) * dist, k = j * nx + i;
        if (mark[k] > 0) {
          const cut = Math.min(mark[k], w * cfg.markRate);   // 残りの厚みより深くは削れない
          bottom[k] += cut; mark[k] -= cut; white += cut;
          if (mark[k] < EPS) mark[k] = 0;
        } else { const cut = w * cfg.bareRate; bottom[k] += cut; bare += cut; }
      }
    return { white, bare };
  }
  markLeft() {
    let n = 0;
    for (const m of this.mark) if (m > 0) n++;
    return this.markStart ? n / this.markStart : 0;
  }
  // 白い所を、残りの厚み（1.5−すき間）だけ削り切る
  clearMarks() {
    for (let k = 0; k < this.mark.length; k++) { this.bottom[k] += this.mark[k]; this.mark[k] = 0; }
  }
  carved() {
    let s = 0;
    for (let k = 0; k < this.bottom.length; k++) s += this.bottom[k] - this.start[k];
    return s / this.bottom.length;
  }
}

// すき間 g ミリの所を通る光の強さ（0〜1）。すき間だけで決まる
export function lightOf(g, off = CFG.lightOff) {
  if (g <= off + EPS) return 0;
  const edge = Math.min(1, (g - off) / 0.35);
  return edge * Math.min(1, 0.3 + 0.7 * g / 8);
}
