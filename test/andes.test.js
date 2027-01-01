import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STAGES, TUNES } from '../js/run-config.js';
import { FORM, beats } from '../tools/andes.mjs';
test('曲のどの段も、8小節ぴったりで、短調の五音だけでできている', () => { for (const [m, h] of FORM) { assert.equal(beats(m), 64); assert.equal(h.length, 8); for (const [n] of m) assert.ok(!n || [9, 0, 2, 4, 7].includes(n % 12), String(n)); } });
test('便の曲のファイルと長さがある', () => { for (const g of STAGES) { assert.ok(TUNES[g.song[0]] > 20); assert.ok(fs.statSync(new URL(`../data/music/${g.song[0]}.mp3`, import.meta.url)).size > 1e5); } });
