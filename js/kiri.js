import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, air, sky, mists, fogLayers } from './air.js';
import { setDay } from './day.js';
import { findRoute, lengthOf, nearest, carve, DROP, RISE } from './route.js';
import { Sound } from './sound.js';
import { K } from './kiri-config.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), V = (x, y, z) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.8, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), sound = new Sound(), dome = sky();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.25; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 230, bottom: -230, near: 100, far: 1500 });
scene.add(hemi, sun, sun.target, dome);
const day = h => { setDay(h, { sun, hemi, renderer }); U.fogCol.value.copy(U.haze.value).lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(1.02); };

let site, road, total, layers, state = 'load', me = { x: 0, y: 0, h: 0, a: 0, step: 0 }, queue = [], trail = [], falls = 0, wipes = 0, time = 0, breath = 1, st = 0, ptr = null, act = null, whoosh = 0, told = false;
// ---- 霧の晴れぐあいの表 ----
const CELL = 1.5; let cw, ch, clr, air2, bytes, tex;   // clr=地面、air2=霧の層
function makeClear() { const c = site.c; cw = Math.ceil(c.nx / CELL); ch = Math.ceil(c.ny / CELL); clr = new Float32Array(cw * ch); air2 = new Float32Array(cw * ch); bytes = new Uint8Array(cw * ch * 2); tex = new THREE.DataTexture(bytes, cw, ch, THREE.RGFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; U.clearTex.value = tex; U.fogBox.value.set(c.x0, -(c.y0 + c.ny), cw * CELL, ch * CELL); }
const FULL = 1 + K.hold / K.close;
const both = (x, y, r, v) => { open(x, y, r, v); open(x, y, r, v, air2); };
function open(x, y, r, v = FULL, map = clr) { const b = U.fogBox.value, i0 = (x - b.x) / CELL, j0 = (-y - b.y) / CELL, R = r / CELL; for (let j = Math.max(0, Math.ceil(j0 - R)); j <= Math.min(ch - 1, j0 + R); j++) for (let i = Math.max(0, Math.ceil(i0 - R)); i <= Math.min(cw - 1, i0 + R); i++) { const d = Math.hypot(i - i0, j - j0) / R; if (d < 1) { const k = j * cw + i, q = v * Math.min(1, (1 - d) * 2.4); if (map[k] < q) map[k] = q; } } }
const fogTick = dt => { const d = dt / K.close; const f = (m, o) => { for (let k = 0; k < m.length; k++) { const v = m[k] = Math.max(0, m[k] - d); bytes[k * 2 + o] = v >= 1 ? 255 : 255 * v * v * (3 - 2 * v); } }; f(clr, 0); f(air2, 1); tex.needsUpdate = true; };

// ---- 旅人 ----
const man = new THREE.Group(), body = new THREE.Group(), legs = []; man.add(body); man.scale.setScalar(2.1);
{ const M = (c, r = 0.9) => air(new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide })), add = (g, m, y, p = body) => { const o = new THREE.Mesh(g, m); o.position.y = y; p.add(o); return o; };
  const pts = [[0.10, 1.42], [0.24, 1.34], [0.36, 1.05], [0.46, 0.62], [0.47, 0.56]].map(p => new THREE.Vector2(...p)); add(new THREE.LatheGeometry(pts, 20), M(0xb3261e), 0); [[0.415, 0.8, 0xf0c04a], [0.44, 0.7, 0x1f6f6b], [0.385, 0.93, 0xf3ead2]].forEach(([r, y, c]) => add(new THREE.CylinderGeometry(r, r + 0.022, 0.06, 20, 1, true), M(c), y));
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 0.13, 0.62, 0); const o = add(new THREE.CylinderGeometry(0.075, 0.065, 0.6, 8), M(0x2b2722), -0.3, l); o.position.y = -0.3; body.add(l); legs.push(l); }
  add(new THREE.SphereGeometry(0.17, 16, 12), M(0x9a6238), 1.56); add(new THREE.CylinderGeometry(0.34, 0.36, 0.035, 20), M(0xe9dcc0), 1.66); add(new THREE.CylinderGeometry(0.15, 0.19, 0.17, 16), M(0xe9dcc0), 1.75); add(new THREE.CylinderGeometry(0.192, 0.196, 0.05, 16), M(0x7a1d18), 1.70);
  const bag = add(new THREE.SphereGeometry(0.24, 12, 10), M(0x2d6fa3), 1.1); bag.scale.set(1, 0.9, 0.7); bag.position.z = -0.32; }
const flat = (c, op, o = {}) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.45, 40).rotateX(-Math.PI / 2), flat(0xffe7a6, 0.9)); ring.renderOrder = 30;
const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 14).rotateX(-Math.PI / 2), flat(0xfff0c0, 0.95), 400); dots.renderOrder = 31; dots.frustumCulled = false; dots.count = 0;
const beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 60), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `varying vec2 q; void main(){ q=uv; vec4 v=modelViewMatrix*vec4(0.,position.y,0.,1.); v.x+=position.x; gl_Position=projectionMatrix*v; }`, fragmentShader: `varying vec2 q; uniform float time; void main(){ float x=(q.x-.5)*2.; float a=(exp(-x*x*22.)*.75+exp(-x*x*4.)*.28)*(1.-q.y)*(.8+.2*sin(time*2.4)); gl_FragColor=vec4(vec3(1.,.72,.30)*a,a); }` })); beam.renderOrder = 29; beam.frustumCulled = false;

const say = (a, b = '') => { $('line').textContent = a; $('hint').textContent = b; };
const ground = (x, y) => site.height(x, y);
function reset() {
  [me.x, me.y] = road[0]; me.h = ground(me.x, me.y); me.a = Math.PI; queue = []; trail = [[me.x, me.y]]; falls = wipes = time = 0; breath = 1; act = null; told = false; st = 0; clr.fill(FULL + K.intro / K.close); air2.fill(FULL + K.intro / K.close); U.fogOn.value = 1; U.mist.value = 0.5; day(7.3);
  man.traverse(o => o.layers.set(1)); state = 'intro'; document.body.dataset.state = state; $('end').hidden = true; man.visible = true; body.rotation.set(0, 0, 0); body.position.y = 0; beam.visible = ring.visible = true; say('道を、覚える', '光の柱が、聖なる広場'); camNow = null; hud();
}
const hud = () => { $('left').textContent = Math.max(0, Math.round(total - nearest(road, me.x, me.y).at / (road.length - 1) * total)); $('breath').style.transform = `scaleX(${breath})`; };

// ---- 歩く ----
function walk(dt) {
  let left = K.speed * dt;
  while (left > 0 && queue.length) {
    const [gx, gy] = queue[0], dx = gx - me.x, dy = gy - me.y, d = Math.hypot(dx, dy); if (d < 0.05) { queue.shift(); continue; }
    const s = Math.min(0.12, d, left), ux = dx / d, uy = dy / d, nx = me.x + ux * s, ny = me.y + uy * s, ax = me.x + ux * 0.9, ay = me.y + uy * 0.9, h0 = ground(me.x, me.y), dh = ground(ax, ay) - h0, safe = nearest(road, nx, ny).d < K.roadHalf && nearest(road, ax, ay).d < K.roadHalf + 0.5;
    me.a += Math.atan2(Math.sin(Math.atan2(ux, -uy) - me.a), Math.cos(Math.atan2(ux, -uy) - me.a)) * 0.18;
    if (!safe) {
      if (house(ax, ay) || dh > RISE) { queue = []; sound.hit(150, 0.2, 0.1, 600); say('石垣で、進めない', '霧をなでて、道をさがす'); return; }
      if (dh < -DROP) { queue = []; falls++; act = { t: 0, x: me.x, y: me.y, h: h0, tx: me.x + ux * 2.6, ty: me.y + uy * 2.6 }; act.th = ground(act.tx, act.ty); state = 'fall'; ptr = null; sound.thud(); navigator.vibrate?.(40); say('足もとは、段の下でした', '少し前から、やり直す'); return; }
    }
    me.x = nx; me.y = ny; left -= s; me.step += s; const l = trail[trail.length - 1]; if (Math.hypot(l[0] - nx, l[1] - ny) > 1) { trail.push([nx, ny]); sound.hit(170 + 40 * (trail.length & 1), 0.07, 0.06, 900); }
  }
}
const house = (x, y) => site.c.m[Math.round(y - site.c.y0) * site.c.nx + Math.round(x - site.c.x0)] === 3;
function fall(dt) {
  act.t += dt; const q = clamp(act.t / 0.55), e = q * q; me.x = act.x + (act.tx - act.x) * q; me.y = act.y + (act.ty - act.y) * q; me.h = act.h + (act.th - act.h) * e; body.rotation.x = 1.1 * q; body.position.y = -0.25 * q; both(me.x, me.y, 11, 1.7);
  if (act.t < 1.35) return; trail.length = Math.max(1, trail.length - 5); [me.x, me.y] = trail[trail.length - 1]; body.rotation.x = body.position.y = 0; act = null; state = 'play';
}
function arrive() { man.traverse(o => o.layers.set(0)); state = 'reveal'; st = 0; queue = []; ptr = null; say(''); sound.hush(); beam.visible = ring.visible = false; dots.count = 0; const s = Math.round(time * 10) / 10; let best = null; try { best = +localStorage.getItem('kiri-best') || null; if (!best || s < best) localStorage.setItem('kiri-best', s); } catch {} $('rTime').textContent = s.toFixed(1); $('rFalls').textContent = falls; $('rBest').textContent = best && best <= s ? `これまでの最短は${best.toFixed(1)}秒` : '最短記録'; document.body.dataset.state = state; }

// ---- 指 ----
const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), cv = $('view');
function hitAt(cx, cy) { ndc.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); ray.setFromCamera(ndc, camera); const o = ray.ray.origin, d = ray.ray.direction; let t = 5, p = 5; for (let i = 0; i < 150; i++) { const y = o.y + d.y * t, x = o.x + d.x * t, z = o.z + d.z * t, g = site.inCity(x, -z, 1) ? ground(x, -z) : -30; if (y < g) { for (let k = 0; k < 6; k++) { const m = (p + t) / 2; (o.y + d.y * m < ground(o.x + d.x * m, -(o.z + d.z * m)) ? (t = m) : (p = m)); } return [o.x + d.x * t, -(o.z + d.z * t)]; } p = t; t += Math.max(0.8, (y - g) * 0.45); if (t > 420) return null; } return null; }
const onScreen = (x, y, up = 1.4) => { const v = V(x, ground(x, y) + up, -y).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
cv.addEventListener('pointerdown', e => {
  sound.start(); if (ptr || state !== 'play') return; cv.setPointerCapture(e.pointerId); const p = hitAt(e.clientX, e.clientY), [mx, my] = onScreen(me.x, me.y), near = Math.hypot(e.clientX - mx, e.clientY - my) < K.grab, tail = queue.length ? onScreen(...queue[queue.length - 1], 0) : null, more = tail && Math.hypot(e.clientX - tail[0], e.clientY - tail[1]) < 40;
  ptr = { id: e.pointerId, mode: more || near ? 'guide' : 'wipe', x: e.clientX, y: e.clientY, last: p, moved: 0 }; if (near && !more) queue = [];
});
cv.addEventListener('pointermove', e => { if (ptr?.id === e.pointerId) { ptr.x = e.clientX; ptr.y = e.clientY; use(); } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (ptr?.id === e.pointerId) ptr = null; });
function use() {
  const p = hitAt(ptr.x, ptr.y), px = Math.hypot(ptr.x - (ptr.px ?? ptr.x), ptr.y - (ptr.py ?? ptr.y)); ptr.px = ptr.x; ptr.py = ptr.y; if (!p) return; const l = ptr.last || p, d = Math.hypot(p[0] - l[0], p[1] - l[1]);
  if (ptr.mode === 'guide') { const a = queue.length ? queue[queue.length - 1] : [me.x, me.y], q = Math.hypot(p[0] - a[0], p[1] - a[1]); if (q > 0.9 && queue.length < 380) { const n = Math.ceil(q / 1.2); for (let i = 1; i <= n; i++) queue.push([a[0] + (p[0] - a[0]) * i / n, a[1] + (p[1] - a[1]) * i / n]); } if (!told) { told = true; say(''); } }
  else if (breath > 0) { if (!ptr.moved) wipes++; ptr.moved += d; const o = ray.ray.origin, w = ray.ray.direction, t = (me.h - o.y) / w.y, hp = t > 0 ? [o.x + w.x * t, -(o.z + w.z * t)] : p, hl = ptr.air || hp; ptr.air = hp;
    const n = Math.max(1, Math.ceil(d / 3)), R = K.wipe * Math.hypot(p[0] - camera.position.x, p[1] + camera.position.z, camera.position.y - me.h) * (0.55 + 0.45 * Math.min(1, breath * 3)); for (let i = 1; i <= n; i++) { open(hl[0] + (hp[0] - hl[0]) * i / n, hl[1] + (hp[1] - hl[1]) * i / n, R * 0.95, FULL, air2); open(l[0] + (p[0] - l[0]) * i / n, l[1] + (p[1] - l[1]) * i / n, R); } breath = Math.max(0, breath - Math.max(px, 1.5) / innerHeight / K.breath); whoosh = Math.min(1, whoosh + d / 9); if (breath === 0) { ptr.mode = 'out'; } }
  ptr.last = p;
}
$('again').addEventListener('click', reset);

// ---- カメラと毎コマ ----
let camNow = null; const LOOK = V(-0.16, 0, -1).normalize();
function cam(dt) {
  const wide = camera.aspect > 0.9 ? 0.85 : 1, base = V(me.x, me.h, -me.y), p = base.clone().addScaledVector(LOOK, -47 * wide).add(V(0, 43 * wide, 0)), t = base.clone().addScaledVector(LOOK, 11).add(V(0, 1, 0));
  if (state === 'reveal' || state === 'done') { const k = ease(clamp((st - 0.35) / 5)); p.lerp(V(80, ground(80, -222) + 13, 222), k); t.lerp(V(-26, 14, -90), k); p.y += Math.sin(k * Math.PI) * 22; }
  if (!camNow) camNow = { p, t }; else { const k = state === 'reveal' || state === 'done' ? 1 : 1 - Math.exp(-dt * 3); camNow.p.lerp(p, k); camNow.t.lerp(t, k); } camera.position.copy(camNow.p); camera.lookAt(camNow.t); dome.position.copy(camera.position);
}
function step(dt) {
  U.time.value += dt; st += dt;
  if (state === 'intro') { if (st > 0.3) sound.wind(0.35); if (st > K.intro + 1) { state = 'play'; document.body.dataset.state = state; say('旅人から指を引いて、道を教える', 'ほかの所をなでると、霧が晴れる'); } }
  if (state === 'play') { if (time > 0 || queue.length || wipes) time += dt; if (ptr?.mode === 'wipe' || ptr?.mode === 'guide') use(); else breath = Math.min(1, breath + dt / K.refill); walk(dt); if (state === 'play') me.h += (ground(me.x, me.y) - me.h) * Math.min(1, dt * 14); const g = road[road.length - 1]; if (Math.hypot(me.x - g[0], me.y - g[1]) < 4) arrive(); hud(); }
  else if (state === 'fall') { time += dt; fall(dt); }
  else if (state === 'reveal' || state === 'done') { const r = Math.max(0, st - 0.35); both(me.x, me.y, 6 + r * r * 85, 9); U.fogOn.value = clamp(1 - (r - 0.9) / 1.6); U.mist.value = 0.5 - 0.12 * clamp(r / 4); if (state === 'reveal') { const h = 7.3 + 1.1 * ease(clamp(r / 5)); if (Math.abs(h - (cam.h || 0)) > 0.04) { cam.h = h; day(h); } if (st > 1.1 && !act) { act = 1; sound.unhush(); sound.dawn(); } if (st > 5.2) { state = 'done'; document.body.dataset.state = state; $('end').hidden = false; } } }
  if (state !== 'reveal' && state !== 'done') { both(me.x, me.y, K.lantern, 0.95); fogTick(dt); whoosh *= Math.exp(-dt * 5); sound.wind(0.12 + whoosh * 0.8); } else fogTick(dt * 0.2);
  const mv = state === 'play' && queue.length, sw = mv ? Math.sin(me.step * 2.1) : 0; legs[0].rotation.x = sw * 0.65; legs[1].rotation.x = -sw * 0.65; if (state !== 'fall') { body.position.y = Math.abs(sw) * 0.05; body.rotation.z = sw * 0.04; }
  man.position.set(me.x, me.h, -me.y); man.rotation.y = me.a; ring.position.set(me.x, me.h + 0.3, -me.y); ring.scale.setScalar(1 + 0.06 * Math.sin(U.time.value * 4)); U.fogTop.value = me.h + 20; layers.position.y = me.h; layers.ty.value = me.h;
  if (state === 'play' || state === 'fall') { const o = new THREE.Object3D(); let n = 0; for (let i = 0; i < queue.length && n < 400; i += 1) { o.position.set(queue[i][0], ground(...queue[i]) + 0.35, -queue[i][1]); o.scale.setScalar(i === queue.length - 1 ? 1.9 : 0.8); o.updateMatrix(); dots.setMatrixAt(n++, o.matrix); } dots.count = n; dots.instanceMatrix.needsUpdate = true; } cam(dt);
}
let q = 1, fr = 0, slow = 0, prev = performance.now(); function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 55 : 46; camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
function frame(now) { const ms = now - prev; prev = now; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 40) { if (slow / fr > 25 && q > 0.45) { q = Math.max(0.45, q * 0.8); resize(); } fr = slow = 0; } } step(Math.min(0.05, ms / 1000)); draw(); requestAnimationFrame(frame); }
// 旅人は、石垣や家の陰に入っても見えるように、最後に重ねて描く
function draw() { camera.layers.set(0); renderer.autoClear = true; renderer.render(scene, camera); if (state === 'reveal' || state === 'done') return; renderer.autoClear = false; renderer.clearDepth(); camera.layers.set(1); renderer.render(scene, camera); }
document.addEventListener('visibilitychange', () => { const c = sound.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
try {
  const r = await fetch('data/site.json'); if (!r.ok) throw Error(r.status); site = new Site(await r.json()); road = findRoute(site, K.from, K.to); total = lengthOf(road); carve(site, road, K.roadHalf);
  scene.add(await site.build(t => { $('hint').textContent = t; })); makeClear(); layers = fogLayers(site.gm); scene.add(mists(), layers, man, ring, dots, beam); const g = road[road.length - 1]; beam.position.set(g[0], ground(...g) + 28, -g[1]);
  man.traverse(o => o.layers.set(1)); [hemi, sun].forEach(l => l.layers.enable(1));
  document.body.classList.add('ready'); reset(); requestAnimationFrame(frame);
  window.kiri = { man, body, ground, K, me, road, get state() { return state; }, get queue() { return queue; }, get falls() { return falls; }, get time() { return time; }, get breath() { return breath; }, clr, step, onScreen, guide: p => { queue = p.map(v => [...v]); }, renderer };
} catch (e) { console.error(e); say('読み込めませんでした', 'ページを開き直してください'); }
