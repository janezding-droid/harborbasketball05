"""Loads the CC0 MakeHuman base mesh, mixes an athletic body and maps its weights to a Mixamo-style rig.
Coordinates returned are metres, glTF axes: +Y up, +Z forward, +X is the character's left."""
import json, os, numpy as np
DATA = os.environ.get('MH_DATA', '/home/claude/dl/mh/makehuman/data')

def load_base():
    v, vt, faces, fuv, grp = [], [], [], [], []
    groups = {}; g = None
    for l in open(DATA + '/3dobjs/base.obj'):
        w = l.split()
        if not w: continue
        if w[0] == 'v': v.append([float(x) for x in w[1:4]])
        elif w[0] == 'vt': vt.append([float(x) for x in w[1:3]])
        elif w[0] == 'g': g = groups.setdefault(w[1], len(groups))
        elif w[0] == 'f':
            c = [x.split('/') for x in w[1:]]
            f = [int(x[0]) - 1 for x in c]; u = [int(x[1]) - 1 for x in c]
            if len(f) == 4 and f[3] == f[0]: f, u = f[:3], u[:3]
            faces.append(f); fuv.append(u); grp.append(g)
    return np.array(v), np.array(vt), faces, fuv, np.array(grp), groups

def target(name):
    out = {}
    for l in open(DATA + '/targets/' + name + '.target'):
        if l.startswith('#') or not l.strip(): continue
        a = l.split(); out[int(a[0])] = [float(x) for x in a[1:4]]
    return out

def apply(v, mix):
    v = v.copy()
    mix = {k: w for k, w in mix.items() if w}
    for n, w in mix.items():
        t = target(n)
        if not t: continue
        idx = np.fromiter(t, int); v[idx] += w * np.array(list(t.values()))
    return v

U = 'macrodetails/universal-male-young-%s.target'[:-7]
P = 'macrodetails/proportions/male-young-%s'
H = 'macrodetails/height/male-young-%s'
def body(race='african', muscle=.62, weight=0., height=.55, ideal=.75):
    """muscle 0..1 from average to max; weight -1..1 from min to max."""
    mix = {}
    for m, a in (('averagemuscle', 1 - muscle), ('maxmuscle', muscle)):
        for w, b in (('averageweight', 1 - abs(weight)), ('maxweight' if weight > 0 else 'minweight', abs(weight))):
            if a * b > 0:
                mix[U % (m + '-' + w)] = a * b
                mix[P % (m + '-' + w + '-idealproportions')] = a * b * ideal
                mix[H % (m + '-' + w + '-maxheight')] = a * b * height
    if isinstance(race, str): race = {race: 1}
    for r, a in race.items(): mix['macrodetails/%s-male-young' % r] = a
    return mix

# ---- skeleton -------------------------------------------------------------
BONES = []   # (name, parent, head joint, tail joint)
def _b(n, p, h, t): BONES.append((n, p, h, t))
_b('Hips', None, 'root____head', 'spine04____head')
_b('Spine', 'Hips', 'spine04____head', 'spine02____head')
_b('Spine1', 'Spine', 'spine02____head', 'spine01____head')
_b('Spine2', 'Spine1', 'spine01____head', 'neck01____head')
_b('Neck', 'Spine2', 'neck01____head', 'head____head')
_b('Head', 'Neck', 'head____head', 'head____tail')
for s, S in (('.L', 'Left'), ('.R', 'Right')):
    _b(S + 'Shoulder', 'Spine2', 'clavicle%s____head' % s, 'upperarm01%s____head' % s)
    _b(S + 'Arm', S + 'Shoulder', 'upperarm01%s____head' % s, 'lowerarm01%s____head' % s)
    _b(S + 'ForeArm', S + 'Arm', 'lowerarm01%s____head' % s, 'wrist%s____head' % s)
    _b(S + 'ForeArmRoll', S + 'ForeArm', 'lowerarm02%s____head' % s, 'wrist%s____head' % s)
    _b(S + 'Hand', S + 'ForeArm', 'wrist%s____head' % s, 'finger3-1%s____head' % s)
    for k, n in ((1, 'Thumb'), (2, 'Index'), (3, 'Middle'), (4, 'Ring'), (5, 'Pinky')):
        for q in (1, 2, 3):
            _b('%sHand%s%d' % (S, n, q), '%sHand%s%d' % (S, n, q - 1) if q > 1 else S + 'Hand', 'finger%d-%d%s____head' % (k, q, s), 'finger%d-%d%s____tail' % (k, q, s))
    _b(S + 'UpLeg', 'Hips', 'upperleg01%s____head' % s, 'lowerleg01%s____head' % s)
    _b(S + 'Leg', S + 'UpLeg', 'lowerleg01%s____head' % s, 'foot%s____head' % s)
    _b(S + 'Foot', S + 'Leg', 'foot%s____head' % s, 'toe1-1%s____head' % s)
    _b(S + 'ToeBase', S + 'Foot', 'toe1-1%s____head' % s, 'toe1-2%s____tail' % s)
NAMES = [b[0] for b in BONES]; IDX = {n: i for i, n in enumerate(NAMES)}; PAR = [IDX[b[1]] if b[1] else -1 for b in BONES]

def joints():
    d = json.load(open(DATA + '/rigs/default.mhskel'))
    return d['joints']
def rig(v):
    J = joints(); q = lambda k: v[J[k]].mean(0)
    h = np.array([q(b[2]) for b in BONES]); t = np.array([q(b[3]) for b in BONES])
    for S in ('Left', 'Right'):     # toe base sits between the five toe roots
        s = '.L' if S == 'Left' else '.R'
        m = np.mean([q('toe%d-1%s____head' % (k, s)) for k in (1, 2, 3, 4)], 0)
        h[IDX[S + 'ToeBase']] = m; t[IDX[S + 'Foot']] = m; t[IDX[S + 'ToeBase']] = np.mean([q('toe%d-%d%s____tail' % (k, 2 if k == 1 else 3, s)) for k in (1, 2, 3)], 0)
    return h, t

def weights(nv):
    w = json.load(open(DATA + '/rigs/default_weights.mhw'))['weights']
    W = np.zeros((nv, len(BONES)))
    def put(b, i, k): W[i[0], IDX[b]] += i[1] * k
    for n, L in w.items():
        b, s = (n[:-2], {'L': 'Left', 'R': 'Right'}[n[-1]]) if n.endswith(('.L', '.R')) else (n, '')
        if b in ('root', 'pelvis'): m = {'Hips': 1}
        elif b == 'spine05': m = {'Hips': .6, 'Spine': .4}
        elif b == 'spine04': m = {'Spine': 1}
        elif b == 'spine03': m = {'Spine': .8, 'Spine1': .2}
        elif b == 'spine02': m = {'Spine1': 1}
        elif b in ('spine01', 'breast'): m = {'Spine2': 1}
        elif b == 'clavicle': m = {s + 'Shoulder': 1}
        elif b == 'shoulder01': m = {s + 'Shoulder': .45, s + 'Arm': .55}
        elif b.startswith('upperarm'): m = {s + 'Arm': 1}
        elif b == 'lowerarm01': m = {s + 'ForeArm': .8, s + 'ForeArmRoll': .2}
        elif b == 'lowerarm02': m = {s + 'ForeArmRoll': 1}
        elif b == 'wrist' or b.startswith('metacarpal'): m = {s + 'Hand': 1}
        elif b.startswith('finger'): m = {s + 'Hand' + ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'][int(b[6]) - 1] + b[8]: 1}
        elif b in ('neck01', 'neck02'): m = {'Neck': 1}
        elif b == 'neck03': m = {'Neck': .6, 'Head': .4}
        elif b.startswith('upperleg'): m = {s + 'UpLeg': 1}
        elif b.startswith('lowerleg'): m = {s + 'Leg': 1}
        elif b == 'foot': m = {s + 'Foot': 1}
        elif b.startswith('toe'): m = {s + 'ToeBase': 1}
        else: m = {'Head': 1}
        L = np.array(L); i = (L[:, 0].astype(int), L[:, 1])
        for k, a in m.items(): np.add.at(W[:, IDX[k]], i[0], i[1] * a)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
