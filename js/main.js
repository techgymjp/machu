import * as THREE from '../vendor/three.module.min.js';
import { CFG } from './config.js';
import { Joint } from './gap.js';
import { graniteMaps, block, tableFace } from './stone.js';
import { Leak } from './light.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id), E = CFG.gapScale, W = CFG.width / 2, D = CFG.depth / 2, H = CFG.height, GROUND = -190;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
const joint = new Joint(), sound = new Sound();

// ---- 場面 ----
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 50, 6000);
const hemi = new THREE.HemisphereLight(0x8fb0e8, 0x5a4236, 1.5), key = new THREE.DirectionalLight(0xbdd0ff, 1.7), rim = new THREE.DirectionalLight(0xffa552, 1.6);
key.position.set(-500, 700, 600); rim.position.set(150, 420, -600); scene.add(hemi, key, rim);

const sky = new THREE.Mesh(new THREE.PlaneGeometry(6000, 4000), new THREE.ShaderMaterial({
  depthWrite: false, uniforms: { day: { value: 0 } },
  vertexShader: `varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float day; varying vec3 p; void main(){ float h=clamp((p.y+150.)/1150.,0.,1.);
    vec3 top=mix(vec3(.018,.04,.11),vec3(.13,.30,.52),day), mid=mix(vec3(.05,.12,.25),vec3(.50,.62,.72),day), low=mix(vec3(.42,.27,.24),vec3(1.,.78,.52),day);
    vec3 c=mix(low,mid,smoothstep(0.,.42,h)); c=mix(c,top,smoothstep(.3,1.,h));
    float s=length((p.xy-vec2(40.,20.))*vec2(1.,1.25)); c+=vec3(1.,.62,.3)*exp(-s/190.)*.9+vec3(1.,.85,.6)*smoothstep(75.,55.,s);
    c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.; gl_FragColor=vec4(c,1.); }` }));
sky.position.set(0, 0, -900); scene.add(sky);

const maps = graniteMaps();
const stoneMat = new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bump, bumpScale: 2.2, roughness: 0.93, vertexColors: true, side: THREE.DoubleSide });
const at = (table, x, z) => { const i = clamp(Math.round((x + W) / CFG.cell), 0, joint.nx - 1), j = clamp(Math.round((z + D) / CFG.cell), 0, joint.nz - 1); return table[j * joint.nx + i] * E; };
const fade = x => Math.exp(-(Math.max(0, Math.abs(x) - W) / 90));
const lowerTop = (x, z) => at(joint.lower, x, z) * fade(x);
const flat = y => () => y;
// 下の段、左右の石（動かない）
[[-560, -W - 55], [-W - 55, W + 70], [W + 70, 560]].forEach(([x0, x1], n) => scene.add(block({ x0, x1, zf: D, zb: -D, low: flat(GROUND), high: lowerTop, nu: n === 1 ? 110 : 40, mat: stoneMat, tint: [[0.4, 0.4, 0.4], [0.42, 0.41, 0.4], [0.38, 0.385, 0.39]][n], id: n + 1 })));
[[-W - 215, -W], [W, W + 190], [-W - 480, -W - 215], [W + 190, W + 480]].forEach(([x0, x1], n) => scene.add(block({ x0, x1, zf: D, zb: -D, low: lowerTop, high: flat(H + [6, -5, -2, 3][n]), mat: stoneMat, tint: [[0.39, 0.385, 0.38], [0.43, 0.42, 0.41], [0.41, 0.4, 0.4], [0.4, 0.4, 0.4]][n], id: n + 4 })));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1400), new THREE.MeshStandardMaterial({ color: 0x2b2a2e, roughness: 1, bumpMap: maps.bump, bumpScale: 3 }));
ground.rotation.x = -Math.PI / 2; ground.position.set(0, GROUND, 500); scene.add(ground);

// 合わせる石。中心で回るように、入れ子にする
const stone = new THREE.Group(), body = new THREE.Group(); body.position.y = -H / 2; stone.add(body); scene.add(stone);
const shell = block({ x0: -W, x1: W, zf: D, zb: -D, low: (x, z) => at(joint.bottom, x, z), high: flat(H), nu: joint.nx, mat: stoneMat, tint: [0.45, 0.44, 0.42], id: 9 });
const bottom = tableFace(joint, joint.bottom, stoneMat); body.add(shell, bottom);
const leak = new Leak(joint, scene, GROUND);

// ---- 粉 ----
const NP = 420, dust = { p: new Float32Array(NP * 3), v: new Float32Array(NP * 3), a: new Float32Array(NP), s: new Float32Array(NP), i: 0 };
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dustGeo.setAttribute('a', new THREE.BufferAttribute(dust.a, 1)); dustGeo.setAttribute('s', new THREE.BufferAttribute(dust.s, 1));
const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } },
  vertexShader: `attribute float a,s; varying float v; uniform float k; void main(){ v=a; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=s*k/-m.z*(1.6-a*.6); }`,
  fragmentShader: `varying float v; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(.93,.91,.87,v*.6*smoothstep(1.,.1,d)); }` });
const dustPts = new THREE.Points(dustGeo, dustMat); dustPts.frustumCulled = false; dustPts.renderOrder = 5; scene.add(dustPts);
const rnd = (a, b) => a + Math.random() * (b - a);
function puff(pos, n, power = 1) {
  while (n-- > 0) { const i = dust.i = (dust.i + 1) % NP, chip = Math.random() < 0.3;
    dust.p.set([pos.x + rnd(-9, 9), pos.y + rnd(-9, 9), pos.z + rnd(0, 8)], i * 3);
    dust.v.set([rnd(-70, 70) * power, rnd(-30, 90) * power, rnd(10, 90) * power], i * 3); dust.a[i] = rnd(0.6, 1); dust.s[i] = chip ? rnd(2, 4) : rnd(10, 24); }
}
function moveDust(dt) {
  for (let i = 0; i < NP; i++) { if (dust.a[i] <= 0) continue; const k = i * 3, chip = dust.s[i] < 6;
    dust.v[k + 1] -= (chip ? 700 : 110) * dt; const f = Math.exp(-(chip ? 0.5 : 2.4) * dt);
    for (let c = 0; c < 3; c++) { dust.v[k + c] *= f; dust.p[k + c] += dust.v[k + c] * dt; } dust.a[i] = Math.max(0, dust.a[i] - dt * 0.95); }
  dustGeo.attributes.position.needsUpdate = dustGeo.attributes.a.needsUpdate = dustGeo.attributes.s.needsUpdate = true;
}

// ---- 石の姿勢：t=0 下りている、0.4 真上に浮いている、1 ひっくり返っている ----
const HOVER = 0.4, UP = 205;
const facePos = new THREE.Vector3(), faceN = new THREE.Vector3();
let t = HOVER, state = 'hover', liftMM = 0;
function pose() {
  const r = clamp(t / HOVER), k = ease(clamp((t - HOVER) / (1 - HOVER)));
  const lift = state === 'settle' ? liftMM * E : UP * Math.pow(r, 1.4);
  if (state !== 'settle') liftMM = lift / E;
  const tilt = Math.atan2(camera.position.y - facePos.y, camera.position.z - facePos.z);
  faceN.set(0, Math.sin(tilt), Math.cos(tilt));
  const up = new THREE.Vector3(0, joint.seatY * E + lift + H / 2, 0), flip = facePos.clone().addScaledVector(faceN, -H / 2);
  stone.position.lerpVectors(up, flip, k); stone.rotation.x = -k * (Math.PI / 2 + tilt);
}

// ---- 進み方 ----
let lifts = 0, began = 0, took = 0, anim = null, day = 0, dayTo = 0, touched = false, flux = 0, settleT = 0, finalT = 0, cleared = false, seatedOnce = false;
const say = (line, hint) => { $('line').textContent = line || ''; $('line').classList.toggle('on', !!line); $('hint').textContent = hint || ''; };
const hud = () => { $('lifts').textContent = lifts; $('gap').textContent = seatedOnce ? joint.maxGap.toFixed(1) : '–'; };
const setState = s => { state = s; document.body.dataset.state = s; };
const go = (to, time, done) => { anim = { from: t, to, time, at: 0, done }; };

function reset() {
  joint.build(); bottom.refresh(joint.mark, joint.start); shell.refresh();
  lifts = 0; began = took = 0; day = dayTo = 0; touched = false; cleared = false; seatedOnce = false; anim = null; t = HOVER; liftMM = UP / E; finalT = 0;
  setState('hover'); sound.unhush(); $('end').hidden = true; hud(); say('', '石を、下へ引く');
}
function drop() {   // 落ちて当たり、最後の数ミリをゆっくりしずむ
  joint.measure(); shell.refresh();
  const wait = Math.max(0, (t - HOVER) / (1 - HOVER)) * CFG.flipTime;
  const fall = () => { const from = UP * Math.pow(clamp(t / HOVER), 1.4) / E; setState('settle'); touched = false; settleT = 0; anim = null; liftMM = from; drop.from = from; say('', ''); };
  if (wait > 0.02) { setState('move'); go(HOVER, wait, fall); } else fall();
}
function settle(dt) {
  settleT += dt; const f = CFG.fallTime * Math.sqrt(clamp(drop.from / (UP / E), 0.05, 1));
  if (settleT < f) { liftMM = CFG.touchLift + Math.max(0, drop.from - CFG.touchLift) * (1 - (settleT / f) ** 2); return; }
  if (!touched) { touched = true; sound.thud(); navigator.vibrate?.(18); for (let i = 0; i < 16; i++) puff(new THREE.Vector3(rnd(-W, W), 4, D + 8), 2, 0.6); }
  const q = clamp((settleT - f) / CFG.settleTime); liftMM = CFG.touchLift * (1 - q) ** 2;
  if (q < 1) return;
  liftMM = 0; t = 0; joint.seat(); bottom.refresh(joint.mark, joint.start); seatedOnce = true; cleared = false;
  dayTo = clamp(1 - joint.maxGap / CFG.startMaxGap) * 0.55; hud();
  if (joint.closed) return finish();
  setState('seated'); say(lifts ? '朝日が、まだ1本通っています' : '', lifts ? '上へはじいて、底を見る' : '光が漏れている。石を、上へはじく');
}
function finish() { if (state === 'silent' || state === 'done') return; setState('silent'); sound.hush(); took = (performance.now() - began) / 1000; }
function raise() {
  setState('move'); say('', '');
  go(1, CFG.flipTime * (1 - t), () => { lifts++; hud(); setState('flipped'); say('', '白い所を、指でこする'); });
}

// ---- 指 ----
const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let ptr = null, rubSpeed = 0, rubWhite = false, dirty = false;
function faceAt(cx, cy) {
  const b = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2), camera);
  body.updateWorldMatrix(true, false); const r = ray.ray.clone().applyMatrix4(inv.copy(body.matrixWorld).invert());
  plane.constant = -joint.bottom[Math.floor(joint.bottom.length / 2)] * E;
  return r.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
}
function rubTo(p) {
  const a = ptr.last, dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 4); if (!n) return;
  let white = 0, bare = 0;
  for (let i = 1; i <= n; i++) { const x = a.x + dx * i / n, z = a.z + dz * i / n, r = joint.rub(x, z, d / n); white += r.white; bare += r.bare;
    if (r.white > 0.4) { hit.set(x, plane.constant * -1, z); puff(body.localToWorld(hit), Math.random() < 0.75 ? 2 : 1); } }
  ptr.last = p;
  if (white + bare > 0) { rubSpeed = Math.min(1, rubSpeed + d / 40); rubWhite = white > bare; }
  if (!cleared && joint.markLeft() < CFG.leftover) { joint.clearMarks(); cleared = true; navigator.vibrate?.(10); say('', '白い印が消えた。ここから下へ引く'); }
  dirty = true;
}
const view = $('view');
view.addEventListener('pointerdown', e => {
  sound.start(); if (ptr || !['hover', 'seated', 'flipped'].includes(state)) return;
  if (!began) began = performance.now();
  view.setPointerCapture(e.pointerId);
  ptr = { id: e.pointerId, y: e.clientY, x: e.clientX, t0: t, mode: 'drag', hist: [[e.timeStamp, e.clientY]] };
  if (state === 'flipped') { const p = faceAt(e.clientX, e.clientY); if (p && Math.abs(p.x) < W + 12 && Math.abs(p.z) < D + 10) { ptr.mode = 'rub'; ptr.last = p; } }
});
view.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  if (ptr.mode === 'rub') { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = faceAt(q.clientX, q.clientY); if (p) rubTo(p); } return; }
  ptr.hist.push([e.timeStamp, e.clientY]); while (ptr.hist.length > 2 && e.timeStamp - ptr.hist[0][0] > 90) ptr.hist.shift();
  const dy = (e.clientY - ptr.y) / innerHeight;
  if (state === 'hover') t = clamp(ptr.t0 - dy * 1.3, 0.05, HOVER + 0.03);
  else if (state === 'seated') t = clamp(-dy * 1.5, 0, 0.6);
  else if (state === 'flipped') t = clamp(1 - Math.max(0, dy) * 2.6, 0.3, 1);
});
function release(e) {
  if (!ptr || e.pointerId !== ptr.id) return; const p = ptr; ptr = null; if (p.mode === 'rub') return;
  const [a, b] = [p.hist[0], [e.timeStamp, e.clientY]], v = e.type === 'pointercancel' ? 0 : (b[1] - a[1]) / Math.max(16, b[0] - a[0]);   // ピクセル毎ミリ秒
  const dy = e.type === 'pointercancel' ? 0 : e.clientY - p.y;
  if (state === 'hover') { if (dy > 70 || (v > 0.4 && dy > 20)) drop(); else go(HOVER, 0.2); }
  else if (state === 'seated') { if (dy < -80 || (v < -0.35 && dy < -20)) raise(); else if (t > 0) go(0, 0.15); }
  else if (state === 'flipped') { if (dy > 80 || (v > 0.4 && dy > 25)) drop(); else go(1, 0.2); }
}
view.addEventListener('pointerup', release); view.addEventListener('pointercancel', release);
$('again').addEventListener('click', reset);

// ---- 画面の大きさ ----
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  const q = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(q); renderer.setSize(w, h, false);
  camera.aspect = w / h; const tan = Math.tan(camera.fov * Math.PI / 360);
  const dist = Math.max(320 / (2 * tan * camera.aspect), 640 / (2 * tan));
  camera.position.set(0, 150, D + dist); camera.lookAt(0, 40, D); camera.updateProjectionMatrix();
  const need = Math.max((CFG.width + 26) / (2 * tan * camera.aspect), 470 / (2 * tan));   // 底の面が画面の幅に収まる距離
  const dir = new THREE.Vector3(0, 0.075 * 2 * tan * need / need, -1).normalize(); facePos.copy(camera.position).addScaledVector(dir.applyQuaternion(camera.quaternion), need);
  dustMat.uniforms.k.value = h * q / (2 * tan);
}
addEventListener('resize', resize); resize();

// ---- 毎コマ ----
let prev = performance.now();
function step(dt) {
  if (anim) { anim.at += dt; const q = anim.time > 0 ? clamp(anim.at / anim.time) : 1; t = anim.from + (anim.to - anim.from) * ease(q); if (q >= 1) { const d = anim.done; anim = null; d?.(); } }
  if (ptr && anim && ptr.mode === 'drag') anim = null;
  if (dirty) { dirty = false; bottom.refresh(joint.mark, joint.start); }
  if (state === 'settle') settle(dt);
  if (state === 'silent') { finalT += dt; if (finalT >= CFG.silence) { setState('done'); sound.unhush(); sound.dawn(); dayTo = 1; $('rTime').textContent = Math.round(took); $('rLifts').textContent = lifts; $('rCut').textContent = joint.carved().toFixed(1); $('end').hidden = false; } }
  if (state !== 'silent') day += (dayTo - day) * (1 - Math.exp(-dt * 1.3));
  sky.material.uniforms.day.value = day; hemi.intensity = 1.5 + day * 1.1; key.intensity = 1.7 + day * 1.1;
  pose(); const near = clamp((t - HOVER) / (1 - HOVER));
  flux = leak.update(liftMM, state === 'settle' ? 1 : 1 - 0.75 * near);
  // 最後の1本が消えた瞬間：残りのしずみを待たずに、音を止める
  if (state === 'settle' && touched && flux === 0) { liftMM = 0; t = 0; joint.seat(); bottom.refresh(joint.mark, joint.start); hud(); pose(); leak.update(0); finish(); }
  if (state !== 'silent' && state !== 'done') sound.wind(flux * (1 - 0.7 * near));
  rubSpeed *= Math.exp(-dt * 14); if (state === 'flipped') sound.rub(rubSpeed, rubWhite); else if (state === 'move') sound.rub(0, false);
  moveDust(dt);
}
function frame(now) { const dt = Math.min(0.05, (now - prev) / 1000); prev = now; step(dt); renderer.render(scene, camera); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { const c = sound.ctx; if (c) document.hidden ? c.suspend() : c.resume(); });
reset(); requestAnimationFrame(frame);
window.machu = { joint, CFG, get state() { return state; }, get flux() { return flux; }, get lifts() { return lifts; },
  screen(x, z) { body.updateWorldMatrix(true, false); const v = body.localToWorld(new THREE.Vector3(x, 0, z)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; } };
