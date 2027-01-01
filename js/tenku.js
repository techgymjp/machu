import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, sky, mists } from './air.js';
import { setDay } from './day.js';
import { Land, S } from './land.js';
import { snd } from './tenku-sound.js';
import { T } from './tenku-config.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.8, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), dome = sky();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.25; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 230, bottom: -230, near: 100, far: 1500 }); scene.add(hemi, sun, sun.target, dome);

let site, land, bytes, tex, state = 'load', st = 0, stone = 1, spots = [], next = 0, ptr = null, wet = 0, W = { a: null, b: null, k: 1, time: 1 }, view, dirty = 0, got = 0, delay, tick = 0, best = 0, fogOut = 0;
const G = { grow: { value: null }, gbox: { value: new THREE.Vector4() }, wet: { value: 0 }, beat: { value: 0 } };   // grow：赤=石垣、緑=家、青=土の流れ、不透明度=水の集まり
const HEAD = 'uniform sampler2D grow; uniform vec4 gbox; uniform float wet,beat; vec4 G(vec2 xz){ return texture2D(grow,(vec2(xz.x,-xz.y)-gbox.xy)/gbox.zw); }\n';
let ids = 0;
function wrap(mat, f) { const o = mat.onBeforeCompile, id = 'tenku' + ids++; mat.onBeforeCompile = s => { o?.(s); Object.assign(s.uniforms, G); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD); f(s); }; mat.customProgramCacheKey = () => id; return mat; }
// 石を1つずつ積み上げて見せる：f=下からの割合、ch=どの進み具合を見るか
const CUT = ch => `{ vec2 c=floor(vec2(sU.x*7.+.5*mod(floor(sU.y*9.),2.),sU.y*9.)); float r=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5); if(vF+(r-.5)*.2>G(sP)${ch}*1.3-.12) discard; }`;
function grows(mesh, ch) {
  const P = mesh.geometry.attributes.position, f = new Float32Array(P.count); if (ch === '.r') { const u = mesh.geometry.attributes.uv; for (let i = 0; i < P.count; i += 18) for (let k = 0; k < 18; k++) { const h = Math.max(0.1, ...[0, 1, 2, 3, 4, 5].map(q => u.getY(i + q))); f[i + k] = k > 5 && k < 12 ? 1 : clamp(u.getY(i + k) / h); } } else for (let i = 0; i < P.count; i++) f[i] = clamp((P.getY(i) - site.height(P.getX(i), -P.getZ(i))) / 5, -0.3, 1);
  mesh.geometry.setAttribute('f', new THREE.BufferAttribute(f, 1));
  const V = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float f; varying float vF; varying vec2 sU,sP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=f; sU=uv; sP=position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF; varying vec2 sU,sP;').replace('void main() {', 'void main() {\n' + CUT(ch)); };
  const m = mesh.material.clone(); m.onBeforeCompile = mesh.material.onBeforeCompile; mesh.material = wrap(m, V); mesh.customDepthMaterial = wrap(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), V);
}
const GROUND = `k*=smoothstep(.25,.8,gg.r); diffuseColor.rgb=mix(wild,open,k); gH=`;
function ground(old) {   // old=町の前の尾根
  return wrap(site.groundMaterial(), s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float nat; attribute vec3 nn;').replace('#include <beginnormal_vertex>', `float gb=smoothstep(0.,1.,G(position.xz).r); vec3 objectNormal=${old ? 'normal' : 'normalize(mix(nn,normal,gb))'};`).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (old ? 'transformed.y-=gb*7.+G(position.xz).b*1.1;' : 'transformed.y=mix(nat-.8-G(position.xz).b*1.1,position.y,gb);'));
    s.fragmentShader = s.fragmentShader.replace('float k=city*(', 'vec4 gg=G(p.xz); float k=city*(').replace('diffuseColor.rgb=mix(wild,open,k); gH=', GROUND).replace('#include <normal_fragment_maps>', `{ vec4 gg=G(vWp.xz); float n=texture2D(gm,vWp.xz/9.).b, n2=texture2D(gm,vec2(vWp.x/23.,vWp.z/31.)).a;
      float mud=smoothstep(.35,.75,gg.b+(n-.5)*.35); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.095,.04),vec3(.52,.29,.14),n*.7+n2*.3),mud*.97);
      float w=smoothstep(.50,.78,gg.a+(n-.5)*.16)*wet*(1.-smoothstep(.2,.7,gg.r)); float run=texture2D(gm,vec2(vWp.x/5.,vWp.y/7.+beat*.55)).b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.26,.16)*(.5+.9*run),w*.75); diffuseColor.rgb*=1.-.28*wet; }\n#include <normal_fragment_maps>`);
  });
}
function build() {
  const c = site.c, g = site.cityMesh.geometry, P = g.attributes.position, nat = new Float32Array(P.count); for (let k = 0; k < P.count; k++) nat[k] = land.fine[k];
  const t = g.clone(); t.setIndex(g.index); const q = t.attributes.position; for (let k = 0; k < q.count; k++) q.setY(k, nat[k]); t.computeVertexNormals(); g.setAttribute('nat', new THREE.BufferAttribute(nat, 1)); g.setAttribute('nn', t.attributes.normal); site.cityMesh.material = ground(false);
  // 町の前の尾根（2mの網）
  const nx = land.nx, ny = land.ny, p = new Float32Array(nx * ny * 3), kd = new Float32Array(nx * ny).fill(1), idx = []; for (let k = 0; k < nx * ny; k++) { const [x, y] = land.at(k); p.set([x, land.h[k], -y], k * 3); } for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('kind', new THREE.BufferAttribute(kd, 1)); o.setIndex(idx); o.computeVertexNormals(); const m = new THREE.Mesh(o, ground(true)); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  grows(site.wallMesh, '.r'); grows(site.houseMesh, '.g'); grows(site.templeMesh, '.g'); grows(site.shrineMesh, '.g');
  for (const [k, e] of [['roofMesh', '.g<.97'], ['stepMesh', '.r<.9']]) { const a = site[k], n = a.material.clone(); n.onBeforeCompile = a.material.onBeforeCompile; const V = s => { s.fragmentShader = s.fragmentShader.replace('void main() {', `void main() {\nif(G(vWp.xz)${e}) discard;`); }; a.material = wrap(n, V); }
  // 町の前の木々。石垣ができると消える
  const tr = site.trees, tm = tr.material.clone(); tm.onBeforeCompile = tr.material.onBeforeCompile; wrap(tm, s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 b=G(instanceMatrix[3].xz); transformed*=1.-smoothstep(.05,.6,max(b.r,b.b)); }'); });
  const L = []; for (let i = 0; i < 9000 && L.length < 1500; i++) { const k = Math.floor(site.n(i * 1.37 + 9, i * 0.31 + 5) * 7919 * 13 + i * 97) % land.n; if (land.is[k] && !(i % 3 && land.flow[k] > 0.5)) L.push(k); }
  const im = new THREE.InstancedMesh(tr.geometry, tm, L.length), ob = new THREE.Object3D(), col = new THREE.Color(); L.forEach((k, i) => { const [x, y] = land.at(k), r = site.n(i * 2.1 + 3, 7), z = 0.8 + r * r * 3.2, a = x + (site.n(i, 31) - 0.5) * 3, b = y + (site.n(31, i) - 0.5) * 3; ob.position.set(a, land.height(a, b) + z * 0.3, -b); ob.rotation.y = r * 9; ob.scale.set(z, z * (0.7 + r * 0.5), z); ob.updateMatrix(); im.setMatrixAt(i, ob.matrix); im.setColorAt(i, col.setRGB(0.05 + r * 0.06, 0.09 + r * 0.06, 0.022)); }); im.frustumCulled = false; scene.add(im);
}
// ---- 雨、土ぼこり、危ない所の輪 ----
const drops = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: U.time, a: { value: 0 } }, vertexShader: 'attribute vec2 e; uniform float t; varying float q; void main(){ vec3 p=position; float s=.85+.5*p.z; p.y=fract(p.y-t*s*1.5)*2.4-1.2; p.y+=e.x*.07*s; p.x+=e.x*.012*s; q=e.x*(.35+.65*p.z); gl_Position=vec4(p.xy,0.,1.); }', fragmentShader: 'varying float q; uniform float a; void main(){ gl_FragColor=vec4(.80,.86,.93,q*a*.42); }' }));
{ const p = [], e = []; for (let i = 0; i < 420; i++) { const x = Math.random() * 2.2 - 1.1, y = Math.random(), z = Math.random(); p.push(x, y, z, x, y, z); e.push(0, 0, 1, 0); } drops.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); drops.geometry.setAttribute('e', new THREE.Float32BufferAttribute(e, 2)); drops.frustumCulled = false; drops.renderOrder = 30; scene.add(drops); }
const DN = 160, dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 } }, vertexShader: 'attribute float l; varying float q; uniform float px; void main(){ q=l; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=l>0.?px*(2.5+5.*(1.-l))/-v.z:0.; }', fragmentShader: 'varying float q; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(.86,.80,.69,smoothstep(1.,.1,d)*q*.5); }' })), dp = new Float32Array(DN * 3), dl = new Float32Array(DN); let di = 0;
dust.geometry.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dust.geometry.setAttribute('l', new THREE.BufferAttribute(dl, 1)); dust.frustumCulled = false; dust.renderOrder = 12; scene.add(dust);
const rings = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 }, a: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k,a; void main(){ float d=length(q),e=atan(q.x,q.y)/6.2832+.5; float r=smoothstep(.06,.0,abs(d-.88))*(e<k?1.:.25)+smoothstep(.9,.0,d)*.25; gl_FragColor=vec4(1.,.62,.22,r*a); }' })); m.visible = false; m.renderOrder = 25; scene.add(m); return m; });

// ---- 進み方 ----
const say = (a, b = '') => { $('line').textContent = a; $('hint').textContent = b; }, set = s => { state = s; st = 0; document.body.dataset.state = s; };
const cam = ([a, b]) => ({ p: new THREE.Vector3(a[0], site.height(a[0], a[1]) + a[2], -a[1]), t: new THREE.Vector3(b[0], b[2], -b[1]) });
const fly = (to, time) => { W = { a: { p: view.p.clone(), t: view.t.clone() }, b: to, k: 0, time }; };
function weather() { const h = state === 'town' || state === 'done' ? mix(7.0, 8.3, ease(clamp(st / T.town))) + 0 : 9.2; setDay(state === 'done' ? 8.3 : h, { sun, hemi, renderer }); const g = U.haze.value.clone().setRGB(.40, .44, .48); U.haze.value.lerp(g, wet * 0.75); U.zen.value.lerp(g.multiplyScalar(0.75), wet * 0.9); U.glow.value.multiplyScalar(1 - wet * 0.95); U.sunCol.value.multiplyScalar(1 - wet * 0.85); sun.intensity *= 1 - wet * 0.8; hemi.intensity *= 1 + wet * 0.35; U.mist.value = state === 'done' ? 0.42 : state === 'town' ? mix(1.1, 0.42, ease(clamp(st / T.town))) : mix(0.5, 0.95, wet); G.wet.value = wet; drops.material.uniforms.a.value = clamp(wet * 1.6 - 0.5); }
function see() { view = cam(T.cam); camera.position.copy(view.p); camera.lookAt(view.t); camera.updateMatrixWorld(); const v = new THREE.Vector3(), e = camera.position; land.see([e.x, -e.z, e.y], (x, y, h) => { v.set(x, h, -y).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z < 1 && Math.abs(v.x) < 0.97 && v.y > -0.93 && v.y < 0.97]; }); }
function start() { land.want.fill(0); land.b.fill(0); land.mud.fill(0); land.g.fill(0); stone = T.stock; spots = []; ptr = null; wet = 0; got = 0; see(); W.k = 1; $('again').hidden = $('fact').hidden = true; dirty = 1; set('intro'); weather(); hud(); say('まだ、町のない尾根', '山の上に、石の町を築く'); }
function hud() { $('bar').style.transform = `scaleX(${clamp(stone / T.stock)})`; $('share').textContent = Math.round(land.share * 100); $('when').textContent = state === 'build' ? `雨まで ${Math.ceil(T.build - st)}` : state === 'rain' ? `雨があがるまで ${Math.ceil(T.rain - st)}` : ''; }
function town() {   // 守れた土地に、手前から家が建つ
  set('town'); ptr = null; rings.forEach(r => { r.visible = false; }); spots = []; snd.rain(0); const ok = land.standing(T.need); got = ok.length; delay = new Float32Array(land.n).fill(-1);
  if (land.share > 0.5) for (let k = 0; k < land.n; k++) if (land.key[k] < 0) land.want[k] = 1;
  ok.forEach(o => { const d = 0.6 + clamp((o.y + 200) / 420) * (T.town - 2.6) + site.n(o.x, o.y) * 0.5; land.around(land.cell(o.x, o.y), o.r + 4, k => { if (delay[k] < 0) delay[k] = d; land.want[k] = 1; land.mud[k] = 0; }); }); [site.d.places.sun, site.d.places.condor, site.d.places.inti].forEach(p => { const k = land.cell(...p); if (land.held(k, 9) >= T.need) land.around(k, 9, q => { if (delay[q] < 0) delay[q] = 2; }); });
  { const e = cam(T.end); if (camera.aspect < 0.8) e.t.y -= T.lower; fly(e, T.town); } say('雨が、あがった', '守った土地に、家が建つ');
}
function finish() { set('done'); weather(); dirty = 1; const n = land.homes.length; let b = 0; try { b = +localStorage.getItem('tenku-best') || 0; if (got > b) localStorage.setItem('tenku-best', got); } catch {} snd.done(); say(got === n ? '天空の町が、できた' : got > n * 0.6 ? '山の上に、町ができた' : '町の、はじまり', `${n}軒のうち ${got}軒が建った${b && got > b ? '　新記録' : b ? `　最高 ${Math.max(b, got)}軒` : ''}`); $('fact').hidden = $('again').hidden = false; }
$('again').addEventListener('click', start);
function stroke(a, b) {
  const r = land.draw(a, b, T.brush, stone); stone -= r.used; if (r.made.length) { dirty = 1; if (performance.now() - tick > 55) { tick = performance.now(); snd.stone(); navigator.vibrate?.(6); } for (let i = 0; i < Math.min(5, r.made.length); i++) { const k = r.made[Math.random() * r.made.length | 0], [x, y] = land.at(k); dp.set([x, land.h[k] + 1.5, -y], di * 3); dl[di] = 1; di = (di + 1) % DN; } } $('stone').classList.toggle('dry', r.dry);
}
const cv = $('view');
cv.addEventListener('pointerdown', e => { snd.start(); if (ptr || (state !== 'build' && state !== 'rain')) return; try { cv.setPointerCapture(e.pointerId); } catch {} ptr = { id: e.pointerId, x: e.clientX, y: e.clientY }; stroke([ptr.x, ptr.y], [ptr.x, ptr.y]); });
cv.addEventListener('pointermove', e => { if (ptr?.id !== e.pointerId) return; stroke([ptr.x, ptr.y], [e.clientX, e.clientY]); ptr.x = e.clientX; ptr.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (ptr?.id === e.pointerId) { ptr = null; $('stone').classList.remove('dry'); } });
function slips(dt) {
  if (st > next && st < T.rain - 2.2 && spots.length < 4) { const k = land.weak(Math.random, T.spot, spots.map(s => land.at(s.k))); if (k >= 0) { spots.push({ k, t: 0 }); if (!slips.told) { slips.told = true; say('光る所が、崩れそう', '急いでなぞって、石垣で支える'); } } next = st + T.slip[1]; }
  for (const s of spots) { s.t += dt;
    if (!s.path) { const h = land.held(s.k, T.spot); if (h >= T.save) { s.end = true; snd.saved(); stone = Math.min(T.stock, stone + 0.02); } else if (s.t > T.fuse) { s.path = land.path(s.k, T.slide); s.i = 0; snd.slide(); navigator.vibrate?.(40); } }
    else { s.i += dt * 16; for (let i = s.j || 0; i < Math.min(s.path.length, s.i); i++) { s.j = i + 1; if (land.b[s.path[i]] > 0.6 && i > 3) { s.end = true; break; } land.around(s.path[i], 11 + site.n(i, 4) * 6, (k, d) => { { land.mud[k] = Math.max(land.mud[k], clamp(1.4 - d / 17)); if (land.mud[k] >= 0.6) land.want[k] = 0; } }); dirty = 1; } if (s.i >= s.path.length) s.end = true; } }   // 下の段々畑まで来ると、そこで止まる
  spots = spots.filter(s => !s.end);
  rings.forEach((m, i) => { const s = spots.filter(s => !s.path)[i]; m.visible = !!s; if (!s) return; const [x, y] = land.at(s.k); m.position.set(x, land.h[s.k] + 2, -y); m.quaternion.copy(camera.quaternion); m.scale.setScalar(Math.max(T.spot, camera.position.distanceTo(m.position) * 0.06) * (1 + 0.06 * Math.sin(s.t * 9))); m.material.uniforms.k.value = 1 - s.t / T.fuse; m.material.uniforms.a.value = clamp(s.t * 4); });
}
let hudT = 0, shT = 0;
function step(dt) {
  U.time.value += dt; G.beat.value += dt; st += dt; hudT += dt; shT += dt;
  if (state === 'intro' && st > T.intro) { set('build'); say('なぞると、石垣が立つ', '雨が来る前に、斜面を段々畑に'); }
  if (state === 'build') { stone = Math.min(T.stock, stone + T.regen * dt); wet = ease(clamp((st - T.build + 4) / 4)) * 0.6; if (st > T.build) { set('rain'); next = T.slip[0]; slips.told = false; snd.rain(1); say('雨が来た', '石垣のない斜面は、土が流れる'); } if (st > T.build - 4) weather(); }
  if (state === 'rain') { stone = Math.min(T.stock, stone + T.regen * dt); wet = Math.min(1, wet + dt * 0.4); if (wet < 1) weather(); slips(dt); if (st > T.rain) town(); }
  if (state === 'town') { wet = Math.max(0, wet - dt * 0.55); weather(); for (let k = 0; k < land.n; k++) if (delay[k] >= 0 && land.g[k] < 1) land.g[k] = clamp((st - delay[k]) / 1.5); dirty = 1; if (Math.random() < dt * 9 && st < T.town - 1) snd.stone(); if (st > T.town) finish(); }
  // 進み具合を、地形の絵に写す
  if (dirty) { let busy = false; const k0 = dt / T.rise, { want, b, g, mud } = land; for (let k = 0; k < land.n; k++) { const d = want[k] - b[k]; if (d) { b[k] = Math.abs(d) <= k0 ? want[k] : b[k] + Math.sign(d) * k0; busy = true; } const q = k * 4; bytes[q] = b[k] * 255; bytes[q + 1] = g[k] * 255; bytes[q + 2] = mud[k] * 255; } tex.needsUpdate = true; if (!busy) dirty = 0; if (shT > 0.12 || !busy) { renderer.shadowMap.needsUpdate = true; shT = 0; } }
  for (let i = 0; i < DN; i++) if (dl[i] > 0) { dl[i] = Math.max(0, dl[i] - dt * 1.5); dp[i * 3 + 1] += dt * 2.5; } dust.geometry.attributes.position.needsUpdate = dust.geometry.attributes.l.needsUpdate = true;
  if (hudT > 0.1) { hudT = 0; hud(); }
  if (W.k < 1) { W.k = Math.min(1, W.k + dt / W.time); const q = ease(W.k); view = { p: W.a.p.clone().lerp(W.b.p, q), t: W.a.t.clone().lerp(W.b.t, q) }; }
  camera.position.copy(view.p); camera.lookAt(view.t); dome.position.copy(camera.position);
}
let q = 1, fr = 0, slow = 0, prev = performance.now(); function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 56 : 44; camera.updateProjectionMatrix(); dust.material.uniforms.px.value = innerHeight * renderer.getPixelRatio(); } addEventListener('resize', () => { resize(); if (land && state !== 'town' && state !== 'done') { const v = view; see(); view = v; } }); resize();
function frame(now) { const ms = now - prev; prev = now; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 40) { if (slow / fr > 25 && q > 0.45) { q = Math.max(0.45, q * 0.8); resize(); } fr = slow = 0; } } step(Math.min(0.05, ms / 1000)); renderer.render(scene, camera); requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (snd.c) document.hidden ? snd.c.suspend() : snd.c.resume(); });
try {
  const r = await fetch('data/site.json'); if (!r.ok) throw Error(r.status); site = new Site(await r.json()); scene.add(await site.build(t => { $('hint').textContent = t; })); scene.add(mists()); land = new Land(site, T.reach);
  bytes = new Uint8Array(land.n * 4); for (let k = 0; k < land.n; k++) bytes[k * 4 + 3] = land.flow[k] * 255; tex = new THREE.DataTexture(bytes, land.nx, land.ny, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; G.grow.value = tex; G.gbox.value.set(land.x0 - S / 2, land.y0 - S / 2, land.nx * S, land.ny * S);
  build(); view = cam(T.cam); start(); document.body.classList.add('ready'); requestAnimationFrame(frame);
  window.tenku = { start, step, land, T, stroke, renderer, get state() { return state; }, get st() { return st; }, get stone() { return stone; }, get spots() { return spots; }, get got() { return got; } };
} catch (e) { console.error(e); say('読み込めませんでした', 'ページを開き直してください'); }
