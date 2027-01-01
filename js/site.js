// 実測データ（data/site.json）から、山、段々畑、石の家を組み立てる。x=東、z=南、y=標高−2430m
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';
import { air } from './air.js';
import { groundMap, masonry, thatch } from './textures.js';
export const Y0 = 2430;
const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)), i16 = b => new Int16Array(bytes(b).buffer);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

export class Site {
  constructor(d) {
    this.d = d; const c = this.c = d.city; c.h = i16(c.z); c.m = bytes(c.mask);
    for (const k of ['mid', 'far']) d[k].h = i16(d[k].z);
    this.n = noise2(3); this.x1 = c.x0 + c.nx - 1; this.y1 = c.y0 + c.ny - 1; this.group = new THREE.Group();
  }
  cityH(x, y) { const c = this.c, a = clamp(x - c.x0, 0, c.nx - 1.001), b = clamp(y - c.y0, 0, c.ny - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * c.nx + i, h = c.h; return ((h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + c.nx] * (1 - u) + h[k + c.nx + 1] * u) * v) / 50 + 2000 - Y0; }
  grid(g, x, y) {   // なめらかな補間
    const a = clamp((x + g.half) / g.step, 1, g.n - 2.001), b = clamp((y + g.half) / g.step, 1, g.n - 2.001), i = a | 0, j = b | 0, u = a - i, v = b - j;
    const cr = (p, q, r, s, t) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))), row = k => { const o = (j + k) * g.n + i; return cr(g.h[o - 1], g.h[o], g.h[o + 1], g.h[Math.min(g.h.length - 1, o + 2)], u); };
    return cr(row(-1), row(0), row(1), j + 2 < g.n ? row(2) : row(1), v) / 10 + 2000 - Y0;
  }
  inCity(x, y, m = 0) { return x > this.c.x0 + m && x < this.x1 - m && y > this.c.y0 + m && y < this.y1 - m; }
  fract(x, y, s) { let a = 0, w = 1; for (let o = 0; o < 4; o++) { a += w * (1 - Math.abs(this.n(x / s + 40 + o * 9, y / s + 70) * 2 - 1) * 2); w *= 0.5; s /= 2.1; } return a; }
  midH(x, y) {
    const h = this.grid(this.d.mid, x, y), e = 9, sl = Math.hypot(this.grid(this.d.mid, x + e, y) - this.grid(this.d.mid, x - e, y), this.grid(this.d.mid, x, y + e) - this.grid(this.d.mid, x, y - e)) / (2 * e);
    const out = Math.max(this.c.x0 - x, x - this.x1, this.c.y0 - y, y - this.y1), k = sm(0, 60, out);
    const rp = Math.hypot(x + 87, y - 767), hp = Math.exp(-(((x + 87) / 190) ** 2 + ((y - 767) / 210) ** 2)), flute = (this.n(Math.atan2(y - 767, x + 87) * 9 + 60, h * 0.006 + 9) - 0.5) * 30 * hp * clamp(sl) * sm(35, 110, rp);
    const calm = 0.25 + 0.75 * sm(15, 70, rp); return h + 14 * Math.exp(-((rp / 26) ** 2)) + k * calm * (this.fract(x, y, 120) * 7 * clamp(sl * 1.2, 0.15, 1.5) + this.fract(x + 500, y, 26) * 1.9 * clamp(sl, 0.2, 1.4) + flute);
  }
  height(x, y) { return this.inCity(x, y) ? this.cityH(x, y) : Math.max(Math.abs(x), Math.abs(y)) < 1450 ? this.midH(x, y) : this.grid(this.d.far, x, y); }

  mesh(nx, ny, X, Y, H, skip, kind, mat) {
    const P = new Float32Array(nx * ny * 3), K = new Float32Array(nx * ny), idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = X(i), y = Y(j); P[k * 3] = x; P[k * 3 + 1] = H(x, y, k); P[k * 3 + 2] = -y; K[k] = kind(k); }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { if (skip(X(i), Y(j), X(i + 1), Y(j + 1))) continue; const a = j * nx + i; if ((i + j) & 1) idx.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx); else idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('kind', new THREE.BufferAttribute(K, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); this.group.add(m); return m;
  }
  async build(step = () => {}) {
    const tick = async t => { step(t); await new Promise(r => setTimeout(r, 20)); };
    await tick('石と草の模様を作っています'); this.gm = groundMap(); const rough = masonry(false); await tick('切り石を作っています'); const fine = masonry(true);
    const wallMat = (t, b) => air(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: b, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    this.rough = wallMat(rough, 1.7); this.fine = wallMat(fine, 1); this.ground = this.groundMaterial();
    await tick('山を作っています'); const M = 7.5, n = Math.round(2900 / M) + 1, box = (m) => (x0, y0, x1, y1) => this.inCity(x0, y0, m) && this.inCity(x1, y1, m);
    this.mesh(n, n, i => -1450 + i * M, j => -1450 + j * M, (x, y) => this.midH(x, y) - (this.inCity(x, y, 1) ? 1.5 : 0) - (this.sink ? this.sink(x, y) : 0), box(9), () => 0, this.ground);
    const f = this.d.far, N = 181, S = 2 * f.half / (N - 1), lim = 1330; this.farMesh = this.mesh(N, N, i => -f.half + i * S, j => -f.half + j * S, (x, y) => this.grid(f, x, y) + this.fract(x, y, 900) * 28 - (Math.max(Math.abs(x), Math.abs(y)) < 1450 ? 45 : 0), (a, b, c, e) => Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(e)) < lim, () => 0, this.ground);
    await tick('段々畑を作っています'); const c = this.c;
    // 高い石垣の真下では、地面の急な三角形を抜き、石垣だけを見せる
    const by = new Set(); this.d.walls.forEach(pl => { for (let i = 0; i < pl.length - 1; i++) { const [ax, ay] = pl[i], [bx, b2] = pl[i + 1], n = Math.ceil(Math.hypot(bx - ax, b2 - ay) * 2); for (let k = 0; k <= n; k++) { const x = Math.floor(ax + (bx - ax) * k / n), y = Math.floor(ay + (b2 - ay) * k / n); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) by.add((y + v) * 4096 + x + u); } } });
    const tall = (x, y) => { if (!by.has(y * 4096 + x)) return false; const q = [this.cityH(x, y), this.cityH(x + 1, y), this.cityH(x, y + 1), this.cityH(x + 1, y + 1)]; return Math.max(...q) - Math.min(...q) > 1.9; };
    this.cityMesh = this.mesh(c.nx, c.ny, i => c.x0 + i, j => c.y0 + j, (x, y, k) => c.h[k] / 50 + 2000 - Y0 + (c.m[k] === 1 || c.m[k] === 3 ? 0 : (this.n(x * 0.21 + 60, y * 0.21 + 60) - 0.5) * 0.5), tall, k => 1 + c.m[k], this.ground); this.cityMesh.receiveShadow = true;
    this.terraces(); await tick('石の家を建てています'); this.houses(); this.landmarks(); await tick('木を植えています'); this.plants();
    return this.group;
  }
  groundMaterial() {
    return air(new THREE.MeshStandardMaterial({ roughness: 1 }), s => {
      s.uniforms.gm = { value: this.gm };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vK; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=kind; vN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D gm; varying float vK; varying vec3 vN; float gH;
        vec3 bumpN(vec3 n,float h,float k){ vec3 p=-vViewPosition,dx=dFdx(p),dy=dFdy(p),r1=cross(dy,n),r2=cross(n,dx); float d=dot(dx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2)*k; return normalize(abs(d)*n-g); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 n=normalize(vN),p=vWp; float up=n.y,dist=length(vWp-cameraPosition),city=step(.5,vK); float big=texture2D(gm,p.xz/410.).a, mid=texture2D(gm,p.zx/97.).a;
          vec4 a=texture2D(gm,p.xz/46.), b=texture2D(gm,p.xz/6.5), c2=texture2D(gm,p.xz/163.);
          float can=mix(a.r,c2.r,smoothstep(300.,1600.,dist)*.6);
          vec3 forest=mix(vec3(.012,.026,.008),vec3(.085,.125,.032),can*can)*mix(.75,1.35,big); forest=mix(forest,vec3(.12,.115,.045)*(.4+can),smoothstep(.55,.9,mid)*.45);
          vec2 rx=vec2(p.z,p.y*.42)/58., rz=vec2(p.x,p.y*.42)/58.; float wx=smoothstep(.25,.75,abs(n.x)/(abs(n.x)+abs(n.z)+.001)); float r=mix(texture2D(gm,rz).g,texture2D(gm,rx).g,wx), r2=mix(texture2D(gm,rz*4.3).g,texture2D(gm,rx*4.3).g,wx);
          vec3 rock=mix(vec3(.085,.08,.072),vec3(.34,.325,.30),clamp(r*.55+r2*.6,0.,1.)); rock=mix(rock,vec3(.09,.10,.05),smoothstep(.45,.8,mid)*.45);
          float gb=mix(texture2D(gm,p.xz/1.7).b,.5,smoothstep(8.,40.,dist)); vec3 grass=mix(vec3(.050,.085,.018),vec3(.150,.185,.050),b.b*.35+.3*gb+.35*mid)*mix(.85,1.15,big); grass=mix(grass,vec3(.21,.19,.075),smoothstep(.5,.95,mid*.7+b.a*.4)*.5);
          vec3 dirt=mix(vec3(.17,.135,.09),vec3(.33,.28,.20),b.b*.6+b.g*.4);
          rock=mix(rock,forest*1.6,smoothstep(.50,.72,r*.5+a.a*.5+.10*can)*.8*smoothstep(.22,.5,up)); float cliff=smoothstep(.62,.40,up+(r-.45)*.28+(big-.5)*.12);
          float g1=step(1.5,vK)*step(vK,2.5), path=smoothstep(2.5,3.,vK)*(1.-smoothstep(3.,3.6,vK)), flr=smoothstep(3.5,4.,vK);
          vec3 wild=mix(forest,rock,cliff); float hw=mix(can*2.2,r*3.2+r2*.8,cliff);
          vec3 open=mix(mix(grass,forest*1.5,smoothstep(.80,.60,up)*(1.-g1)),rock,smoothstep(.66,.46,up)); open=mix(open,dirt,max(path*.85,flr*.45*b.a));
          float cx=max(abs(p.x-10.)-170.,abs(-p.z+10.)-215.); float k=city*(1.-smoothstep(-40.,18.,cx+(mid-.5)*50.)); k=max(k,city*(1.-smoothstep(22.,34.,length(p.xz-vec2(-64.9,-205.1))))); k=max(k,city*(1.-smoothstep(95.,150.,length(p.xz-vec2(70.,236.)))));   // 聖なる岩の広場と、見張り小屋の上の斜面は芝生
         
          diffuseColor.rgb=mix(wild,open,k); gH=mix(hw,b.b*.05*smoothstep(60.,8.,dist)+mid*.12+r2*.3*smoothstep(.66,.46,up),k)*smoothstep(3500.,300.,dist); diffuseColor.rgb*=mix(1.,.55+.6*can,(1.-k)*(1.-cliff)); }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bumpN(normal,gH,1.);');
    });
  }
  // 三角形をためて、1つの形にまとめる
  bag() { return { p: [], u: [], c: [], quad(a, b, c, d, w, h0, h1, t, u0 = 0) { const q = [a, b, c, a, c, d], uv = [[u0, h0], [u0 + w, h0], [u0 + w, h1], [u0, h0], [u0 + w, h1], [u0, h1]]; q.forEach((v, i) => { this.p.push(v[0], v[1], v[2]); this.u.push(uv[i][0] / 4, uv[i][1] / 4); this.c.push(t, t, t); }); },
    done(mat, grp, sh = true) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = sh; grp.add(m); return m; } }; }
  terraces() {
    const B = this.bag(); let run = 0;
    this.d.walls.forEach((pl, wi) => {
      const pts = []; for (let i = 0; i < pl.length - 1; i++) { const [ax, ay] = pl[i], [bx, by] = pl[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / 1.6)); for (let k = i ? 1 : 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
      const col = pts.map(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, h1 = this.height(x + nx * 1.25, y + ny * 1.25), h2 = this.height(x - nx * 1.25, y - ny * 1.25), s = h1 < h2 ? 1 : -1; return { x, y, nx, ny, s, lo: Math.min(h1, h2), hi: Math.max(h1, h2) }; });
      const sum = col.reduce((a, c) => a + c.s * (c.hi - c.lo), 0) >= 0 ? 1 : -1;
      for (let i = 0; i < col.length - 1; i++) { const f = c => { const top = c.hi + 0.16 + (this.n(c.x + 99, c.y + 99) - 0.5) * 0.16, bot = c.lo - 0.5, bt = (top - bot) * 0.09, P = (o, h) => [c.x + c.nx * sum * o, h, -(c.y + c.ny * sum * o)]; return { a: P(1.08 + bt, bot), b: P(1.08, top), c: P(top - bot > 2.2 ? -1.15 : -0.1, top), d: P(top - bot > 2.2 ? -1.15 : -0.1, c.lo - 0.4), h: top - bot }; }, p = f(col[i]), q = f(col[i + 1]);
        if (Math.max(p.h, q.h) < 0.85 || Math.hypot(col[i].x - this.d.places.sun[0], col[i].y - this.d.places.sun[1]) < 6.2) continue; const w = Math.hypot(col[i + 1].x - col[i].x, col[i + 1].y - col[i].y); run += w;
        B.quad(p.a, q.a, q.b, p.b, w, 0, (p.h + q.h) / 2, 0.92, run); B.quad(p.b, q.b, q.c, p.c, w, 0, 1.18, 1.05, run); B.quad(p.d, q.d, q.c, p.c, w, 0, p.h, 0.8, run); }
    }); this.wallMesh = B.done(this.rough, this.group);
    // 石段
    const st = []; this.d.steps.forEach(pl => { for (let i = 0; i < pl.length - 1; i++) { const [ax, ay] = pl[i], [bx, by] = pl[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.floor(L / 0.5); for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; if (this.inCity(x, y, 3)) st.push([x, this.height(x, y), -y, Math.atan2(by - ay, bx - ax)]); } } });
    const g = new THREE.BoxGeometry(0.55, 0.5, 1.5); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(72).fill(1.05), 3)); const m = new THREE.InstancedMesh(g, this.fine, st.length), o = new THREE.Object3D(); st.forEach(([x, y, z, r], i) => { o.position.set(x, y - 0.08, z); o.rotation.y = r; o.scale.set(1, 1, 0.8 + 0.5 * this.n(i, 3)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); this.stepMesh = m; m.receiveShadow = m.castShadow = true; m.frustumCulled = false; this.group.add(m);
  }
  // 1枚の壁。戸口、窓、壁のくぼみは上がせまい台形
  wall(B, a, b, z, h, { gable = 0, door = false, win = 0, th = 0.75, ruin = 0.25, seed = 0 } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.6) return; const r = i => this.n(seed * 3.1 + i * 0.9 + 20, seed + 11), sh = new THREE.Shape(), n = Math.max(4, Math.round(L / 0.55)); sh.moveTo(0, -1.4); sh.lineTo(L, -1.4);
    for (let i = n; i >= 0; i--) { const u = i / n; sh.lineTo(L * u, h + gable * (1 - Math.abs(2 * u - 1)) - ruin * r(i) * (1 + (gable ? 1.2 : 0) * (1 - Math.abs(2 * u - 1)))); } sh.closePath();
    const trap = (c, y, w, hh) => { const p = new THREE.Path(); p.moveTo(c - w / 2, y); p.lineTo(c - w * 0.4, y + hh); p.lineTo(c + w * 0.4, y + hh); p.lineTo(c + w / 2, y); p.closePath(); sh.holes.push(p); };
    const D = door && L > 2.6 ? (L > 9 ? [0.27, 0.73] : [0.5]) : []; D.forEach(u => trap(L * u, 0.02, 1.05, Math.min(1.95, h - 0.45)));
    if (win && L > 3) { const k = Math.min(win, Math.floor(L / 1.5)); for (let i = 0; i < k; i++) { const c = L * (i + 1) / (k + 1); if (D.some(u => Math.abs(L * u - c) < 1.1)) continue; trap(c, h * 0.5, 0.52, 0.66); } } if (gable > 1.4 && L > 4) trap(L / 2, h + 0.25, 0.55, 0.62);
    const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }), P = g.attributes.position, UV = g.attributes.uv, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, off = this.n(seed + 5, 9) * 9;
    for (let i = 0; i < P.count; i++) { const u = P.getX(i), y = P.getY(i), lean = Math.max(0, y) * 0.05, d = P.getZ(i) + (P.getZ(i) < th / 2 ? lean : -lean * 0.3), x = a[0] + dx * u - dy * d, yy = a[1] + dy * u + dx * d; B.p.push(x, z + y, -yy); B.u.push((UV.getX(i) + off) / 4, UV.getY(i) / 4); const t = 0.82 + 0.24 * clamp(y / 2) + 0.1 * (this.n(x * 0.4 + 90, yy * 0.4 + 90) - 0.5); B.c.push(t, t, t * 0.98); }
  }
  houses() {
    const A = this.bag(), F = this.bag(), T = this.bag(), P = this.d.places, near = (c, q, r) => Math.hypot(c[0] - q[0], c[1] - q[1]) < r;
    this.d.houses.forEach((o, i) => {
      let p = o.p; let ar = 0; p.forEach((a, k) => { const b = p[(k + 1) % p.length]; ar += a[0] * b[1] - b[0] * a[1]; }); if (ar < 0) p = p.slice().reverse(); ar = Math.abs(ar) / 2;
      const c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]), z = o.z + 2000 - Y0, temple = near(c, P.main, 11) || near(c, P.three, 9), roofed = /Guardian/.test(o.n) || near(c, P.sacred, 16), modern = c[0] > 150 && c[1] < -120; if (modern || ar > 420) return;
      const L = p.map((a, k) => Math.hypot(p[(k + 1) % p.length][0] - a[0], p[(k + 1) % p.length][1] - a[1])), quad = p.length === 4, long = quad ? (L[0] + L[2] > L[1] + L[3] ? 0 : 1) : L.indexOf(Math.max(...L)), short = quad ? Math.min(L[0] + L[2], L[1] + L[3]) / 2 : 0, h = temple ? 3.6 : ar < 18 ? 2 : 2.3 + this.n(i * 1.7, 4) * 0.7;
      // 戸口は、段の低い方（中庭の側）に向ける
      const out = k => { const a = p[k], b = p[(k + 1) % p.length], l = L[k] || 1; return this.height((a[0] + b[0]) / 2 + (b[1] - a[1]) / l * 3, (a[1] + b[1]) / 2 - (b[0] - a[0]) / l * 3); }, front = quad ? (out(long) < out(long + 2) ? long : long + 2) : long;
      const gab = quad && short > 2.6 && short < 11 && !temple && (roofed || this.n(i * 2.3 + 7, 8) > 0.24) ? short * 0.42 : 0;
      p.forEach((a, k) => { const b = p[(k + 1) % p.length], g = quad && (k - long) % 2 !== 0; if ((temple || (roofed && k === front)) && k === front) return; this.wall(temple ? F : A, a, b, z, h, { gable: g ? gab : 0, door: k === front, win: temple ? 3 : k === front ? 0 : g ? 1 : 3, ruin: temple ? 0.06 : roofed ? 0 : 0.45, th: temple ? 1 : 0.75, seed: i * 7 + k }); });
      if (roofed && quad) { const q = k => p[(long + k) % 4], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], g1 = mid(q(1), q(2)), g0 = mid(q(3), q(0)), H = h + gab + 0.45, ex = (a, b, e) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] - (b[0] - a[0]) / l * e, a[1] - (b[1] - a[1]) / l * e]; }, V = (a, y) => [a[0], z + y, -a[1]];
        for (const [s, e] of [[q(0), q(1)], [q(3), q(2)]]) { let a = ex(s, e, 0.6), b = ex(e, s, 0.6), r0 = ex(g0, g1, 0.6), r1 = ex(g1, g0, 0.6); const push = (v, r) => { const l = Math.hypot(v[0] - r[0], v[1] - r[1]); return [v[0] + (v[0] - r[0]) / l * 0.9, v[1] + (v[1] - r[1]) / l * 0.9]; }; a = push(a, r0); b = push(b, r1); const lo = h - 0.42; for (const d of [0, 0.38]) T.quad(V(a, lo - d + 0.3), V(b, lo - d + 0.3), V(r1, H - d + 0.3), V(r0, H - d + 0.3), 6, 0, 4, 1 - d); T.quad(V(a, lo - 0.08), V(b, lo - 0.08), V(b, lo + 0.3), V(a, lo + 0.3), 6, 0, 0.4, 0.7); for (const [v, r] of [[a, r0], [b, r1]]) T.quad(V(v, lo - 0.08), V(r, H - 0.08), V(r, H + 0.3), V(v, lo + 0.3), 4, 0, 0.4, 0.7); } }
    });
    this.houseMesh = A.done(this.rough, this.group); this.templeMesh = F.done(this.fine, this.group); this.roofMesh = T.done(air(new THREE.MeshStandardMaterial({ map: thatch(), vertexColors: true, roughness: 1, side: THREE.DoubleSide })), this.group);
  }
  rockMat() { return this._r ||= air(new THREE.MeshStandardMaterial({ color: 0xb3aca0, roughness: 0.95, bumpMap: this.gm, bumpScale: 6, flatShading: false }), s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float a=texture2D(bumpMap,vWp.xz*.21+vWp.y*.13).g,b=texture2D(bumpMap,vWp.xy*.05).a; diffuseColor.rgb*=.5+.6*a; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.14,.08),smoothstep(.55,.9,b)*.5); }'); }); }
  lump(x, y, z, sx, sy, sz, seed, rot = 0) { const g = new THREE.IcosahedronGeometry(1, 4), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i), n = 0.78 + 0.45 * this.n(a * 1.4 + seed + 50, b * 1.4 + c * 1.9 + 50) + 0.1 * this.n(a * 5 + 50, b * 5 + c * 4 + seed + 50); const q = v => Math.sign(v) * Math.abs(v) ** 0.7; P.setXYZ(i, q(a) * n * sx, q(b) * n * sy, q(c) * n * sz); g.attributes.uv.setXY(i, (P.getX(i) + P.getZ(i) * 0.6) / 4, (P.getY(i) + P.getZ(i) * 0.8) / 4); } g.computeVertexNormals(); const m = new THREE.Mesh(g, this.rockMat()); m.position.set(x, z, -y); m.rotation.y = rot; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; }
  landmarks() {
    const P = this.d.places, F = this.bag();
    { const [x, y] = P.sun, z = this.height(x, y) + 1.2, R0 = 4.6, th = 0.85, N = 44;   // 太陽の神殿：曲がった壁と、朝日の入る台形の窓
      this.lump(x, y, z - 2.6, 5.6, 3.1, 5.2, 3); this.lump(x, y, z + 0.1, 1.9, 0.75, 1.3, 8);
      for (let i = 0; i < N; i++) { const a = -1.9 + i / N * 4.1, b = -1.9 + (i + 1) / N * 4.1, w = i === 14 || i === 25, pt = (t, r, h) => [x + Math.cos(t) * (r - h * 0.05), z + h, -(y + Math.sin(t) * (r - h * 0.05))], band = (h0, h1) => { const u = i * 0.42; F.quad(pt(a, R0, h0), pt(b, R0, h0), pt(b, R0, h1), pt(a, R0, h1), 0.42, h0, h1, 1.02, u); F.quad(pt(a, R0 - th, h0), pt(b, R0 - th, h0), pt(b, R0 - th, h1), pt(a, R0 - th, h1), 0.42, h0, h1, 0.9, u); F.quad(pt(a, R0, h1), pt(b, R0, h1), pt(b, R0 - th, h1), pt(a, R0 - th, h1), 0.42, 0, 0.8, 1.05, u); }; if (w) { band(-2.4, 1.3); band(2.15, 3.5); } else band(-2.4, 3.5); } }
    { const [x, y] = P.inti, z = this.height(x, y); this.lump(x, y, z + 0.2, 2.5, 1, 2, 21); const g = new THREE.CylinderGeometry(0.36, 0.52, 1.9, 4, 1); g.rotateY(0.6); const m = new THREE.Mesh(g, this.rockMat()); m.position.set(x + 0.3, z + 1.8, -y); m.castShadow = true; this.group.add(m); }
    { const [x, y] = P.sacred, z = this.height(x, y), s = new THREE.Shape(); [[-4.2, -1], [4.2, -1], [4.1, 0.9], [3, 1.6], [1.9, 2.1], [0.6, 3.3], [-0.5, 3.0], [-1.6, 2.2], [-2.8, 2.4], [-3.9, 1.1]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelSize: 0.3, bevelThickness: 0.35, bevelSegments: 3 }), m = new THREE.Mesh(g, this.rockMat()); m.position.set(x, z, -y); m.rotation.y = 0.5; m.castShadow = true; this.group.add(m); this.sacred = m; }
    this.shrineMesh = F.done(this.fine, this.group);
    for (let i = 0; i < 90; i++) { const x = -14 + (this.n(i * 3.3, 1) - 0.5) * 62, y = -62 + (this.n(i * 2.9, 5) - 0.5) * 60, r = 0.5 + this.n(i * 4.1, 9) ** 2 * 2.3, k = Math.round(y - this.c.y0) * this.c.nx + Math.round(x - this.c.x0); if (this.c.m[k] > 1 || (this.clear && this.clear(x, y) < 3.4 + r * 1.5)) continue; this.lump(x, y, this.height(x, y) + r * 0.2, r * 1.3, r * 0.9, r, i + 100, i); }   // 石切り場
  }
  plants() {
    const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i), n = 0.68 + 0.62 * this.n(a * 3.1 + 40, b * 3.1 + c * 4 + 40); P.setXYZ(i, a * n, b * n * 0.95 + 0.35, c * n); } g.computeVertexNormals();
    const L = []; let k = 0; for (let i = 0; i < 26000 && L.length < 2600; i++) { const r = () => { k = (k * 16807 + 13) % 2147483647; return k / 2147483647; }, x = -330 + r() * 700, y = -420 + r() * 860, q = r(); const inC = this.inCity(x, y, 2), h = this.height(x, y), sl = Math.hypot(this.height(x + 2, y) - this.height(x - 2, y), this.height(x, y + 2) - this.height(x, y - 2)) / 4; let ok = sl < 1.7; if (inC) { const m = this.c.m[Math.round(y - this.c.y0) * this.c.nx + Math.round(x - this.c.x0)], e = Math.max(Math.abs(x - 10) - 170, Math.abs(y + 10) - 215); ok = ok && m === 0 && (sl > 0.75 || e > -22); if (Math.hypot(x - 62, y + 200) < 38) ok = false; } if (ok) L.push([x, h, -y, 0.8 + q * q * (inC ? 1.7 : 3.4), r()]); }
    const mat = air(new THREE.MeshStandardMaterial({ roughness: 1 }), s => { s.uniforms.gm = { value: this.gm }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gm;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float a=texture2D(gm,vWp.xy*.13+vWp.z*.07).r,b=texture2D(gm,vWp.zy*.55).b; diffuseColor.rgb*=.35+1.1*a*(.5+b); }'); });
    const m = new THREE.InstancedMesh(g, mat, L.length), o = new THREE.Object3D(), c = new THREE.Color(); L.forEach(([x, y, z, s, q], i) => { o.position.set(x, y, z); o.rotation.y = q * 6; o.scale.set(s * (0.9 + q * 0.4), s * (0.8 + q * 0.6), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setRGB(0.06 + q * 0.07, 0.10 + q * 0.06, 0.025 + 0.02 * q)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.trees = m;
  }
}
