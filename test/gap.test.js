import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../js/config.js';
import { Joint, lightOf } from '../js/gap.js';
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('下ろすと、1点以上が当たり、めりこまない', () => {
  const j = new Joint(); j.seat();
  near(Math.min(...j.gap), 0); near(j.maxGap, CFG.startMaxGap);
});
test('こすり切るたびに、いちばん広いすき間が1.5ミリ減る。8ミリなら5回で0.5ミリ', () => {
  const j = new Joint({ ...CFG, startMaxGap: 8 }); j.seat();
  for (const want of [6.5, 5, 3.5, 2, 0.5]) {
    assert.equal(j.closed, false);
    j.clearMarks(); near(j.seat(), want);
  }
  assert.equal(j.closed, true);
});
test('白い所は、何度こすっても1.5ミリの線より深く一気に削れない', () => {
  const j = new Joint({ ...CFG, bareRate: 0 }); j.seat();
  const before = j.bottom.slice(), mark = j.mark.slice();
  for (let n = 0; n < 50; n++) for (let x = -120; x <= 120; x += 10) for (let z = -100; z <= 100; z += 10) j.rub(x, z, 10);
  assert.equal(j.markLeft(), 0);
  for (let k = 0; k < before.length; k++) near(j.bottom[k] - before[k], mark[k]);
});
test('白くない所をこすると、そこのすき間が広がり、戻らない', () => {
  const j = new Joint(); j.seat();
  const k = j.gap.indexOf(Math.max(...j.gap)), x = (k % j.nx) * CFG.cell - CFG.width / 2, z = Math.floor(k / j.nx) * CFG.cell - CFG.depth / 2;
  assert.ok(k >= 0); assert.equal(j.mark[k], 0);
  j.rub(x, z, 40);
  assert.ok(j.seat() > CFG.startMaxGap + 0.05);
});
test('光は、すき間が0.5ミリ以下なら0、広いほど強い', () => {
  assert.equal(lightOf(0.5), 0);
  assert.ok(lightOf(0.6) > 0 && lightOf(3) > lightOf(1) && lightOf(7) > lightOf(3));
});
test('光が消えることと、いちばん広いすき間が0.5ミリ以下は、いつも同じ', () => {
  const j = new Joint(); j.seat();
  for (let n = 0; n < 6; n++) {
    assert.equal([...j.colMax].every(g => lightOf(g) === 0), j.closed);
    j.clearMarks(); j.seat();
  }
});
test('見える光の太さは、その列のいちばん広いすき間と同じ。消える前は必ず1本', () => {
  const j = new Joint(); let rays = 0;
  for (let n = 0; n < 6; n++) {
    j.seat();
    j.colMax.forEach((g, i) => near(g, j.gap[(j.nz - 1) * j.nx + i]));
    const now = [...j.colMax].filter((g, i, a) => lightOf(g) > 0 && !(i && lightOf(a[i - 1]) > 0)).length;
    if (now === 0) { assert.equal(rays, 1); return; }
    rays = now; j.clearMarks();
  }
  assert.fail('5回で消えない');
});
