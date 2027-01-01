import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Site } from '../js/site.js';
import { Course, Run, bot } from '../js/course.js';
import { C, STAGES } from '../js/run-config.js';
const at = p => new URL('../' + p, import.meta.url), read = p => fs.readFileSync(at(p), 'utf8');
test('荷物がなくなっても、1度だけその場から続けられる', () => {
  const site = new Site(JSON.parse(read('data/site.json')));
  for (const fall of [false, true]) {
    const c = new Course(site, STAGES[2]), r = new Run(c); r.cargo = 1;
    for (let i = 0; i < 60 * 90 && r.state !== 'lost'; i++) { if (fall) { const o = c.things.find(o => o.kind === 'gap' && o.s > 60); if (r.s < o.s - 2) { bot(r); r.cargo = 1; } } r.step(1 / 60); }
    assert.equal(r.state, 'lost'); const s = r.s; assert.ok(r.revive()); assert.equal(r.cargo, 1); assert.ok(r.s >= s && r.s < s + 25); assert.ok(r.safe > C.safe);
    for (let i = 0; i < 60 * 90 && r.state !== 'goal' && r.state !== 'lost'; i++) { bot(r); r.step(1 / 60); } assert.equal(r.state, 'goal', String(r.s)); assert.equal(r.stars[1], r.cargo === 3);
    r.state = 'lost'; assert.equal(r.revive(), false);
  }
});
test('アプリ用のファイルに、確認用の仕組みと外から読む部品が入らない', () => {
  execFileSync(process.execPath, [new URL('../scripts/build-web.js', import.meta.url).pathname, '--app'], { env: { ...process.env, ADMOB_MODE: '', VERSION_CODE: '7', VERSION_NAME: '1.0.0' } });
  const js = read('www/js/run.js'), html = read('www/index.html'); assert.ok(!js.includes('window.llama')); assert.ok(!fs.existsSync(at('www/town.html')) && !fs.existsSync(at('www/js/town.js')));
  assert.ok(!/(src|rel="stylesheet" href)="https?:/.test(html)); assert.match(read('www/js/ads-config.js'), /'test'/); assert.match(read('www/js/build-info.js'), /v1\.0\.0 \(build 7\)/);
  for (const m of html.matchAll(/(?:src="|url\()([\w/.-]+)/g)) assert.ok(fs.existsSync(at('www/' + m[1])), m[1]);
});
test('本番の広告に、テスト用やほかのゲームの広告が混ざらない', () => { const p = read('js/ads.js').match(/production: \{(.*?)\}/)[1]; assert.ok(!p.includes('3940256099942544')); const ids = [...p.matchAll(/'(.*?)'/g)].map(m => m[1]); assert.equal(new Set(ids).size, 3); for (const i of ids) assert.match(i, /^ca-app-pub-6411535997477460\/\d{10}$/); assert.match(read('android/app/src/main/res/values/strings.xml'), /ca-app-pub-6411535997477460~8069816144/); });
test('画面の文字が、同梱した書体に全部ある（足りなければ tools/make_font.py で作り直す）', () => {
  const have = new Set(read('fonts/chars.txt') + '★☆❚'), miss = new Set(); for (const f of ['index.html', ...fs.readdirSync(at('js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)]) for (const line of read(f).split('\n')) for (const c of line.replace(/(^|\s)\/\/.*$/, '')) if (c.charCodeAt(0) > 0x2000 && !have.has(c)) miss.add(c); assert.equal([...miss].join(''), '');
});
test('共有したときの画像と説明（OGP）がそろっている', () => { const h = read('index.html'), m = k => h.match(new RegExp(`(?:property|name)="${k}" content="([^"]+)"`))?.[1]; for (const k of ['og:title', 'og:description', 'og:url', 'twitter:title', 'twitter:description']) assert.ok(m(k), k); assert.equal(m('twitter:card'), 'summary_large_image'); for (const k of ['og:image', 'twitter:image']) assert.equal(m(k), 'https://techgymjp.github.io/machu/ogp.jpg'); const b = fs.readFileSync(at('ogp.jpg')); assert.ok(b.length < 1e6); assert.ok(b.includes(Buffer.from([0x02, 0x76, 0x04, 0xb0])), '1200×630'); });
