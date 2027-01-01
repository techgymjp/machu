import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Site } from '../js/site.js';
import { Course, Run, bot, isOpen } from '../js/course.js';
import { C, STAGES, WEAR } from '../js/run-config.js';
const J = fs.readFileSync(new URL('../data/site.json', import.meta.url)), site = new Site(JSON.parse(J));
const play = (c, f, hz = 60) => { const r = new Run(c); for (let i = 0; i < hz * 120 && (r.state === 'run' || r.state === 'fall'); i++) { f?.(r, i); r.step(1 / hz); } return r; };
for (const s of STAGES) {
  for (const hz of [60, 24]) test(`${s.name}：お手本は、星3つで完走できる（毎秒${hz}回）`, () => { const r = play(new Course(site, s), bot, hz); assert.equal(r.state, 'goal', `${r.state} ${r.s}`); assert.deepEqual(r.stars, [true, true, true], `${r.cargo} ${r.got.size}/${r.c.coins.length} ${JSON.stringify(r.ev.filter(e => e[0] === 'hit' || e[0] === 'fall'))}`); assert.ok(r.t > 26 && r.t < 60, String(r.t)); });
  test(`${s.name}：何もしないと、荷物がなくなる`, () => assert.equal(play(new Course(site, s)).state, 'lost'));
  test(`${s.name}：道は急すぎず、地形は道より低く、町も残る`, () => { const t = new Site(JSON.parse(J)), c = new Course(t, s); c.carve(t); for (let q = 0; q < c.len; q += 2) { assert.ok(Math.abs(c.slope(q)) < (s.far ? .6 : .55), `${q} ${c.slope(q)}`); if (c.ledges.some(b => Math.abs(q - b) < 1.6)) continue; for (const u of [-2, 0, 2]) { const [x, y, h] = c.at(q, u); assert.ok(c.land.cityH(x, y) < h - .05, `${q} ${u} ${c.land.cityH(x, y) - h}`); } } assert.ok(t.d.houses.length > 70, String(t.d.houses.length)); });
}
test('朝の便は、町の門、広場を通り、聖なる岩の近くに着く', () => { const c = new Course(site), P = site.d.places, d = q => Math.min(...c.p.map(p => Math.hypot(p[0] - q[0], p[1] - q[1]))); assert.ok(d(P.gate) < 9 && d(P.three) < 16 && d(P.sacred) < 12); });
test('どの便の道も、聖なる岩にかからない', () => { const [x, y] = site.d.places.sacred; for (const g of STAGES) { const c = new Course(site, g); for (let s = -14; s < c.len + 16; s += .5) { const p = c.at(s, 0), dx = p[0] - x, dy = p[1] - y, k = Math.cos(.5), j = Math.sin(.5), a = Math.max(-4.6, Math.min(4.6, dx * k + dy * j)); assert.ok(Math.hypot(dx - a * k, dy - a * j) > 3.9, `${g.name} ${s}`); } } });
test('落とした荷物は、先で拾うと戻る', () => { const r = new Run(new Course(site)); r.hurt({ id: -1 }); assert.equal(r.cargo, C.cargo - 1); assert.ok(r.parcel.s > r.s + 30); r.s = r.parcel.s - .1; r.lane = r.parcel.lane; r.u = r.lane * C.lane; r.step(1 / 60); assert.equal(r.cargo, C.cargo); assert.equal(r.parcel, null); });
test('トウモロコシの間は、ぶつからず、落ちない', () => { const r = new Run(new Course(site)); for (let i = 0; i < 60 * 40 && r.state === 'run'; i++) { r.boost = 1; r.step(1 / 60); } assert.equal(r.cargo, C.cargo); assert.equal(r.falls, 0); });
test('ぶつかる直前によけると、コインがもらえる', () => { const r = new Run(new Course(site)), o = r.c.things.find(o => o.kind === 'rock'); r.s = o.s - 4.5; r.lane = o.lane; r.u = o.lane * C.lane; r.move(o.lane === 1 ? -1 : 1); for (let i = 0; i < 40; i++) r.step(1 / 60); assert.equal(r.near, 1); assert.equal(r.cargo, C.cargo); });
test('着がえは、値段の順に並ぶ', () => WEAR.forEach((w, i) => assert.ok(!i || w.price > WEAR[i - 1].price)));
test('便は、前の便を完走すると開き、完走した便は開いたまま', () => { const y = [true, false, false]; assert.deepEqual([0, 1, 2].map(i => isOpen([[], [], []], i)), [true, false, false]); assert.deepEqual([0, 1, 2].map(i => isOpen([y, [], []], i)), [true, true, false]); assert.deepEqual([0, 1, 2, 3].map(i => isOpen([[], [], y, []], i)), [true, false, true, true]); });
for (const g of STAGES.filter(g => g.show)) test(`${g.name}：見せ場は、ほかの障害物と重ならない`, () => {
  const c = new Course(site, g), { s, len, kind } = g.show, mine = c.things.filter(o => o.s >= s - .01 && o.s <= s + len); assert.equal(mine.length, { gate: 2, span: 2, water: 6, terrace: 6, tunnel: 3, stars: 3, slide: 8 }[kind]);
  for (const o of c.things) if (!mine.includes(o)) assert.ok(o.s + (o.len || 0) < s - 3 || o.s > s + len + 8, `${o.kind} ${o.s}`);
  if (kind === 'span') { assert.ok(c.solid(s + 2, 0) && !c.solid(s + 2, 1) && !c.solid(s + 2, -1)); const r = new Run(c); r.s = s - 1; r.lane = 1; r.u = C.lane; for (let i = 0; i < 200 && r.cargo === 3; i++) r.step(1 / 60); assert.equal(r.cargo, 2); assert.equal(r.lane, 0); assert.ok(r.s > s + len); }
  if (kind === 'gate') for (const l of [-1, 0, 1]) { const r = new Run(c); r.s = s - 3; r.lane = l; r.u = l * C.lane; for (let i = 0; i < 40; i++) r.step(1 / 60); assert.equal(r.cargo, l ? 2 : 3); }
});
test('全力のときも、門はこわさず、くぐる', () => { const c = new Course(site, STAGES[0]), r = new Run(c); r.s = STAGES[0].show.s - 25; r.lane = 1; r.u = C.lane; r.boost = 4; for (let i = 0; i < 150; i++) r.step(1 / 60); assert.equal(r.cargo, 3); assert.ok(!r.ev.some(e => e[0] === 'smash' && e[1].kind === 'post')); });
test('段々畑では、段差ごとに自然に飛び降りて、着地する', () => { const g = STAGES[1], c = new Course(site, g), r = new Run(c); assert.equal(c.ledges.length, 4); assert.ok(c.drop > 1.5 && c.drop < 3.2, String(c.drop)); r.s = g.show.s - 1; r.safe = 99; let top = 0, last = c.frame(r.s).h; for (let i = 0; i < 60 * 5 && r.s < g.show.s + g.show.len; i++) { r.step(1 / 60); const w = c.frame(r.s).h + r.y; assert.ok(Math.abs(w - last) < 0.25, `${r.s} ${w - last}`); last = w; top = Math.max(top, r.y); } assert.equal(r.ev.filter(e => e[0] === 'drop').length, 4); assert.equal(r.falls, 0); assert.ok(top > c.drop); });
