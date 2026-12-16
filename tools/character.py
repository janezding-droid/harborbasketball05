"""Builds the Harbor League player: continuous skinned body with five-finger hands, jersey, shorts, shoes, hair and gear.
Shapes: 0 athletic  1 Big  2 Lean  3 FaceB  4 FaceC  (later exported as morph targets)."""
import numpy as np, mh
from poly import Mesh, join
import bpy  # provides mathutils
from mathutils.bvhtree import BVHTree
from mathutils import Vector
HGT = 2.0
SHAPES = ['Base', 'Big', 'Lean', 'FaceB', 'FaceC']
PAL = dict(sole=0, mid=1, upper=2, accent=3, lace=4, sock=5, trim=6, band=7, white=8, iris=9, pupil=10, dark=11, sleeve=12, cloth=13, sockline=14, gum=15)
def pal(k): return ((PAL[k] + .5) / 16, .5)
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
I = mh.IDX

def build():
    v0, vt, F, FU, g, G = mh.load_base()
    mixes = [mh.body('african', .76, 0.), mh.body('african', 1., .55), mh.body('african', .5, -.4), mh.body('caucasian', .76, 0.), mh.body('asian', .76, 0.)]
    raw = [mh.apply(v0, m) / 10 for m in mixes]
    bf = [i for i in range(len(F)) if g[i] == G['body']]; used = np.unique(np.concatenate([F[i] for i in bf]))
    y0 = raw[0][used, 1].min(); K = HGT / (raw[0][used, 1].max() - y0)
    S = []
    for r in raw: r = r.copy(); r[:, 1] -= y0; S.append(r * K)
    W = mh.weights(len(v0)); jh, jt = mh.rig(S[0])
    for q in range(1, 5):                       # keep every shape glued to the one skeleton
        h, _ = mh.rig(S[q]); d = h - jh
        # fingers/toes follow their hand so the morph never shears them
        S[q] = S[q] - W @ d
        if q >= 3: S[q] = S[0] + (S[q] - S[0]) * sm(S[0][:, 1], jh[I['Neck'], 1] - .02, jh[I['Head'], 1] + .03)[:, None]
    V = np.stack(S)
    uv = [[tuple(vt[a]) for a in FU[i]] for i in bf]
    body = Mesh(V, W, [F[i] for i in bf], uv).compact()
    eyes = {}
    for s, n in (('L', 'helper-l-eye'), ('R', 'helper-r-eye')):
        ix = np.unique(np.concatenate([F[i] for i in range(len(F)) if g[i] == G[n]])); eyes[s] = (V[:, ix].mean(1), np.ptp(V[0, ix], 0).max() / 2)
    return body, jh, jt, eyes

def tree(body, q): return BVHTree.FromPolygons([tuple(p) for p in body.V[q]], body.F)
def clear(m, trees, margin, sel=None):
    """Push cloth out until it sits at least `margin` above the skin."""
    margin = np.broadcast_to(margin, (m.V.shape[1],))
    for q, t in enumerate(trees):
        for i in range(m.V.shape[1]):
            if sel is not None and not sel[i]: continue
            p = Vector(m.V[q, i]); loc, n, _, dist = t.find_nearest(p)
            if loc is None: continue
            s = (p - loc).dot(n)
            if s < margin[i]: m.V[q, i] = np.array(loc + n * margin[i]) * .8 + np.array(p + n * (margin[i] - s)) * .2
    return m

def edgeonly(m, n):
    L, b = m.nbr()
    for _ in range(n):
        for q in range(len(m.V)): m.V[q] += (L @ m.V[q] - m.V[q]) * (.5 * b)[:, None]
def seam(m, n):
    """Relax the line between trim and cloth along itself."""
    e = {}
    for f, t in zip(m.F, m.tag):
        for a, b in zip(f, f[1:] + f[:1]): e.setdefault((min(a, b), max(a, b)), []).append(t)
    nb = {}
    for (a, b), t in e.items():
        if len(set(t)) > 1: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    k = [i for i in nb if len(nb[i]) == 2]
    for _ in range(n): m.V[:, k] = m.V[:, k] * .5 + .25 * (m.V[:, [nb[i][0] for i in k]] + m.V[:, [nb[i][1] for i in k]])
def garments(body, j):
    T = [tree(body, q) for q in range(5)]; out = {}
    arm = np.array([max(0, 0) for _ in range(1)])
    wt = lambda *n: body.W[:, [I[k] for k in n]].sum(1)
    # ---------------- jersey
    m = body.copy(); a = m.W; P = m.V[0]
    armw = a[:, [i for n, i in I.items() if 'Arm' in n or 'Hand' in n]].sum(1)
    sh = j[I['LeftArm']]; neck = j[I['Neck']]
    y = lambda m: m.V[0, :, 1]; x = lambda m: m.V[0, :, 0]; z = lambda m: m.V[0, :, 2]
    hw = m.W[:, I['Head']]; m.keep([all(armw[i] < .97 and hw[i] < .3 for i in f) for f in m.F]); m.subdivide()
    m.split(y(m) - 1.045, side=1)
    # armhole: a tilted plane from the outer strap edge down to below the armpit
    top, bot = np.array([sh[0] - .062, sh[1] + .07]), np.array([sh[0] - .022, sh[1] - .135])
    t = (top - bot) / np.linalg.norm(top - bot); n = np.array([t[1], -t[0]])
    fld = lambda m: -((np.abs(x(m)) - bot[0]) * n[0] + (y(m) - bot[1]) * n[1]) + .022 * np.exp(-((y(m) - sh[1] + .02) / .07) ** 2) * -1
    m.split(fld(m), side=1)
    fn = lambda m: np.sqrt((x(m) / .095) ** 2 + ((y(m) - (neck[1] + .035)) / np.where(z(m) > neck[2] + .0, .135, .075)) ** 2 + ((z(m) - neck[2] - .01) / .2) ** 2) - 1
    m.split(fn(m), side=1); m.smooth(6, .5, weights=True); edgeonly(m, 40)
    trimA = np.minimum(np.minimum(fld(m) / .016, fn(m) / .16), (y(m) - 1.045) / .012) - 1
    s = m.split(trimA); m.tag = [1 if k < 0 else 0 for k in s]; seam(m, 12)
    m.smooth(26, .5, mask=sm(sh[1] - m.V[0, :, 1], -.06, .06), weights=False)
    N = m.normals(); yy = m.V[0, :, 1]
    loose = .006 + .016 * sm(sh[1] + .03 - yy, 0, .3) + .020 * sm(1.24 - yy, 0, .12)
    ang = np.arctan2(m.V[0, :, 2], m.V[0, :, 0])
    fold = .0042 * np.sin(ang * 13 + yy * 9) * sm(1.42 - yy, 0, .2) + .003 * np.sin(ang * 7 - yy * 31) * sm(1.36 - yy, 0, .16)
    m.V += N * (loose + fold)[None, :, None]; clear(m, T, np.maximum(loose * .75, .002)); m.smooth(2, .35); clear(m, T, np.where(yy < 1.2, .031, .0055))
    def juv(m, w=.33, lo=1.04, hi=1.78):
        N = m.normals()[0]; m.UV = []
        for f in m.F:
            p = m.V[0, f]; front = p[:, 2].mean() > np.interp(p[:, 1].mean(), [1.1, 1.3, 1.5, 1.7], [.005, .0, -.02, -.03])
            u = np.clip(p[:, 0] / w * .25, -.245, .245); m.UV.append([(.25 + a if front else .75 - a, (b - lo) / (hi - lo)) for a, b in zip(u, p[:, 1])])
    edgeonly(m, 60); seam(m, 60); m.smooth(2, .3, border=False); clear(m, T, .004, sel=~m.nbr()[1] & (m.V[0, :, 1] > 1.2)); edgeonly(m, 10); m.V[:, :, 1] = np.where(m.nbr()[1] & (m.V[0, :, 1] < 1.1), 1.045, m.V[:, :, 1]); juv(m); m.UV = [[(.5, .985)] * len(f) if t else u for f, u, t in zip(m.F, m.UV, m.tag)]; m.hem(.009)
    out['Jersey'] = m
    # ---------------- shorts
    m = body.copy(); m.split(y(m) - .66, side=1); m.split(1.185 - y(m), side=1)
    armw = m.W[:, [i for n, i in I.items() if 'Arm' in n or 'Hand' in n or 'Finger' in n]].sum(1); m.keep([all(armw[i] < .3 for i in f) for f in m.F]); m.subdivide()
    m.smooth(70, .5, border=False, weights=True); m.smooth(6, .5)
    for q in range(5):
        p = m.V[q]; side = np.sign(p[:, 0]) + (p[:, 0] == 0); yy = p[:, 1]; hip = j[I['LeftUpLeg']]; kn = j[I['LeftLeg']]
        k = np.clip((hip[1] - yy) / (hip[1] - kn[1]), 0, 1); cx = side * (hip[0] + (kn[0] - hip[0]) * k); cz = hip[2] + (kn[2] - hip[2]) * k
        leg = sm(1.06 - yy, 0, .1); c = np.stack([cx * leg, cz * 1.0], 1); d = p[:, [0, 2]] - c; r = np.linalg.norm(d, axis=1) + 1e-6
        off = .017 + .010 * sm(1.16 - yy, 0, .07) + .026 * sm(1.0 - yy, 0, .34); a = np.arctan2(d[:, 1], d[:, 0] * side)
        off += (.0065 * np.sin(a * 5 + yy * 6 + side) + .003 * np.sin(a * 9 - yy * 14)) * sm(1.1 - yy, 0, .3)
        p[:, [0, 2]] += d / r[:, None] * off[:, None]
        gap = .0035 + .010 * sm(1.0 - yy, 0, .3); inner = (yy < 1.035) & (p[:, 0] * side < gap); p[inner, 0] = side[inner] * gap[inner]
    clear(m, T, .011); m.smooth(3, .4, border=False); clear(m, T, .009)
    s = m.split(m.V[0, :, 1] - .678); m.tag = [1 if k < 0 else 0 for k in s]
    juv(m, .31, .64, 1.2); m.UV = [[(.5, .985)] * len(f) if t else u for f, u, t in zip(m.F, m.UV, m.tag)]; m.hem(.012); out['Shorts'] = m
    return out, T

def staff(body, j, T):
    """Polo and trousers for officials, coaches and photographers."""
    out = {}; x = lambda m: m.V[0, :, 0]; y = lambda m: m.V[0, :, 1]; z = lambda m: m.V[0, :, 2]; nk = j[I['Neck']]
    m = body.copy(); far = m.W[:, [i for n, i in I.items() if 'ForeArm' in n or 'Hand' in n or n == 'Head']].sum(1); m.keep([all(far[i] < .3 for i in f) for f in m.F]); m.split(y(m) - 1.10, side=1)
    A, B = j[I['LeftArm']], j[I['LeftForeArm']]; d = (B - A) / np.linalg.norm(B - A); q = lambda m: (m.V[0] * np.where(m.V[0][:, :1] < 0, np.array([[-1., 1, 1]]), np.array([[1., 1, 1]])) - A) @ d; m.split(.20 - q(m), side=1)
    m.split(np.sqrt((x(m) / .088) ** 2 + ((y(m) - nk[1] - .05) / .075) ** 2 + ((z(m) - nk[2]) / .16) ** 2) - 1, side=1); m.smooth(22, .5, border=False); edgeonly(m, 30); m.V += m.normals() * .014; clear(m, T, .009); out['Polo'] = m.hem(.01)
    m = body.copy(); arm = m.W[:, [i for n, i in I.items() if 'Arm' in n or 'Hand' in n]].sum(1); m.keep([all(arm[i] < .3 for i in f) for f in m.F]); m.split(y(m) - .075, side=1); m.split(1.15 - y(m), side=1); m.smooth(40, .5, border=False, weights=True); m.V += m.normals() * (.010 + .016 * sm(.5 - y(m), 0, .4))[None, :, None]; clear(m, T, .008); out['Pants'] = m.hem(.01)
    return out
def gear(body, j, T, eyes):
    """Everything coloured through the 16-cell palette texture."""
    L = {}; x = lambda m: m.V[0, :, 0]; y = lambda m: m.V[0, :, 1]; z = lambda m: m.V[0, :, 2]
    def paint(m, c):
        for q in range(len(m.F)): m.UV[q] = [pal(c if isinstance(c, str) else c[q])] * len(m.F[q])
        return m
    # socks
    m = body.copy(); lw = m.W[:, [I[s + b] for s in ('Left', 'Right') for b in ('Leg', 'Foot')]].sum(1); m.keep([all(lw[i] > .6 for i in f) for f in m.F])
    m.split(y(m) - .105, side=1); m.split(.30 - y(m), side=1); m.smooth(3, .4); m.V += m.normals() * .0035; clear(m, T, .0035); edgeonly(m, 20)
    s = m.split(.274 - y(m)); paint(m, ['sock' if c > 0 else 'sockline' for c in s]); m.hem(.006); L['Sock'] = m
    # shoes
    L['Shoe'] = shoes(body, j)
    # eyes
    E = []
    for s, (c, r) in eyes.items():
        V, F, C = [], [], []; R = [0, .16, .3, .52, .56, .9, 1.35]; n = 14
        for a in R:
            for k in range(n): t = 2 * np.pi * k / n; V.append([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a) + (.06 if a < .5 else 0)])
        for q in range(len(R) - 1):
            for k in range(n): F.append([q * n + k, (q + 1) * n + k, (q + 1) * n + (k + 1) % n, q * n + (k + 1) % n]); C.append('pupil' if q < 1 else 'iris' if q < 3 else 'dark' if q == 3 else 'white')
        V = np.array(V) * r * .985; w = np.zeros((len(V), len(I))); w[:, I['Head']] = 1
        E.append(paint(Mesh(np.stack([V + c[q] for q in range(5)]), w, F), C))
    L['Eyes'] = join(E)
    # scalp based hair
    hd = np.array([0, eyes['L'][0][0, 1], eyes['L'][0][0, 2] - .105]); hy = lambda m: y(m) - hd[1]; ph = lambda m: np.degrees(np.arctan2(np.abs(x(m)), z(m) - hd[2]))
    def scalp(lift=0.):
        m = body.copy(); ok = m.W[:, I['Head']] > .5; m.keep([all(ok[i] for i in f) for f in m.F])
        line = np.interp(ph(m), [0, 25, 42, 58, 70, 98, 112, 135, 180], [.066, .064, .052, .030, .026, .036, -.012, -.055, -.062]) + lift
        e = hy(m) - line; m.split(e, side=1)
        # drop ears and the inside of the head
        c = m.V[0].copy(); rad = np.hypot(x(m), z(m) - hd[2]); n = m.normals()[0]; outw = n[:, 0] * x(m) + n[:, 2] * (z(m) - hd[2]) + n[:, 1] * np.maximum(hy(m), 0)
        m.keep([outw[f].mean() > -.01 for f in m.F]); edgeonly(m, 14); return m
    edge = lambda m: hy(m) - np.interp(ph(m), [0, 25, 42, 58, 70, 98, 112, 135, 180], [.066, .064, .052, .030, .026, .036, -.012, -.055, -.062])
    def lift(m, amt, rough=0, seed=1):
        e = np.maximum(edge(m), 0); m.smooth(4, .5); N = m.normals(); rng = np.random.default_rng(seed)
        m.V += N * (.0022 + amt * sm(e, 0, .045) + rough * rng.normal(size=len(e)) * sm(e, .01, .04))[None, :, None]; return m
    m = scalp(); U = None
    L['HairBuzz'] = lift(scalp(), .002)
    L['HairFade'] = lift(scalp(), .013, .0012)
    m = scalp(); e = np.maximum(edge(m), 0); lift(m, .006); top = sm(e, .035, .075); m.V[:, :, 1] += top * (.035 - .10 * (z(m) - hd[2] - .02) ** 2 / .02 * .12); m.V[:, :, [0, 2]] += (m.V[:, :, [0, 2]] - hd[[0, 2]]) * (top * .05)[None, :, None]; m.smooth(2, .4); L['HairTop'] = m
    m = scalp(); e = np.maximum(edge(m), 0); lift(m, .004); c = np.array([0, hd[1] + .045, hd[2] - .012]); d = m.V - c; r = np.linalg.norm(d, axis=2, keepdims=True); rng = np.random.default_rng(3)
    tgt = .142 + .004 * rng.normal(size=(1, d.shape[1], 1)); bl = sm(e, .0, .05)[None, :, None]; m.V = c + d / r * (r * (1 - bl) + np.maximum(r + .012, tgt) * bl); m.smooth(1, .3); L['HairAfro'] = m
    # cornrows: rows run front to back
    m = scalp().subdivide(); e = np.maximum(edge(m), 0); lift(m, .003); N = m.normals(); row = np.abs(np.sin(x(m) * np.pi / .0215)) ** .6; m.V += N * ((row * .0065) * sm(e, .002, .015))[None, :, None]; L['HairRows'] = m
    # short locs on a lifted scalp
    base = lift(scalp(), .006); rng = np.random.default_rng(5); t = []; N = base.normals(); e = edge(base)
    cand = [i for i in range(base.V.shape[1]) if e[i] > .012]; rng.shuffle(cand); pts = []
    for i in cand:
        p = base.V[0, i]
        if all(np.linalg.norm(p - base.V[0, k]) > .0235 for k in pts): pts.append(i)
    for i in pts:
        p = base.V[0, i]; n = N[0, i]; out = np.array([p[0], 0, p[2] - hd[2]]); out /= np.linalg.norm(out) + 1e-6; ln = .062 + .03 * rng.random() + .02 * (p[2] < hd[2]); path = []; d = n * .7 + out * .5 + np.array([0, .25, 0]); d /= np.linalg.norm(d); c = p.copy()
        if p[2] > hd[2] + .07: ln *= .6
        for s in range(6): path.append(c.copy()); c = c + d * ln / 5; d = d + np.array([0, -.42, 0]) + rng.normal(size=3) * .09; d /= np.linalg.norm(d)
        V, F = [], []; k = 5
        for s, c in enumerate(path):
            for a in range(k): th = 2 * np.pi * a / k; r = .0088 * (1 - .3 * s / 5) * (1 if s < 5 else .5); b1 = np.cross(n, [0.3, .9, .1]); b1 /= np.linalg.norm(b1); b2 = np.cross(n, b1); V.append(c + (b1 * np.cos(th) + b2 * np.sin(th)) * r)
        for s in range(5):
            for a in range(k): F.append([s * k + a, s * k + (a + 1) % k, (s + 1) * k + (a + 1) % k, (s + 1) * k + a])
        F.append([5 * k + a for a in range(k)]); w = np.zeros((len(V), len(I))); w[:, I['Head']] = 1; t.append(Mesh(np.stack([np.array(V) + base.V[q, i] - p for q in range(5)]), w, F))
    L['HairLocs'] = join([base] + t)
    def huv(m):     # spherical uv so the curl texture tiles evenly
        for q, f in enumerate(m.F):
            p = m.V[0, f] - hd; a = np.arctan2(p[:, 0], p[:, 2] + 1e-6); a = np.where(a - a[0] > np.pi, a - 2 * np.pi, np.where(a[0] - a > np.pi, a + 2 * np.pi, a)); m.UV[q] = [(u * 1.6, b * 11) for u, b in zip(a, p[:, 1])]
        return m
    for k in L:
        if k.startswith('Hair'): huv(L[k])
    # beard and brows
    m = body.copy(); ok = m.W[:, I['Head']] > .5; m.keep([all(ok[i] for i in f) for f in m.F]); N = m.normals()[0]
    m.keep([N[f, 2].mean() > -.35 for f in m.F]); lip = -.073
    jaw = np.interp(ph(m), [0, 22, 48, 70, 84, 92], [lip - .016, lip - .013, lip - .002, lip + .030, lip + .060, -.2]) - hy(m); mouth = np.sqrt((x(m) / .034) ** 2 + ((hy(m) - lip) / .0135) ** 2) - 1; stache = np.where(np.abs(x(m)) < .036, hy(m) - lip - .02, 1)
    fld = np.minimum(np.where((ph(m) < 26) & (hy(m) > lip - .02), -np.abs(np.hypot(x(m) / .037, (hy(m) - lip) / .0215) - 1) * .02 + .0048, jaw), hy(m) + .165 - .03); m.split(fld, side=1); r = np.hypot(x(m), z(m) - hd[2]); m.keep([(r[f].mean() > .03) for f in m.F])
    edgeonly(m, 6); m.V += m.normals() * .0016; L['Beard'] = huv(m)
    m = body.copy(); ok = m.W[:, I['Head']] > .5; N = m.normals()[0]; m.keep([all(ok[i] for i in f) and N[f, 2].mean() > .1 for f in m.F]); e = eyes['L'][0][0]
    bx = np.abs(x(m)) - e[0]; by = y(m) - e[1] - .0215 + .9 * np.maximum(bx, 0) ** 2 * 18 - .06 * bx; m.split(1 - np.sqrt((bx / .0245) ** 2 + (by / .0048) ** 2), side=1); m.V += m.normals() * .0012; L['Brow'] = huv(m)
    # worn accessories
    m = body.copy(); ok = m.W[:, I['Head']] > .5; m.keep([all(ok[i] for i in f) for f in m.F]); c = lambda m: hy(m) - .062 + .16 * (z(m) - hd[2] - .06); m.split(.0185 - np.abs(c(m)), side=1); n = m.normals()[0]; outw = n[:, 0] * x(m) + n[:, 2] * (z(m) - hd[2]); m.keep([outw[f].mean() > 0 for f in m.F]); m.smooth(8, .5); m.V += m.normals() * (.0135 + .0085 * sm(ph(m), 20, 70))[None, :, None]; L['Headband'] = paint(m.hem(.004), 'band')
    for nm, side, lo, hi, off, col in (('SleeveR', 'Right', .34, 1.0, .0022, 'sleeve'), ('SleeveL', 'Left', .34, 1.0, .0022, 'sleeve'), ('WristR', 'Right', .83, .95, .0055, 'band'), ('WristL', 'Left', .83, .95, .0055, 'band'), ('KneeR', 'Right', 0, 0, .004, 'sleeve'), ('KneeL', 'Left', 0, 0, .004, 'sleeve')):
        m = body.copy()
        if nm.startswith('Knee'):
            lw = m.W[:, [I[side + 'UpLeg'], I[side + 'Leg']]].sum(1); m.keep([all(lw[i] > .6 for i in f) for f in m.F]); m.split(y(m) - .47, side=1); m.split(.74 - y(m), side=1)
        else:
            lw = m.W[:, [I[side + b] for b in ('Arm', 'ForeArm', 'ForeArmRoll', 'Hand', 'Shoulder')]].sum(1); m.keep([all(lw[i] > .5 for i in f) for f in m.F]); A, B, C = j[I[side + 'Arm']], j[I[side + 'ForeArm']], j[I[side + 'Hand']]
            def par(m):
                p = m.V[0]; l1, l2 = np.linalg.norm(B - A), np.linalg.norm(C - B); t2 = (p - B) @ (C - B) / l2; t1 = (p - A) @ (B - A) / l1; return np.where(t2 > 0, l1 + t2, np.minimum(t1, l1)) / (l1 + l2)
            m.split(par(m) - lo, side=1); m.split(hi - par(m), side=1)
        m.smooth(2, .4); m.V += m.normals() * (off + .0022); clear(m, T, off + .0015); L[nm] = paint(m.hem(.004), col)
    return L

def shoes(body, j):
    out = []
    for s in ('Left', 'Right'):
        sg = 1 if s == 'Left' else -1; w = body.W[:, [I[s + 'Foot'], I[s + 'ToeBase']]].sum(1); p = body.V[0][w > .55]; an = j[I[s + 'Foot']]; toe = j[I[s + 'ToeBase']]
        z0, z1 = p[:, 2].min() - .011, p[:, 2].max() + .013; Lz = z1 - z0; mx = (an[0] + toe[0]) / 2
        N = 40; st = np.linspace(0, 1, 60); wo = np.interp(st, [0, .04, .15, .35, .55, .7, .85, .95, 1], [.0, .022, .034, .037, .046, .053, .047, .028, .0]); wi = np.interp(st, [0, .04, .15, .35, .55, .7, .85, .95, 1], [.0, .022, .033, .031, .038, .046, .044, .028, .0])
        cen = np.interp(st, [0, .3, .7, 1], [an[0], an[0] + (toe[0] - an[0]) * .3, toe[0], toe[0] - sg * .006])
        loop = np.array([[c + sg * o, z0 + t * Lz] for t, o, c in zip(st, wo, cen)] + [[c - sg * o, z0 + t * Lz] for t, o, c in zip(st[::-1][1:-1], wi[::-1][1:-1], cen[::-1][1:-1])])
        for _ in range(5): loop = (loop + (np.roll(loop, 1, 0) + np.roll(loop, -1, 0)) / 2) / 2
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([loop, loop[:1]]), axis=0), axis=1))]; q = np.linspace(0, d[-1], N, endpoint=False); lp = np.vstack([loop, loop[:1]]); B = np.stack([np.interp(q, d, lp[:, 0]), np.interp(q, d, lp[:, 1])], 1)
        if sg < 0: B = B[::-1]
        c0 = B.mean(0); t = (B[:, 1] - z0) / Lz; toeup = .012 * sm(t, .72, 1) ** 1.5; rings, cols = [], []
        def R(scale, yy, col): rings.append(np.stack([c0[0] + (B[:, 0] - c0[0]) * scale, np.broadcast_to(yy, N) + 0., c0[1] + (B[:, 1] - c0[1]) * (1 + (scale - 1) * .5)], 1)); cols.append(col)
        R(.86, toeup * 1.2 + .001, 'sole'); R(.97, toeup * 1.1 + .002, 'sole'); R(1.0, toeup + .009, 'sole'); R(1.045, toeup + .012, 'mid'); R(1.055, toeup * .8 + .026 + .006 * sm(1 - t, .6, 1), 'mid'); R(1.0, toeup * .7 + .033 + .007 * sm(1 - t, .6, 1), 'mid')
        base = rings[-1].copy(); ang = np.arctan2(B[:, 0] - c0[0], B[:, 1] - c0[1])
        ca = np.array([an[0], 0, an[2] + .004]); th = np.arctan2((B[:, 0] - ca[0]), (B[:, 1] - ca[2])); front = np.cos(th)
        top = np.stack([ca[0] + np.sin(th) * .052, .128 + .020 * np.maximum(front, 0) ** 2 + .006 * np.maximum(-front, 0) ** 2 - .006 * (1 - front ** 2), ca[2] + np.cos(th) * .064], 1)
        hb = np.interp(t, [0, .3, .6, .85, 1], [.085, .078, .064, .050, .040]); Mi = base.copy(); Mi[:, 1] += hb - .018; k = np.interp(t, [0, .3, .6, .85, 1], [.12, .14, .20, .25, .26]); Mi[:, [0, 2]] += (np.stack([np.full(N, ca[0]), np.full(N, ca[2])], 1) - Mi[:, [0, 2]]) * k[:, None]
        for q, a in enumerate((.13, .28, .44, .6, .76, .9, 1.)):
            rings.append((1 - a) ** 2 * base + 2 * a * (1 - a) * Mi + a * a * top)
            cols.append('upper')
        rings.append(top + np.array([0, -.004, 0]) + (ca * [1, 0, 1] + [0, 0, 0] - top * [1, 0, 1]) * .16); cols.append('dark'); rings.append(top + np.array([0, -.05, 0]) + (ca * [1, 0, 1] - top * [1, 0, 1]) * .1); cols.append('dark')
        V = np.concatenate(rings); F, C = [list(range(N))[::-1]], ['gum']
        for r in range(1, len(rings)):
            for a in range(N): F.append([(r - 1) * N + a, (r - 1) * N + (a + 1) % N, r * N + (a + 1) % N, r * N + a]); C.append(cols[r] if isinstance(cols[r], str) else cols[r][a])
        # laces and tongue follow the instep
        fr = int(np.argmax(B[:, 1])); up = lambda a: (1 - a) ** 2 * base[fr] + 2 * a * (1 - a) * Mi[fr] + a * a * top[fr]
        for a in np.linspace(.40, .96, 6):
            c = up(a); dv = up(a + .01) - up(a - .01); dv /= np.linalg.norm(dv); nn = np.cross(dv, [1, 0, 0]); nn = nn if nn[1] > 0 else -nn; hw = .021 + .004 * (1 - a); o = len(V); P = []
            for u in np.linspace(-1, 1, 6):
                cc = c + np.array([u * hw, 0, 0]) + nn * (.0035 - .012 * u * u) ; cc = cc + dv * u * .004
                for b in range(4): tt = np.pi / 2 * b + .78; P.append(cc + nn * np.sin(tt) * .0028 + dv * np.cos(tt) * .0042)
            V = np.concatenate([V, P])
            for u in range(5):
                for b in range(4): F.append([o + u * 4 + b, o + u * 4 + (b + 1) % 4, o + u * 4 + 4 + (b + 1) % 4, o + u * 4 + 4 + b]); C.append('lace')
        W = np.zeros((len(V), len(I))); tb = sm(V[:, 2], toe[2] - .025, toe[2] + .03) * sm(-V[:, 1], -.085, -.06); W[:, I[s + 'ToeBase']] = tb; lg = .35 * sm(V[:, 1], .105, .14); W[:, I[s + 'Leg']] = lg * (1 - tb); W[:, I[s + 'Foot']] = (1 - lg) * (1 - tb)
        m = Mesh(np.stack([V] * 5), W, F, tag=[PAL[c] for c in C]); side = lambda: np.sign(m.V[0, :, 0] - c0[0])
        tz = lambda: (m.V[0, :, 2] - z0) / Lz
        def recolor(field, col):
            k = m.split(field); m.tag = [PAL[col] if (a > 0 and t == PAL['upper']) else t for a, t in zip(k, m.tag)]
        recolor(np.minimum(.019 - np.abs((m.V[0, :, 1] - .066) - (.42 - tz()) * .13 - 1.1 * (tz() - .42) ** 2 * .2) * (1 + 1.6 * np.maximum(tz() - .34, 0)), np.minimum(tz() - .13, .62 - tz()) * .12), 'accent')
        recolor(np.minimum(.075 - tz(), np.minimum((m.V[0, :, 1] - .05), .108 - m.V[0, :, 1])), 'accent')
        recolor(np.minimum(tz() - .905, (.058 - m.V[0, :, 1]) * 9), 'mid'); C = [list(PAL)[t] for t in m.tag]
        # orient every ring face outward
        for q in range(len(m.F)): m.UV[q] = [pal(C[q])] * len(m.F[q])
        m.tag = [0] * len(m.F); out.append(m)
    return join(out)

def skin(body, j):
    """Visible skin only: torso under the jersey, thighs and feet are removed."""
    m = body.copy(); P = m.V[0]; w = m.W; sh = j[I['LeftArm']]
    foot = w[:, [I[s + b] for s in ('Left', 'Right') for b in ('Foot', 'ToeBase')]].sum(1); legs = w[:, [I[s + b] for s in ('Left', 'Right') for b in ('Foot', 'ToeBase', 'Leg')]].sum(1)
    arm = w[:, [i for n, i in I.items() if 'Arm' in n or 'Hand' in n]].sum(1)
    inside = (P[:, 1] > .755) & (P[:, 1] < sh[1] - .10) & ((np.abs(P[:, 0]) < sh[0] - .055) | (P[:, 1] < 1.12)) & (arm < .35)
    low = (P[:, 1] < .255) & (legs > .5)
    m.keep([not (all(inside[i] for i in f) or all(low[i] for i in f)) for f in m.F]); return m
