// 谷の向こうの稜線と、それを写した岩の輪郭の計算。画面には触らない
const R = Math.PI / 180;
export class Ridge {
  // d=data/ridge.json、c=扇の中心 [東, 北]、rough=細かい岩はだの凹凸、near=手前の地形の範囲（この内側では沈める）
  constructor(d, c, y0, rough = () => 0) {
    const b = atob(d.z), h = new Int16Array(Uint8Array.from(b, q => q.charCodeAt(0)).buffer); Object.assign(this, { na: d.na, nr: d.nr, c }); this.v = new Float32Array(d.na * d.nr * 3);
    for (let j = 0; j < d.nr; j++) for (let i = 0; i < d.na; i++) { const k = j * d.na + i, a = (d.az0 + i * d.daz) * R, r = d.r0 * (d.r1 / d.r0) ** (j / (d.nr - 1)), x = c[0] + Math.sin(a) * r, y = c[1] + Math.cos(a) * r, e = Math.max(Math.abs(x), Math.abs(y)); this.v.set([x, h[k] / 10 + 2000 - y0 + rough(x, y) * Math.min(1, Math.max(0, (e - 1450) / 300)) - (e < 1450 ? 40 : 0), y], k * 3); }
  }
  // 目の位置 [東, 北, 高さ] から見た稜線：方位の順に [方位, 仰角]
  line(eye) {
    const o = []; for (let i = 0; i < this.na; i++) { let b = -9, a = 0; for (let j = 0; j < this.nr; j++) { const k = (j * this.na + i) * 3, x = this.v[k] - eye[0], y = this.v[k + 2] - eye[1], t = (this.v[k + 1] - eye[2]) / Math.hypot(x, y); if (t > b) { b = t; a = Math.atan2(x, y) / R; } } o.push([a, Math.atan(b) / R]); }
    return o.sort((p, q) => p[0] - q[0]);
  }
}
export function at(line, az) { let a = 0, b = line.length - 1; if (az <= line[0][0]) return line[0][1]; if (az >= line[b][0]) return line[b][1]; while (b - a > 1) { const m = (a + b) >> 1; if (line[m][0] > az) b = m; else a = m; } const [p, q] = [line[a], line[b]], t = (az - p[0]) / (q[0] - p[0] || 1); return p[1] + (q[1] - p[1]) * t; }
// 正解の目から稜線を岩の面に写し、岩の上ふち [右への位置, 東, 北, 高さ] を決める
export function rockTop(line, c, eye, az, dist, width, n = 150) {
  const g = [Math.sin(az * R), Math.cos(az * R)], r = [g[1], -g[0]], o = [];
  for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * width * 0.9, a = az + Math.atan(u / dist) / R; o.push([u, c[0] + r[0] * u, c[1] + r[1] * u, eye[2] + Math.tan(at(line, a) * R) * Math.hypot(u, dist)]); }
  return o;
}
// 目の位置から見た、岩の上ふちと稜線のずれ（度）
export function gaps(top, line, eye) { return top.map(([, x, y, h]) => { const dx = x - eye[0], dy = y - eye[1]; return Math.atan((h - eye[2]) / Math.hypot(dx, dy)) / R - at(line, Math.atan2(dx, dy) / R); }); }
export const mean = g => g.reduce((s, v) => s + Math.abs(v), 0) / g.length;
