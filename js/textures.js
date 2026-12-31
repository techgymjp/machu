// 模様をすべて計算で作る。写真は使わない
import * as THREE from '../vendor/three.module.min.js';
let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
const tex = (d, S, srgb) => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
function fbm(S, n0, oct, gain = 0.5) {
  const h = new Float32Array(S * S); let amp = 1, tot = 0;
  for (let o = 0, n = n0; o < oct && n <= S; o++, n *= 2, amp *= gain) {
    tot += amp; const g = Float32Array.from({ length: n * n }, R), f = n / S;
    for (let y = 0; y < S; y++) { const b = y * f, j = b | 0, v = (b - j) ** 2 * (3 - 2 * (b - j)), a0 = (j % n) * n, a1 = ((j + 1) % n) * n;
      for (let x = 0; x < S; x++) { const a = x * f, i = a | 0, u = (a - i) ** 2 * (3 - 2 * (a - i)), i1 = (i + 1) % n; h[y * S + x] += amp * ((g[a0 + i] * (1 - u) + g[a0 + i1] * u) * (1 - v) + (g[a1 + i] * (1 - u) + g[a1 + i1] * u) * v); } }
  }
  for (let k = 0; k < h.length; k++) h[k] /= tot; return h;
}
// 升目ごとに1点を置いた時の、いちばん近い点と2番目の点までの距離
function cells(S, nx, ny, jit, fn, shift = 0) {
  const px = Float32Array.from({ length: nx * ny }, () => 0.5 + (R() - 0.5) * jit), py = Float32Array.from({ length: nx * ny }, () => 0.5 + (R() - 0.5) * jit);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = x / S * nx, b = y / S * ny, j = b | 0; let d1 = 9, d2 = 9, id = 0;
    for (let v = -1; v < 2; v++) { const jj = (j + v + ny) % ny, sh = (jj % 2) * shift, i = Math.floor(a - sh); for (let u = -1; u < 2; u++) { const k = jj * nx + (i + u + nx) % nx, dx = i + u + sh + px[k] - a, dy = j + v + py[k] - b, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d; } }
    fn(y * S + x, Math.sqrt(d1), Math.sqrt(d2), id); }
}
// R=樹冠、G=岩、B=草、A=大きなむら
export function groundMap(S = 512) {
  const out = new Uint8Array(S * S * 4), n1 = fbm(S, 8, 6), n2 = fbm(S, 4, 7, 0.6), n3 = fbm(S, 64, 3), n4 = fbm(S, 3, 5), c = new Float32Array(S * S);
  cells(S, 17, 17, 0.95, (k, a) => { c[k] = Math.max(0, 1 - a * a * 1.7); }); cells(S, 41, 41, 0.95, (k, a) => { c[k] = c[k] * 0.62 + 0.38 * Math.max(0, 1 - a * a * 1.7); });
  for (let k = 0; k < S * S; k++) { out[k * 4] = 255 * Math.min(1, c[k] * (0.7 + 0.5 * n1[k])); out[k * 4 + 1] = 255 * Math.min(1, 1.25 * Math.abs(n2[k] - 0.5) * 2 + 0.35 * n1[k]); out[k * 4 + 2] = 255 * n3[k]; out[k * 4 + 3] = 255 * Math.min(1, Math.max(0, n4[k] * 2 - 0.5)); }
  return tex(out, S);
}
// 石組み。fine=true は神殿のぴったりした切り石、false は家や段々畑の粗い石積み
export function masonry(fine, S = 1024) {
  const nx = fine ? 7 : 11, ny = fine ? 9 : 21, col = new Uint8Array(S * S * 4), bump = new Uint8Array(S * S * 4), n = fbm(S, 32, 5), st = fbm(S, 4, 5), tone = Array.from({ length: nx * ny }, () => [R(), R(), R()]);
  cells(S, nx, ny, fine ? 0.2 : 0.8, (k, a, b, id) => {
    const e = b - a, w = fine ? 0.022 : 0.055 + 0.1 * (n[k] - 0.5), q = Math.min(1, Math.max(0, (e - w * 0.35) / w)), [t, u, v] = tone[id], dome = Math.min(1, e * (fine ? 5 : 2.4));
    const l = (fine ? 0.62 + 0.1 * t : 0.44 + 0.2 * t) * (0.55 + 0.85 * n[k]) * (0.8 + 0.4 * st[k]), li = Math.min(1, Math.max(0, (st[k] * 0.6 + n[k] * 0.5 - 0.6) * 7)) * 0.4, m = q * q * (3 - 2 * q);
    const g = [l * (1.02 + 0.05 * u), l * (0.99 + 0.02 * v), l * (0.93 - 0.06 * u)], soil = fine ? [0.3, 0.28, 0.25] : [0.27, 0.245, 0.205];
    for (let c = 0; c < 3; c++) col[k * 4 + c] = 255 * Math.min(1, (soil[c] * (1 - m) + (g[c] * (1 - li) + [0.42, 0.43, 0.31][c] * li) * m)); col[k * 4 + 3] = 255;
    const h = 255 * Math.min(1, m * (0.42 + 0.2 * dome) + 0.38 * n[k] * (0.4 + 0.6 * m)); bump[k * 4] = bump[k * 4 + 1] = bump[k * 4 + 2] = h; bump[k * 4 + 3] = 255;
  }, 0.5);
  return { map: tex(col, S, true), bump: tex(bump, S) };
}
export function thatch(S = 512) {
  const col = new Uint8Array(S * S * 4), n = fbm(S, 8, 5), stripe = Float32Array.from({ length: S }, R);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, w = Math.floor(x + n[k] * 26) % S, lay = (y / S * 9) % 1, l = 0.34 + 0.4 * stripe[w] * (0.6 + 0.4 * n[k]) - 0.16 * (lay < 0.12 ? 1 : 0); col.set([255 * l, 255 * l * 0.86, 255 * l * 0.6, 255], k * 4); }
  return tex(col, S, true);
}
