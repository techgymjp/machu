// 表示する言語。?lang= → 前に選んだ言語 → 端末の言語 → 英語 の順に決める
// 日本語の文言を見出しにして、js/lang/<言語>.js から引く。言葉がなければ日本語のまま出す
import { NAMES } from './lang/names.js';
const KEY = 'llama-lang', read = f => { try { return f(); } catch { return null; } };
export function pick(code) {
  if (!code) return null; const c = String(code).replace(/_/g, '-').toLowerCase(), b = c.split('-')[0];
  if (b === 'zh') return 'zh-TW'; if (b === 'in') return 'id'; return NAMES[b] ? b : null;
}
export const choose = (url, saved, device) => pick(url) || pick(saved) || (device || []).map(pick).find(Boolean) || 'en';
let dict = {}; export let lang = 'ja';
export const t = (k, v) => { const s = dict[k] ?? k; return v ? s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m) : s; };
export async function setLang(l, save) {
  try { dict = l === 'ja' ? {} : (await import(`./lang/${l}.js`)).default; lang = l; } catch (e) { console.error(e); dict = {}; lang = 'ja'; }
  if (save) read(() => localStorage.setItem(KEY, l));
  const h = document.documentElement; h.lang = lang; h.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = `${t('マチュピチュ')} ${t('リャマ便')}`;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-a]')) e.setAttribute('aria-label', t(e.dataset.a));
  document.getElementById('lang').value = lang; h.classList.remove('wait');
}
// 画面の言葉を書きかえるのは、ブラウザで動くときだけ（テストでは選び方だけを使う）
if (globalThis.document) {
  document.getElementById('lang').replaceChildren(...Object.entries(NAMES).map(([k, n]) => new Option(n, k)));
  const url = pick(new URLSearchParams(location.search).get('lang')); await setLang(choose(url, read(() => localStorage.getItem(KEY)), navigator.languages), !!url);
}
