import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, air, sky, mists } from './air.js';
import { setDay } from './day.js';
import { Course, Run, bot, DS } from './course.js';
import { makeLlama } from './llama.js';
import { snd } from './run-sound.js';
import { C } from './run-config.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.15, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), dome = sky();
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 250, bottom: -250, near: 100, far: 1500 }); scene.add(hemi, sun, sun.target, dome);
const W = (p, v = new THREE.Vector3()) => v.set(p[0], p[2], -p[1]), yawOf = f => Math.atan2(f.fx, -f.fy), M = (c, r = 0.9, o = {}) => air(new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o }));

let site, course, run, me, state = 'load', st = 0, props = [], friends = [], coinMesh, coinGlow, blob, arch, hitT = 0, lastHoof = 0, shake = 0, bags = [], told = {}, spots = [], spotAt = 0, auto = false, base = new THREE.Vector3(), look = new THREE.Vector3(), camNow = null, lean = 0;
// ---- 道：石だたみ、急な所は石段 ----
function road() {
  const B = site.bag(), E = [-2.45, -0.78, 0.78, 2.45], span = s => course.things.some(o => o.kind === 'bridge' && s > o.s - 4.5 && s < o.s + o.len + 4.5), P = (s, u, y) => { const q = course.at(s, u); return [q[0], y ?? q[2], -q[1]]; }, H = s => course.frame(s).h;
  const stair = s => Math.abs(course.slope(s)) > 0.13, top = s => { const a = Math.floor(s + 1e-6); return stair(a + 0.5) ? [H(a + 0.5), H(a + 0.5)] : [H(s), H(s + DS)]; }, ok = (s, l) => s >= -14 && s < course.len + 16 && (s < 0 || s > course.len || (course.solid(s + 0.25, l) && !span(s + 0.25)));
  const curb = [];
  for (let s = -14; s < course.len + 16; s += DS) { const [a, b] = top(s), [a1] = top(s + DS), t = 0.86 + 0.16 * site.n(s * 0.8, 3);
    for (let l = -1; l <= 1; l++) { if (!ok(s, l)) continue; const x0 = E[l + 1], x1 = E[l + 2]; B.quad(P(s, x0, a), P(s, x1, a), P(s + DS, x1, b), P(s + DS, x0, b), x1 - x0, s * 1.2, (s + DS) * 1.2, t, x0 * 1.2 + 9); if (Math.abs(a1 - b) > 0.02 && ok(s + DS, l)) B.quad(P(s + DS, x0, Math.min(a1, b) - 0.05), P(s + DS, x1, Math.min(a1, b) - 0.05), P(s + DS, x1, Math.max(a1, b)), P(s + DS, x0, Math.max(a1, b)), x1 - x0, 0, 0.3, 0.62, x0 + 9);
      for (const d of [-1, 1]) if (l + d < -1 || l + d > 1 || !ok(s, l + d)) { const x = d < 0 ? x0 : x1, dp = Math.abs(l + d) > 1 ? 1.6 : 6; B.quad(P(s, x, a - dp), P(s + DS, x, b - dp), P(s + DS, x, b), P(s, x, a), DS, 0, dp, 0.8, s); if (site.n(s * 2.3, l * 7 + d) > 0.3) curb.push([s + 0.25, x + d * 0.05, (a + b) / 2]); }
      for (const d of [0, 1]) if (!ok(s + (d ? DS : -DS), l)) { const q = s + d * DS, y = d ? b : a; B.quad(P(q, x0, y - 7), P(q, x1, y - 7), P(q, x1, y), P(q, x0, y), x1 - x0, 0, 7, 0.78, x0 + 3); } } }
  // 低い石の壁
  for (const o of course.things) if (o.kind === 'wall') { const y = H(o.s) - 0.15, z = y + 0.78, a = o.s - 0.25, b = o.s + 0.25, L = -2.5, R = 2.5; B.quad(P(a, L, y), P(a, R, y), P(a, R, z), P(a, L, z), 5, 0, 0.8, 1, o.s); B.quad(P(b, L, y), P(b, R, y), P(b, R, z), P(b, L, z), 5, 0, 0.8, 0.9, o.s); B.quad(P(a, L, z), P(a, R, z), P(b, R, z), P(b, L, z), 5, 0, 0.5, 1.18, o.s); for (const u of [L, R]) B.quad(P(a, u, y), P(b, u, y), P(b, u, z), P(a, u, z), 0.5, 0, 0.8, 0.9); }
  B.done(site.fine, scene);
  const g = new THREE.BoxGeometry(0.34, 0.3, 0.46); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(72).fill(1.08), 3)); const m = new THREE.InstancedMesh(g, site.fine, curb.length), o = new THREE.Object3D(); curb.forEach(([s, u, y], i) => { const p = course.at(s, u), r = site.n(i * 1.7, 2); o.position.set(p[0], y + 0.03 + r * 0.06, -p[1]); o.rotation.set(r * 0.2 - 0.1, yawOf(course.frame(s)) + r * 0.5 - 0.25, 0); o.scale.setScalar(0.8 + r * 0.5); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}
function bridges() {
  const wood = M('#8a6641'), dark = M('#6a4c2f'), rope = M('#b79a62'), L = [], put = (s, u, y, rx, rz, w = 1) => L.push([s, u, y, rx, rz, w]);
  for (const o of course.things) if (o.kind === 'bridge') {
    const a = o.s - 4.6, b = o.s + o.len + 4.6; for (let s = a; s <= b; s += 0.47) { const r = site.n(s * 3.1, 5) - 0.5, d = Math.max(o.s - s, s - o.s - o.len); if (d < 0.1) continue; put(s, r * 0.12, 0, r * 0.1, d < 0.9 ? r * 0.3 : r * 0.05); } for (const [s, k] of [[o.s + 0.1, 1], [o.s + o.len - 0.1, -1]]) for (let i = 0; i < 3; i++) put(s + k * 0.05, (i - 1) * 0.5, -0.55 - i * 0.5, 1.35 * k, (i - 1) * 0.35, 0.6);
    for (const u of [-2.5, 2.5]) { for (const s of [a - 0.2, b + 0.2]) { const p = W(course.at(s, u, 0.55)), q = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.9, 8), dark); q.position.copy(p); q.castShadow = true; scene.add(q); }
      for (const [s0, s1] of [[a - 0.2, o.s + 0.3], [b + 0.2, o.s + o.len - 0.3]]) for (const h of [1.3, 0.05]) { const pt = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pt.push(W(course.at(mix(s0, s1, t), u, h - 0.35 * Math.sin(t * 2.2) - (h > 1 ? Math.max(0, t - 0.8) * 9 : 0)))); } scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt), 20, 0.045, 5), rope)); } } }
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(4.8, 0.1, 0.38), wood, L.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; L.forEach(([s, u, y, rx, rz, w], i) => { W(course.at(s, u, y - 0.05), o.position); o.rotation.set(rx, yawOf(course.frame(s)), rz); o.scale.set(w, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}
function stones() {
  for (const o of course.things) if (o.kind === 'rock' || o.kind === 'roll') { const p = course.at(o.s, o.lane * C.lane, 0.42), r = o.kind === 'roll' ? 0.66 : 0.62; site.lump(p[0], p[1], p[2], r * 1.08, r, r, o.id * 7 + 5, o.id); const m = site.group.children.at(-1); site.group.remove(m); scene.add(m); m.castShadow = o.kind === 'rock'; props.push({ o, m }); if (o.kind === 'roll') { const b = blob.clone(); scene.add(b); props.at(-1).b = b; } }
}
function disc() { const g = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2); return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; void main(){ gl_FragColor=vec4(.02,.03,.04,.55*smoothstep(1.,.25,length(q))); }' })); }
// ---- 黄金のインカコイン：太陽の顔 ----
function coins() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f2b632'; x.fillRect(0, 0, 128, 128); x.translate(64, 64); x.strokeStyle = '#9a5f0c'; x.fillStyle = '#ffe28a'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 57, 0, 7); x.stroke(); for (let i = 0; i < 12; i++) { x.save(); x.rotate(i * Math.PI / 6); x.beginPath(); x.moveTo(-8, -31); x.lineTo(0, -50); x.lineTo(8, -31); x.closePath(); x.fill(); x.lineWidth = 2.5; x.stroke(); x.restore(); } x.beginPath(); x.arc(0, 0, 29, 0, 7); x.fill(); x.lineWidth = 4; x.stroke(); x.fillStyle = '#7a470a'; for (const s of [-1, 1]) x.fillRect(s * 11 - 4, -9, 8, 9); x.fillRect(-3, -3, 6, 11); x.fillRect(-11, 13, 22, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.CylinderGeometry(0.34, 0.34, 0.07, 24), f = new THREE.MeshStandardMaterial({ map: t, metalness: 0.35, roughness: 0.3, emissive: '#c77f10', emissiveIntensity: 0.55 }), e = new THREE.MeshStandardMaterial({ color: '#f0ad28', metalness: 0.5, roughness: 0.3, emissive: '#b06a08', emissiveIntensity: 0.6 }); g.rotateX(Math.PI / 2); coinMesh = new THREE.InstancedMesh(g, [e, f, f], course.coins.length); coinMesh.frustumCulled = false; scene.add(coinMesh);
}
const PN = 220, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), pl = new Float32Array(PN), pv = new Float32Array(PN * 4); let pi = 0;
const parts = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 } }, vertexShader: 'attribute float l; attribute vec3 c; varying float q; varying vec3 k; uniform float px; void main(){ q=l; k=c; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=l>0.?min(px*.022,px*.16*(.5+min(l,1.))/-v.z):0.; }', fragmentShader: 'varying float q; varying vec3 k; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(k,smoothstep(1.,.3,d)*min(1.,q*1.6)); }' }));
for (const [k, a, n] of [['position', pp, 3], ['c', pc, 3], ['l', pl, 1]]) parts.geometry.setAttribute(k, new THREE.BufferAttribute(a, n)); parts.frustumCulled = false; scene.add(parts);
function burst(p, n, col, sp = 2, g = 5, life = 0.7) { for (let i = 0; i < n; i++) { pp.set([p.x, p.y, p.z], pi * 3); pc.set(Array.isArray(col[0]) ? col[i % col.length] : col, pi * 3); const a = Math.random() * 6.3, u = Math.random(); pv.set([Math.cos(a) * sp * u, sp * (0.4 + Math.random()), Math.sin(a) * sp * u, g], pi * 4); pl[pi] = life + Math.random() * 0.4; pi = (pi + 1) % PN; } }

function goalSet() {
  const s = course.len - 2.2, f = course.frame(s), g = new THREE.Group(); W(course.at(s, 0), g.position); g.rotation.y = yawOf(f); const wood = M('#7a5836'); for (const x of [-2.9, 2.9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 4.6, 8), wood); p.position.set(x, 1.9, 0); p.castShadow = true; g.add(p); }
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); ['#c8342f', '#f3b53a', '#1f6f78', '#f6e3b4', '#7a2f6b', '#e0892b'].forEach((k, i) => { x.fillStyle = k; x.fillRect(0, i < 3 ? i * 10 : 96 - (6 - i) * 10, 512, 10); }); x.fillStyle = '#f6e9c8'; x.fillRect(0, 30, 512, 36); x.fillStyle = '#a32a26'; x.font = '700 34px "Shippori Mincho",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('聖なる岩　荷物の到着口', 256, 49); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 1.1, 20, 1), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 1 })); b.position.y = 3.65; b.rotation.y = Math.PI; g.add(b); arch = b; scene.add(g);
}
// ---- 進み方 ----
const say = (a, b = '') => { $('line').textContent = a; $('hint').textContent = b; }, set = s => { state = s; st = 0; document.body.dataset.state = s; };
const tip = t => { const e = $('tip'); if (e.textContent !== t) e.textContent = t; e.classList.toggle('on', !!t); };
function ready() { run = new Run(course); hitT = shake = lean = 0; bags.forEach(b => scene.remove(b.m)); bags = []; camNow = null; props.forEach(({ m }) => { m.visible = true; }); me.packs.forEach(p => { p.visible = true; }); told = {}; spotAt = 0; lastHoof = 0; $('place').classList.remove('on'); hud(); }
function title() { ready(); set('title'); $('go').hidden = false; $('go').textContent = '走る'; say('リャマ便', '荷物3つを、聖なる岩まで届ける'); }
function go() { snd.start(); if (state !== 'title') ready(); $('go').hidden = true; say(''); set('run'); snd.music(true); snd.bleat(); }
$('go').addEventListener('click', go);
function over(win) {
  set(win ? 'goal' : 'lost'); snd.music(false); tip(''); let best = 0; const n = course.coins.length; if (win) { snd.goal(); try { best = +localStorage.getItem('llama-best') || 0; if (run.coins > best) localStorage.setItem('llama-best', run.coins); } catch {} say(run.cargo === 3 ? 'ぜんぶ、届けた！' : `荷物を ${run.cargo}つ、届けた`, `インカコイン ${run.coins} / ${n}${best && run.coins > best ? '　新記録' : best ? `　最高 ${Math.max(best, run.coins)}` : ''}`); } else say('荷物が、なくなった', `聖なる岩まで、あと ${Math.max(1, Math.round(course.len - 6 - run.s))}メートル`);
  setTimeout(() => { if (state === 'goal' || state === 'lost') { $('go').textContent = 'もう一度'; $('go').hidden = false; } }, win ? 1900 : 900);
}
let hudS = ''; function hud() { const k = `${run.cargo}/${run.coins}`; $('dot').style.left = `${clamp(run.s / (course.len - 6)) * 100}%`; if (k === hudS) return; hudS = k; $('coins').textContent = run.coins; [...$('cargo').children].forEach((e, i) => e.classList.toggle('off', i >= run.cargo)); $('cargo').setAttribute('aria-label', `荷物 ${run.cargo}つ`); }
// ---- 指 ----
let ptr = null; const cv = $('view');
cv.addEventListener('pointerdown', e => { if (state !== 'run' || ptr) return; snd.start(); try { cv.setPointerCapture(e.pointerId); } catch {} ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, t: 0, used: false }; });
cv.addEventListener('pointermove', e => { if (ptr?.id !== e.pointerId) return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; if (Math.hypot(dx, dy) > 6) ptr.far = true; if (Math.abs(dx) > C.swipe && Math.abs(dx) > Math.abs(dy)) { run.move(Math.sign(dx)); ptr.used = true; ptr.x = e.clientX; ptr.y = e.clientY; } else if (dy < -C.swipe * 1.3 && !ptr.used) { run.hop(); ptr.used = true; } });
cv.addEventListener('pointerup', e => { if (ptr?.id !== e.pointerId) return; if (!ptr.used && state === 'run') run.hop(); ptr = null; }); cv.addEventListener('pointercancel', () => { ptr = null; });
addEventListener('keydown', e => { if (e.repeat) return; if (state !== 'run') return; if (e.key === 'ArrowLeft') run.move(-1); else if (e.key === 'ArrowRight') run.move(1); else if (e.key === ' ' || e.key === 'ArrowUp') { run.hop(); e.preventDefault(); } });

const GOLD = [[1, .82, .3], [1, .95, .7]], DUST = [.72, .64, .5], PETAL = [[.9, .2, .25], [1, .75, .2], [1, .95, .85], [.85, .35, .55]], tmp = new THREE.Vector3(), ob = new THREE.Object3D(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
function events() {
  for (const [k, v] of run.ev) { const p = me.root.position;
    if (k === 'coin') { const o = course.coins[v]; W(course.at(o.s, o.lane * C.lane, o.y), tmp); burst(tmp, 7, GOLD, 2.2, 5, 0.35); snd.coin(run.chain); if (run.chain % 12 === 0) { me.look(Math.random() < 0.5 ? 1.25 : -1.25, 0.8); snd.bleat(1.1); } }
    else if (k === 'jump') { snd.jump(); burst(p, 8, DUST, 1.6, 3, 0.35); } else if (k === 'land') { snd.land(); burst(p, 12, DUST, 2, 3, 0.4); } else if (k === 'side') snd.side(); else if (k === 'fall') snd.fall();
    else if (k === 'back') { burst(p, 14, DUST, 2, 2, 0.5); }
    else if (k === 'hit') { snd.hit(); navigator.vibrate?.(70); hitT = 1; shake = 1; if (v.kind === 'rock' || v.kind === 'roll') { const q = props.find(q => q.o === v); if (q) { q.m.visible = false; burst(q.m.position, 26, [.66, .62, .55], 4, 9, 0.7); } } const i = run.cargo, b = me.packs[i]; if (b) { b.visible = false; const m = b.clone(); m.visible = true; b.getWorldPosition(m.position); m.scale.setScalar(1.1); scene.add(m); bags.push({ m, v: [(Math.random() - 0.5) * 4, 6, (Math.random() - 0.5) * 4], t: 0 }); } }
    else if (k === 'goal') over(true); else if (k === 'lost') over(false); }
  run.ev.length = 0;
}
function tips() {
  if (run.s > 130) { tip(''); return; } const o = course.things.find(o => o.s > run.s - 1 && !run.gone.has(o.id)); if (!o) return; const d = o.s - run.s; let t = ''; if (d < 15 && d > 0) { if (o.kind === 'rock' || o.kind === 'friend' || o.kind === 'roll') t = course.things.some(q => q.s === o.s && q.lane === run.lane) ? '横にスワイプで、よける' : ''; else if (o.kind === 'wall') t = 'タップで、ジャンプ'; else if (o.kind === 'gap') t = '道がない　タップ！'; } tip(t);
}
function step(dt) {
  U.time.value += dt; st += dt; if (ptr && !ptr.used && !ptr.far) { ptr.t += dt; if (ptr.t > C.tap && state === 'run') { run.hop(); ptr.used = true; } }
  if (state === 'run') { if (auto) bot(run); const n = Math.max(1, Math.ceil(dt / 0.02)); for (let i = 0; i < n && state === 'run'; i++) { run.step(dt / n); events(); } tips(); hud(); snd.tick(); const q = spots[spotAt]; if (q && run.s > q[0]) { $('place').textContent = q[1]; $('place').classList.add('on'); spotAt++; placeT = 2.4; } }
  if (placeT > 0 && (placeT -= dt) <= 0) $('place').classList.remove('on');
  const f = course.frame(run.s), sl = Math.atan(course.slope(run.s)); W(course.at(run.s, run.u, run.y + 0.02), me.root.position); const r = me.root.rotation; r.order = 'YXZ'; lean += ((run.lane * C.lane - run.u) * 0.7 - lean) * Math.min(1, dt * 12); r.y = yawOf(f) - lean * 0.45; r.x = run.air || run.state === 'fall' ? 0 : -sl; hitT = Math.max(0, hitT - dt * 1.3); shake = Math.max(0, shake - dt * 2.5);
  const going = state === 'run'; me.animate(dt, { run: going ? run.v / 11 : 0, air: going && (run.air || run.state === 'fall'), vy: run.state === 'fall' ? -8 : run.vy, hit: hitT, lean, joy: state === 'goal' }); me.root.visible = !(going && run.safe > 0 && hitT < 0.5 && (run.safe * 12 | 0) % 2);
  if (going && !run.air && run.state === 'run') { lastHoof += run.v * dt; if (lastHoof > 1.35) { lastHoof = 0; snd.hoof(); if (Math.random() < 0.6) burst(me.root.position, 2, DUST, 0.9, 1.5, 0.3); } }
  blob.visible = run.state !== 'fall' && course.solid(run.s, clamp(Math.round(run.u / C.lane), -1, 1)); W(course.at(run.s, run.u, 0.1), blob.position); const bs = 0.72 - Math.min(0.3, run.y * 0.2); blob.scale.set(bs * 0.8, 1, bs * 1.3); blob.rotation.set(-sl, yawOf(f), 0, 'YXZ');
  for (const q of props) { const d = q.o.s - run.s; if (q.o.kind !== 'roll') continue; const s = run.place(q.o), near = Math.abs(s - run.s) < 75; q.m.visible = near && !run.gone.has(q.o.id) && course.solid(s, q.o.lane); q.b.visible = q.m.visible; W(course.at(s, q.o.lane * C.lane, 0.6 + Math.abs(Math.sin(s * 0.9)) * 0.14), q.m.position); q.m.rotation.set(0, yawOf(course.frame(s)), 0, 'YXZ'); q.m.rotateX(s * 1.5 * -1); W(course.at(s, q.o.lane * C.lane, 0.1), q.b.position); q.b.scale.setScalar(0.85); if (near && run.roll.has(q.o.id) && Math.random() < dt * 14 && q.m.visible) burst(q.b.position, 1, DUST, 1, 2, 0.4); }
  // 道草を食うリャマたち
  const L = course.things.filter(o => o.kind === 'friend' && o.s > run.s - 7 && o.s < run.s + 52); friends.forEach((a, i) => { const o = a.fix || L.find(o => o.id % friends.length === i); a.root.visible = !!o; if (!o) return; const g = course.frame(o.s), hop = run.gone.has(o.id) ? 1 : 0; W(course.at(o.s + hop * 1.2, o.lane * C.lane * (1 + hop * 0.9)), a.root.position); a.root.rotation.y = yawOf(g) + (a.fix ? Math.PI : (o.id % 2 ? 1.9 : -1.9)); if (!a.fix && o.s - run.s < 18 && Math.random() < dt * 2) a.look(o.id % 2 ? 0.9 : -0.9, 1); a.animate(dt, { joy: (a.fix && state === 'goal') || hop }); });
  for (let i = 0; i < course.coins.length; i++) { const o = course.coins[i]; if (run.got.has(i) || o.s < run.s - 5 || o.s > run.s + 90) { coinMesh.setMatrixAt(i, HIDE); continue; } W(course.at(o.s, o.lane * C.lane, o.y + Math.sin(U.time.value * 3 + o.s) * 0.06), ob.position); ob.rotation.set(0, yawOf(course.frame(o.s)) + Math.sin(U.time.value * 2.6 + o.s * 0.35) * 0.9, 0); ob.updateMatrix(); coinMesh.setMatrixAt(i, ob.matrix); } coinMesh.instanceMatrix.needsUpdate = true;
  bags.forEach(b => { b.t += dt; b.v[1] -= 15 * dt; b.m.position.x += b.v[0] * dt; b.m.position.y += b.v[1] * dt; b.m.position.z += b.v[2] * dt; b.m.rotation.x += dt * 6; b.m.rotation.z += dt * 4; }); if (bags[0]?.t > 2.5) scene.remove(bags.shift().m);
  if (state === 'goal' && Math.random() < dt * 26) { W(course.at(run.s + Math.random() * 4 - 1, Math.random() * 6 - 3, 4), tmp); burst(tmp, 1, [PETAL[Math.random() * 4 | 0]], 0.8, 1.1, 2.4); }
  for (let i = 0; i < PN; i++) if (pl[i] > 0) { pl[i] = Math.max(0, pl[i] - dt); pv[i * 4 + 1] -= pv[i * 4 + 3] * dt; for (let k = 0; k < 3; k++) pp[i * 3 + k] += pv[i * 4 + k] * dt; } for (const k of ['position', 'c', 'l']) parts.geometry.attributes[k].needsUpdate = true;
  if (arch) { const P = arch.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 1.6 + U.time.value * 2.6) * 0.09); P.needsUpdate = true; }
  cam(dt);
}
let placeT = 0;
function cam(dt) {
  const s = run.s, u = run.u, front = state === 'title' || state === 'goal', p = new THREE.Vector3(), t = new THREE.Vector3(), tall = camera.aspect < 0.8;
  if (front) { const a = state === 'goal' ? 0.5 + st * 0.10 : 0.62 + Math.sin(st * 0.3) * 0.12, d = state === 'goal' ? (tall ? 5.0 : 4.6) : (tall ? 3.6 : 3.3); W(course.at(s + Math.cos(a) * d, u + Math.sin(a) * d), p); p.y = me.root.position.y + (state === 'goal' ? 1.6 : 1.45); t.copy(me.root.position); t.y += tall ? (state === 'goal' ? 0.75 : 0.85) : 1.15; }
  else { const k = ease(clamp(st / 1.1)); const back = tall ? 5.6 : 5.2; W(course.at(s - back, u * 0.62, 0), p); const h0 = course.frame(s).h; p.y = Math.max(p.y, h0 - 1.2) + (tall ? 3.35 : 2.9); W(course.at(s + 7.5, u * 0.45, 1.0), t); if (state === 'lost') { p.y += 0; } if (k < 1 && state === 'run') { const a = mix(0.62, Math.PI, k), d = mix(3.6, back, k), q = new THREE.Vector3(); W(course.at(s + Math.cos(a) * d, u + Math.sin(a) * d), q); q.y = me.root.position.y + mix(1.45, 3.35, k); p.lerp(q, 1 - k ** 3); const e = me.root.position.clone(); e.y += 0.9; t.lerp(e, 1 - k); } }
  if (!camNow) { camNow = true; base.copy(p); look.copy(t); } const q = state === 'run' && st > 1.1 ? 1 - Math.exp(-dt * 14) : state === 'goal' ? 1 - Math.exp(-dt * 2.6) : 1; base.lerp(p, q); look.lerp(t, q); camera.position.copy(base); if (shake) { camera.position.y += Math.sin(st * 70) * 0.09 * shake; camera.position.x += Math.sin(st * 57) * 0.07 * shake; } camera.lookAt(look); dome.position.copy(camera.position);
}
let q = 1, fr = 0, slow = 0, prev = performance.now(); function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 66 : 54; camera.updateProjectionMatrix(); parts.material.uniforms.px.value = innerHeight * renderer.getPixelRatio(); } addEventListener('resize', resize); resize();
function frame(now) { const ms = now - prev; prev = now; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 30) { if (slow / fr > 21 && q > 0.45) { q = Math.max(0.45, q * 0.8); resize(); } fr = slow = 0; } } step(Math.min(0.05, ms / 1000)); renderer.render(scene, camera); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (snd.c) document.hidden ? snd.c.suspend() : snd.c.resume(); });
try {
  const r = await fetch('data/site.json'); if (!r.ok) throw Error(r.status); site = new Site(await r.json()); let plays = 0; try { plays = +localStorage.getItem('llama-plays') || 0; localStorage.setItem('llama-plays', plays + 1); } catch {}
  course = new Course(site, plays % 2 === 1); course.carve(site); scene.add(await site.build(t => { $('hint').textContent = t; })); $('hint').textContent = 'リャマが、したくをしています'; await new Promise(r => setTimeout(r, 20));
  { const t = new THREE.Matrix4(); for (let i = 0; i < site.trees.count; i++) { site.trees.getMatrixAt(i, t); const x = t.elements[12], y = -t.elements[14]; if (course.p.some(([a, b], k) => !(k % 3) && Math.hypot(a - x, b - y) < 6.5)) site.trees.setMatrixAt(i, HIDE); } }
  site.rockMat().bumpScale = 1.5; scene.add(mists()); blob = disc(); scene.add(blob); road(); bridges(); stones(); coins(); goalSet(); me = makeLlama(); scene.add(me.root);
  const coats = [['#8d5f3c', '#e9d7bd'], ['#f4efe4', '#fff8ea'], ['#4b3a33', '#a98a6d'], ['#c99a62', '#f1e0c2'], ['#d9cdbb', '#8a6a50'], ['#7b4a34', '#d9b48c']]; friends = coats.map(([a, b], i) => makeLlama({ coat: a, face: b, full: false, cargo: false, hat: i % 2 ? i : false })); for (const [i, u] of [[-1, -1.05], [0, 0], [1, 1.05]]) { const a = makeLlama({ coat: coats[i + 2][0], face: coats[i + 2][1], full: false, cargo: false, hat: i + 3 }); a.fix = { s: course.len + 1.6 + Math.abs(i) * 0.3, lane: u, id: 900 + i }; friends.push(a); } friends.forEach(a => scene.add(a.root));
  const P = site.d.places, near = q => { let b = 1e9, s = 0; course.p.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < b) { b = d; s = i * DS; } }); return s; }; spots = [[near([62, -196]) - 6, '見張り小屋の下'], [near(P.gate) - 8, '町の門'], [near([-9, -66]) - 8, '石切り場'], [near(P.three) - 6, '三つの窓の神殿'], [near([-9, 58]) - 10, '大広場'], [course.len - 42, '聖なる岩']].sort((a, b) => a[0] - b[0]);
  setDay(8.35, { sun, hemi, renderer }); U.mist.value = 0.34; title(); document.body.classList.add('ready'); requestAnimationFrame(frame);
  window.llama = { step, go, title, get run() { return run; }, get state() { return state; }, course, renderer, camera, me, set auto(v) { auto = v; } };
} catch (e) { console.error(e); say('読み込めませんでした', 'ページを開き直してください'); }
