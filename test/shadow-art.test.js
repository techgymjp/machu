import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES } from '../js/taiyo-config.js';
import { SHAPES, columns, inside, degBetween } from '../js/shadow-art.js';
import { sunAt } from '../js/air.js';
const flat = () => 0;
// 石の上端を、太陽の光で地面に投げて、元の形の輪郭に戻るか
function drop(P, sun) { const { cols, h, a, mid } = columns(P, sunAt(...P.sun), flat), hl = Math.hypot(sun.x, sun.z); return cols.map(c => { const X = c.x - sun.x / sun.y * c.hi, Y = c.y + sun.z / sun.y * c.hi, dx = X - P.at[0], dy = Y - P.at[1]; return [(dx * a[0] + dy * a[1]) / P.size + mid, (dx * h[0] + dy * h[1]) / P.size]; }); }
for (const P of PUZZLES.filter(p => p.kind === 'shadow')) {
  const edge = pts => pts.filter(([x, y]) => inside(SHAPES[P.shape], x, y - .12) && !inside(SHAPES[P.shape], x, y + .12)).length / pts.length;
  test(`${P.name}：正解の太陽で、ばらばらの石の影が1つの形になる`, () => assert.ok(edge(drop(P, sunAt(...P.sun))) > .97));
  test(`${P.name}：太陽がずれると、形がくずれる`, () => { for (const [u, v] of [[1, 0], [-1, 0], [0, 12], [0, -12]]) assert.ok(edge(drop(P, sunAt(P.sun[0] + u, P.sun[1] + v))) < .6); });
  test(`${P.name}：最初の太陽は、正解から十分に離れている`, () => assert.ok(degBetween(sunAt(...P.from), sunAt(...P.sun)) > 35));
}
test('6月の太陽は北寄り、12月の正午は南寄りを通る（南緯13度）', () => { assert.ok(sunAt(12, 23.44).z < 0); assert.ok(sunAt(12, -23.44).z > 0); });
