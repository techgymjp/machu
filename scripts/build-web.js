// ゲームに使うファイルを www/ にまとめる。アプリ（Android）に入れるときは --app を付ける
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'www'), app = process.argv.includes('--app'), file = (...p) => path.join(out, ...p);
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'js', 'data', 'vendor', 'fonts', ...(app ? [] : ['town.html', 'llama.html', 'ogp.jpg'])]) fs.cpSync(path.join(root, item), file(item), { recursive: true });
// Google Play 用のビルドでだけ、本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test', version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
const label = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(file('js/ads-config.js'), `window.AD_MODE = '${mode}';\n`);
fs.writeFileSync(file('js/build-info.js'), `window.APP_VERSION = '${label}';\n`);
if (app) {
  // アプリでは使わないもの（町の再現、確認用の仕組み）は、隠すのではなく取り除く
  fs.rmSync(file('js/town.js'));
  const f = file('js/run.js'), all = fs.readFileSync(f, 'utf8').split('\n'), kept = all.filter(l => !l.includes('@web-only'));
  if (kept.length === all.length) throw new Error('@web-only の行が js/run.js にない'); fs.writeFileSync(f, kept.join('\n'));
}
console.log(`www/ を作成（${app ? 'アプリ' : 'Web'}、広告：${mode}、版：${label}）`);
