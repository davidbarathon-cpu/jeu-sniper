"""Prepare les matieres photo CC0 (Poly Haven, ambientCG) : couleur + relief, raccordables.
usage : python3 surfaces.py <dossier fitout extrait (*_c.png)> <aframe-enviropacks/asset> <sortie>"""
import sys, numpy as np, os
from PIL import Image, ImageFilter
FI, EN, OUT = [a + '/' for a in sys.argv[1:4]]; S = 1024; rs = np.random.RandomState(5)
def load(c, n, s=S, rep=1, rot=False):
    r = []
    for f in (c, n):
        im = Image.open(f).convert('RGB').resize((s // rep, s // rep), Image.LANCZOS); a = np.asarray(im).astype(np.float32) / 255; a = np.tile(a, (rep, rep, 1))[:s, :s]; a = np.pad(a, ((0, s - a.shape[0]), (0, s - a.shape[1]), (0, 0)), 'wrap')
        if rot:
            a = np.rot90(a).copy()
            if f == n: a = np.stack([1 - a[..., 1], a[..., 0], a[..., 2]], -1)
        r.append(a)
    return r
F = lambda n, **k: load(FI + n + '_c.png', FI + n + '_n.png', **k)
def E(d, c, n, **k): return load(EN + d + '/' + c, EN + d + '/' + n, **k)
lum = lambda a: a @ np.array([.3, .59, .11], np.float32)
def neutral(c, keep=.45, mean=.76, contrast=1.0):  # clarte normalisee, teinte attenuee : le niveau choisit la couleur
    m = c.reshape(-1, 3).mean(0); g = lum(c) / lum(m[None])[0]; q = c / m; o = q * keep + g[..., None] * (1 - keep); return np.clip((1 + (o - 1) * contrast) * mean, 0, 1)
y, x = np.mgrid[0:S, 0:S] / S; fr = lambda a: a - np.floor(a); st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def nrm(h, k):  # relief a partir d'une hauteur
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = 1 / np.sqrt(dx * dx + dy * dy + 1); return np.stack([-dx * l * .5 + .5, dy * l * .5 + .5, l * .5 + .5], -1)
def add(a, b, k=1): v = (a - .5) * 2; w = (b - .5) * 2; r = np.stack([v[..., 0] + w[..., 0] * k, v[..., 1] + w[..., 1] * k, v[..., 2] * w[..., 2]], -1); return r / np.linalg.norm(r, axis=-1, keepdims=True) * .5 + .5
def blur(h, r): a = np.asarray(Image.fromarray((np.pad(h, 64, 'wrap') * 255).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255; return a[64:-64, 64:-64]
G = rs.rand(S, S).astype(np.float32)
def save(name, c, n, ns=512, q=82):
    Image.fromarray((c.clip(0, 1) * 255).astype('u1')).save(OUT + name + '.webp', quality=q, method=6); Image.fromarray((n.clip(0, 1) * 255).astype('u1')).resize((ns, ns), Image.LANCZOS).save(OUT + name + '-n.webp', quality=80, method=6)
pw = F('wall.plaster-white'); save('plaster', neutral(pw[0], .3, .82, .8), pw[1])
b = F('wall.brick-red'); save('brick', neutral(b[0], .3, .72), b[1], 768)
sl = np.minimum.reduce([st(0, .004, fr(x * 2)), st(1, .996, fr(x * 2)), st(0, .004, y), st(1, .996, y)]); hol = 1 - sum(np.exp(-(((x - a) ** 2 + (y - b) ** 2) / 1.6e-5)) for a in (.1, .4, .6, .9) for b in (.2, .8)); con = F('wall.plaster-white', rep=2); save('concrete', neutral(con[0], .25, .74, 1.15) * (.72 + .28 * sl[..., None]) * (.55 + .45 * hol[..., None]), add(con[1], nrm(sl + hol, 3)))
me = E('Metal009_2K-JPG', 'Metal009_2K_Color.jpg', 'Metal009_2K_Normal.jpg'); du = F('floor.concrete', rep=2); dirt = neutral(du[0], .15, .8, .7)
xx = fr(x * 4); seam = st(.455, .49, xx) * st(.545, .51, xx); save('zinc', neutral(me[0], 0, .85, .8) * dirt / .8 * (1 - .15 * seam[..., None]), nrm(seam, 9))
save('metal', neutral(me[0], 0, .84, 1) * (dirt / .8) ** .6, add(me[1], du[1], .35))
xx = fr(x * 8); h = st(.08, .32, xx) * st(.92, .68, xx); ru = F('floor.concrete'); rl = lum(ru[0]); rust = st(.24, .13, blur(rl, 3)); c = neutral(ru[0], .1, .78, .55) * (.78 + .22 * h[..., None]); rc = ru[0] / ru[0].mean((0, 1)) * np.array([.42, .22, .11]); save('corrug', c * (1 - rust[..., None] * .8) + rc * rust[..., None] * .8, add(nrm(h, 14), ru[1], .6))
def cells(n, m, off, g):  # appareil : bord, identifiant
    r = y * n; row = np.floor(r); xs = x * m + (row % 2) * off; bx, by = fr(xs), fr(r); w = .12 * (blur(G, 6) - .5) * 4; e = np.minimum.reduce([st(0, g, bx + w), st(1, 1 - g, bx + w), st(0, g, by + w), st(1, 1 - g, by + w)]); return e, (np.floor(xs) % m).astype(int), row.astype(int), by
rk = E('rock_05_2k_jpg', 'rock_05_diff_2k.jpg', 'rock_05_nor_2k.jpg'); rn = neutral(rk[0], .35, .72, 1.0)
e, i, j, by = cells(14, 14, .5, .14); T = rs.rand(14, 14, 3); oi = (T[j, i, 0] * S).astype(int); oj = (T[j, i, 1] * S).astype(int); Y, X = np.mgrid[0:S, 0:S]; sr = rn[(Y + oj) % S, (X + oi) % S]; tint = .75 + .45 * T[j, i, 2]; save('pave', (sr * tint[..., None] * e[..., None] + neutral(du[0], .5, .34) * (1 - e[..., None])), add(nrm(blur(e, 2.5), 16), rk[1][(Y + oj) % S, (X + oi) % S], .6), 768)
n = 10; r = y * 8; row = np.floor(r).astype(int); by = fr(r); xs = x * n; bx = fr(xs); T = rs.rand(8, n); hh = np.sin(bx * np.pi) * .7 + by * .5; cl = F('wall.plaster-clay'); save('tile', neutral(cl[0], .3, .78, 1.3) * (.62 + .45 * T[row, xs.astype(int) % n])[..., None] * (.45 + .55 * st(0, .25, 1 - by) * st(0, .2, np.sin(bx * np.pi)))[..., None], nrm(blur(hh, 1.5), 14))
w = F('floor.walnut', rot=True); save('wood', neutral(w[0], .4, .74, 1.0), w[1], 768)
te = F('floor.terrazzo', rep=2); g = lum(te[0]); g = (g - blur(g, 12)); sp = blur(G, 1.1); sp = (sp - .5) * 2.6; stn = neutral(pw[0], .1, 1, 1.5); save('asphalt', (np.clip(.66 + g[..., None] * 1.6 + sp[..., None] * .5, 0, 1) * stn), add(nrm(blur(G, 1.2), 5), pw[1], .5))
s = F('wall.stone'); save('slab', neutral(s[0], .35, .8, 1.1), s[1])
sn = E('Snow004_2K-JPG', 'Snow004_2K_Color.jpg', 'Snow004_2K_Normal.jpg'); save('snow', np.clip(neutral(sn[0], .3, .93, .5) + (blur(G, 1)[..., None] - .5) * .12, 0, 1), add(sn[1], nrm(blur(G, 1.5), 4)))
save('rock', neutral(rk[0], .55, .72, 1.25), rk[1], 768)
sc = E('sandstone_cracks_2k_jpg', 'sandstone_cracks_diff_2k.jpg', 'sandstone_cracks_nor_2k.jpg'); save('adobe', neutral(sc[0], .4, .8, 1.15), sc[1])
gr = E('forrest_ground_03_2k_jpg', 'forrest_ground_03_diff_2k.jpg', 'forrest_ground_03_nor_2k.jpg'); q = blur(lum(neutral(sc[0], 0, .5, 1)), 24); rip = np.sin((y * 26 + (q - .5) * 5) * 2 * np.pi) * .5 + .5; save('sand', np.clip(neutral(gr[0], .3, .86, .75) * (.98 + .02 * rip[..., None]), 0, 1), add(nrm(rip, .8), gr[1], .8))
gg = E('aerial_grass_rock_2k_jpg', 'aerial_grass_rock_diff_2k.jpg', 'aerial_grass_rock_nor_2k.jpg'); save('grass', neutral(gg[0], .08, .72, 1.1), gg[1], 768)
ln = F('fabric.linen', rep=2); save('cloth', neutral(ln[0], 0, .88, 1.4), ln[1])
bk = E('bark_brown_02_2k_jpg', 'bark_brown_02_diff_2k.jpg', 'bark_brown_02_nor_2k.jpg'); save('bark', neutral(bk[0], .5, .7), bk[1])
print(sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) / 1e6, 'Mo')
