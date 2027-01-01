import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, air, sky, mists, sunAt } from './air.js';
import { setDay } from './day.js';
import { SHAPES, columns, degBetween } from './shadow-art.js';
import { T, PUZZLES } from './taiyo-config.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), V = (x, y, z) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.3, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), dome = sky();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; scene.add(hemi, sun, sun.target, dome);

// ---- 音：ずれている間はにごり、合うほど澄む和音 ----
const snd = { start() { if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(); c.resume(); this.g = c.createGain(); this.g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; this.g.connect(f).connect(c.destination); this.o = [146.8, 220, 293.7, 370].map((q, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = q; g.gain.value = [0.5, 0.35, 0.25, 0.2][i]; o.connect(g).connect(this.g); o.start(); return [o, q]; }); },
  set(move, near) { if (!this.c) return; const t = this.c.currentTime; this.g.gain.setTargetAtTime(0.02 * move + 0.10 * near * (0.35 + 0.65 * move), t, 0.12); this.o.forEach(([o, q], i) => o.frequency.setTargetAtTime(q * (1 + (1 - near) * [0, 0.021, -0.034, 0.047][i]), t, 0.08)); },
  solved() { if (!this.c) return; const c = this.c, t = c.currentTime; this.g.gain.setTargetAtTime(0, t, 0.5); [293.7, 440, 587.3, 740, 880].forEach((q, i) => { const o = c.createOscillator(), g = c.createGain(), a = t + i * 0.13; o.frequency.value = q; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.09, a + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, a + 3.2); o.connect(g).connect(c.destination); o.start(a); o.stop(a + 3.3); }); } };

const want = { h: 12, d: 0 };
let site, no = 0, P, goal, cur = { h: 12, d: 0 }, shown = { h: 0, d: 99 }, state = 'load', st = 0, hold = 0, ptr = null, speed = 0, view, tw = null, art = null, near = 0, free = false;
const box = r => { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 300, far: 1100 }); sun.shadow.camera.updateProjectionMatrix(); };
let center = V(0, 0, 0);
function light() {
  setDay(cur.h, { sun, hemi, renderer, decl: cur.d }); if (state !== 'pano' && state !== 'free') hemi.intensity *= 0.62; const d = U.sunDir.value.clone(); d.y = Math.max(0.03, d.y); sun.target.position.copy(center); sun.position.copy(d.normalize()).multiplyScalar(700).add(center); shown = { ...cur };
  const m = Math.round(cur.h * 12) * 5, k = Math.acos(clamp(cur.d / 23.44, -1, 1)) / Math.PI * 6 + 6.5, mon = Math.min(12, Math.floor(k)); $('when').textContent = `${mon}月の${Math.floor(m / 60)}時${String(m % 60).padStart(2, '0')}分`;
}
// ---- 影絵の石と、答えの形 ----
function shadowArt(p) {
  const dir = sunAt(...p.sun), H = (x, y) => site.height(x, y), { cols, h, a, mid, tan } = columns(p, dir, H), g = new THREE.Group(), pos = [], uv = [], th = T.thick / 2;
  const face = q => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(((q[i][0] * a[0] - q[i][2] * a[1]) + q[i][1] * 0.3) / 5, (q[i][1] + q[i][0] * h[0] - q[i][2] * h[1]) / 5); } };
  for (const c of cols) { const w = c.w / 2 + 0.004, C = (s, t, y) => [c.x + a[0] * w * s + h[0] * (t - th), y, -(c.y + a[1] * w * s + h[1] * (t - th))], l = c.lo, t = c.hi, cut = T.thick * tan;   // 手前の面を少し低くして、厚みで影が太らないようにする
    face([C(-1, -th, l), C(1, -th, l), C(1, -th, t - cut * 0.0), C(-1, -th, t)]); face([C(1, th, l), C(-1, th, l), C(-1, th, t), C(1, th, t)]); face([C(-1, -th, t), C(1, -th, t), C(1, th, t), C(-1, th, t)]); face([C(-1, -th, l), C(1, -th, l), C(1, th, l), C(-1, th, l)]); face([C(-1, th, l), C(-1, -th, l), C(-1, -th, t), C(-1, th, t)]); face([C(1, -th, l), C(1, th, l), C(1, th, t), C(1, -th, t)]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, air(new THREE.MeshStandardMaterial({ color: 0xa9a297, roughness: 0.95, bumpMap: site.gm, bumpScale: 5, side: THREE.DoubleSide }), s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float a=texture2D(bumpMap,vBumpMapUv*.8).g,b=texture2D(bumpMap,vBumpMapUv*.23).a; diffuseColor.rgb*=.45+.7*a; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.16,.09),smoothstep(.5,.9,b)*.45); }'); })); m.castShadow = m.receiveShadow = true; g.add(m);
  // 答えの形（光る影）。地面の上に、少しずつ浮かべて並べる
  const gp = []; const S = SHAPES[p.shape]; S.forEach(poly => { const t = THREE.ShapeUtils.triangulateShape(poly.map(q => new THREE.Vector2(...q)), []); t.forEach(f => f.forEach(i => { const [x, y] = poly[i], u = (x - mid) * p.size, v = y * p.size, X = p.at[0] + a[0] * u + h[0] * v, Y = p.at[1] + a[1] * u + h[1] * v; gp.push(X, H(X, Y) + 0.06, -Y); })); });
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); const glow = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: 0xffc65a, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp })); glow.renderOrder = 5; g.add(glow);
  const top = Math.max(...SHAPES[p.shape].flat().map(q => q[1])) * p.size, mv = top * 0.3, c = V(p.at[0] + h[0] * mv, H(...p.at), -(p.at[1] + h[1] * mv)), wide = camera.aspect > 0.9, r = wide ? 17 : 21;
  return { g, glow, hop: V(h[0] * 0 + a[0], 0, -a[1]), goal: dir, center: c, r: 34, p: V(c.x - h[0] * r * 0.2, c.y + r * 1.16, c.z + h[1] * r * 0.2), t: c.clone() };
}
function windowArt() {   // 太陽の神殿：窓の真ん中から岩の上へ届く光
  const [x, y] = site.d.places.sun, z = site.height(x, y) + 1.2, a = -1.9 + 25.5 / 44 * 4.1, R = 4.6 - 0.43, w = V(x + Math.cos(a) * R, z + 1.72, -(y + Math.sin(a) * R)), rock = V(x + 0.15, z + 0.78, -(y + 0.05)), dir = w.clone().sub(rock).normalize(), g = new THREE.Group();
  const q = new Float32Array(8 * 3 * 3 * 2), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(q, 3)); const sh = new Float32Array(48); geo.setAttribute('k', new THREE.BufferAttribute(sh, 1));
  const shaft = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, amt: { value: 0 } }, vertexShader: 'attribute float k; varying float v; varying vec3 w; void main(){ v=k; w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; varying vec3 w; uniform float amt,time; void main(){ float d=.75+.25*sin(w.x*9.+time)*sin(w.y*11.-time*.7)*sin(w.z*8.+time*.4); gl_FragColor=vec4(vec3(1.,.72,.38)*amt*d*mix(.34,.14,v),1.); }' })); shaft.frustumCulled = false; shaft.renderOrder = 6; g.add(shaft);
  const tx = -Math.sin(a), ty = Math.cos(a), W = (s, h) => V(w.x + tx * s, z + h, w.z - ty * s), frame = [W(-0.2, 1.3), W(0.2, 1.3), W(0.2, 2.15), W(-0.2, 2.15)], c = V(x, z + 0.6, -y), out = V(Math.cos(a), 0, -Math.sin(a));
  const upd = () => { const s = U.sunDir.value, f = s.dot(out), on = f > 0.25 && s.y > 0.02 ? 1 : 0; shaft.material.uniforms.amt.value = on * clamp((f - 0.25) * 3) * clamp(s.y * 12) * 1.1; if (!on) return; let n = 0; const end = frame.map(p => p.clone().addScaledVector(s, -Math.min(9, Math.max(1, (p.y - z - 0.35) / Math.max(0.04, s.y))))); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const [p, k] of [[frame[i], 0], [frame[j], 0], [end[j], 1], [frame[i], 0], [end[j], 1], [end[i], 1]]) { q.set([p.x, p.y, p.z], n * 3); sh[n++] = k; } } geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.k.needsUpdate = true; };
  return { g, upd, goal: dir, center: c, r: 16, p: V(x - Math.cos(a) * 4.6 - Math.sin(a) * 3.4, z + 4.7, -(y - Math.sin(a) * 4.6 + Math.cos(a) * 3.4)), t: V(x + Math.cos(a) * 1.0, z + 0.55, -(y + Math.sin(a) * 1.0)) };
}
// ---- 進み方 ----
const say = (a, b = '') => { $('line').textContent = a; $('hint').textContent = b; }, set = s => { state = s; st = 0; document.body.dataset.state = s; };
const PAN = () => ({ p: V(74, site.height(74, -214) + 9, 214), t: V(-24, 6, -90) });
function start(i) {
  no = i; P = PUZZLES[i]; if (art) { scene.remove(art.g); art.g.traverse(o => o.geometry?.dispose()); } art = P.kind === 'window' ? windowArt() : shadowArt(P); scene.add(art.g); goal = art.goal; center.copy(art.center); box(art.r); hold = near = 0; free = false; P.slow = 0;
  const first = state === 'load'; [want.h, want.d] = P.from; if (first) cur = { ...want }; fly(art, first ? 0 : 2.6); $('no').textContent = `${i + 1} / ${PUZZLES.length}`; $('next').hidden = true; set('play'); say(P.ask, 'なでて太陽を動かす　横は時刻、縦は季節'); light();
}
function fly(to, time) { const b = { p: to.p.clone(), t: to.t.clone() }; if (!time) { view = b; tw = null; } else tw = { a: { p: view.p.clone(), t: view.t.clone() }, b, k: 0, time }; }
function solve() { set('solved'); ptr = null; snd.solved(); navigator.vibrate?.(25); say(P.kind === 'window' ? '朝日が、岩に届いた' : `${P.name}が、いた`, P.kind === 'window' ? '南半球の冬至、6月の朝の光' : ''); }
function pano() { set('pano'); center.set(10, 0, 10); box(230); light(); fly(PAN(), 4.2); }
$('next').addEventListener('click', () => { if (no + 1 < PUZZLES.length) start(no + 1); else if (!free) { free = true; $('next').hidden = true; Object.assign(want, cur); set('free'); say('光は、自由自在', 'なでて、好きな光をさがす'); setTimeout(() => { if (free) { $('next').textContent = 'はじめから'; $('next').hidden = false; } }, 6000); } else start(0); });
const cv = $('view');
cv.addEventListener('pointerdown', e => { snd.start(); if (ptr || (state !== 'play' && state !== 'free')) return; try { cv.setPointerCapture(e.pointerId); } catch {} ptr = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => { if (ptr?.id !== e.pointerId) return; const dx = (e.clientX - ptr.x) / Math.min(innerWidth, 620), dy = (e.clientY - ptr.y) / innerHeight; ptr.x = e.clientX; ptr.y = e.clientY; want.h = clamp(want.h + dx * T.hourSpan, 6.15, 17.85); want.d = clamp(want.d - dy * T.declSpan, -23.44, 23.44); speed = Math.min(1, speed + Math.hypot(dx, dy) * 7); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (ptr?.id === e.pointerId) ptr = null; });

function step(dt) {
  U.time.value += dt; st += dt; speed *= Math.exp(-dt * 3.5);
  const k = 1 - Math.exp(-dt * T.smooth);
  if (state === 'play' || state === 'free') { cur.h += (want.h - cur.h) * k; cur.d += (want.d - cur.d) * k; if (Math.abs(cur.h - shown.h) > 0.004 || Math.abs(cur.d - shown.d) > 0.04) light(); }
  if (state === 'play') {
    const g = degBetween(U.sunDir.value, goal); near = Math.exp(-((g / T.near) ** 2)); snd.set(speed, near); P.slow += dt; hold = g < T.solve ? hold + dt : 0;
    if (art.glow) art.glow.material.opacity = P.slow > T.hintAfter ? 0.16 * clamp((P.slow - T.hintAfter) / 3) : 0; else if (P.slow > T.hintAfter && P.slow - dt <= T.hintAfter) say(P.ask, '6月の、朝の低い太陽');
    if (hold > T.hold && !tw) solve();
  }
  if (state === 'free') snd.set(speed, 0.9);
  if (state === 'solved') { const d = U.sunDir.value.clone().lerp(goal, 1 - Math.exp(-dt * 5)).normalize(); if (degBetween(d, goal) > 0.01) { U.sunDir.value.copy(d); sun.position.copy(d).multiplyScalar(700).add(center); renderer.shadowMap.needsUpdate = true; }   // 正解の光へ、そっと合わせる
    if (art.glow) { art.glow.material.opacity = 0.85 * Math.sin(Math.PI * clamp(st / 3.4)) ; const j = clamp((st - 1.1) / 2.3); art.glow.position.copy(art.hop).multiplyScalar(j * 3.5); art.glow.position.y = Math.abs(Math.sin(j * Math.PI * 4)) * 0.9; } if (st > (art.glow ? 3.6 : 4.2)) pano(); }
  if (state === 'pano' && st > 4.4 && $('next').hidden) { $('next').textContent = no + 1 < PUZZLES.length ? '次の光へ' : '自由に回す'; $('next').hidden = false; say(['1つ目の光', '2つ目の光', '3つの光が、そろった'][no], ''); }
  art.upd?.();
  if (tw) { tw.k = Math.min(1, tw.k + dt / tw.time); const q = ease(tw.k); view = { p: tw.a.p.clone().lerp(tw.b.p, q), t: tw.a.t.clone().lerp(tw.b.t, q) }; view.p.y += Math.sin(q * Math.PI) * Math.min(40, tw.a.p.distanceTo(tw.b.p) * 0.2); if (tw.k === 1) tw = null; }
  camera.position.copy(view.p); camera.lookAt(view.t); dome.position.copy(camera.position);
}
let q = 1, fr = 0, slow = 0, prev = performance.now(); function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 56 : 46; camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
function frame(now) { const ms = now - prev; prev = now; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 40) { if (slow / fr > 25 && q > 0.45) { q = Math.max(0.45, q * 0.8); resize(); } fr = slow = 0; } } step(Math.min(0.05, ms / 1000)); renderer.render(scene, camera); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (snd.c) document.hidden ? snd.c.suspend() : snd.c.resume(); });
try {
  const r = await fetch('data/site.json'); if (!r.ok) throw Error(r.status); site = new Site(await r.json()); scene.add(await site.build(t => { $('hint').textContent = t; })); site.trees.castShadow = false; scene.add(mists()); U.mist.value = 0.38;
  view = PAN(); start(0); document.body.classList.add('ready'); requestAnimationFrame(frame);
  window.taiyo = { start, step, want, get cur() { return cur; }, get state() { return state; }, get deg() { return degBetween(U.sunDir.value, goal); }, get goal() { return goal; }, renderer, PUZZLES, sunAt };
} catch (e) { console.error(e); say('読み込めませんでした', 'ページを開き直してください'); }
