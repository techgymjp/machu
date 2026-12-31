// 石の形と見た目
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';

export function graniteMaps() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S);
  let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const dot = (x, y, r, c) => { g.fillStyle = c; for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) { if (x + a < -r || x + a > S + r || y + b < -r || y + b > S + r) continue; g.beginPath(); g.ellipse(x + a, y + b, r, r * 0.75, x, 0, 7); g.fill(); } };
  for (let i = 0; i < 260; i++) dot(R() * S, R() * S, 14 + R() * 40, R() < 0.5 ? 'rgba(120,120,125,.06)' : 'rgba(255,255,255,.07)');
  for (let i = 0; i < 5200; i++) { const v = R(); dot(R() * S, R() * S, 0.6 + R() * 2.1, v < 0.45 ? `rgba(70,70,76,${0.15 + R() * 0.4})` : v < 0.9 ? `rgba(255,255,255,${0.2 + R() * 0.5})` : 'rgba(150,120,95,.4)'); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const c = t.clone(); c.colorSpace = THREE.SRGBColorSpace;
  return { map: c, bump: t };
}

function grid(nu, nv) {
  const geo = new THREE.BufferGeometry(), n = nu * nv, idx = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i; idx.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); }
  geo.setIndex(idx);
  return geo;
}

// 手前がふくらんだ石。low(x,z)、high(x,z) は下の面と上の面の高さ
export function block({ x0, x1, zf, zb, low, high, nu = 40, mat, tint = [0.42, 0.41, 0.4], bulge = 13, top = true, id = 0 }) {
  const group = new THREE.Group(), NV = 14, faces = [];
  const add = (nu, nv, fn) => {
    const geo = grid(nu, nv), P = geo.attributes.position, C = geo.attributes.color, U = geo.attributes.uv;
    const fill = () => {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = j * nu + i, [x, y, z, shade, a, b] = fn(i / (nu - 1), j / (nv - 1));
        P.setXYZ(k, x, y, z); C.setXYZ(k, tint[0] * shade, tint[1] * shade, tint[2] * shade); U.setXY(k, (a + id * 97) / 190, (b + id * 53) / 190);
      }
      P.needsUpdate = C.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    fill(); faces.push(fill); group.add(new THREE.Mesh(geo, mat));
  };
  const X = u => x0 + (x1 - x0) * u;
  add(nu, NV, (u, w) => {   // 手前
    const x = X(u), l = low(x, zf), y = l + (high(x, zf) - l) * w;
    const e = (1 - Math.abs(2 * u - 1) ** 9) * (1 - Math.abs(2 * w - 1) ** 7);
    const lump = Math.sin(x * 0.045 + id * 2) * Math.sin(y * 0.05 + id) * 2.2;
    return [x, y, zf + (bulge + lump) * Math.sqrt(e), 0.45 + 0.55 * Math.sqrt(e), x, y];
  });
  for (const x of [x0, x1]) add(20, 6, (u, w) => { const z = zb + (zf - zb) * u, l = low(x, z), y = l + (high(x, z) - l) * w; return [x, y, z, 0.7, z, y]; });
  add(nu, 6, (u, w) => { const x = X(u), l = low(x, zb), y = l + (high(x, zb) - l) * w; return [x, y, zb, 0.7, x, y]; });
  if (top) add(nu, 20, (u, w) => { const x = X(u), z = zb + (zf - zb) * w; return [x, high(x, z), z, 0.95, x, z]; });
  group.refresh = () => faces.forEach(f => f());
  return group;
}

// 高さの表から作る面（石の底、下の石の上の面）
export function tableFace(joint, table, mat, y0 = 0) {
  const { nx, nz } = joint, geo = grid(nx, nz), P = geo.attributes.position, C = geo.attributes.color, U = geo.attributes.uv;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = i * CFG.cell - CFG.width / 2, z = j * CFG.cell - CFG.depth / 2;
    P.setXYZ(j * nx + i, x, 0, z); U.setXY(j * nx + i, x / 190, z / 190);
  }
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  mesh.refresh = (mark, start) => {
    for (let k = 0; k < table.length; k++) {
      P.setY(k, table[k] * CFG.gapScale + y0);
      const m = mark ? mark[k] : 0;
      if (m > 0) { const w = 0.72 + 0.4 * Math.min(1, m / CFG.markDepth); C.setXYZ(k, w * 1.25, w * 1.23, w * 1.18); }
      else { const cut = start ? Math.min(1, (table[k] - start[k]) * 1.2) : 0, b = 0.27 + 0.09 * cut; C.setXYZ(k, b, b * 0.98, b * 0.96); }
    }
    P.needsUpdate = C.needsUpdate = true; geo.computeVertexNormals();
  };
  mesh.refresh();
  return mesh;
}
