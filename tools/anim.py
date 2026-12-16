"""Motion toolkit: retargets CMU capture to the Harbor rig, then edits it (mirror, loop, IK, ball holds, dribble physics)."""
import numpy as np, mh, functools
from bvh import load
from scipy.spatial.transform import Rotation as Ro, Slerp
I = mh.IDX; NB = len(mh.NAMES); PAR = mh.PAR; FPS = 30
BR = .12            # ball radius
MAP = dict(Hips='Hips', Spine='LowerBack', Spine1='Spine', Spine2='Spine1', Neck='Neck', Head='Head')
for S in ('Left', 'Right'):
    for k in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'): MAP[S + k] = S + k
un = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def frame(a, b):
    a = un(a); c = un(np.cross(a, b)); b = np.cross(c, a); return np.stack([a, b, c], -1)
def minrot(a, b):
    a, b = un(np.atleast_2d(a)), un(np.atleast_2d(b)); c = np.cross(a, b); d = (a * b).sum(-1); s = np.linalg.norm(c, axis=-1)
    ax = np.where(s[:, None] > 1e-8, c / np.maximum(s, 1e-9)[:, None], np.array([0, 0, 1.])); return Ro.from_rotvec(ax * np.arctan2(s, d)[:, None]).as_matrix()
def slerpR(A, B, w):
    w = np.broadcast_to(w, A.shape[:-2]); sh = A.shape; r = Ro.from_matrix(A.reshape(-1, 3, 3)); d = (r.inv() * Ro.from_matrix(B.reshape(-1, 3, 3))).as_rotvec(); return (r * Ro.from_rotvec(d * np.asarray(w).reshape(-1)[:, None])).as_matrix().reshape(sh)
def ss(x, a, b): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def keys(n, *k):
    """Smooth interpolation through (frame, value) keys (Catmull-like, monotone safe)."""
    from scipy.interpolate import PchipInterpolator
    f = np.array([a for a, _ in k], float); v = np.array([np.atleast_1d(b) for _, b in k], float); t = np.arange(n); o = PchipInterpolator(f, v, axis=0)(np.clip(t, f[0], f[-1])); return o[:, 0] if o.shape[1] == 1 else o

class Rig:
    def __init__(s, j, t):
        s.j, s.t = j, t; s.A = {}; s.palm = {}
        for S, sg in (('Left', 1), ('Right', -1)):
            g = lambda k: j[I[S + k]]
            u, f = g('ForeArm') - g('Arm'), g('Hand') - g('ForeArm'); h = np.cross(un(u), un(f)); X = np.array([sg, 0, 0.]); hs = np.cross(X, [0, 0, 1.])
            s.A[S + 'Arm'] = frame(X, hs) @ frame(u, h).T; s.A[S + 'ForeArm'] = frame(X, hs) @ frame(f, h).T
            d = g('HandMiddle1') - g('Hand'); side = g('HandIndex1') - g('HandPinky1'); pn = un(np.cross(d, side)) * sg * 1.
            # palm normal: thumb side x fingers; must point where the fingers curl
            curl = (g('HandMiddle3') - g('HandMiddle2')); pn = pn if np.dot(pn, curl - d * np.dot(curl, d) / np.dot(d, d)) > 0 else -pn
            s.A[S + 'Hand'] = frame(X, [0, -1., 0]) @ frame(d, pn).T
            s.palm[S] = (un(d), pn, g('Hand') * .22 + g('HandMiddle1') * .78 + pn * .012 - g('Hand'))
            s.A[S + 'UpLeg'] = minrot(g('Leg') - g('UpLeg'), [0, -1., 0])[0]; s.A[S + 'Leg'] = minrot(g('Foot') - g('Leg'), [0, -1., 0])[0]
            ft = g('ToeBase') - g('Foot'); yaw = -np.arctan2(ft[0], ft[2]); s.A[S + 'Foot'] = s.A[S + 'ToeBase'] = Ro.from_euler('y', yaw).as_matrix()
        s.leg = np.linalg.norm(j[I['LeftLeg']] - j[I['LeftUpLeg']]) + np.linalg.norm(j[I['LeftFoot']] - j[I['LeftLeg']])
        s.ankle = j[I['LeftFoot'], 1]
        s.off = j - j[[p if p >= 0 else 0 for p in PAR]]
RIG = None
@functools.lru_cache(None)
def src(name): return load(name, 1)

class Anim:
    def __init__(s, root, R): s.root = root; s.R = R; s.ball = None; s.meta = {}; s.grip = {}
    @property
    def n(s): return len(s.root)
    def copy(s):
        a = Anim(s.root.copy(), s.R.copy()); a.ball = None if s.ball is None else s.ball.copy(); a.meta = dict(s.meta); a.grip = dict(s.grip); return a
    def P(s):
        P = np.zeros((s.n, NB, 3)); P[:, 0] = s.root
        for b in range(1, NB): P[:, b] = P[:, PAR[b]] + s.R[:, PAR[b]] @ RIG.off[b]
        return P
    def follow(s):     # bones that are not captured follow their parents
        for b in range(1, NB):
            n = mh.NAMES[b]
            if 'Hand' in n and n[-1].isdigit(): s.R[:, b] = s.R[:, PAR[b]]
        for S in ('Left', 'Right'):
            f, h = s.R[:, I[S + 'ForeArm']], s.R[:, I[S + 'Hand']]; ax = un(RIG.j[I[S + 'Hand']] - RIG.j[I[S + 'ForeArm']])
            q = Ro.from_matrix(np.swapaxes(f, 1, 2) @ h).as_quat(); tw = 2 * np.arctan2(q[:, :3] @ ax, q[:, 3]); tw = (tw + np.pi) % (2 * np.pi) - np.pi
            s.R[:, I[S + 'ForeArmRoll']] = f @ Ro.from_rotvec(ax * (np.clip(tw, -2.2, 2.2) * .7)[:, None]).as_matrix()
        return s
def get(name, a=0, b=None, n=None, times=None, mirror=False, face=None):
    """Clip frames a..b (30 fps units), yaw-normalised, starting at the origin."""
    c = src(name); t = np.asarray(times, float) if times is not None else np.linspace(a, b, n or int(round(abs(b - a))) + 1); t4 = np.clip(t * 4, 0, c.n - 1.001); i = t4.astype(int); w = t4 - i
    Rs = {}; R = np.zeros((len(t), NB, 3, 3)); R[:] = np.eye(3)
    for k, sn in MAP.items():
        q = c.i[sn]; G = slerpR(c.R[i, q], c.R[i + 1, q], w) @ c.T_R[q].T
        if k.endswith('Shoulder'): G = slerpR(R[:, I['Spine2']] if False else Rs['Spine2'], G, .75)
        Rs[k] = G; R[:, I[k]] = G @ RIG.A.get(k, np.eye(3))
    hp = c.i['Hips']; mid = (c.P[:, c.i['LeftUpLeg']] + c.P[:, c.i['RightUpLeg']]) / 2; mp = mid[i] * (1 - w)[:, None] + mid[i + 1] * w[:, None]
    T = c.T_P; sl = np.linalg.norm(T[c.i['LeftLeg']] - T[c.i['LeftUpLeg']]) + np.linalg.norm(T[c.i['LeftFoot']] - T[c.i['LeftLeg']]); K = RIG.leg / sl
    mp = mp * K; tm = (RIG.j[I['LeftUpLeg']] + RIG.j[I['RightUpLeg']]) / 2 - RIG.j[0]; root = mp - R[:, 0] @ tm
    A = Anim(root, R); A.meta['K'] = K
    f = R[:, 0] @ np.array([0, 0, 1.]); yaw = np.arctan2(f[:, 0], f[:, 2])
    y0 = face if face is not None else yaw[0]
    if isinstance(y0, str):
        if y0 == 'mean': y0 = np.arctan2(np.sin(yaw).mean(), np.cos(yaw).mean())
        elif y0 == 'move': d = root[-1] - root[0]; y0 = np.arctan2(d[0], d[2])
        elif y0.startswith('run'): d = root[int(y0[3:])] - root[0]; y0 = np.arctan2(d[0], d[2])
        elif y0.startswith('end'): y0 = yaw[-1]
        elif y0.startswith('at'): y0 = yaw[int(y0[2:])]
    turn(A, -y0); A.root[:, [0, 2]] -= A.root[0, [0, 2]]
    if mirror: A = flip(A)
    return ground(A.follow())
def turn(A, yaw):
    Y = Ro.from_euler('y', np.broadcast_to(yaw, A.n).reshape(-1, 1)).as_matrix(); A.R = np.einsum('nij,nbjk->nbik', Y, A.R); A.root = np.einsum('nij,nj->ni', Y, A.root)
    if A.ball is not None: A.ball = np.einsum('nij,nj->ni', Y, A.ball)
    return A
def spin(A, yaw):
    """Rotate about the body's own vertical axis (per frame)."""
    r = A.root.copy(); A.root = A.root * [0, 1, 0]
    if A.ball is not None: A.ball = A.ball - r * [1, 0, 1]
    turn(A, yaw); A.root = A.root + r * [1, 0, 1]
    if A.ball is not None: A.ball = A.ball + r * [1, 0, 1]
    return A
SW = [I[n.replace('Left', '@').replace('Right', 'Left').replace('@', 'Right')] for n in mh.NAMES]
def flip(A):
    B = A.copy(); M = np.diag([-1., 1, 1]); B.R = M @ A.R[:, SW] @ M; B.root = A.root * [-1, 1, 1]
    if A.ball is not None: B.ball = A.ball * [-1, 1, 1]
    g = {}
    for k, v in A.grip.items(): g[{'L': 'R', 'R': 'L'}[k]] = v
    B.grip = g
    if 'dir' in B.meta: B.meta['dir'] = [-B.meta['dir'][0], B.meta['dir'][1]]
    return B
def soles(A, P=None):
    P = A.P() if P is None else P; o = []
    for S in ('Left', 'Right'):
        f, t = I[S + 'Foot'], I[S + 'ToeBase']; heel = P[:, f] + A.R[:, f] @ np.array([0, -RIG.ankle, -.055]); ball = P[:, t] + A.R[:, f] @ np.array([0, -RIG.j[t, 1], 0.]); tip = P[:, t] + A.R[:, t] @ np.array([0, -RIG.j[t, 1], .075]); o.append(np.minimum(np.minimum(heel[:, 1], ball[:, 1]), tip[:, 1] + .006))
    return np.stack(o, 1)
def ground(A, lift=None):
    h = soles(A).min(1); A.root[:, 1] -= np.percentile(h, 12) if lift is None else lift; h = soles(A); P = A.P()
    for k, S in enumerate(('Left', 'Right')):
        up = np.maximum(-h[:, k], 0)
        if up.max() > .003: leg(A, S, P[:, I[S + 'Foot']] + up[:, None] * [0, 1, 0])
    return A
def ik2(A, a, b, c, T, w=None, pole=None):
    """Two bone IK for joints a-b-c to target T, weights w, optional pole direction."""
    P = A.P(); n = A.n; T = np.broadcast_to(T, (n, 3)); w = np.ones(n) if w is None else np.broadcast_to(w, n); T = P[:, c] + (T - P[:, c]) * w[:, None]
    l1, l2 = np.linalg.norm(RIG.off[b]), np.linalg.norm(RIG.off[c]); d = T - P[:, a]; L = np.clip(np.linalg.norm(d, axis=1), abs(l1 - l2) + .02, (l1 + l2) * .9975); dn = un(d)
    cur = P[:, b] - P[:, a]; pl = un(cur - (cur * dn).sum(1, keepdims=True) * dn)
    if pole is not None: q = np.broadcast_to(np.asarray(pole, float), (n, 3)); q = un(q - (q * dn).sum(1, keepdims=True) * dn); pl = un(pl * (1 - w[:, None]) + q * w[:, None])
    ca = np.clip((l1 ** 2 + L ** 2 - l2 ** 2) / (2 * l1 * L), -1, 1); el = P[:, a] + dn * (l1 * ca)[:, None] + pl * (l1 * np.sqrt(1 - ca ** 2))[:, None]; tip = P[:, a] + dn * L[:, None]
    A.R[:, a] = minrot(P[:, b] - P[:, a], el - P[:, a]) @ A.R[:, a]; A.R[:, b] = minrot(A.R[:, b] @ RIG.off[c], tip - el) @ A.R[:, b]
    return A
def leg(A, S, T, w=None): return ik2(A, I[S + 'UpLeg'], I[S + 'Leg'], I[S + 'Foot'], T, w)
def hand(A, S, point, normal=None, fingers=None, w=None, pole=None, gap=0.):
    """Place the palm: `point` is what the palm touches, `normal` where the palm faces, `fingers` their direction."""
    n = A.n; w = np.ones(n) if w is None else np.broadcast_to(w, n); d, pn, pc = RIG.palm[S]; h = I[S + 'Hand']; B = lambda v: np.broadcast_to(np.asarray(v, float), (n, 3))
    R = A.R[:, h]
    if normal is not None: f0 = R @ d if fingers is None else B(fingers); nm = un(B(normal)); f0 = f0 - (f0 * nm).sum(1, keepdims=True) * nm; R = slerpR(R, frame(f0, nm) @ frame(d, pn).T, w)
    T = B(point) - R @ pc - (R @ pn) * gap; ik2(A, I[S + 'Arm'], I[S + 'ForeArm'], h, T, w, pole); A.R[:, h] = R; return A.follow()
def palm(A, S): P = A.P(); h = I[S + 'Hand']; d, pn, pc = RIG.palm[S]; return P[:, h] + A.R[:, h] @ pc, A.R[:, h] @ pn
def two(A, ball, axis=(1, 0, 0), w=None, up=(0, 1, .35), back=0., pole=None, r=BR):
    """Both hands around the ball. axis points to the character's left."""
    n = A.n; B = lambda v: np.broadcast_to(np.asarray(v, float), (n, 3)); ax = un(B(axis)); ball = B(ball); up = un(B(up)); fw = np.array([0, 0, 1.])
    for S, sg in (('Left', 1), ('Right', -1)): nm = un(-ax * sg + fw * back); hand(A, S, ball - nm * r, nm, up, w, pole=(np.array([sg * .75, -.65, -.25]) if pole is None else np.asarray(pole) * [sg, 1, 1]))
    A.ball = ball.copy() if w is None else (A.ball if A.ball is not None else ball) * (1 - np.broadcast_to(w, n)[:, None]) + ball * np.broadcast_to(w, n)[:, None]; return A
def lean(A, pitch=0, roll=0, yaw=0, arms=1., feet=True):
    """Additive torso rotation in degrees, spread over the spine; arms follow."""
    n = A.n; P = A.P(); pitch, roll, yaw = [np.radians(np.broadcast_to(v, n).astype(float)) for v in (pitch, roll, yaw)]
    e = lambda k: Ro.from_euler('yxz', np.stack([yaw * k, pitch * k, roll * k], 1)).as_matrix()
    for nme, k in (('Spine', .35), ('Spine1', .7), ('Spine2', 1.), ('Neck', .75), ('Head', .45)): A.R[:, I[nme]] = e(k) @ A.R[:, I[nme]]
    for S in ('Left', 'Right'):
        for k in ('Shoulder', 'Arm', 'ForeArm', 'Hand'): A.R[:, I[S + k]] = e(1. if k == 'Shoulder' else arms) @ A.R[:, I[S + k]]
    return A.follow()
def drop(A, dy, w=1.):
    """Lower (or raise) the hips while the feet stay planted."""
    P = A.P(); A.root[:, 1] += np.broadcast_to(dy, A.n) * w
    for S in ('Left', 'Right'): leg(A, S, P[:, I[S + 'Foot']])
    return A
def stance(A, wide=0., w=1.):
    P = A.P()
    for S, sg in (('Left', 1), ('Right', -1)): leg(A, S, P[:, I[S + 'Foot']] + np.array([sg * wide, 0, 0]) * np.broadcast_to(w, A.n)[:, None])
    return A
def mix(A, B, w, bones=None):
    w = np.broadcast_to(w, A.n); C = A.copy(); ids = range(NB) if bones is None else bones
    for b in ids: C.R[:, b] = slerpR(A.R[:, b], B.R[:, b], w)
    if bones is None:
        C.root = A.root * (1 - w[:, None]) + B.root * w[:, None]
    if A.ball is not None and B.ball is not None: C.ball = A.ball * (1 - w[:, None]) + B.ball * w[:, None]
    return C.follow()
def carry(base, over, bones, w=1.):
    """Overlay bones from another clip, expressed relative to the chest so the pose travels with the body."""
    w = np.broadcast_to(w, base.n); C = base.copy(); c = I['Spine2']; D = base.R[:, c] @ np.swapaxes(over.R[:, c], 1, 2)
    for b in bones: C.R[:, b] = slerpR(base.R[:, b], D @ over.R[:, b], w)
    return C.follow()
ARM = {S: [I[S + k] for k in ('Shoulder', 'Arm', 'ForeArm', 'Hand')] for S in ('Left', 'Right')}; ARMS = ARM['Left'] + ARM['Right']; UPPER = [I[k] for k in ('Spine', 'Spine1', 'Spine2', 'Neck', 'Head')] + ARMS
def inplace(A, keep=None):
    """Strip horizontal travel; the stripped path is stored so the game can move the player along it."""
    r = A.root[:, [0, 2]].copy()
    if keep == 'sway':
        t = np.linspace(0, 1, A.n)[:, None]; r = r[:1] * (1 - t) + r[-1:] * t; r = np.zeros_like(r) + A.root[:, [0, 2]].mean(0) if np.linalg.norm(A.root[-1, [0, 2]] - A.root[0, [0, 2]]) < .25 else r
    A.root[:, [0, 2]] -= r
    if A.ball is not None: A.ball[:, [0, 2]] -= r
    A.meta['path'] = r; return A
def loop(A, k=6, linear=True):
    """Seamless cycle: last k frames blend into the pre-roll implied by the first ones. A must hold one full period + 1 frame."""
    n = A.n - 1; v = (A.root[-1] - A.root[0]) / n * [1, 0, 1]
    if linear: A.root = A.root - np.arange(A.n)[:, None] * v; 
    if linear and A.ball is not None: A.ball = A.ball - np.arange(A.n)[:, None] * v
    A.meta['speed'] = float(np.linalg.norm(v) * FPS); A.meta['dir'] = [float(v[0] * FPS), float(v[2] * FPS)]
    w = np.r_[np.zeros(n - k), ss(np.arange(k + 1), 0, k)]; tail = np.arange(A.n) - n
    err = np.swapaxes(A.R[-1], 1, 2) @ A.R[0]
    for b in range(NB): A.R[:, b] = A.R[:, b] @ Ro.from_rotvec(Ro.from_matrix(err[b]).as_rotvec() * w[:, None]).as_matrix()
    A.root += (A.root[0] - A.root[-1]) * w[:, None]
    if A.ball is not None: A.ball += (A.ball[0] - A.ball[-1]) * w[:, None]
    A.meta['loop'] = True; A.root[:, [0, 2]] -= A.root[:-1, [0, 2]].mean(0); return A.follow()
def roll(A, k):
    i = np.r_[np.roll(np.arange(A.n - 1), -k), k % (A.n - 1)]; A.R = A.R[i]; A.root = A.root[i]
    if A.ball is not None: A.ball = A.ball[i]
    return A
def bounce(A, seq, closed=False):
    """Ball track from hand contacts. seq: [(side, catch, release), ...] frames; between contacts the ball flies to the floor and back."""
    n = A.n; pos = {}; G = {}
    for S in ('Left', 'Right'): p, nm = palm(A, S); G[S] = p + nm * (BR + .004)
    B = np.full((n, 3), np.nan); held = np.zeros(n)
    at = lambda S, t: np.array([np.interp(t, np.arange(n), G[S][:, q]) for q in range(3)])
    for S, a, b in seq:
        for f in range(max(0, int(np.ceil(a))), min(n - 1, int(b)) + 1): B[f] = G[S][f]; held[f] = 1
    L = list(seq)
    if closed: S, a, b = L[0]; L = L + [(S, a + n - 1, b + n - 1)]; S, a, b = seq[-1]; L = [(S, a - n + 1, b - n + 1)] + L
    for (S0, _, r), (S1, c, _) in zip(L, L[1:]):
        p, q = (at(S0, r % (n - 1) if closed else r), at(S1, c % (n - 1) if closed else c)); T = c - r
        d0, d1 = max(.05, p[1] - BR), max(.05, q[1] - BR); td = T * d0 ** .8 / (d0 ** .8 + d1 ** .8 * 1.12)
        for f in range(int(np.floor(r)), int(np.ceil(c)) + 1):
            if not (r < f < c): continue
            g = f % (n - 1) if closed else f
            if not (0 <= g < n) or held[g] and not closed: continue
            u = (f - r) / T; x = p + (q - p) * u
            if f - r < td: k = (f - r) / td; y = BR + d0 * (1 - (.78 * k + .22 * k * k))
            else: k = (f - r - td) / (T - td); y = BR + d1 * (1.3 * k - .3 * k * k)
            B[g] = [x[0], y, x[2]]
    if closed: B[-1] = B[0]
    for f in range(n):
        if np.isnan(B[f, 0]): B[f] = B[f - 1] if f else G[seq[0][0]][0]
    A.ball = B; return A
def press(A, S, seq_frames, depth=.16):
    """Exaggerate wrist/arm pump so the palm follows the ball down then cushions it back."""
    P, nm = palm(A, S); return A
