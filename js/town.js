import * as THREE from '../vendor/three.module.min.js';
import { Site } from './site.js';
import { U, sky, mists } from './air.js';
import { setDay } from './day.js';
const $ = id => document.getElementById(id), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.8, 20000), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.25; Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 230, bottom: -230, near: 100, far: 1500 });
const dome = sky(); scene.add(hemi, sun, sun.target, dome);
function setTime(h) { setDay(h, { sun, hemi, renderer }); const m = Math.round(h * 60); $('clock').textContent = `${Math.floor(m / 60)}時${String(m % 60).padStart(2, '0')}分`; }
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
