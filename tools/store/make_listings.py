# tools/store/text/<言語コード>.txt（1行目：アプリ名、2行目：簡単な説明、3行目から：詳しい説明）を docs/store/listings/listings.json にまとめる
import glob, json, os
n = lambda s: len(s.encode('utf-16-le')) // 2; out = {}
for f in sorted(glob.glob('tools/store/text/*.txt')):
    t, s, full = open(f, encoding='utf-8').read().strip().split('\n', 2); full = full.strip(); assert n(t) <= 30 and n(s) <= 80 and 3300 <= n(full) <= 4000, (f, n(t), n(s), n(full)); out[os.path.basename(f)[:-4]] = {'title': t, 'short': s, 'full': full}
json.dump(out, open('docs/store/listings/listings.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(len(out), '言語')
