"""実測データから、町と山の形（data/site.json）を作る。
使い方: python3 tools/build_data.py <取得したファイルを置くフォルダ>
標高: NASA SRTM（AWS Terrain Tiles / terrarium 形式）  配置: © OpenStreetMap contributors (ODbL)
座標: 原点は聖なる広場の東。x=東、y=北、単位メートル。
"""
import sys, os, time, json, math, base64, urllib.request
import numpy as np, xml.etree.ElementTree as ET
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
D = sys.argv[1]; os.makedirs(D, exist_ok=True)
LA, LO = -13.1636, -72.5452; MX = 111320 * math.cos(math.radians(LA)); MY = 110600
def get(url, name):
    p = os.path.join(D, name)
    if not os.path.exists(p):
        for k in range(6):
            try:
                with urllib.request.urlopen(url, timeout=40) as r: b = r.read()
                break
            except OSError:
                if k == 5: raise
                time.sleep(2 ** k)
        with open(p, 'wb') as f: f.write(b)
    return p
class Dem:
    def __init__(s, z, r):
        n = 2 ** z; s.n = n; cx = int((LO + 180) / 360 * n); cy = int(s.my(LA)); s.x0, s.y0 = cx - r, cy - r
        rows = []
        for y in range(cy - r, cy + r + 1):
            row = []
            for x in range(cx - r, cx + r + 1):
                a = np.array(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', f'dem_{z}_{x}_{y}.png')).convert('RGB')).astype(float)
                row.append(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)
            rows.append(row)
        s.a = np.block(rows)
    def my(s, lat): return (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * s.n
    def __call__(s, x, y):
        lat = LA + y / MY; lon = LO + x / MX
        return map_coordinates(s.a, [(s.my(lat) - s.y0) * 256 - .5, ((lon + 180) / 360 * s.n - s.x0) * 256 - .5], order=1, mode='nearest')
near, far = Dem(14, 1), Dem(12, 1)
HP = (-87, 767)      # ワイナピチュの頂上（OSMの点）。既知の標高 約2693m
def base(x, y):
    # 衛星標高では頂上が北へ約150mずれるので、登山道の位置に合わせて引き戻す
    s = 158 * np.exp(-(((y - 740) / 235) ** 2)) * np.exp(-(((x + 60) / 520) ** 2)); yy = y + s
    k = np.exp(-(((y - 767) / 260) ** 2)); h = near(x + 70 * k, yy)
    r = np.hypot((x - HP[0]) * 1.12, (y - HP[1]) * .92); h = h + 112 * np.exp(-(r / 105) ** 1.55)
    q = np.hypot(x + 165, (y - 292) * .9); return h + 44 * np.exp(-(q / 42) ** 1.6)     # ワチュイピチュ
def region(x, y):
    d = np.maximum(np.abs(x), np.abs(y)); w = np.clip((d - 2000) / 500, 0, 1); return base(x, y) * (1 - w) + far(x, y) * w

r = ET.parse(get('https://api.openstreetmap.org/api/0.6/map?bbox=-72.549,-13.168,-72.540,-13.154', 'osm.xml')).getroot()
N = {q.get('id'): ((float(q.get('lon')) - LO) * MX, (float(q.get('lat')) - LA) * MY) for q in r.iter('node')}
W = [({t.get('k'): t.get('v') for t in w.iter('tag')}, [N[q.get('ref')] for q in w.iter('nd')]) for w in r.iter('way')]
X0, X1, Y0, Y1 = -190, 210, -260, 240; nx, ny = X1 - X0 + 1, Y1 - Y0 + 1
inside = lambda p, m=0: X0 + m < p[0] < X1 - m and Y0 + m < p[1] < Y1 - m
gx, gy = np.meshgrid(np.arange(X0, X1 + 1.), np.arange(Y0, Y1 + 1.)); H0 = gaussian_filter(region(gx, gy), 6)
# 石垣：となりの升との間に線が通る所は、高さをならさない
walls = [p for t, p in W if t.get('barrier') in ('retaining_wall', 'wall') and any(inside(q) for q in p)]
bx = np.zeros((ny, nx), bool); by = np.zeros((ny, nx), bool)    # (i,j)-(i,j+1)、(i,j)-(i+1,j) の間
for p in walls:
    for (ax, ay), (cx, cy) in zip(p, p[1:]):
        for i in range(max(0, math.ceil(min(ay, cy) - Y0)), min(ny - 1, math.floor(max(ay, cy) - Y0)) + 1):
            if cy != ay:
                x = ax + (cx - ax) * (i + Y0 - ay) / (cy - ay) - X0; j = math.floor(x)
                if 0 <= j < nx - 1: bx[i, j] = True
        for j in range(max(0, math.ceil(min(ax, cx) - X0)), min(nx - 1, math.floor(max(ax, cx) - X0)) + 1):
            if cx != ax:
                y = ay + (cy - ay) * (j + X0 - ax) / (cx - ax) - Y0; i = math.floor(y)
                if 0 <= i < ny - 1: by[i, j] = True
near_wall = distance_transform_edt(~(bx | by)); lam = np.where(near_wall < 9, .0018, .0018 + np.clip((near_wall - 9) / 14, 0, 1) * .25)
edge = np.minimum.reduce([gx - X0, X1 - gx, gy - Y0, Y1 - gy]); lam = np.where(edge < 8, 1, lam)
R = (~bx[:, :-1]).astype(float); U = (~by[:-1]).astype(float); h = H0.copy()
den = lam.copy(); den[:, :-1] += R; den[:, 1:] += R; den[:-1] += U; den[1:] += U
red = (np.add.outer(np.arange(ny), np.arange(nx)) % 2) == 0
for it in range(2600):
    for m in (red, ~red):
        s = lam * H0; s[:, :-1] += R * h[:, 1:]; s[:, 1:] += R * h[:, :-1]; s[:-1] += U * h[1:]; s[1:] += U * h[:-1]
        h = np.where(m, h + 1.85 * (s / den - h), h)
# 建物の床は平らに
def poly(p, pad=0):
    q = np.array(p); ins = np.zeros((ny, nx), bool)
    for (ax, ay), (cx, cy) in zip(q, np.roll(q, -1, 0)):
        with np.errstate(divide='ignore', invalid='ignore'): ins ^= ((ay > gy) != (cy > gy)) & (gx < (cx - ax) * (gy - ay) / (cy - ay) + ax)
    return ins
mask = np.zeros((ny, nx), np.uint8); houses = []
for t, p in W:
    if t.get('landuse') == 'grass': mask[poly(p)] = 1
for t, p in W:
    if 'highway' in t and t['highway'] != 'service':
        for (ax, ay), (cx, cy) in zip(p, p[1:]):
            n = max(1, int(math.hypot(cx - ax, cy - ay) * 2))
            for k in range(n + 1):
                i, j = round(ay + (cy - ay) * k / n - Y0), round(ax + (cx - ax) * k / n - X0)
                if 0 <= i < ny and 0 <= j < nx: mask[i, j] = 2
for t, p in W:
    if 'building' in t and all(inside(q, 4) for q in p):
        p = p[:-1]; m = poly(p); 
        if m.sum() < 4: continue
        f = float(np.median(h[m])); h[m] = f * .85 + h[m] * .15; mask[m] = 3
        houses.append(dict(p=[[round(a, 2), round(b, 2)] for a, b in p], z=round(f - 2000, 2), n=t.get('name', ''), k=t['building']))
q16 = lambda a, s: base64.b64encode(np.round((a - 2000) * s).astype('<i2').tobytes()).decode()
def reg(half, step):
    g = np.arange(-half, half + 1, step, dtype=float); x, y = np.meshgrid(g, g); return dict(half=half, step=step, n=len(g), z=q16(region(x, y), 10))
P = {t: [round((lo - LO) * MX, 1), round((la - LA) * MY, 1)] for t, la, lo in [('sun', -13.1640796, -72.5447486), ('inti', -13.1630749, -72.5456831), ('sacred', -13.1617458, -72.5457986), ('three', -13.1636224, -72.5452574), ('main', -13.1635641, -72.5454073), ('condor', -13.1635769, -72.5445436), ('gate', -13.1647471, -72.545042), ('funeral', -13.1653861, -72.5447148), ('huayna', -13.1566647, -72.5459857)]}
rd = lambda p: [[round(a, 2), round(b, 2)] for a, b in p]
json.dump(dict(credit='Elevation: NASA SRTM via AWS Terrain Tiles. Layout: (c) OpenStreetMap contributors, ODbL 1.0',
    city=dict(x0=X0, y0=Y0, nx=nx, ny=ny, z=q16(h, 50), mask=base64.b64encode(mask.tobytes()).decode()), mid=reg(1500, 20), far=reg(9000, 120),
    walls=[rd(p) for p in walls], steps=[rd(p) for t, p in W if t.get('highway') == 'steps' and any(inside(q) for q in p)], houses=houses, places=P),
    open('data/site.json', 'w'), separators=(',', ':'))
print('houses', len(houses), 'walls', len(walls), 'peak', region(np.array([-87.]), np.array([767.])), os.path.getsize('data/site.json'))
for k, (a, b) in P.items():
    if inside((a, b)): print(k, round(h[round(b - Y0), round(a - X0)], 1))
if len(sys.argv) > 2:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; from matplotlib.colors import LightSource
    f, ax = plt.subplots(1, 2, figsize=(20, 12)); ax[0].imshow(LightSource(60, 35).hillshade(h, vert_exag=1.3), cmap='gray', origin='lower', extent=(X0, X1, Y0, Y1))
    g = np.arange(-1500, 1501, 10.); x, y = np.meshgrid(g, g); ax[1].imshow(LightSource(60, 30).hillshade(region(x, y), dx=10, dy=10), cmap='gray', origin='lower', extent=(-1500, 1500, -1500, 1500)); plt.tight_layout(); plt.savefig(sys.argv[2], dpi=60)
# 聖なる岩から見える、谷の向こうの山（方位 −15〜140度、距離 1.2〜9.5km を、細かい扇形の網で）
az = np.radians(np.arange(-15, 140.01, .3)); rr = 1200 * (9500 / 1200) ** (np.arange(80) / 79); A, R = np.meshgrid(az, rr); sx, sy = P['sacred']
q = np.round((far(sx + np.sin(A) * R, sy + np.cos(A) * R) - 2000) * 10).clip(-32768, 32767).astype('<i2')
json.dump({'az0': -15, 'daz': .3, 'na': len(az), 'r0': 1200, 'r1': 9500, 'nr': 80, 'z': base64.b64encode(q.tobytes()).decode()}, open('data/ridge.json', 'w'))
