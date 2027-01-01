import * as THREE from '../vendor/three.module.min.js';
import { Site, Y0 } from './site.js';
import { U, air, sky, mists } from './air.js';
import { setDay } from './day.js';
import { snd } from './chord.js';
import { Ridge, rockTop, gaps, mean } from './ridge.js';
import { Y } from './yama-config.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, R = Math.PI / 180;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.3, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), dome = sky();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 300, far: 1100 }); scene.add(hemi, sun, sun.target, dome);

let site, C, base, goal, line, top, rockLine, hillLine, state = 'load', st = 0, hold = 0, slow0 = 0, round = 0, ptr = null, speed = 0, off = 99, hint = 0;
const want = { a: 0, e: 0 }, cur = { a: 0, e: 0 };
const stand = (a, d = Y.dist) => [C[0] - Math.sin(a * R) * d, C[1] - Math.cos(a * R) * d], eyeAt = (a, e) => { const p = stand(a); return [p[0], p[1], site.height(...p) + e]; };
function light(h) { setDay(h, { sun, hemi, renderer }); const k = U.sunDir.value.clone(); k.y = Math.max(0.05, k.y); sun.target.position.set(C[0], base, -C[1]); sun.position.copy(k.normalize()).multiplyScalar(700).add(sun.target.position); }

// ---- 岩：上ふちが稜線の写し。正面と裏はゆるくふくらむ ----
function rock() {
  const g = [Math.sin(Y.az * R), Math.cos(Y.az * R)], r = [g[1], -g[0]], W = Y.width / 2, N = 170, M = 30, pos = [], uv = [], idx = [], n = site.n, topH = u => { const i = clamp((u / (Y.width * 0.9) + 0.5) * (top.length - 1), 0, top.length - 1.001), k = i | 0; return mix(top[k][3], top[k + 1][3], i - k); };
  for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, u = s * W, edge = clamp((Math.abs(u) - W * 0.9) / (W * 0.1)), gx = C[0] + r[0] * u, gy = C[1] + r[1] * u, lo = site.height(gx, gy) - 0.5, hi = mix(topH(u), lo + 0.9, edge ** 1.15);
    for (let j = 0; j <= M * 2; j++) { const q = j / M - 1, f = 1 - Math.abs(q), y = mix(lo, hi, f), side = q < 0 ? -1 : 1, th = (0.14 + (0.8 + 0.5 * (n(u * 0.45 + 20, side * 4 + 30) - 0.4)) * Math.sqrt(Math.max(0, 1 - f ** 2.6))) * (1 - 0.55 * edge), bump = ((n(u * 0.7 + 40, y * 0.8 + 40 + side * 9) - 0.5) * 0.95 + (n(u * 1.9 + y * 0.8 + 40, y * 1.3 + 70 + side * 9) - 0.5) * 0.28 + (n(u * 5 + 40, y * 4 + 90) - 0.5) * 0.1) * (1 - f ** 5), z = f > 0.9999 ? 0 : side * th + bump * side;
      pos.push(gx + g[0] * z, y, -(gy + g[1] * z)); uv.push(u / 5 + side * 0.3, y / 5); } }
  const K = M * 2 + 1; for (let i = 0; i < N; i++) for (let j = 0; j < M * 2; j++) { const a = i * K + j, b = a + K; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, air(new THREE.MeshStandardMaterial({ color: 0xa09b91, roughness: 0.95, bumpMap: site.gm, bumpScale: 1.6, side: THREE.DoubleSide }), s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float a=texture2D(bumpMap,vBumpMapUv*.9).g,b=texture2D(bumpMap,vBumpMapUv*.31).a,c=texture2D(bumpMap,vBumpMapUv*3.1).b; diffuseColor.rgb*=.5+.55*a+.25*(c-.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.105,.085),smoothstep(.52,.85,b)*.55); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.53,.44),smoothstep(.72,.9,c*.6+a*.5)*.35); }'); }));
  m.castShadow = m.receiveShadow = true; return m;
}
// ---- 光る線。m=点ごとの明るさ ----
function ribbon(pts, lo, hi) {
  const n = pts.length, p = new Float32Array(n * 6), v = new Float32Array(n * 2), idx = []; pts.forEach(([x, y, h], i) => { p.set([x, h - lo, -y, x, h + hi, -y], i * 6); v[i * 2 + 1] = 1; if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('v', new THREE.BufferAttribute(v, 1)); g.setAttribute('m', new THREE.BufferAttribute(new Float32Array(n * 2), 1)); g.setIndex(idx);
  const k = lo / (lo + hi), o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { amt: { value: 1 }, k: { value: k } }, vertexShader: 'attribute float v,m; varying float q,b; void main(){ q=v; b=m; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float q,b; uniform float amt,k; void main(){ float d=q<k?(k-q)/k:(q-k)/(1.-k); float c=exp(-d*d*70.),h=exp(-d*3.2)*(1.-d); gl_FragColor=vec4(mix(vec3(1.,.66,.2),vec3(1.,.96,.8),c),clamp(c+h*.5,0.,1.)*b*amt); }' }));
  o.frustumCulled = false; o.renderOrder = 20; o.fill = f => { const a = g.attributes.m; for (let i = 0; i < n; i++) a.array[i * 2] = a.array[i * 2 + 1] = f(i, n); a.needsUpdate = true; }; return o;
}
function hills(ridge) {   // 谷の向こうの山
  const { na, nr, v } = ridge, p = new Float32Array(v.length), idx = []; for (let k = 0; k < v.length; k += 3) { p[k] = v[k]; p[k + 1] = v[k + 1]; p[k + 2] = -v[k + 2]; }
  for (let j = 0; j < nr - 1; j++) for (let i = 0; i < na - 1; i++) { const a = j * na + i; idx.push(a, a + 1, a + na, a + 1, a + na + 1, a + na); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(na * nr), 1)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, site.ground);
}
function clearSector(m) {   // 粗い遠景のうち、細かい山と重なる所を外す
  const P = m.geometry.attributes.position, I = m.geometry.index.array, o = [], q = i => { const a = Math.atan2(P.getX(i) - C[0], -P.getZ(i) - C[1]) / R; return a > -14.5 && a < 139.5; }; for (let i = 0; i < I.length; i += 3) if (!(q(I[i]) && q(I[i + 1]) && q(I[i + 2]))) o.push(I[i], I[i + 1], I[i + 2]); m.geometry.setIndex(o);
}
function lawn(m) {   // 岩の前の広場は、平らな芝生にする
  const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = -P.getZ(i), d = Math.hypot(x - C[0], y - C[1]); if (d < 40) P.setY(i, mix(site.height(x, y), P.getY(i), clamp((d - 28) / 12))); } m.geometry.computeVertexNormals();
}
function thin(m) { const t = new THREE.Matrix4(), z = new THREE.Matrix4().makeScale(0, 0, 0); m.castShadow = false; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, t); const x = t.elements[12] - C[0], y = -t.elements[14] - C[1], d = Math.hypot(x, y), a = Math.atan2(x, y) / R; if (d < Y.open + 4 || (d < 90 && a > -25 && a < 100)) m.setMatrixAt(i, z); } m.instanceMatrix.needsUpdate = true; }
// ---- 進み方 ----
const say = (a, b = '') => { $('line').textContent = a; $('hint').textContent = b; }, set = s => { state = s; st = 0; document.body.dataset.state = s; };
function start() { const [a, e] = Y.start[round++ % Y.start.length]; want.a = cur.a = a; want.e = cur.e = e; hold = slow0 = hint = 0; off = 99; ptr = null; U.mist.value = Y.mist[0]; light(Y.hours[0]); hillLine.material.uniforms.amt.value = 0; rockLine.material.uniforms.amt.value = 1; $('again').hidden = $('fact').hidden = true; set('play'); say('この石は、どの山の形？', '横になでると歩く　縦でしゃがむ、背のび'); }
function solve() { set('joined'); ptr = null; snd.solved(); navigator.vibrate?.([20, 60, 30]); say('つながった'); }
$('again').addEventListener('click', start);
const cv = $('view');
cv.addEventListener('pointerdown', e => { snd.start(); if (ptr || state !== 'play') return; try { cv.setPointerCapture(e.pointerId); } catch {} ptr = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => { if (ptr?.id !== e.pointerId || state !== 'play') return; const dx = (e.clientX - ptr.x) / innerWidth, dy = (e.clientY - ptr.y) / innerHeight; ptr.x = e.clientX; ptr.y = e.clientY; want.a = clamp(want.a - dx * 2 * Math.atan(Math.tan(camera.fov * R / 2) * camera.aspect) / R, ...Y.range); want.e = clamp(want.e + dy * 4.5, ...Y.eyes); speed = Math.min(1, speed + Math.hypot(dx, dy) * 7); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (ptr?.id === e.pointerId) ptr = null; });

const look = new THREE.Vector3();
function step(dt) {
  U.time.value += dt; st += dt; speed *= Math.exp(-dt * 3.5); let up = 0, back = 0;
  if (state === 'play') {
    const da = Y.az - want.a, de = Y.eye - want.e; if (Math.abs(da) < Y.magnet[0] && Math.abs(de) < Y.magnet[1]) { const k = 1 - Math.exp(-dt * 2.6 * (1 - speed)); want.a += da * k; want.e += de * k; }   // 近くまで来たら、そっと合わせる
    const k = 1 - Math.exp(-dt * 10); cur.a += (want.a - cur.a) * k; cur.e += (want.e - cur.e) * k;
    const g = gaps(top, line, eyeAt(cur.a, cur.e)); off = mean(g); const near = Math.exp(-((off / Y.near) ** 2)); snd.set(speed, near);
    rockLine.fill((i, n) => Math.exp(-((g[i] / Y.glow) ** 2)) * (0.25 + 0.75 * near) * clamp(Math.min(i, n - 1 - i) / 6));
    slow0 += dt; if (slow0 > Y.hintAfter) { if (!hint) say('この石は、どの山の形？', '光る稜線に、石の上ふちを重ねる'); hint = Math.min(1, hint + dt / 2); hillLine.material.uniforms.amt.value = 0.85 * hint; } hold = off < Y.solve ? hold + dt : 0; if (hold > Y.hold) solve();
  } else if (state === 'joined' || state === 'rise') {
    cur.a += (Y.az - cur.a) * (1 - Math.exp(-dt * 5)); cur.e += (Y.eye - cur.e) * (1 - Math.exp(-dt * 5)); const w = state === 'joined' ? st / 1.1 : 9; rockLine.fill((i, n) => Math.max(0.35, Math.exp(-(((i / n - 0.5) * 2 - 0) ** 2) * 2 + Math.min(0, w * 2 - Math.abs(i / n - 0.5) * 4))) * clamp(Math.min(i, n - 1 - i) / 6));
    if (state === 'joined' && st > 1.5) { set('rise'); say('石のうしろに、同じ山'); }
  }
  if (state === 'rise' || state === 'done') {
    const t = state === 'done' ? 1 : clamp(st / Y.rise), c = ease(clamp(t * 1.5)), d = ease(clamp((t - 0.22) / 0.78)); up = c * 4.1; back = c * 4.5;
    if (state === 'rise') { light(mix(Y.hours[0], Y.hours[1], d)); U.mist.value = mix(...Y.mist, d); hillLine.material.uniforms.amt.value = ease(clamp(t * 3)) * (1 - 0.75 * ease(clamp((t - 0.6) / 0.4))); rockLine.material.uniforms.amt.value = 1 - 0.75 * ease(clamp((t - 0.6) / 0.4)); if (st > Y.rise) { set('done'); say('石の中に、山がいた'); $('fact').hidden = $('again').hidden = false; } }
  }
  const p = stand(cur.a, Y.dist + back), y = (up ? mix(eyeAt(Y.az, 0)[2], site.height(...p), 0) : site.height(...p)) + cur.e + up; camera.position.set(p[0], y, -p[1]);
  look.set(C[0], goal[2] + Y.dist * Math.tan((up ? mix(5, 1, clamp(up / 4.1)) : 5) * R) + up * 0.9 - (camera.aspect < 0.8 ? up * 0.95 : up * 0.35), -C[1]); camera.lookAt(look); dome.position.copy(camera.position);
}
let q = 1, fr = 0, slow = 0, prev = performance.now(); function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = Math.min(84, Math.max(46, 2 * Math.atan(Math.tan(23 * R) / camera.aspect) / R)); camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
function frame(now) { const ms = now - prev; prev = now; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 40) { if (slow / fr > 25 && q > 0.45) { q = Math.max(0.45, q * 0.8); resize(); } fr = slow = 0; } } step(Math.min(0.05, ms / 1000)); renderer.render(scene, camera); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (snd.c) document.hidden ? snd.c.suspend() : snd.c.resume(); });
try {
  const [a, b] = await Promise.all(['data/site.json', 'data/ridge.json'].map(async u => { const r = await fetch(u); if (!r.ok) throw Error(r.status); return r.json(); }));
  C = a.places.sacred; a.houses = a.houses.filter(o => Math.hypot(o.p.reduce((s, q) => s + q[0], 0) / o.p.length - C[0], o.p.reduce((s, q) => s + q[1], 0) / o.p.length - C[1]) > Y.open); site = new Site(a); base = site.height(...C); scene.add(await site.build(t => { $('hint').textContent = t; })); thin(site.trees); lawn(site.cityMesh); site.group.remove(site.sacred); clearSector(site.farMesh);
  const ridge = new Ridge(b, C, Y0, (x, y) => site.fract(x, y, 700) * 13 + site.fract(x + 90, y, 160) * 5); scene.add(hills(ridge), mists());
  goal = eyeAt(Y.az, Y.eye); line = ridge.line(goal); top = rockTop(line, C, goal, Y.az, Y.dist, Y.width); scene.add(rock());
  rockLine = ribbon(top.map(t => t.slice(1)), 0.16, 0.16); const far = 1100, hp = line.filter(l => Math.abs(l[0] - Y.az) < 15).map(([z, e]) => [goal[0] + Math.sin(z * R) * far, goal[1] + Math.cos(z * R) * far, goal[2] + Math.tan(e * R) * far]); hillLine = ribbon(hp, 15, 15); hillLine.fill((i, n) => clamp(Math.min(i, n - 1 - i) / 6)); scene.add(rockLine, hillLine);
  start(); document.body.classList.add('ready'); requestAnimationFrame(frame);
  window.yama = { start, step, want, cur, Y, light, get state() { return state; }, get off() { return off; }, get top() { return top; }, base, renderer };
} catch (e) { console.error(e); say('読み込めませんでした', 'ページを開き直してください'); }
