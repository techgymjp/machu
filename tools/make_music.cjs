// 曲を作り直す：node tools/make_music.cjs quena（または siku、night）。Playwright と ffmpeg が要る
// くり返しの前後に 0.3 秒ずつ続きを足し、圧縮で頭がずれても、つなぎ目が切れないようにする
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const TUNES = { quena: [0, 108, 'quena'], siku: [0, 110, 'siku'], night: [-3, 88, 'quena'] }, root = path.join(__dirname, '..');
(async () => {
  const name = process.argv[2], src = fs.readFileSync(path.join(__dirname, 'andes.mjs')), sv = http.createServer((q, r) => { r.setHeader('Content-Type', q.url === '/a.mjs' ? 'text/javascript' : 'text/html'); r.end(q.url === '/a.mjs' ? src : '<!DOCTYPE html>'); }).listen(0, '127.0.0.1'); await new Promise(r => sv.once('listening', r));
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(`http://127.0.0.1:${sv.address().port}/`);
  const r = await p.evaluate(async s => { const { compose } = await import('/a.mjs'), o = await compose(s), N = o.length, e = Math.round(0.3 * o.rate), I = new Int16Array((N + 2 * e) * 2); for (let i = 0; i < N + 2 * e; i++) for (let k = 0; k < 2; k++) I[i * 2 + k] = o.ch[k][(i - e + N) % N] * 32000; let t = ''; const u = new Uint8Array(I.buffer); for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return { pcm: btoa(t), sec: N / o.rate, rate: o.rate }; }, TUNES[name]);
  await b.close(); sv.close(); const f = path.join(os.tmpdir(), `machu_${name}_${process.pid}.pcm`); fs.writeFileSync(f, Buffer.from(r.pcm, 'base64')); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', r.rate, '-ac', 2, '-i', f, '-b:a', '80k', '-map_metadata', '-1', path.join(root, `data/music/${name}.mp3`)]); fs.unlinkSync(f); console.log(name, r.sec);
})();
