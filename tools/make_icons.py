# アイコンと起動画面を作る。元の絵はゲームの画面（docs/store/icon-source.png、1024×1024。真ん中の 2/3 がアイコンになる）
# 使い方：python3 tools/make_icons.py
import glob, os
from PIL import Image, ImageDraw
R = 'android/app/src/main/res/'; src = Image.open('docs/store/icon-source.png').convert('RGB'); m = 1024 // 6; icon = src.crop((m, m, 1024 - m, 1024 - m)).resize((1024, 1024), Image.LANCZOS)
def shape(im, n, r):
    a = Image.new('L', (n * 4, n * 4)); ImageDraw.Draw(a).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), r * 4, fill=255); o = im.resize((n, n), Image.LANCZOS).convert('RGBA'); o.putalpha(a.resize((n, n), Image.LANCZOS)); return o
icon.resize((512, 512), Image.LANCZOS).save('docs/store/icon-512.png'); os.makedirs('assets', exist_ok=True); icon.save('assets/icon-only.png'); src.save('assets/icon-background.png')
for d in glob.glob(R + 'mipmap-*dpi'):
    for f in os.listdir(d):
        p = f'{d}/{f}'; n = Image.open(p).size[0]
        (src.resize((n, n), Image.LANCZOS) if 'background' in f else Image.new('RGBA', (n, n)) if 'foreground' in f else shape(icon, n, n // 2 if 'round' in f else n // 6)).save(p)
for p in glob.glob(R + 'drawable*/splash.png'):
    w, h = Image.open(p).size; n = int(min(w, h) * 0.36); s = Image.new('RGB', (w, h), '#39424a'); i = shape(icon, n, n // 2); s.paste(i, ((w - n) // 2, (h - n) // 2), i); s.save(p, optimize=True)
