// 石の形と見た目
import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { noise2 } from './gap.js';

// 花こう岩：長石（白〜薄い桃）、石英（灰）、黒雲母（黒）の粒を並べ、槌でたたいた浅いくぼみを散らす。写真は使わない
export function graniteMaps(S = 1024) {
  let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const C = 5, N = Math.floor(S / C), px = new Float32Array(N * N), py = new Float32Array(N * N), kind = new Float32Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    px[k] = R(); py[k] = R(); const v = R(), l = R() * 26;
    kind.set(v < 0.46 ? [176 + l, 170 + l, 161 + l, 0.5] : v < 0.6 ? [170 + l, 153 + l, 140 + l, 0.45] : v < 0.93 ? [142 + l, 141 + l, 139 + l, 0.3] : [62 + l, 60 + l, 62 + l, 0.1], k * 4);
  }
  const h = new Float32Array(S * S).fill(0), col = new Uint8ClampedArray(S * S * 4), sc = N / S;
  const soft = (n, amp) => {   // つなぎ目の出ない、ゆるいむら
    const g = Float32Array.from({ length: n * n }, () => R() - 0.5), f = n / S;
    for (let y = 0; y < S; y++) { const b = y * f, j = b | 0, v = (b - j) ** 2 * (3 - 2 * (b - j)), j0 = (j % n) * n, j1 = ((j + 1) % n) * n;
      for (let x = 0; x < S; x++) { const a = x * f, i = a | 0, u = (a - i) ** 2 * (3 - 2 * (a - i)), i1 = (i + 1) % n; h[y * S + x] += amp * ((g[j0 + i] * (1 - u) + g[j0 + i1] * u) * (1 - v) + (g[j1 + i] * (1 - u) + g[j1 + i1] * u) * v); } }
  };
  soft(9, 5); soft(31, 3.4); soft(90, 2); soft(300, 1);
  for (let n = 0; n < 1500; n++) {   // 槌の跡
    const cx = R() * S, cy = R() * S, r = 5 + R() * R() * 17, d = 0.7 + R() * 1.7;
    for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) { const q = (x * x + y * y) / (r * r); if (q < 1) h[((cy + y + S) % S | 0) * S + ((cx + x + S) % S | 0)] -= d * (1 - q) * (1 - q * 0.4); }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x * sc, b = y * sc, i = a | 0, j = b | 0; let best = 9, two = 9, id = 0;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = ((j + v + N) % N) * N + (i + u + N) % N, d = Math.hypot(i + u + px[k] - a, j + v + py[k] - b); if (d < best) { two = best; best = d; id = k; } else if (d < two) two = d; }
    const o = y * S + x, e = Math.min(1, (two - best) * 5), shade = 0.86 + 0.14 * e + h[o] * 0.016;
    for (let c = 0; c < 3; c++) col[o * 4 + c] = kind[id * 4 + c] * shade; col[o * 4 + 3] = 255;
    h[o] += (kind[id * 4 + 3] + 0.25 * e) * 0.9;
  }
  const nor = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = y * S + x, dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * 0.55, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 0.55, l = 1 / Math.hypot(dx, dy, 1);
    nor[o * 4] = (-dx * l * 0.5 + 0.5) * 255; nor[o * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[o * 4 + 2] = (l * 0.5 + 0.5) * 255; nor[o * 4 + 3] = 255;
  }
  const tex = d => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const map = tex(new Uint8Array(col.buffer)); map.colorSpace = THREE.SRGBColorSpace;
  return { map, normal: tex(nor) };
}

export const GLSL_NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3+1.)*.0625; }`;

// 石の材質。leakTex には横1列ごとの光の強さと位置が入り、すき間の近くの石肌を照らす
export function stoneMaterial(maps, leakTex) {
  const m = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.88, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.leakTex = { value: leakTex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aMark; attribute float aCut; varying float vMark; varying float vCut; varying vec3 vW;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vMark=aMark; vCut=aCut; vW=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D leakTex; varying float vMark; varying float vCut; varying vec3 vW; ${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vMapUv; float big=fbm(q*2.3), fine=fbm(q*26.);
        diffuseColor.rgb*=mix(.72,1.2,big)*mix(vec3(1.),vec3(1.05,.98,.88),smoothstep(.4,.65,fbm(q*3.7+9.)));       // 風雨のしみ
        float skin=1.-clamp(vCut*3.+vMark*3.,0.,1.);
        float li=smoothstep(.62,.70,fbm(q*5.+21.)+.16*fine)*skin;                                                   // 地衣類
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.24,.25,.19),vec3(.46,.45,.37),fine),li*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.35+.03,clamp(vCut,0.,1.)*.7);                      // 削ったばかりの明るい肌
        float dust=smoothstep(.012,.09,vMark);                                      // たたかれて付いた白い粉
        float grain=.62+.5*fine+.16*vn(q*210.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.985,.95)*grain,dust*(.80+.16*smoothstep(.1,.9,vMark)-.35*smoothstep(.62,.8,vn(q*95.+4.)))); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(vW.z>40.&&vW.z<170.){ vec3 L=vec3(0.); float w=1./241.;
        for(int i=-5;i<=5;i++){ float o=float(i)*4.; vec4 t=texture2D(leakTex,vec2((vW.x+o+120.5)*w,.5)); float inx=smoothstep(-122.,-112.,vW.x+o)*smoothstep(122.,112.,vW.x+o);
          float d=abs(vW.y-t.g)-t.b*.5; float k=t.r*inx*exp(-o*o/200.)/6.; L+=k*(vec3(1.,.70,.38)*.42*exp(-max(d,0.)/11.)+vec3(1.,.52,.22)*.17*exp(-max(d,0.)/44.)); }
        float face=exp(-max(0.,vW.z-118.)/14.)*smoothstep(40.,100.,vW.z);
        totalEmissiveRadiance+=diffuseColor.rgb*L*face*2.4; }`);
  };
  return m;
}

function grid(nu, nv) {
  const geo = new THREE.BufferGeometry(), n = nu * nv, idx = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  geo.setAttribute('aMark', new THREE.BufferAttribute(new Float32Array(n), 1)); geo.setAttribute('aCut', new THREE.BufferAttribute(new Float32Array(n), 1));
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i; idx.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); }
  geo.setIndex(idx);
  return geo;
}

// 手前がふくらんだ石。low(x,z)、high(x,z) は下の面と上の面の高さ
export function block({ x0, x1, zf, zb, low, high, nu = 40, mat, tint = [0.42, 0.41, 0.4], bulge = 13, top = true, id = 0 }) {
  const group = new THREE.Group(), NV = 40, faces = [], no = noise2(id + 40);
  const add = (nu, nv, fn) => {
    const geo = grid(nu, nv), P = geo.attributes.position, C = geo.attributes.color, U = geo.attributes.uv;
    const fill = () => {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = j * nu + i, [x, y, z, shade, a, b] = fn(i / (nu - 1), j / (nv - 1));
        P.setXYZ(k, x, y, z); C.setXYZ(k, tint[0] * shade * 2.1, tint[1] * shade * 2.1, tint[2] * shade * 2.1); U.setXY(k, (a + id * 97) / 300, (b + id * 53) / 300);
      }
      P.needsUpdate = C.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    fill(); faces.push(fill); const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; group.add(m);
  };
  const X = u => x0 + (x1 - x0) * u;
  add(nu, NV, (u, w0) => {   // 手前。合わせ目ほど細かく分け、丸く落ちこませる
    const w = 0.5 - 0.5 * Math.cos(Math.PI * w0), x = X(u), l = low(x, zf), hh = high(x, zf), y = l + (hh - l) * w;
    const dx = Math.min(x - x0, x1 - x), dy = Math.min(y - l, hh - y), chip = 0.75 + 0.6 * no(x * 0.07 + 50, y * 0.07 + 50);
    const r = v => { const q = Math.min(1, Math.max(0, v) / (24 * chip)); return Math.sqrt(1 - (1 - q) ** 2); };   // 角の丸み
    const e = r(dx) * r(dy), lump = (no(x * 0.018 + 9, y * 0.018 + 9) - 0.5) * 9 + (no(x * 0.06, y * 0.06) - 0.5) * 3.2 + (no(x * 0.17, y * 0.17) - 0.5) * 1;
    return [x, y, zf + (bulge + lump) * e, 0.3 + 0.7 * Math.min(1, e * 1.15), x, y];
  });
  for (const x of [x0, x1]) add(20, 6, (u, w) => { const z = zb + (zf - zb) * u, l = low(x, z), y = l + (high(x, z) - l) * w; return [x, y, z, 0.7, z, y]; });
  add(nu, 6, (u, w) => { const x = X(u), l = low(x, zb), y = l + (high(x, zb) - l) * w; return [x, y, zb, 0.7, x, y]; });
  if (top) add(nu, 20, (u, w) => { const x = X(u), z = zb + (zf - zb) * w; return [x, high(x, z), z, 0.95, x, z]; });
  group.refresh = () => faces.forEach(f => f());
  return group;
}

// 高さの表から作る面（石の底、下の石の上の面）
export function tableFace(joint, table, mat, y0 = 0) {
  const { nx, nz } = joint, geo = grid(nx, nz), P = geo.attributes.position, C = geo.attributes.color, U = geo.attributes.uv, M = geo.attributes.aMark, K = geo.attributes.aCut;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = i * CFG.cell - CFG.width / 2, z = j * CFG.cell - CFG.depth / 2;
    P.setXYZ(j * nx + i, x, 0, z); U.setXY(j * nx + i, x / 300, z / 300);
  }
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; C.array.fill(0.86);
  mesh.refresh = (mark, start) => {
    for (let k = 0; k < table.length; k++) {
      P.setY(k, table[k] * CFG.gapScale + y0);
      M.setX(k, mark && mark[k] > 0 ? Math.min(1, mark[k] / CFG.markDepth) : 0);
      K.setX(k, start ? Math.min(1, (table[k] - start[k]) * 1.2) : 0);
    }
    P.needsUpdate = M.needsUpdate = K.needsUpdate = true; geo.computeVertexNormals();
  };
  mesh.refresh();
  return mesh;
}
