"""Assemble les personnages a partir des donnees CC0 de MakeHuman (paquet npm ara3d-data).
usage : python3 people.py <ara3d-data/assets> <dossier de sortie>  puis  node pack.mjs"""
import gzip, json, sys, numpy as np
from PIL import Image, ImageFilter
A, OUT = sys.argv[1] + '/', sys.argv[2] + '/'
TY = {'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Float32Array': '<f4'}
def pack(f):
    d = gzip.open(A + f).read(); n = int.from_bytes(d[4:8], 'little'); h = json.loads(d[8:8 + n]); o = (8 + n + 3) // 4 * 4
    return h['meta'], {a['name']: np.frombuffer(d, TY[a['type']], a['length'], o + a['offset']) for a in h['arrays']}
BM, B = pack('base.pack'); P0 = B['positions'].reshape(-1, 3).astype(float); F0 = B['faceVerts'].reshape(-1, 4).astype(int); U0 = B['faceUVs'].reshape(-1, 4).astype(int); UV0 = B['uvs'].reshape(-1, 2).astype(float)
def target(n):
    m, a = pack('web/targets/' + n + '.pack'); i = np.cumsum(a['idx'].astype(int)) & 65535; r = np.zeros_like(P0); s, k, sc = list(m['targets'].values())[0]
    for q, c in enumerate('xyz'): r[i[s:s + k], q] = (np.cumsum(a[c + 'lo'].astype(int) | a[c + 'hi'].astype(int) << 8) & 65535).astype(np.uint16).astype(np.int16) * sc if k else 0
    return r
# ---- 17 os du jeu ----
BN = ['hips', 'spine', 'chest', 'neck', 'head', 'lUp', 'lFo', 'lHa', 'rUp', 'rFo', 'rHa', 'lTh', 'lSh', 'lFt', 'rTh', 'rSh', 'rFt']; I = {n: i for i, n in enumerate(BN)}
def bmap(n):
    s = 'l' if n.endswith('.L') else 'r'; b = n.split('.')[0]
    if b in ('root', 'pelvis', 'spine05'): return {'hips': 1}
    if b in ('spine04', 'spine03'): return {'spine': 1}
    if b in ('spine02', 'spine01', 'breast', 'clavicle'): return {'chest': 1}
    if b == 'shoulder01': return {'chest': .55, s + 'Up': .45}
    if b.startswith('upperarm'): return {s + 'Up': 1}
    if b.startswith('lowerarm'): return {s + 'Fo': 1}
    if b == 'wrist' or b.startswith('finger') or b.startswith('metacarpal'): return {s + 'Ha': 1}
    if b == 'upperleg01': return {s + 'Th': .8, 'hips': .2}
    if b.startswith('upperleg'): return {s + 'Th': 1}
    if b.startswith('lowerleg'): return {s + 'Sh': 1}
    if b == 'foot' or b.startswith('toe'): return {s + 'Ft': 1}
    if b.startswith('neck'): return {'neck': 1}
    return {'head': 1}
nv = len(P0); W0 = np.zeros((nv, 17)); own = np.repeat(np.arange(nv), np.diff(B['wOff'].astype(int))); bones = [b['name'] for b in BM['bones']]; RAW = np.zeros((nv, len(bones))); np.add.at(RAW, (own, B['wBone'].astype(int)), B['wVal'])
for i, n in enumerate(bones):
    for k, w in bmap(n).items(): W0[:, I[k]] += RAW[:, i] * w
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)
J = lambda P, n: P[BM['joints'][n]].mean(0)
ORIS = RAW[:, [i for i, n in enumerate(bones) if n.startswith('oris')]].sum(1); JAW = RAW[:, bones.index('jaw')]
# ---- corps ----
uvc = UV0[U0].mean(1); FACE = (uvc[:, 0] > .632) & (1 - uvc[:, 1] > .175) & (1 - uvc[:, 1] < .858) & (P0[F0].mean(1)[:, 1] > 5.6)
hv = np.unique(F0[FACE]); yb = np.sort(P0[hv][:, 1]); y0 = yb[0]; print('cou', y0, 'visage', FACE.sum())
AV = {'M': target('macrodetails_caucasian-male-young') + target('macrodetails_universal-male-young-averagemuscle-averageweight') * .5 + target('macrodetails_universal-male-young-maxmuscle-averageweight') * .5,
      'F': target('macrodetails_caucasian-female-young') + target('macrodetails_universal-female-young-averagemuscle-averageweight')}
def curl(P):
    P = P.copy()
    for S in 'LR':
        w = J(P, 'wrist.' + S + '____head'); k2, k5 = J(P, 'finger2-1.' + S + '____head'), J(P, 'finger5-1.' + S + '____head'); q = 1 if S == 'L' else -1
        for f in range(2, 6):
            M = [(np.eye(3), np.zeros(3))]; pal = np.cross(k2 - w, k5 - w) * q; ax = np.cross(J(P, f'finger{f}-1.{S}____tail') - J(P, f'finger{f}-1.{S}____head'), pal); ax /= np.linalg.norm(ax); jo = [J(P, f'finger{f}-{i}.{S}____head') for i in (1, 2, 3)]; new = np.zeros_like(P); tot = np.zeros(len(P)); R, t = np.eye(3), np.zeros(3)
            for i in (1, 2, 3):
                an = CURL[i - 1] * SGN; K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); r = np.eye(3) + np.sin(an) * K + (1 - np.cos(an)) * K @ K; t = R @ (jo[i - 1] - r @ jo[i - 1]) + t; R = R @ r; wi = RAW[:, bones.index(f'finger{f}-{i}.{S}')]; new += wi[:, None] * (P @ R.T + t); tot += wi
            P = P * (1 - tot[:, None]) + new
    return P
CURL, SGN = (.5, .7, .4), -1
BODY = {g: curl(P0 + d) for g, d in AV.items()}
def fit(P, a, m):
    r = a['refs'].reshape(-1, 3).astype(int); w = a['weights'].reshape(-1, 3); s = np.array([abs(P[int(q[0])][k] - P[int(q[1])][k]) / q[2] for k, q in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    X = (P[r] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * s; W = (W0[r] * w[..., None]).sum(1).clip(0); return X, W / W.sum(1, keepdims=True)
def polys(a):
    n = a['faceSizes'].astype(int); o = np.concatenate([[0], np.cumsum(n)]); fv, fu = a['faceVerts'].astype(int), a['faceUVs'].astype(int); return [(fv[o[i]:o[i + 1]], fu[o[i]:o[i + 1]]) for i in range(len(n))]
# ---- atlas ----
AW, AH = 4096, 2048; ATL = Image.new('RGBA', (AW, AH), (255, 255, 255, 255)); NOR = Image.new('RGB', (AW, AH), (128, 128, 255)); T = A + 'textures/'
def bleed(im, it=6):  # propage la couleur dans les zones transparentes
    im = im.convert('RGBA'); base = im
    for r in (2, 6, 16, 40): b = im.filter(ImageFilter.GaussianBlur(r)); base = Image.alpha_composite(b, base) if r == 2 else Image.alpha_composite(Image.merge('RGBA', (*b.split()[:3], b.split()[3].point(lambda v: min(255, v * 8)))), base)
    a = np.array(base); a[..., 3] = np.array(im)[..., 3]; return Image.fromarray(a)
def place(im, x, y, w, h, crop=None):
    if crop: im = im.crop([int(round(c * im.size[k % 2])) for k, c in enumerate(crop)])
    ATL.paste(im.convert('RGBA').resize((w, h), Image.LANCZOS), (x, y)); c = crop or (0, 0, 1, 1); return lambda uv: np.stack([(x + (uv[:, 0] - c[0]) / (c[2] - c[0]) * w) / AW, (y + ((1 - uv[:, 1]) - c[1]) / (c[3] - c[1]) * h) / AH], 1)
WHITE = np.array([[(4096 - 32) / AW, (2048 - 32) / AH]])
# ---- modules ----
MODS = {}
def tri(polylist, X, uv, W, part, g, extra=None):
    """Triangule, normales lisses par position, sommets uniques (position, uv, piece)."""
    N = np.zeros_like(X); T3 = []
    for k, (v, u) in enumerate(polylist):
        for j in range(1, len(v) - 1): T3.append((v[0], v[j], v[j + 1], u[0], u[j], u[j + 1], part[k]))
    T3 = np.array(T3).reshape(-1, 7).astype(int); a, b, c = X[T3[:, 0]], X[T3[:, 1]], X[T3[:, 2]]; fn = np.cross(b - a, c - a)
    for j in range(3): np.add.at(N, T3[:, j], fn)
    return T3, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
def module(name, parts):
    vs, ix = [], []; base = 0
    for T3, N, X, uv, W in parts:
        key = np.concatenate([T3[:, [0, 3, 6]], T3[:, [1, 4, 6]], T3[:, [2, 5, 6]]]); uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); n = len(T3)
        vs.append((X[uq[:, 0]], N[uq[:, 0]], uv[uq[:, 1]], W[uq[:, 0]], uq[:, 2])); ix.append(np.stack([inv[:n], inv[n:2 * n], inv[2 * n:]], 1) + base); base += len(uq)
    X, N, U, W, C = [np.concatenate([v[k] for v in vs]) for k in range(5)]; ix = np.concatenate(ix)
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); MODS[name] = dict(p=X.astype('<f4'), n=N.astype('<f4'), u=U.astype('<f4'), b=o.astype('u1'), w=w.astype('<f4'), c=C.astype('u1'), i=ix.astype('<u4')); print(name, len(X), 'sommets', len(ix), 'tri')
def base_faces(mask): return [(F0[i], U0[i]) for i in np.where(mask)[0]]
# pieces : 0 blanc, 1 peau tete, 2 peau corps, 3 cheveux, 4 haut, 5 bas, 6 chemise, 7 cravate, 8 chaussures, 9 barbe, 10 gilet
rgb = lambda n: np.array(Image.open(T + n).convert('RGB').resize((256, 256))).astype(float)
def torso(n): im = rgb(n); return im[18:60, 75:120].reshape(-1, 3).mean(0)
GEN = 'skin_young_caucasian_male.jpg'; g0 = torso(GEN); buv = place(Image.open(T + GEN), 3072, 1024, 512, 512)
PEOPLE = [('m0', 'M', 'caucasian', 'young', 'skin_young_caucasian_male.jpg', dict()), ('m1', 'M', 'caucasian', 'old', 'skin_middleage_caucasian_male.jpg', dict(o=.45, j=.8)), ('m2', 'M', 'caucasian', 'old', 'skin_old_caucasian_male.jpg', dict(o=1)), ('m3', 'M', 'african', 'young', 'skin_middleage_african_male.jpg', dict(o=.2)), ('m4', 'M', 'asian', 'young', 'skin_middleage_asian_male.jpg', dict(o=.3)),
          ('f0', 'F', 'caucasian', 'young', 'skin_young_caucasian_female.jpg', dict()), ('f1', 'F', 'african', 'young', 'skin_young_african_female.jpg', dict()), ('f2', 'F', 'asian', 'young', 'skin_middleage_asian_female.jpg', dict(o=.25))]
SHAPE = {'m0': [('head_head-square', .5), ('chin_chin-prominent-incr', .4)], 'm1': [('head_head-rectangular', .7), ('nose_nose-width1-incr', .5), ('chin_chin-width-incr', .6)], 'm2': [('head_head-oval', .5)], 'm3': [('head_head-square', .4)], 'm4': [('head_head-round', .4)]}
em, ea = pack('proxies/eyes_low-poly.pack'); eyes = Image.open(T + 'eyes_brown.png').convert('RGBA'); wh = Image.new('RGBA', eyes.size, (235, 230, 225, 255)); eyes = np.array(Image.alpha_composite(wh, eyes).convert('RGB')).astype(float); ir = np.clip((eyes.max(2) - eyes.min(2) - 30) / 40, 0, 1)[..., None]; eyes = eyes * (1 - ir) + (eyes.mean(2, keepdims=True) * [1.45, 1.1, .8] + 14) * ir; wh = Image.fromarray(np.clip(eyes * [1.04, 1.06, 1.08], 0, 255).astype('u1')).convert('RGBA'); eyes = wh; euv = place(Image.alpha_composite(wh, eyes), 3840, 1536, 128, 128)
META = {'people': {}, 'outfits': {}, 'skel': {}, 'atlas': [AW, AH], 'white': WHITE[0].tolist()}
mask = lambda P: np.clip((P0[:, 1] - (y0 + .1)) / .9, 0, 1)[:, None] ** 1.0
FP = {}
import os
for k, (n, g, eth, age, skin, o) in enumerate(PEOPLE):
    G = 'male' if g == 'M' else 'female'; d = target(f'macrodetails_{eth}-{G}-young'); q = o.get('o', 0)
    if q: d = d * (1 - q) + target(f'macrodetails_{eth}-{G}-old') * q; d += (target(f'macrodetails_universal-{G}-old-averagemuscle-averageweight') - target(f'macrodetails_universal-{G}-young-averagemuscle-averageweight')) * q
    d = d + target(f'macrodetails_universal-{G}-young-averagemuscle-averageweight')
    for s, w in SHAPE.get(n, []):
        if os.path.exists(A + 'web/targets/' + s + '.pack'): d = d + target(s) * w
        else: print('absent', s)
    P = P0 + d; hj = np.array(P[hv]); br = np.unique(F0[FACE][np.isin(F0[FACE], np.unique(F0[~FACE])).any(1)]); br = np.intersect1d(br, F0[~FACE]); P = P + (BODY[g][br] - P[br]).mean(0) # aligne sur le cou
    m = mask(P); P = BODY[g] * (1 - m) + P * m; FP[n] = P
    fuv = place(Image.open(T + skin), k * 512, 0, 512, 1024, (.632, .17, 1, .87)); T3, N = tri(base_faces(FACE), P, UV0, W0, [1] * FACE.sum(), g)
    X, W = fit(P, ea, em); pl = polys(ea); E3, EN = tri(pl, X, ea['uvs'].reshape(-1, 2), W, [0] * len(pl), g)
    module('head_' + n, [(T3, N, P, fuv(UV0), W0), (E3, EN, X, euv(ea['uvs'].reshape(-1, 2)), W)]); META['people'][n] = {'g': g, 'skin': (torso(skin) / g0).round(3).tolist()}
    if g == 'M':  # barbe : densite par sommet, teintee a l'assemblage
        z = P[:, 2]; mouth = P[ORIS > .5].mean(0); r = (P - mouth); inb = ((JAW > .25) & (P[:, 1] < mouth[1] + .22)) | ((np.abs(r[:, 0]) < .5) & (r[:, 1] > 0) & (r[:, 1] < .25) & (z > mouth[2] - .5)) | ((P[:, 1] < mouth[1] + .9) & (z > J(P, 'head____head')[2] + .1) & (np.abs(P[:, 0]) > .72) & (P[:, 1] < mouth[1] + .75)); lips = (np.abs(r[:, 0]) < .5) & (np.abs(r[:, 1]) < .14); den = np.clip((P[:, 1] - (mouth[1] - 1.35)) / .5, 0, 1); den = np.minimum(den, np.clip(((mouth[1] + .95) - P[:, 1]) / .5, 0, 1)); den[lips] = 0; den[~inb] = 0
        den[lips] = 0
        for _ in range(2): a = den[F0].mean(1); q = np.zeros(len(P)); m_ = np.zeros(len(P)); np.add.at(q, F0, a[:, None]); np.add.at(m_, F0, 1); den = np.where(m_ > 0, q / np.maximum(m_, 1), den)
        den[lips] *= .35; M_ = MODS['head_' + n]; fv = np.unique(F0[FACE]); near = np.concatenate([fv[((q[:, None] - P[fv][None]) ** 2).sum(2).argmin(1)] for q in np.array_split(M_['p'], 20)]); M_['c'] = np.where(M_['c'] == 1, 32 + np.round(np.clip(den[near] * 1.15, 0, 1) * 200), M_['c']).astype('u1')
# cheveux
HAIR = [('short01', 'M'), ('short02', 'M'), ('short03', 'M'), ('short04', 'M'), ('long01', 'F'), ('ponytail01', 'F'), ('toigo_blunt_bob', 'F'), ('rehmanpolanski_hair_bun_brown', 'F')]
for k, (h, g) in enumerate(HAIR):
    m, a = pack(f'proxies/hair_{h}.pack'); cx, cy = (3584 + (k % 2) * 256, 1024 + k // 2 * 256) if k < 4 else (3072 + ((k - 4) % 2) * 256, 1536 + (k - 4) // 2 * 256); huv = place(bleed(Image.open(T + f'hair_{h}_dye.png')), cx, cy, 256, 256); uv = a['uvs'].reshape(-1, 2)
    for n in [p[0] for p in PEOPLE if p[1] == g]: X, W = fit(FP[n], a, m); pl = polys(a); t, N = tri(pl, X, uv, W, [3] * len(pl), g); module(f'hair_{h}_{n}', [(t, N, X, huv(uv), W)])
# tenues
OUTF = [('suit', 'M', 'toigo_male_double-breasted_suit', 'shoes03'), ('tac', 'M', 'male_casualsuit05', 'shoes02'), ('shirt', 'M', 'male_casualsuit03', 'shoes01'), ('tee', 'M', 'male_casualsuit06', 'shoes02'), ('work', 'M', 'male_worksuit01', 'shoes02'), ('robe', 'M', 'mindfront_kimono', 'shoes01'), ('tux', 'M', 'toigo_suit_with_dinner_jacket', 'shoes03'),
        ('fsuit', 'F', 'toigo_female_double-breasted_suit', 'shoes03'), ('fcas', 'F', 'female_casualsuit01', 'shoes02'), ('fele', 'F', 'female_elegantsuit01', 'shoes03'), ('fdress', 'F', 'toigo_halter_dress_midi', 'shoes03'), ('fgala', 'F', 'aethelraed_flapper_dress', 'shoes03')]
SH = {}
for k, (s, tone) in enumerate([('shoes01', 1.6), ('shoes02', 1.5), ('shoes03', 3)]):
    im = Image.open(T + f'outfit_{s}.jpg').convert('L').point(lambda v: min(255, int(v * tone + 20))); SH[s] = place(im, *[(3840, 1664 + 0), (3968, 1536), (3968, 1664)][k], 128, 128)
def comps(pl):
    par = {}
    def f(x):
        while par.setdefault(x, x) != x: par[x] = par[par[x]]; x = par[x]
        return x
    for v, u in pl:
        for q in u[1:]: par[f(int(q))] = f(int(u[0]))
    return [f(int(u[0])) for v, u in pl]
RULE = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/parts.json')) if os.path.exists(os.path.dirname(os.path.abspath(__file__)) + '/parts.json') else {}
INFO = {}
for k, (n, g, src, shoe) in enumerate(OUTF):
    P = BODY[g]; m, a = pack(f'proxies/outfit_{src}.pack'); cx, cy = (k % 6) * 512, 1024 + k // 6 * 512; f = T + 'outfit_' + src; ouv = place(Image.open(f + '_dye.jpg'), cx, cy, 512, 512)
    if os.path.exists(f + '_normal.jpg'): NOR.paste(Image.open(f + '_normal.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), (cx, cy))
    X, W = fit(P, a, m); pl = polys(a); uv = a['uvs'].reshape(-1, 2); cs = comps(pl); part = np.zeros(len(pl), int); info = []
    for i, c in enumerate(sorted(set(cs))):
        s = [j for j, q in enumerate(cs) if q == c]; vv = np.unique(np.concatenate([pl[j][0] for j in s])); uu = uv[np.unique(np.concatenate([pl[j][1] for j in s]))]; u, y = uu[:, 0].mean(), 1 - uu[:, 1].mean(); yy = X[vv][:, 1].mean(); p = 5 if yy < .3 else 4
        for b in RULE.get(n, []):
            if b[0] <= u <= b[2] and b[1] <= y <= b[3]: p = b[4]
        part[s] = p; info.append((round(float(u), 2), round(float(y), 2), round(float(yy), 1), len(s), int(p)))
    INFO[n] = info; t, N = tri(pl, X, uv, W, part, g); parts = [(t, N, X, ouv(uv), W)]
    dele = np.zeros(nv, bool); dele[a['deleteVerts']] = True; sm, sa = pack(f'proxies/shoes_{shoe}.pack'); dele[sa['deleteVerts']] = True; sx, sw = fit(P, sa, sm); spl = polys(sa); suv = sa['uvs'].reshape(-1, 2); t, N = tri(spl, sx, suv, sw, [8] * len(spl), g); parts.append((t, N, sx, SH[shoe](suv), sw))
    vis = ~FACE & (F0 < 13380).all(1) & ~dele[F0].all(1) & ~((uvc[:, 0] > .74) & (1 - uvc[:, 1] > .84)) & ~((uvc[:, 0] > .64) & (P0[F0].mean(1)[:, 1] > 5.6)) & ~((uvc[:, 0] < .16) & (1 - uvc[:, 1] > .36) & (1 - uvc[:, 1] < .46)) & ~((uvc[:, 0] > .25) & (uvc[:, 0] < .44) & (1 - uvc[:, 1] > .64) & (1 - uvc[:, 1] < .84) & (P0[F0].mean(1)[:, 1] > 5)); t, N = tri(base_faces(vis), P, UV0, W0, [2] * vis.sum(), g); parts.append((t, N, P, buv(UV0), W0)); module('out_' + n, parts); META['outfits'][n] = {'g': g}
# chapeau
m, a = pack('proxies/hat_fedora01.pack'); X, W = fit(BODY['M'], a, m); print('fedora', X.min(0), X.max(0))
# squelettes : bras ramenes le long du corps
def minrot(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
for g, P in BODY.items():
    H = lambda n: J(P, n + '____head'); jt = {'hips': (H('upperleg01.L') + H('upperleg01.R')) / 2 * [0, 1, 1] + [0, .25, 0], 'spine': H('spine04'), 'chest': H('spine02'), 'neck': H('neck01'), 'head': H('head')}; R = {n: np.eye(3) for n in BN}
    for s, S in (('l', 'L'), ('r', 'R')):
        q = 1 if s == 'l' else -1; jt[s + 'Up'], jt[s + 'Fo'], jt[s + 'Ha'] = H('upperarm01.' + S), H('lowerarm01.' + S), H('wrist.' + S); jt[s + 'Th'], jt[s + 'Sh'], jt[s + 'Ft'] = H('upperleg01.' + S), H('lowerleg01.' + S), H('foot.' + S)
        R[s + 'Up'] = minrot(jt[s + 'Fo'] - jt[s + 'Up'], np.array([q * .06, -1, 0])); R[s + 'Fo'] = minrot(R[s + 'Up'] @ (jt[s + 'Ha'] - jt[s + 'Fo']), np.array([q * .02, -1, 0])) @ R[s + 'Up']; R[s + 'Ha'] = R[s + 'Fo']
    for s, S in (('l', 'L'), ('r', 'R')):
        q = 1 if s == 'l' else -1; R[s + 'Th'] = minrot(jt[s + 'Sh'] - jt[s + 'Th'], np.array([q * .035, -1, .03])); R[s + 'Sh'] = minrot(R[s + 'Th'] @ (jt[s + 'Ft'] - jt[s + 'Sh']), np.array([q * .02, -1, -.05])) @ R[s + 'Th']
    feet = P[F0[P0[F0].mean(1)[:, 1] < -7.5]].reshape(-1, 3)[:, 1].min(); META['skel'][g] = {'j': [jt[n].round(4).tolist() for n in BN], 'r': [R[n].round(5).tolist() for n in BN], 'floor': round(float(feet) - .15, 3), 'top': round(float(P[hv][:, 1].max()), 3)}
json.dump(INFO, open(OUT + 'parts-info.json', 'w'), indent=0); print({k: v for k, v in INFO.items()}); print(META['skel']['M']['floor'], META['skel']['M']['top'], META['people'])
ATL.save(OUT + 'people.webp', quality=84, method=6); NOR.resize((2048, 1024), Image.LANCZOS).save(OUT + 'people-n.webp', quality=80, method=6); ATL.convert('RGB').resize((2048, 1024)).save(OUT + 'atlas-preview.jpg')
o = 0; idx = {}
with open(OUT + 'people.raw', 'wb') as f:
    for n, md in MODS.items():
        idx[n] = {}
        for k, v in md.items(): b = v.tobytes(); idx[n][k] = [o, v.size]; f.write(b); pad = -len(b) % 4; f.write(b'\0' * pad); o += len(b) + pad
META['mods'] = idx; json.dump(META, open(OUT + 'people.json', 'w'))
