# 日本語のほかの言語で使う文字だけを抜き出した、Noto の明朝系の書体を作る（オフラインでも同じ字になるように）
# 使い方：@fontsource の noto-serif, noto-serif-kr, noto-serif-tc, noto-serif-thai, noto-naskh-arabic を 1 つのフォルダに
#   <フォルダ>/<名前>/package として展開し、python3 tools/make_lang_fonts.py <フォルダ>
#   繁体字の「，！：」は noto-serif-tc にないので、shippori-mincho も同じ場所に置いて使う
# js/lang/ の文言を変えたら作り直す。足りない字があると test/lang.test.js が知らせる
import glob, json, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]
LATIN = ['en', 'es', 'pt', 'de', 'fr', 'it', 'id', 'ru', 'vi', 'tr']
def words(l): return {c for s in open(f'js/lang/{l}.js', encoding='utf-8') if '": "' in s for c in s.split('": "', 1)[1]} - {'\n'}
ascii_ = set(map(chr, range(32, 127))); base = ascii_ | set('©–·') | {c for l in LATIN for c in words(l)}
sets = [('MachuL', 'noto-serif', ['latin', 'latin-ext', 'cyrillic', 'vietnamese'], base | {c for l in ['ko', 'zh-TW', 'th', 'ar'] for c in words(l) if ord(c) < 0x250 or 0x2010 < ord(c) < 0x2030})]
sets += [('MachuK', 'noto-serif-kr', ['korean'], words('ko') - base), ('MachuC', 'noto-serif-tc', ['chinese-traditional', 'shippori-mincho-japanese'], words('zh-TW') - base), ('MachuH', 'noto-serif-thai', ['thai'], words('th') - base), ('MachuA', 'noto-naskh-arabic', ['arabic'], words('ar') - base)]
css = '/* tools/make_lang_fonts.py が作る */\n'; cover = {}
for f in glob.glob('fonts/lang-*.woff2'): os.remove(f)
for fam, pkg, parts, want in sets:
    for w in (500, 700):
        left = {ord(c) for c in want}; cover[fam] = ''
        for part in parts:
            own = part.startswith('shippori'); f = TTFont(f'{src}/shippori-mincho/package/files/{part}-{w}-normal.woff2' if own else f'{src}/{pkg}/package/files/{pkg}-{part}-{w}-normal.woff2'); have = left & set(f.getBestCmap())
            if not have: continue
            o = subset.Options(); o.layout_features = ['*']; s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(f); f.flavor = 'woff2'; name = f'lang-{fam[-1]}-{part}-{w}.woff2'; f.save('fonts/' + name); left -= have
            cover[fam] += ''.join(map(chr, sorted(have)))
            css += f'@font-face{{font-family:"{fam}";font-weight:{w};font-display:swap;src:url({name});unicode-range:{",".join(f"U+{c:X}" for c in sorted(have))}}}\n'
        print(fam, w, 'missing', ''.join(map(chr, sorted(left))))
open('fonts/lang.css', 'w').write(css); json.dump(cover, open('fonts/lang-chars.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
