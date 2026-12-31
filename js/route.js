// 町の中の歩ける道をさがす。画面には触らない
export const DROP = 1.1, RISE = 1.3;   // これより急な下りは落ちる、急な上りは登れない（0.9m先との高さの差）
export function findRoute(site, from, to) {
  const c = site.c, W = c.nx, N = W * c.ny, id = (x, y) => Math.round(y - c.y0) * W + Math.round(x - c.x0), a = id(...from), b = id(...to);
  const h = k => c.h[k] / 50, g = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = [[0, a]]; g[a] = 0;
  const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  while (heap.length) {
    const k = pop()[1]; if (done[k]) continue; done[k] = 1; if (k === b) break; const x = k % W, y = (k / W) | 0; if (x < 3 || y < 3 || x > W - 4 || y > c.ny - 4) continue;
    for (const [u, v, d] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
      const n = k + v * W + u; if (done[n]) continue; const road = c.m[k] === 2 && c.m[n] === 2, dh = Math.abs(h(n) - h(k)) / d;
      if (c.m[n] === 3 || (!road && dh > 0.8)) continue; let near = 0; if (!road) for (const q of [1, -1, W, -W, W + 1, -W - 1, W - 1, 1 - W]) if (c.m[n + q] === 3) near = 6;
      const w = g[k] + d * ((road ? 0.35 : 1.6) + dh * 1.2 + near); if (w < g[n]) { g[n] = w; prev[n] = k; push([w + 0.35 * Math.hypot(n % W - b % W, ((n / W) | 0) - ((b / W) | 0)), n]); }
    }
  }
  if (prev[b] < 0) return null; const p = []; for (let k = b; k >= 0; k = prev[k]) p.unshift([k % W + c.x0, ((k / W) | 0) + c.y0]);
  let q = p; for (let r = 0; r < 10; r++) q = q.map((v, i) => i && i < q.length - 1 ? [(q[i - 1][0] + 2 * v[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * v[1] + q[i + 1][1]) / 4] : v); return q;
}
export const lengthOf = p => p.reduce((s, v, i) => i ? s + Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]) : 0, 0);
export function nearest(p, x, y) { let d = 1e9, at = 0; for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], dx = p[i + 1][0] - ax, dy = p[i + 1][1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), e = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (e < d) { d = e; at = i + t; } } return { d, at }; }
// 道の上だけ段差をならし、土の道に見せる
export function carve(site, p, half = 1.5) {
  const c = site.c; let z = p.map(([x, y]) => site.cityH(x, y)); for (let r = 0; r < 60; r++) z = z.map((v, i) => (z[Math.max(0, i - 1)] + v + z[Math.min(z.length - 1, i + 1)]) / 3);
  const seen = new Set(); p.forEach(([x, y]) => { for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) seen.add((Math.round(y - c.y0) + v) * c.nx + Math.round(x - c.x0) + u); });
  for (const k of seen) { const n = nearest(p, k % c.nx + c.x0, ((k / c.nx) | 0) + c.y0); if (n.d > half + 1.2 || c.m[k] === 3) continue; const i = Math.min(p.length - 2, n.at | 0), t = (z[i] + (z[i + 1] - z[i]) * (n.at - i) + 430) * 50, w = Math.min(1, (half + 1.2 - n.d) / 1.2); c.h[k] = Math.round(c.h[k] * (1 - w) + t * w); if (n.d < 1.1) c.m[k] = 2; }
}
