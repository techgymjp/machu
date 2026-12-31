import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Site } from '../js/site.js';
import { findRoute, lengthOf, nearest, carve, DROP, RISE } from '../js/route.js';
import { K } from '../js/kiri-config.js';
const site = new Site(JSON.parse(fs.readFileSync(new URL('../data/site.json', import.meta.url)))), road = findRoute(site, K.from, K.to); carve(site, road, K.roadHalf);
test('入口から広場まで道があり、30秒ほどで歩ける', () => { const t = lengthOf(road) / K.speed; assert.ok(t > 22 && t < 38, `${t}秒`); });
test('道の真ん中は、どこも落ちず、石垣にも当たらない', () => {
  for (let i = 0; i < road.length - 1; i++) { const [ax, ay] = road[i], L = Math.hypot(road[i + 1][0] - ax, road[i + 1][1] - ay), d = site.cityH(ax + (road[i + 1][0] - ax) / L * .9, ay + (road[i + 1][1] - ay) / L * .9) - site.cityH(ax, ay); assert.ok(d > -DROP && d < RISE, `${i}: ${d}`); }
});
test('道のそばに、落ちる段がある（まっすぐ歩くだけでは着けない）', () => {
  const [a, b] = [road[0], road.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let bad = 0;
  for (let s = 0; s < L - 1; s += .5) { const p = [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L], q = [a[0] + (b[0] - a[0]) * (s + .9) / L, a[1] + (b[1] - a[1]) * (s + .9) / L]; if (nearest(road, ...q).d < K.roadHalf) continue; const d = site.cityH(...q) - site.cityH(...p); if (d < -DROP || d > RISE || site.c.m[Math.round(q[1] - site.c.y0) * site.c.nx + Math.round(q[0] - site.c.x0)] === 3) bad++; }
  assert.ok(bad > 0);
});
