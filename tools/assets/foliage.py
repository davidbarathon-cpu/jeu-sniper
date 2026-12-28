"""Peint le feuillage decoupe et les interieurs vus par les fenetres. usage : python3 foliage.py <sortie>"""
import sys, numpy as np, math
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1] + '/'; R = np.random.RandomState(11); K = 1536  # cellule sur-echantillonnee (x3)
def leaf(d, x, y, a, L, w, c, vein=True):
    ca, sa = math.cos(a), math.sin(a); P = lambda t, s: (x + ca * t * L - sa * s * w, y + sa * t * L + ca * s * w); up = [P(t, math.sin(math.pi * t ** .8) * (1 if t < 1 else 0)) for t in np.linspace(0, 1, 9)]; dn = [P(t, -math.sin(math.pi * t ** .8)) for t in np.linspace(1, 0, 9)]
    d.polygon(up + dn, fill=(*c, 255)); d.polygon(up + [P(1, 0), P(0, 0)], fill=(*[min(255, int(v * 1.16)) for v in c], 255))
    if vein: d.line([P(0, 0), P(1, 0)], fill=(*[int(v * .72) for v in c], 255), width=3)
def cell(): im = Image.new('RGBA', (K, K), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
g = lambda v, t=0: (int(v * (1 + t)), int(v), int(v * (1 - abs(t) * 1.2)))
A, d = cell()  # rameau feuillu
for layer in range(3):
    for i in range(150):
        r = (R.rand() ** .6) * K * .4 * (1.06 - layer * .16); a = R.rand() * 6.28; x, y = K / 2 + math.cos(a) * r, K / 2 + math.sin(a) * r; v = 95 + layer * 48 + R.randn() * 16; leaf(d, x, y, a + R.randn() * .7, 95 + R.rand() * 60, 24 + R.rand() * 12, g(max(50, min(235, v)), R.randn() * .07))
def bough(snow):
    im, d = cell(); base = [(K / 2, K)]
    def twig(x, y, a, L, dep):
        n = int(L / 9); 
        for i in range(n):
            t = i / n; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t
            for s in (-1, 1):
                q = a + s * (.55 + R.rand() * .35); l = (46 + R.rand() * 26) * (1 - t * .45); v = 120 + R.randn() * 28; c = g(v, R.randn() * .05) if not snow else (int(44 + R.rand() * 24), int(66 + R.rand() * 30), int(52 + R.rand() * 20)); d.line([px, py, px + math.cos(q) * l, py + math.sin(q) * l], fill=(*c, 255), width=6)
        d.line([x, y, x + math.cos(a) * L, y + math.sin(a) * L], fill=(70, 52, 40, 255), width=9)
        if snow:
            for i in range(int(L / 10)):
                t = R.rand(); px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t; r = 5 + R.rand() * 11; py -= 7; v = int(222 + R.rand() * 33); d.ellipse([px - r * 1.5, py - r, px + r * 1.5, py + r * .8], fill=(v - 8, v - 2, 255, 255))
    for i in range(13):
        t = i / 13; y = K * (.98 - t * .86); L = K * .5 * (1 - t) ** .8 + 60
        for s in (-1, 1): twig(K / 2, y, -math.pi / 2 + s * (1.12 - t * .25), L * (.88 + R.rand() * .2), 0)
    twig(K / 2, K, -math.pi / 2, K * .96, 0); return im
F, d = cell()  # palme : nervure verticale, folioles
for i in range(74):
    t = i / 74; y = K * (.99 - t * .95); L = K * .47 * math.sin(math.pi * min(1, t * .85 + .16)) ** .7
    for s in (-1, 1): a = -math.pi / 2 + s * (1.15 - t * .75) + R.randn() * .05; leaf(d, K / 2, y, a, L, 13, g(150 + R.randn() * 26, R.randn() * .05), False)
d.line([K / 2, K, K / 2, K * .05], fill=(205, 200, 150, 255), width=16)
W = Image.new('RGBA', (1024, 1024))
def dil(im):  # couleur etalee sous l'alpha pour eviter les franges
    a = np.asarray(im).astype(np.float32); m = a[..., 3:] / 255; acc = a[..., :3] * m; wt = m.copy(); o = acc.copy(); 
    for r in (3, 9, 27, 80): b = np.asarray(im.filter(ImageFilter.GaussianBlur(r)).convert('RGBA')).astype(np.float32); bm = b[..., 3:] / 255; o = np.where(wt > .02, o, b[..., :3]); wt = np.maximum(wt, bm)
    o = np.where(m > .5, a[..., :3], o); return Image.fromarray(np.concatenate([o, a[..., 3:]], -1).clip(0, 255).astype('u1'))
for i, im in enumerate([A, bough(False), F, bough(True)]): W.paste(dil(im).resize((512, 512), Image.LANCZOS), (i % 2 * 512, i // 2 * 512))
W.save(OUT + 'foliage.webp', quality=86, method=6, exact=True)
# --- interieurs : 8 fenetres 128x256 -> 512x512
I = Image.new('RGB', (1024, 1024))
for i in range(8):
    w, h = 256, 512; wall = [(214, 160, 96), (196, 150, 104), (224, 178, 120), (170, 120, 84), (206, 170, 130), (150, 120, 110), (228, 168, 92), (188, 140, 90)][i]; yy, xx = np.mgrid[0:h, 0:w]; lx, ly = 60 + R.rand() * 136, 60 + R.rand() * 60; gl = np.exp(-(((xx - lx) / 150) ** 2 + ((yy - ly) / 260) ** 2)); im = Image.fromarray((np.array(wall)[None, None] * (.32 + .85 * gl[..., None])).clip(0, 255).astype('u1')); d = ImageDraw.Draw(im)
    for q in range(1 + i % 2): x = 30 + R.rand() * 130; d.rectangle([x, 190, x + 56, 262], fill=(70, 50, 36)); d.rectangle([x + 5, 195, x + 51, 257], fill=tuple(int(v) for v in 70 + R.rand() * 60 + R.rand(3) * 45))
    if i % 3 == 0:  # bibliotheque
        d.rectangle([150, 150, 256, 460], fill=(58, 38, 26))
        for r in range(5):
            x = 156
            while x < 250: b = 6 + R.rand() * 8; d.rectangle([x, 160 + r * 60 + R.rand() * 14, x + b, 205 + r * 60], fill=tuple(int(v) for v in 45 + R.rand() * 60 + R.rand(3) * 55)); x += b + 1
    d.rectangle([0, 430, 256, 512], fill=tuple(int(v * .35) for v in wall)); d.rounded_rectangle([20 + R.rand() * 60, 372, 170, 480], 14, fill=(66, 44, 40)); d.ellipse([lx - 20, ly - 15, lx + 20, ly + 16], fill=(255, 240, 205)); d.line([lx, 0, lx, ly - 14], fill=(40, 30, 24), width=2)
    im = im.filter(ImageFilter.GaussianBlur(1.6)); a = np.asarray(im).astype(np.float32); cw = [58, 40, 90, 30, 70, 110, 48, 64][i]
    for side in (0, 1):  # voilages plisses
        m = xx < cw * (1 - .16 * np.sin(yy / 512 * 3)) if side == 0 else xx > w - cw * (1 - .16 * np.sin(yy / 512 * 3)); f = .74 + .26 * np.sin(xx * .62 + np.sin(yy * .012) * 2); c = np.array([(235, 212, 176), (214, 150, 110), (240, 226, 200), (150, 60, 50), (228, 214, 190), (240, 225, 196), (120, 110, 130), (236, 206, 160)][i]); a = np.where(m[..., None], (c * f[..., None] * (.5 + .62 * gl[..., None])), a)
    I.paste(Image.fromarray(a.clip(0, 255).astype('u1')), (i % 4 * 256, i // 4 * 512))
I.resize((1024, 1024)).save(OUT + 'rooms.webp', quality=80, method=6)
