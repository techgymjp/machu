// 時刻ごとの空と日ざし
import * as THREE from '../vendor/three.module.min.js';
import { U, sunAt } from './air.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const C = (r, g, b) => new THREE.Color(r, g, b), KEY = [   // 太陽の高さ（sin）ごとの色：かすみ、太陽のまわり、天頂、日ざし、空の明るさ
  [-0.2, C(.035, .05, .09), C(.05, .03, .03), C(.008, .015, .045), C(0, 0, 0), 0.35], [-0.03, C(.30, .25, .29), C(.75, .33, .14), C(.045, .085, .20), C(.5, .2, .08), 0.8],
  [0.1, C(.56, .47, .41), C(.95, .55, .25), C(.10, .20, .42), C(3.0, 1.75, .85), 1.15], [0.32, C(.62, .67, .72), C(.55, .42, .26), C(.10, .24, .54), C(4.2, 3.4, 2.5), 1.6], [0.9, C(.62, .70, .78), C(.3, .27, .2), C(.09, .22, .52), C(4.6, 4.2, 3.6), 1.8]];
export function setDay(h, { sun, hemi, renderer, decl }) {
  const d = sunAt(h, decl); U.sunDir.value.copy(d); let i = 0; while (i < KEY.length - 2 && d.y > KEY[i + 1][0]) i++; const a = KEY[i], b = KEY[i + 1], t = clamp((d.y - a[0]) / (b[0] - a[0]));
  U.haze.value.lerpColors(a[1], b[1], t); U.glow.value.lerpColors(a[2], b[2], t); U.zen.value.lerpColors(a[3], b[3], t); U.sunCol.value.lerpColors(a[4], b[4], t);
  sun.color.copy(U.sunCol.value); sun.intensity = d.y > -0.03 ? 1 : 0; const k = d.clone(); k.y = Math.max(0.06, k.y); sun.target.position.set(10, 0, 10); sun.position.copy(k.normalize()).multiplyScalar(700).add(sun.target.position);
  hemi.color.copy(U.zen.value).lerp(U.haze.value, 0.55).multiplyScalar(1.5); hemi.groundColor.setRGB(.26, .25, .17).multiplyScalar(mix(a[5], b[5], t)); hemi.intensity = mix(a[5], b[5], t) * 1.75; renderer.shadowMap.needsUpdate = true;
}
