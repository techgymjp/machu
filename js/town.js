import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, sky, mists, sunAt } from './air.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.8, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.25; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 230, bottom: -230, near: 100, far: 1500 });
const dome = sky(); scene.add(hemi, sun, sun.target, dome);
// ---- 時刻 ----
const C = (r, g, b) => new THREE.Color(r, g, b), KEY = [   // 太陽の高さ（sin）ごとの色：かすみ、太陽のまわり、天頂、日ざし、空の明るさ
  [-0.2, C(.035, .05, .09), C(.05, .03, .03), C(.008, .015, .045), C(0, 0, 0), 0.35], [-0.03, C(.30, .25, .29), C(.75, .33, .14), C(.045, .085, .20), C(.5, .2, .08), 0.8],
  [0.1, C(.56, .47, .41), C(.95, .55, .25), C(.10, .20, .42), C(3.0, 1.75, .85), 1.15], [0.32, C(.62, .67, .72), C(.55, .42, .26), C(.10, .24, .54), C(4.2, 3.4, 2.5), 1.6], [0.9, C(.62, .70, .78), C(.3, .27, .2), C(.09, .22, .52), C(4.6, 4.2, 3.6), 1.8]];
function setTime(h) {
  const d = sunAt(h); U.sunDir.value.copy(d); let i = 0; while (i < KEY.length - 2 && d.y > KEY[i + 1][0]) i++; const a = KEY[i], b = KEY[i + 1], t = clamp((d.y - a[0]) / (b[0] - a[0]));
  U.haze.value.lerpColors(a[1], b[1], t); U.glow.value.lerpColors(a[2], b[2], t); U.zen.value.lerpColors(a[3], b[3], t); U.sunCol.value.lerpColors(a[4], b[4], t);
  sun.color.copy(U.sunCol.value); sun.intensity = d.y > -0.03 ? 1 : 0; const k = d.clone(); k.y = Math.max(0.06, k.y); sun.target.position.set(10, 0, 10); sun.position.copy(k.normalize()).multiplyScalar(700).add(sun.target.position);
  hemi.color.copy(U.zen.value).lerp(U.haze.value, 0.55).multiplyScalar(1.5); hemi.groundColor.setRGB(.26, .25, .17).multiplyScalar(mix(a[5], b[5], t)); hemi.intensity = mix(a[5], b[5], t) * 1.75; renderer.shadowMap.needsUpdate = true;
  const m = Math.round(h * 60); $('clock').textContent = `${Math.floor(m / 60)}時${String(m % 60).padStart(2, '0')}分`;
}
// ---- 見る場所：[見る人の東, 北, 地面からの高さ], [見る先の東, 北, 高さ（標高−2430）] ----
const VIEWS = { guard: [[74, -214, 9], [-24, 90, 6]], sun: [[92, -74, 11], [50, -46, 6]], plaza: [[44, -22, 13], [-40, 200, 8]], field: [[205, -150, 14], [60, -60, 4]], air: [[330, -430, 210], [-10, 60, -10]], huayna: [[-86, 752, 9], [30, -60, 0]] };
let site, tgt = new THREE.Vector3(), yaw = 0, pitch = 0, dist = 1, tw = null;
const goal = v => { const [a, b] = VIEWS[v]; return { p: new THREE.Vector3(a[0], site.height(a[0], a[1]) + a[2], -a[1]), t: new THREE.Vector3(b[0], b[2], -b[1]) }; };
const setCam = (p, t) => { tgt.copy(t); const d = p.clone().sub(t); dist = d.length(); yaw = Math.atan2(d.x, d.z); pitch = Math.asin(clamp(d.y / dist, -0.99, 0.99)); };
const place = () => { camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(tgt); const g = site.height(camera.position.x, -camera.position.z) + 1.7; if (camera.position.y < g) camera.position.y = g; camera.lookAt(tgt); };
function fly(v, now) { const g = goal(v); document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); if (now) { setCam(g.p, g.t); tw = null; } else tw = { a: { p: camera.position.clone(), t: tgt.clone() }, b: g, k: 0 }; }
// ---- 指：1本で見回す、2本で近づく・動く ----
const pt = new Map(); let last = null; const cv = $('view');
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); last = null; tw = null; });
cv.addEventListener('pointermove', e => { if (!pt.has(e.pointerId) || !site) return; const o = pt.get(e.pointerId), n = [e.clientX, e.clientY]; pt.set(e.pointerId, n);
  if (pt.size === 1) { yaw -= (n[0] - o[0]) * 0.0035; pitch = clamp(pitch + (n[1] - o[1]) * 0.003, -0.35, 1.45); }
  else { const [a, b] = [...pt.values()], c = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; if (last) { zoom(last.d / Math.max(20, c.d)); const s = dist * 0.0013, dx = (c.x - last.x) * s, dy = (c.y - last.y) * s; tgt.x -= Math.cos(yaw) * dx + Math.sin(yaw) * dy; tgt.z -= -Math.sin(yaw) * dx + Math.cos(yaw) * dy; tgt.x = clamp(tgt.x, -500, 500); tgt.z = clamp(tgt.z, -900, 500); } last = c; } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { pt.delete(e.pointerId); last = null; });
const zoom = k => { dist = clamp(dist * k, 6, 1500); }; cv.addEventListener('wheel', e => { e.preventDefault(); tw = null; zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
$('time').addEventListener('input', e => setTime(+e.target.value)); $('mist').addEventListener('input', e => { U.mist.value = +e.target.value; });
$('views').addEventListener('click', e => { const v = e.target.dataset.v; if (v && site) fly(v); });
let q = 1, fr = 0, slow = 0; function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * q); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 58 : 46; camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
let prev = performance.now(); function frame(now) {
  const ms = now - prev, dt = Math.min(0.05, ms / 1000); prev = now; U.time.value += dt; if (ms < 400 && !document.hidden) { fr++; slow += ms; if (fr > 45) { if (slow / fr > 26 && q > 0.5) { q = Math.max(0.5, q * 0.82); resize(); } fr = slow = 0; } }
  if (tw) { tw.k = Math.min(1, tw.k + dt / 2.6); const k = tw.k * tw.k * (3 - 2 * tw.k), p = tw.a.p.clone().lerp(tw.b.p, k); p.y += Math.sin(k * Math.PI) * Math.min(120, tw.a.p.distanceTo(tw.b.p) * 0.22); setCam(p, tw.a.t.clone().lerp(tw.b.t, k)); if (tw.k === 1) tw = null; }
  place(); dome.position.copy(camera.position); renderer.render(scene, camera); requestAnimationFrame(frame);
}
try {
  const r = await fetch('data/site.json'); if (!r.ok) throw Error(r.status); site = new Site(await r.json());
  scene.add(await site.build(t => { $('load').textContent = t; })); scene.add(mists()); setTime(+$('time').value); U.mist.value = +$('mist').value; fly('guard', true); $('load').hidden = true; document.body.classList.add('ready'); requestAnimationFrame(frame);
  window.town = { fly: v => fly(v, true), setTime, U, renderer, site, camera };
} catch (e) { console.error(e); $('load').textContent = '読み込めませんでした。ページを開き直してください'; }
