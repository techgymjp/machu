import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NAMES } from '../js/lang/names.js';
import { pick, choose } from '../js/i18n.js';
import { STAGES, WEAR, SIGHTS } from '../js/run-config.js';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), langs = Object.keys(NAMES).filter(l => l !== 'ja');
const D = Object.fromEntries(await Promise.all(langs.map(async l => [l, (await import(`../js/lang/${l}.js`)).default])));
test('画面で使う文言が、どの言語にもある', () => {
  const html = read('index.html'), js = read('js/run.js'), need = new Set(['マチュピチュ', 'リャマ便', '聖なる岩', '背後の山に形が似るといわれる岩', 'もうすぐ、ゴール', '音 切', '音 入', '{title}「{s}」を届けた！ {stars} コイン {n}枚', '{title}「{s}」 コイン {n}枚']);
  for (const m of html.matchAll(/data-[ta]="([^"]+)"/g)) need.add(m[1]); for (const m of js.matchAll(/\bT\('([^']*[^\x00-\x7f][^']*)'/g)) need.add(m[1]);
  for (const s of STAGES) for (const k of [s.name, s.note, s.goal, s.show?.name, s.show?.note]) if (k) need.add(k); for (const w of WEAR) need.add(w.name); for (const s of SIGHTS) need.add(s.name).add(s.note);
  assert.ok(need.size > 100); for (const l of langs) for (const k of need) assert.ok(D[l][k], `${l}: ${k}`);
});
test('どの言語も、見出しと差しこみの印がそろう', () => { const keys = Object.keys(D.en), marks = s => [...new Set(s.match(/\{\w+\}/g))].sort().join(); for (const l of langs) { assert.deepEqual(Object.keys(D[l]), keys, l); for (const k of keys) { assert.equal(marks(D[l][k]), marks(k), `${l}: ${k}`); if (!['zh-TW', 'ko'].includes(l)) assert.ok(!/[\u3040-\u9fff]/.test(D[l][k]), `${l}: ${k}`); assert.ok(!/[\u3040-\u30ff]/.test(D[l][k]), `${l}: ${k}`); } } });
test('翻訳を通さない日本語が、画面に残っていない', () => { for (const line of read('js/run.js').split('\n')) for (const m of line.replace(/(^|\s)\/\/.*$/, '').matchAll(/'[^']*[\u3040-\u9fff][^']*'/g)) { const before = line.slice(Math.max(0, m.index - 60), m.index); assert.ok(/\bT\([^)]*$/.test(before) || ["'聖なる岩'", "'もうすぐ、ゴール'", "'背後の山に形が似るといわれる岩'", "'マチュピチュの町'"].includes(m[0]), m[0]); } });
test('端末の言語から、表示する言語を選ぶ', () => { assert.equal(choose(null, null, ['pt-BR', 'en']), 'pt'); assert.equal(choose(null, null, ['nl', 'de-AT']), 'de'); assert.equal(choose(null, 'ko', ['ja']), 'ko'); assert.equal(choose('ar', 'ko', ['ja']), 'ar'); assert.equal(choose(null, null, ['nl']), 'en'); assert.equal(pick('in-ID'), 'id'); assert.equal(pick('zh-Hant-HK'), 'zh-TW'); });
test('どの言語の文字も、同梱した書体にある', () => { const have = JSON.parse(read('fonts/lang-chars.json')), all = new Set(Object.values(have).join('') + '★☆　 '); for (const l of langs) for (const v of Object.values(D[l])) for (const c of v) assert.ok(all.has(c), `${l}: ${c}`); });
