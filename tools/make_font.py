# ゲームで使う文字だけを抜き出した、しっぽり明朝を作る（アプリがオフラインでも同じ字になるように）
# 使い方：npm pack @fontsource/shippori-mincho を展開し、python3 tools/make_font.py <展開した package/files>
# 画面の文字を変えたら作り直す。足りない字があると test/app.test.js が知らせる
import glob, io, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]; text = set(map(chr, range(32, 127)))
for p in ['index.html', *glob.glob('js/*.js')]: text |= {c for c in open(p, encoding='utf-8').read() if ord(c) > 0x2000 or c in '©×'}
text |= {chr(c) for c in [*range(0x3041, 0x3097), *range(0x30a1, 0x30fb), 0x30fc]}
os.makedirs('fonts', exist_ok=True)
for w in (500, 700):
    f = TTFont(f'{src}/shippori-mincho-japanese-{w}-normal.woff2'); l = TTFont(f'{src}/shippori-mincho-latin-{w}-normal.woff2'); n = {ord(c) for c in text}
    for name, font in (('ja', f), ('en', l)):
        have = n & set(font.getBestCmap()); s = subset.Subsetter(subset.Options()); s.populate(unicodes=have); s.subset(font); font.flavor = 'woff2'; font.save(f'fonts/shippori-{w}-{name}.woff2'); n -= have
    open('fonts/chars.txt', 'w', encoding='utf-8').write(''.join(map(chr, sorted({ord(c) for c in text} - n)))); print(w, 'missing', ''.join(map(chr, sorted(n))))
