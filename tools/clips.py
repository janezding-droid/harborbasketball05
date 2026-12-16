"""The Harbor League move set. Every entry returns an Anim; capture is the base, hands/ball/air time are authored on top."""
import numpy as np
from anim import *
import anim
C = {}
def clip(f): C[f.__name__.rstrip('_')] = f; return f
fr = np.arange
deg = np.radians
def cyc(n, ph=0): return np.cos(2 * np.pi * (np.arange(n) / (n - 1) + ph))
def arms_to(A, Lp, Rp, w=1., Ln=None, Rn=None, Lf=None, Rf=None):
    """Hands to points given in body space (facing +Z, relative to root xz)."""
    r = A.root * [1, 0, 1]
    if Lp is not None: hand(A, 'Left', np.asarray(Lp) + r, Ln, Lf, w, pole=(.7, -.6, -.4))
    if Rp is not None: hand(A, 'Right', np.asarray(Rp) + r, Rn, Rf, w, pole=(-.7, -.6, -.4))
    return A
def guard_arms(A, w=1.):
    n = A.n; s = cyc(n)[:, None] * .02; return arms_to(A, np.array([.52, 1.02, .42]) + s * [0, 1, 0], np.array([-.52, 1.02, .42]) - s * [0, 1, 0], w, (-.25, -.3, 1), (.25, -.3, 1), (.75, .25, .25), (-.75, .25, .25))

# ---------------------------------------------------------------- locomotion
@clip
def idle():
    a = get('16_03', 2, 26, n=61, face='mean'); drop(a, -.02); stance(a, .035); lean(a, 3 + 1.2 * cyc(a.n)); return loop(a, 20)
@clip
def tired():
    a = get('16_03', 2, 26, n=49, face='mean'); drop(a, -.12); stance(a, .07); lean(a, 44 + 3 * cyc(a.n)); P = a.P()
    for S, sg in (('Left', 1), ('Right', -1)): hand(a, S, P[:, I[S + 'Leg']] + np.array([sg * .01, .05, .065]), (0, -.35, -1), (-sg * .35, -1, .1), 1., pole=(sg, .1, -.3))
    return loop(a, 16)
@clip
def walk(): return loop(get('06_01', 50, 87, face='move'), 6)
@clip
def jog(): a = get('16_35', 15, 39, face='move'); lean(a, 5); return loop(a, 5)
@clip
def run(): a = get('102_10', 4, 23, face='move'); return roll(loop(a, 4), 10)
@clip
def back():
    a = get('06_06', 26, 58, face='mean'); a.ball = None; drop(a, -.09); lean(a, 8); guard_arms(a, .85); return loop(a, 6)
@clip
def slideL(): a = get('102_27', 18, 33, face='mean'); d = a.root[-1, 0] - a.root[0, 0]; a = a if d > 0 else flip(a); guard_arms(a, .55); return loop(a, 4)
@clip
def slideR(): a = slideL(); return flip(a)
@clip
def guard():
    a = get('102_24', 56, 70, n=43, face='mean'); drop(a, .03 + .012 * cyc(a.n)); lean(a, -14); guard_arms(a, .8); return loop(a, 14)
@clip
def guardup():
    a = guard(); drop(a, .05); r = a.root * [1, 0, 1]; hand(a, 'Right', np.array([-.20, 2.02, .40]) + r + .03 * np.c_[cyc(a.n), 0 * cyc(a.n), 0 * cyc(a.n)], (0, -.15, 1), (0, 1, .15), 1.); a.meta['loop'] = True; return a
# ---------------------------------------------------------------- dribbles (phase 0 = ball in the palm at its peak)
def drib(a, k, frac=.24, low=0.):
    loop(a, k); n = a.n - 1; return bounce(a, [('Right', -frac * n, frac * n)], closed=True)
def dribble_hand(a, side='Right', hi=1.0, lo=.70, x=.36, z=.40, w=.9, ph=0.):
    """Clean press-down / cushion-up cycle synced to the loop phase."""
    n = a.n; t = (np.arange(n) / (n - 1) + ph) % 1; y = lo + (hi - lo) * (.5 + .5 * np.cos(2 * np.pi * t)) ** .85; sg = 1 if side == 'Left' else -1
    p = np.stack([np.full(n, sg * x), y, z + .035 * np.sin(2 * np.pi * t)], 1); f = np.stack([np.full(n, -sg * .12), -.18 - .42 * np.sin(2 * np.pi * t), np.ones(n)], 1)
    return hand(a, side, p + a.root * [1, 0, 1], (-sg * .12, -1, .12), f, w, pole=(sg * .6, .1, -.9))
@clip
def dribIdle():
    a = get('06_13', 647, 661, n=18, face='mean'); loop(a, 6); lean(a, -9); dribble_hand(a, hi=.93, lo=.64, x=.42, z=.40); P = a.P(); hand(a, 'Left', np.array([.40, 1.12, .40]) + a.root * [1, 0, 1], (-.3, -.1, 1), (.35, .7, .6), .75); return bounce(a, [('Right', -4, 4)], closed=True)
@clip
def dribWalk(): a = get('06_02', 71, 101, n=28, face='move'); drop(a, -.05); lean(a, 7); loop(a, 6); dribble_hand(a, hi=1.10, lo=.80, x=.40, z=.42, w=.7); return bounce(a, [('Right', -6, 6)], closed=True)
@clip
def dribRun(): a = get('102_05', 4, 23, face='move'); loop(a, 4); dribble_hand(a, hi=1.16, lo=.80, x=.40, z=.60, w=.75); return bounce(a, [('Right', -4.4, 4.4)], closed=True)
@clip
def dribSide():      # travels to the character's right
    a = get('06_09', 12, 32, face='mean'); drop(a, -.08); lean(a, 5); loop(a, 5); dribble_hand(a, hi=1.02, lo=.70, x=.46, z=.36, w=.8); return bounce(a, [('Right', -4.6, 4.6)], closed=True)
@clip
def dribSideL():     # right-hand dribble travelling left
    a = flip(get('06_09', 12, 32, face='mean')); drop(a, -.08); lean(a, 5); loop(a, 5); dribble_hand(a, hi=1.02, lo=.70, x=.40, z=.40, w=1.); hand(a, 'Left', np.array([.42, 1.12, .34]) + a.root * [1, 0, 1], (-.3, -.1, 1), (.4, .6, .6), .8); return bounce(a, [('Right', -4.6, 4.6)], closed=True)
@clip
def dribBack(): a = get('06_06', 17, 48, n=25, face='mean'); drop(a, -.06); loop(a, 6); dribble_hand(a, hi=1.06, lo=.74, x=.42, z=.36, w=.8); return bounce(a, [('Right', -5.4, 5.4)], closed=True)
@clip
def hold():          # triple threat / inbounder
    a = get('102_29', 8, 14, n=43, face='mean'); lean(a, 4 + 1.5 * cyc(a.n)); loop(a, 14); r = a.root * [1, 0, 1]; two(a, r + np.array([-.13, 1.10, .36]) + .012 * np.c_[cyc(a.n, .25), cyc(a.n), 0 * cyc(a.n)], (1, .25, .1), up=(0, .45, 1)); return a

# ---------------------------------------------------------------- handles. start and end in the dribble pose
def settle(a, b0, b1, k=4):
    """Ease in from loop frame 0 of b0 and out to frame 0 of b1."""
    n = a.n; A0, A1 = C[b0]() if isinstance(b0, str) else b0, C[b1]() if isinstance(b1, str) else b1
    f = lambda L, i: (lambda q: (setattr(q, 'R', np.tile(L.R[i], (n, 1, 1, 1))), setattr(q, 'root', np.tile(L.root[i], (n, 1)) + a.root * [1, 0, 1]), q)[2])(Anim(np.zeros((n, 3)), np.zeros((n, NB, 3, 3))))
    a = mix(a, f(A0, 0), 1 - ss(np.arange(n), 0, k)); return mix(a, f(A1, 0), ss(np.arange(n), n - 1 - k, n - 1))
def hands(a, R=None, L=None, w=1.):
    n = a.n; r = a.root * [1, 0, 1]
    for S, q, sg in (('Right', R, -1), ('Left', L, 1)):
        if q is None: continue
        p = keys(n, *[(f, v[:3]) for f, v in q]); nm = keys(n, *[(f, v[3:6] if len(v) > 5 else (-sg * .15, -1, .1)) for f, v in q]); fg = keys(n, *[(f, v[6:9] if len(v) > 8 else (-sg * .15, -.25, 1)) for f, v in q]); hand(a, S, p + r, nm, fg, w, pole=(sg * .7, -.05, -.8))
    return a
DL = lambda: flip(C['dribIdle']())
@clip
def cross():         # hard low crossover right to left
    a = get('06_13', 168, 190, n=18, face='mean'); inplace(a); n = a.n; t = fr(n); s = ss(t, 2, 12); drop(a, -.13 * np.sin(np.pi * t / (n - 1))); stance(a, .07); a.root[:, 0] += -.10 * np.sin(np.pi * np.clip(t / 8, 0, 1)) + .16 * ss(t, 7, 17) - .06 * ss(t, 12, 17)
    lean(a, 14, roll=9 * np.sin(np.pi * np.clip(t / 8, 0, 1)) - 12 * np.sin(np.pi * np.clip((t - 6) / 11, 0, 1)), yaw=-14 * np.sin(np.pi * np.clip(t / 9, 0, 1)) + 16 * np.sin(np.pi * np.clip((t - 7) / 10, 0, 1)))
    a = settle(a, 'dribIdle', DL()); hands(a, [(0, (-.42, .93, .40)), (3, (-.50, .84, .40)), (6, (-.30, .60, .42, .75, -.65, .1)), (9, (-.16, .66, .42, .6, -.6, .5)), (17, (-.40, 1.10, .40, .3, -.1, 1, -.35, .7, .6))], [(0, (.40, 1.10, .38, -.3, -.1, 1, .35, .7, .6)), (6, (.34, .66, .42, -.75, -.6, .1)), (9, (.30, .58, .42, -.75, -.55, .1)), (12, (.40, .70, .40)), (17, (.42, .93, .40))])
    bounce(a, [('Right', 0, 6.2), ('Left', 9.6, 17)]); return a
@clip
def legs():          # between the legs
    a = get('06_13', 412, 432, n=18, face='mean'); inplace(a); n = a.n; t = fr(n); drop(a, -.10 * np.sin(np.pi * t / (n - 1))); lean(a, 12, yaw=-12 * np.sin(np.pi * np.clip(t / 10, 0, 1)), roll=5 * np.sin(np.pi * t / (n - 1)))
    a = settle(a, 'dribIdle', DL(), 4); hands(a, [(0, (-.42, .93, .40)), (3, (-.44, .80, .34)), (6, (-.26, .60, .16, .85, -.5, -.1)), (10, (-.30, .72, .34, .6, -.6, .4)), (17, (-.40, 1.10, .40, .3, -.1, 1, -.35, .7, .6))], [(0, (.40, 1.10, .38, -.3, -.1, 1, .35, .7, .6)), (6, (.30, .66, -.02, -.8, -.5, .2)), (10, (.28, .60, .0, -.85, -.45, .2)), (13, (.42, .74, .26)), (17, (.42, .93, .40))])
    bounce(a, [('Right', 0, 6.3), ('Left', 10, 17)]); return a
@clip
def behind():        # behind the back
    a = get('06_13', 604, 626, n=20, face='mean'); inplace(a); n = a.n; t = fr(n); drop(a, -.05 * np.sin(np.pi * t / (n - 1))); lean(a, 10, yaw=-22 * np.sin(np.pi * np.clip(t / 12, 0, 1)), roll=-7 * np.sin(np.pi * t / (n - 1)))
    a = settle(a, 'dribIdle', DL(), 4); hands(a, [(0, (-.42, .93, .40)), (4, (-.52, .92, .12)), (7, (-.40, .86, -.22, .75, -.5, -.1, .2, -.3, -1)), (10, (-.16, .80, -.34, .85, -.5, .1, .6, -.3, -.8)), (14, (-.42, .95, .02)), (19, (-.40, 1.10, .40, .3, -.1, 1, -.35, .7, .6))], [(0, (.40, 1.10, .38, -.3, -.1, 1, .35, .7, .6)), (9, (.50, .74, .05, -.75, -.6, .1)), (13, (.48, .64, .12, -.6, -.75, .1)), (19, (.42, .93, .40))])
    bounce(a, [('Right', 0, 10), ('Left', 13.4, 19)]); return a
@clip
def hesi():          # hesitation: rise, freeze the defender, then go
    a = C['dribIdle'](); i = np.round(np.linspace(0, 17, 20)).astype(int); a.R = a.R[i]; a.root = a.root[i]; a.ball = None; n = a.n; t = fr(n); b = np.sin(np.pi * np.clip(t / 13, 0, 1)); drop(a, .13 * b); lean(a, -12 * b, yaw=7 * b)
    leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.outer(b, [0, .05, .12])); hands(a, [(0, (-.42, .93, .40)), (4, (-.44, .80, .42)), (8, (-.44, .80, .42)), (12, (-.43, 1.14, .40)), (15, (-.43, 1.06, .42)), (19, (-.42, .93, .40))]); bounce(a, [('Right', 0, 3), ('Right', 9.5, 19)]); return a
@clip
def spin_():         # spin move, finishes with the ball in the left hand
    a = get('102_15', 4, 30, n=25, face=None); inplace(a); n = a.n; t = fr(n); f = a.R[:, 0] @ np.array([0, 0, 1.]); y = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); sgn = np.sign(y[-1] - y[0]); spin(a, -y + sgn * 2 * np.pi * ss(t, 3, 21) * 1.0); 
    if sgn < 0: a = flip(a)   # always turns the same way so the hands can be authored once
    a = settle(a, 'dribIdle', DL(), 5); P, _ = palm(a, 'Right'); Y = 2 * np.pi * ss(t, 3, 21); c, s = np.cos(Y), np.sin(Y)
    loc = keys(n, (0, (-.42, .93, .40)), (5, (-.40, .96, .34)), (12, (-.34, 1.02, .34)), (17, (-.25, .92, .42)), (24, (-.40, 1.10, .40))); w = np.stack([loc[:, 0] * c + loc[:, 2] * s, loc[:, 1], -loc[:, 0] * s + loc[:, 2] * c], 1); hand(a, 'Right', w + a.root * [1, 0, 1], None, None, ss(t, 0, 3) * .9 + .1)
    loc = keys(n, (0, (.40, 1.10, .38)), (14, (.34, 1.0, .34)), (20, (.42, .74, .40)), (24, (.42, .93, .40))); w = np.stack([loc[:, 0] * c + loc[:, 2] * s, loc[:, 1], -loc[:, 0] * s + loc[:, 2] * c], 1); hand(a, 'Left', w + a.root * [1, 0, 1], None, None, ss(t, 6, 14)); bounce(a, [('Right', 0, 16), ('Left', 21.2, 24)]); return a
@clip
def stepback():
    b = C['dribIdle'](); n = 20; t = fr(n); i = np.zeros(n, int); a = Anim(b.root[i].copy(), b.R[i].copy()); P = a.P(); j = np.sin(np.pi * np.clip((t - 5) / 9, 0, 1)); drop(a, -.10 * np.sin(np.pi * np.clip(t / 7, 0, 1)) - .12 * np.sin(np.pi * np.clip((t - 12) / 8, 0, 1))); a.root[:, 1] += .10 * j; a.root[:, 2] -= .05 * j
    leg(a, 'Left', P[:, I['LeftFoot']] + np.outer(j, [.02, .16, .16])); leg(a, 'Right', P[:, I['RightFoot']] + np.outer(np.sin(np.pi * np.clip((t - 7) / 9, 0, 1)), [-.03, .15, .20])); lean(a, 16 * np.sin(np.pi * np.clip(t / 7, 0, 1)) - 14 * j)
    r = a.root * [1, 0, 1]; hands(a, [(0, (-.42, .93, .40)), (3, (-.34, .72, .46)), (8, (-.28, .80, .46)), (12, (-.20, 1.02, .40, .7, -.5, .2))]); bounce(a, [('Right', 0, 3.2), ('Right', 9, 19)]); w = ss(t, 11, 15); B = a.ball * (1 - w)[:, None] + (r + keys(n, (0, (-.12, .95, .42)), (19, (-.12, 1.14, .38)))) * w[:, None]; c = a.copy(); two(c, B, (1, .2, 0), up=(0, .5, 1)); a = mix(a, c, w); a.ball = B; return a

# ---------------------------------------------------------------- jump shots
def jumpshot(t0, t1, rel, n, src_='124_05', speed=None):
    a = get(src_, times=np.linspace(t0, t1, n), face='at%d' % int(n * .5)); inplace(a, 'sway'); return a
def shoot_hands(a, g, rel, carry_=(-.10, 1.02, .34), setp=(-.10, 1.98, .17), fin=(-.15, 2.46, .42), hold_=0):
    """Dip -> set point over the brow -> wrist snap. Ball leaves on frame `rel`."""
    n = a.n; t = fr(n); P = a.P(); hd = P[:, I['Head']]; top = hd[rel, 1]; r = a.root * [1, 0, 1]; lift = P[:, I['Spine2'], 1] - P[0, I['Spine2'], 1]; base = P[0, I['Spine2'], 1]
    sh = P[:, I['RightArm']]; off = lambda y: y - 1.62     # authored heights are for an upright 2 m player
    S = (P[:, I['Spine2']] * [1, 0, 1]); b = keys(n, (0, np.array(carry_)), (g * .45, np.array(carry_) + [0, -.10, .02]), (g, np.array(setp) - [0, .30, -.10]), (g + (rel - g) * .6, np.array(setp)), (rel, np.array(fin)), (n - 1, np.array(fin))); ref = P[:, I['RightArm'], 1] * .5 + P[:, I['LeftArm'], 1] * .5
    b[:, 1] += ref - RIG.j[I['RightArm'], 1]; b += r * [1, 0, 1] + (P[:, I['Spine2']] - a.root) * [1, 0, 1] * .6
    q = ss(t, g * .6, g); up = np.stack([0 * t, .35 + .6 * q, .9 - 1.25 * q], 1); s = ss(t, g * .7, g + 1)
    # shooting hand rolls from the side to underneath/behind the ball, guide hand stays on the left
    snap = ss(t, rel - 2, rel + 2); nR = np.stack([.95 - .85 * s, .12 + .62 * s - .95 * snap, .05 + .62 * s + .1 * snap], 1); fR = np.stack([0 * t + .05, up[:, 1] - 1.05 * snap, up[:, 2] + 1.6 * snap], 1)
    after = ss(t, rel, rel + 3); pR = b - un(nR) * BR; ext = P[:, I['RightArm']] + un(np.array([-.02, .93, .34])) * .74; pR = pR * (1 - after)[:, None] + ext * after[:, None]; rest = ss(t, rel + 9 + hold_, n - 1)
    nl = np.array([-.97, .12, .2]); gw = 1 - ss(t, rel - 1, rel + 2); drift = P[:, I['LeftArm']] + np.array([.10, .42, .34]); pL = (b - un(nl) * BR) * gw[:, None] + drift * (1 - gw)[:, None]
    src_a = a.copy(); hand(a, 'Right', pR, nR, fR, 1, pole=(-.25, -.5, .8)); hand(a, 'Left', pL, (-.97, .1, .25), np.stack([0 * t, up[:, 1], up[:, 2] + .2], 1), 1, pole=(.8, -.5, .3)); a = mix(a, src_a, rest)
    a.ball = b; a.meta['release'] = rel; return a
@clip
def jumper():
    n = 42; rel = 16; a = get('124_05', times=np.r_[np.linspace(87, 103, rel + 1), np.linspace(103, 128, n - rel)[1:]], face='at10'); inplace(a, 'sway'); a.grip = {}; return shoot_hands(a, 9, rel)
@clip
def pullup():        # plant hard off the dribble, rise straight up
    n = 42; rel = 17; a = get('124_05', times=np.r_[np.linspace(79, 103, rel + 1), np.linspace(103, 128, n - rel)[1:]], face='at12'); inplace(a, 'sway'); t = fr(n); lean(a, 13 * np.sin(np.pi * np.clip(t / 10, 0, 1)) - 4 * ss(t, 9, 15)); return shoot_hands(a, 11, rel, carry_=(-.26, .92, .38))
@clip
def fade():
    n = 44; rel = 18; a = get('124_05', times=np.r_[np.linspace(85, 103, rel + 1), np.linspace(103, 130, n - rel)[1:]], face='at10'); inplace(a, 'sway'); t = fr(n); air = ss(t, 10, 16) * (1 - ss(t, 25, 32)); P = a.P()
    lean(a, -17 * air); a.root[:, 2] -= .0 * air; leg(a, 'Right', a.P()[:, I['RightFoot']] + np.outer(air, [0, .10, .34])); leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.outer(air, [0, .02, .14])); return shoot_hands(a, 10, rel, setp=(-.10, 2.0, .10), fin=(-.14, 2.50, .30))
@clip
def ft():            # free throw: bend, rise on the toes, hold the follow-through
    n = 66; rel = 24; a = get('124_04', times=np.r_[np.linspace(100, 131, rel + 1), np.linspace(131, 152, n - rel)[1:]], face='at20'); inplace(a, 'sway'); return shoot_hands(a, 14, rel, carry_=(-.06, 1.02, .34), hold_=16)
@clip
def ftready():       # settle at the line: eyes on the rim, breathing, ball on the hip
    a = get('124_04', 84, 100, n=49, face='mean'); inplace(a, 'sway'); drop(a, .05); lean(a, -36 + 2 * cyc(a.n)); loop(a, 14); r = a.root * [1, 0, 1]; two(a, r + np.array([-.04, 1.14, .34]) + .02 * np.c_[0 * cyc(a.n), cyc(a.n), 0 * cyc(a.n)], (1, .1, 0), up=(0, .5, 1)); return a
@clip
def ftdribble():     # two pounds before the shot
    a = C['dribIdle'](); drop(a, .10); lean(a, -10); i = np.r_[np.arange(17), np.arange(18)]; a.R = a.R[i]; a.root = a.root[i]; a.ball = a.ball[i]; a.ball = None; n = a.n; t = np.arange(n) / 17.; y = .80 + .16 * np.cos(2 * np.pi * t); hand(a, 'Right', np.stack([0 * t - .20, y, 0 * t + .46], 1) + a.root * [1, 0, 1], (.1, -1, .1), (.1, -.2, 1)); hand(a, 'Left', np.array([.22, 1.02, .42]) + a.root * [1, 0, 1], (-.6, -.5, .3), (0, .1, 1)); bounce(a, [('Right', 0, 4), ('Right', 13, 21), ('Right', 30, 34)]); return a
@clip
def pump():          # shot fake
    a = get('102_20', times=np.linspace(54, 84, 22), face='mean'); inplace(a, 'sway'); n = a.n; t = fr(n); P = a.P(); k = np.sin(np.pi * np.clip((t - 1) / 15, 0, 1)) ** 1.3; drop(a, -.10 + .06 * k); r = a.root * [1, 0, 1]
    two(a, r + np.stack([-.12 + 0 * k, 1.06 + .92 * k, .38 - .14 * k], 1), (1, .15, 0), up=np.stack([0 * k, .4 + .7 * k, 1 - .9 * k], 1)); return a
@clip
def floater():
    n = 36; rel = 15; a = get('124_06', times=np.r_[np.linspace(82, 102, rel + 1), np.linspace(102, 122, n - rel)[1:]], face='run15'); square(a, rel, .9); inplace(a); t = fr(n); return shoot_hands(a, 8, rel, carry_=(-.16, 1.1, .36), setp=(-.14, 1.92, .30), fin=(-.14, 2.40, .52))

# ---------------------------------------------------------------- at the rim
def finish_hand(a, rel, g0, path, off=None, nrm=(0, 1, .25), fng=(0, .25, 1)):
    """Two-hand gather into a one-hand finish. path: ball keys relative to shoulders' height, body space."""
    n = a.n; t = fr(n); P = a.P(); r = P[:, I['Spine2']] * [1, 0, 1]; b = keys(n, *path); b[:, 1] += P[:, [I['RightArm'], I['LeftArm']], 1].mean(1) - RIG.j[I['RightArm'], 1]; b += r; b[:, 1] = np.maximum(b[:, 1], .3)
    w2 = ss(t, 0, 2) * (1 - ss(t, g0, g0 + 4)); c = a.copy(); two(c, b, (1, .1, 0), up=(0, .6, .8)); o = a.copy(); hand(o, 'Right', b - un(np.array(nrm, float)) * BR, nrm, fng, 1, pole=(-.6, -.6, .1)); one = ss(t, g0, g0 + 4) * (1 - ss(t, rel + 3, rel + 10)); m = mix(a, o, one); m = mix(m, c, w2); m.ball = b; m.meta['release'] = rel; return m
def square(a, rel, k=1., lead=13):
    """Capture runs in at an angle; turn the hips back towards the rim while airborne."""
    z = a.R[:, I['Spine1']] @ np.array([0, 0, 1.]); y = np.unwrap(np.arctan2(z[:, 0], z[:, 2])); y = (y[rel] + np.pi) % (2 * np.pi) - np.pi; return spin(a, -y * k * ss(np.arange(a.n), rel - lead, rel - 2))
def LAY(n=44, rel=27, t0=64, k=.72): return square(get('124_06', times=np.r_[np.linspace(t0, 102, rel + 1), np.linspace(102, 121, n - rel)[1:]], face='run%d' % rel), rel, k)
@clip
def layup():
    a = LAY(); inplace(a); return finish_hand(a, 27, 18, [(0, (-.30, .95, .40)), (5, (-.12, 1.10, .36)), (14, (-.10, 1.34, .36)), (20, (-.16, 1.86, .34)), (27, (-.16, 2.44, .42)), (43, (-.16, 2.2, .4))])
@clip
def euro():          # long step right, then across the body to the left
    a = LAY(48, 31, 62); inplace(a); n = a.n; t = fr(n); s1 = np.sin(np.pi * np.clip((t - 2) / 13, 0, 1)); s2 = np.sin(np.pi * np.clip((t - 13) / 14, 0, 1)); lean(a, 6 * s1, roll=14 * s1 - 17 * s2, yaw=-16 * s1 + 18 * s2); P = a.P(); leg(a, 'Right', P[:, I['RightFoot']] + np.outer(s1, [-.20, 0, 0])); leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.outer(s2, [.20, 0, 0]))
    return finish_hand(a, 31, 22, [(0, (-.30, .95, .40)), (7, (-.42, 1.02, .34)), (14, (-.10, 1.52, .34)), (20, (.34, 1.25, .30)), (25, (.10, 1.86, .34)), (31, (-.10, 2.44, .42)), (47, (-.16, 2.2, .4))])
@clip
def spinlay():
    b = get('102_15', 4, 24, n=19, face=None); inplace(b); m = 19; t = fr(m); f = b.R[:, 0] @ np.array([0, 0, 1.]); y = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); sg = np.sign(y[-1] - y[0]); Y = 2 * np.pi * ss(t, 1, 17); spin(b, -y + sg * Y)
    if sg < 0: b = flip(b)
    a = LAY(34, 17, 82); inplace(a); k = 5; R = np.concatenate([b.R, a.R[k:]]); root = np.concatenate([b.root, a.root[k:]]); pa = np.concatenate([b.meta['path'], b.meta['path'][-1] + a.meta['path'][k:] - a.meta['path'][k]]); o = Anim(root, R); o.meta = dict(a.meta, path=pa); w = ss(t, 13, 18)
    for q in range(m):
        if w[q] > 0: j = max(0, k - (m - q)); o.R[q] = slerpR(o.R[q], a.R[j], w[q]); o.root[q] = o.root[q] * (1 - w[q]) + a.root[j] * w[q]
    o.follow(); n = o.n; rel = m + 17 - k; T = fr(n); Yf = 2 * np.pi * ss(T, 1, 17); loc = keys(n, (0, (-.30, .95, .36)), (4, (-.10, 1.10, .30)), (14, (-.05, 1.18, .30)), (m + 2, (-.12, 1.45, .34)), (m + 7, (-.16, 1.95, .34)), (rel, (-.16, 2.44, .42)), (n - 1, (-.16, 2.2, .4)))
    pth = [(int(q), tuple([loc[q, 0] * np.cos(Yf[q]) + loc[q, 2] * np.sin(Yf[q]), loc[q, 1], -loc[q, 0] * np.sin(Yf[q]) + loc[q, 2] * np.cos(Yf[q])])) for q in range(n)]
    P = o.P(); r = P[:, I['Spine2']] * [1, 0, 1]; bb = np.array([p[1] for p in pth]); bb[:, 1] += P[:, [I['RightArm'], I['LeftArm']], 1].mean(1) - RIG.j[I['RightArm'], 1]; bb += r; ax = np.stack([np.cos(Yf), 0 * Yf + .1, -np.sin(Yf)], 1); up = np.stack([np.sin(Yf) * .8, 0 * Yf + .6, np.cos(Yf) * .8], 1)
    c = o.copy()
    for S, sg in (('Left', 1), ('Right', -1)): nm = un(-ax * sg); hand(c, S, bb - nm * BR, nm, up, 1.)
    g0 = m + 5; e = o.copy(); hand(e, 'Right', bb - un(np.array([0, 1, .25])) * BR, (0, 1, .25), (0, .25, 1), 1, pole=(-.6, -.6, .1)); res = mix(o, e, ss(T, g0, g0 + 4) * (1 - ss(T, rel + 3, rel + 10))); res = mix(res, c, ss(T, 0, 3) * (1 - ss(T, g0, g0 + 4))); res.ball = bb; res.meta['release'] = rel; pa = np.r_[0, np.cumsum(np.linalg.norm(np.diff(res.meta['path'], axis=0), axis=1))]; res.meta['path'] = np.stack([0 * pa, pa], 1); return res
@clip
def reverse():       # under the rim, finish on the far side with the back to the hoop
    a = LAY(46, 29, 64); inplace(a); t = fr(a.n); tw = ss(t, 18, 30); spin(a, np.radians(-105) * tw); lean(a, -9 * tw)
    return finish_hand(a, 29, 19, [(0, (-.30, .95, .40)), (6, (-.12, 1.10, .36)), (15, (-.10, 1.34, .34)), (22, (-.26, 1.9, .20)), (29, (-.10, 2.46, -.10)), (45, (-.16, 2.2, 0))], nrm=(.1, .95, -.35), fng=(.2, .4, -.9))
def DUNK(n, rel, hang, t0=66, src_='124_06', land=121):
    """Run-up capture with an authored flight: rise, throw-down at `rel`, rim hang, drop."""
    ta = np.linspace(t0, 99, rel - 5); tb = np.linspace(99, 102.5, 6); th = np.linspace(102.5, 104.5, hang + 1)[1:]; tc = np.linspace(104.5, land, n - rel - hang)[1:]; t = np.r_[ta, tb[1:], th, tc][:n]; t = np.r_[t, np.full(n - len(t), land)]; a = square(get(src_, times=t, face='run%d' % rel), rel); inplace(a); return a
def slam(a, rel, hang, kind):
    n = a.n; t = fr(n); P = a.P(); r = P[:, I['Spine2']] * [1, 0, 1]; ys = P[:, [I['RightArm'], I['LeftArm']], 1].mean(1) - RIG.j[I['RightArm'], 1]; ho = ss(t, rel - 1, rel + 2) * (1 - ss(t, rel + hang, rel + hang + 5)); on = ss(t, rel + hang, rel + hang + 6)
    path = {'one': [(0, (-.30, .95, .40)), (6, (-.12, 1.12, .36)), (rel - 11, (-.16, 1.25, .34)), (rel - 5, (-.34, 1.98, .02)), (rel - 2, (-.26, 2.30, .22)), (rel, (-.18, 2.36, .48)), (n - 1, (-.18, 2.1, .5))],
            'two': [(0, (-.30, .95, .40)), (6, (0, 1.12, .36)), (rel - 11, (0, 1.3, .36)), (rel - 5, (0, 2.12, .04)), (rel - 2, (0, 2.34, .24)), (rel, (0, 2.36, .48)), (n - 1, (0, 2.1, .5))],
            'tomahawk': [(0, (-.30, .95, .40)), (6, (-.12, 1.12, .36)), (rel - 12, (-.18, 1.3, .34)), (rel - 7, (-.36, 2.1, -.05)), (rel - 4, (-.26, 1.96, -.30)), (rel - 2, (-.24, 2.30, .10)), (rel, (-.18, 2.36, .48)), (n - 1, (-.18, 2.1, .5))],
            'windmill': [(0, (-.30, .95, .40)), (5, (-.10, 1.12, .36)), (rel - 13, (-.30, .95, .34)), (rel - 10, (-.56, .95, -.10)), (rel - 6, (-.62, 1.75, -.34)), (rel - 3, (-.36, 2.36, -.02)), (rel, (-.18, 2.36, .48)), (n - 1, (-.18, 2.1, .5))]}[kind]
    b = keys(n, *path); b[:, 1] += ys; b += r; tuck = ss(t, rel - 8, rel - 2) * (1 - ss(t, rel + hang, rel + hang + 6)); lean(a, 16 * ss(t, rel - 3, rel + 1) * (1 - ss(t, rel + 3, rel + 9)) - 12 * np.sin(np.pi * np.clip((t - rel + 10) / 9, 0, 1)))
    sw = np.sin(np.pi * np.clip((t - rel) / (hang + 4), 0, 1)); leg(a, 'Right', a.P()[:, I['RightFoot']] + np.outer(tuck, [0, .26, -.10]) + np.outer(sw, [0, .05, .40])); leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.outer(tuck, [0, .14, -.22]) + np.outer(sw, [0, .04, .42]))
    g0 = rel - 13 if kind != 'two' else 999; rim = np.array([-.18 if kind != 'two' else 0, 2.30, .50]) + np.stack([0 * t, ys, 0 * t], 1) + r
    c = a.copy(); two(c, b, (1, .05, 0), up=(0, .7, .7)); res = a
    o = a.copy(); nr = keys(n, (0, (.6, .2, .5)), (max(1, rel - 5), (.1, .2, 1)), (rel - 1, (0, -.45, 1)), (rel + 1, (0, -1, .3)), (n - 1, (0, -1, .3))); hp = b - un(nr) * BR; hp = hp * (1 - ho)[:, None] + rim * ho[:, None]; hand(o, 'Right', hp, nr, (0, .75, .7), 1, pole=(-.7, .1, .3))
    if kind == 'two': hl = (b + [.10, 0, 0] - un(nr) * BR) * (1 - ho)[:, None] + (rim + [.15, 0, 0]) * ho[:, None]; hr = (b - [.10, 0, 0] - un(nr) * BR) * (1 - ho)[:, None] + (rim - [.15, 0, 0]) * ho[:, None]; o = a.copy(); hand(o, 'Right', hr, nr, (0, .75, .7), 1, pole=(-.8, .1, .2)); hand(o, 'Left', hl, nr, (0, .75, .7), 1, pole=(.8, .1, .2))
    w1 = ss(t, rel - 6 if kind == 'two' else g0, (rel - 3) if kind == 'two' else g0 + 4) * (1 - on); w2 = ss(t, 0, 3) * (1 - ss(t, rel - 6 if kind == 'two' else g0, rel - 3 if kind == 'two' else g0 + 4)); res = mix(a, o, w1); res = mix(res, c, w2); res.ball = b; res.meta.update(release=rel, hang=hang); return res
@clip
def dunk(): return slam(DUNK(56, 27, 9), 27, 9, 'one')
@clip
def dunk2(): return slam(DUNK(60, 27, 14), 27, 14, 'two')
@clip
def tomahawk(): return slam(DUNK(58, 28, 8), 28, 8, 'tomahawk')
@clip
def windmill(): return slam(DUNK(60, 29, 8), 29, 8, 'windmill')
@clip
def putback():       # two-foot gather under the rim, power dunk
    n = 48; rel = 18; a = get('16_03', times=np.r_[np.linspace(37, 51, 15), np.linspace(51, 55, 4)[1:], np.linspace(55, 57, 10)[1:], np.linspace(57, 80, n - 27)[1:]], face='mean'); inplace(a); return slam(a, rel, 8, 'two')

# ---------------------------------------------------------------- post game (clip faces AWAY from the rim; +Z = toward midcourt)
def postbase(n, push=0.):
    a = get('102_24', 56, 64, n=n, face='mean'); loop(a, max(4, n // 3)); drop(a, -.03); stance(a, .03); lean(a, -8 - 8 * push); return a
@clip
def postIdle():
    a = postbase(22); t = fr(a.n); lean(a, 0, yaw=10, roll=2 * cyc(a.n)); dribble_hand(a, hi=.92, lo=.62, x=.50, z=.36, w=1.); hand(a, 'Left', np.array([.42, 1.10, .10]) + a.root * [1, 0, 1], (-.2, 0, -1), (.5, .8, .1), .85); a.meta['loop'] = True; return bounce(a, [('Right', -5, 5)], closed=True)
@clip
def postPush():      # backing down: short power steps into the defender
    a = postbase(21, 1.); n = a.n; t = np.arange(n) / (n - 1) * 2 * np.pi; drop(a, -.05 - .02 * np.cos(2 * t)); P = a.P(); leg(a, 'Left', P[:, I['LeftFoot']] + np.stack([0 * t, .09 * np.maximum(np.sin(t), 0), .15 * np.cos(t)], 1)); leg(a, 'Right', a.P()[:, I['RightFoot']] + np.stack([0 * t, .09 * np.maximum(-np.sin(t), 0), -.15 * np.cos(t)], 1))
    lean(a, -5 + 5 * np.cos(2 * t), yaw=12); a.meta.update(speed=.15 * 4 / ((n - 1) / 30.), dir=[0, -.9]); dribble_hand(a, hi=.90, lo=.60, x=.52, z=.38, w=1.); hand(a, 'Left', np.array([.44, 1.10, .06]) + a.root * [1, 0, 1], (-.2, 0, -1), (.5, .8, .1), .85); return bounce(a, [('Right', -5, 5)], closed=True)
@clip
def hook():          # starts in the post stance, sweeps over the shoulder; rim is at -Z
    n = 42; rel = 20; a = get('124_06', times=np.r_[np.linspace(88, 102, rel + 1), np.linspace(102, 122, n - rel)[1:]], face='at12'); inplace(a); t = fr(n); spin(a, np.radians(np.interp(t, [0, 12, n - 1], [0, 90, 110]))); p = postbase(n); p.R = np.tile(p.R[:1], (n, 1, 1, 1)); p.root = np.tile(p.root[:1], (n, 1)); a = mix(p, a, ss(t, 1, 9)); P = a.P(); r = P[:, I['Spine2']] * [1, 0, 1]; ys = P[:, [I['RightArm'], I['LeftArm']], 1].mean(1) - RIG.j[I['RightArm'], 1]
    lean(a, 0, roll=-8 * np.sin(np.pi * np.clip((t - 6) / 20, 0, 1))); b = keys(n, (0, (-.46, .92, .34)), (4, (-.16, 1.05, .36)), (9, (.10, 1.15, .42)), (14, (.22, 1.7, .62)), (17, (.12, 2.22, .46)), (rel, (-.02, 2.46, .05)), (n - 1, (-.05, 2.3, -.1))); b[:, 1] += ys; b += r
    c = a.copy(); two(c, b, np.stack([np.cos(np.radians(np.interp(t, [0, 12, n - 1], [0, 90, 110]))), 0 * t + .1, -np.sin(np.radians(np.interp(t, [0, 12, n - 1], [0, 90, 110])))], 1), up=(.2, .7, .5)); o = a.copy(); nr = keys(n, (0, (0, .8, -.4)), (14, (0, .75, -.5)), (rel, (0, .1, -1)), (rel + 3, (0, -.7, -.8)), (n - 1, (0, -.7, -.8))); fr_ = keys(n, (0, (.6, .5, .6)), (14, (.3, .7, .6)), (rel, (0, 1, 0)), (rel + 3, (0, .3, -1)), (n - 1, (0, .3, -1))); hand(o, 'Right', b - un(nr) * BR, nr, fr_, 1, pole=(.2, -.2, 1)); w1 = ss(t, 9, 13) * (1 - ss(t, rel + 5, rel + 12)); res = mix(a, o, w1); res = mix(res, c, ss(t, 1, 4) * (1 - ss(t, 9, 13))); res.ball = b; res.meta['release'] = rel; return res
@clip
def dropstep(): a = C['spin'](); return a

# ---------------------------------------------------------------- passing / catching
@clip
def pass_():
    b = C['hold'](); n = 22; i = np.zeros(n, int); a = Anim(b.root[i].copy(), b.R[i].copy()); t = fr(n); k = np.sin(np.pi * np.clip((t - 2) / 14, 0, 1)); drop(a, -.06 * k); leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.stack([0 * t, .07 * np.sin(np.pi * np.clip((t - 1) / 6, 0, 1)), .26 * ss(t, 1, 7) * (1 - ss(t, 14, 21))], 1)); a.root[:, 2] += .12 * ss(t, 1, 8) * (1 - ss(t, 14, 21)); lean(a, 14 * k - 4); r = a.root * [1, 0, 1]; rel = 7
    bl = r + keys(n, (0, (-.12, 1.12, .34)), (3, (0, 1.30, .28)), (rel, (0, 1.40, .86)), (n - 1, (0, 1.40, .86))); w = 1 - ss(t, 13, 20); c = a.copy(); ot = ss(t, rel - 2, rel + 2)
    for S, sg in (('Left', 1), ('Right', -1)): nm = un(np.stack([-sg * (1 - .2 * ot), -.1 - .3 * ot, .15 + .8 * ot], 1)); hand(c, S, bl - nm * BR * np.array([1.25, 1, 1]), nm, np.stack([sg * .5 * ot, .5 - .3 * ot, .9 + 0 * t], 1), 1, pole=(sg * .8, -.4, -.2))
    a = mix(a, c, w); a.ball = bl; a.meta['release'] = rel; return a
@clip
def passOver():      # overhead outlet / inbound
    b = C['hold'](); n = 24; i = np.zeros(n, int); a = Anim(b.root[i].copy(), b.R[i].copy()); t = fr(n); lean(a, -14 * np.sin(np.pi * np.clip(t / 9, 0, 1)) + 14 * np.sin(np.pi * np.clip((t - 7) / 14, 0, 1))); r = a.root * [1, 0, 1]; rel = 10
    bl = r + keys(n, (0, (-.12, 1.12, .34)), (6, (0, 2.12, .0)), (rel, (0, 2.24, .55)), (n - 1, (0, 2.0, .7))); c = a.copy(); two(c, bl, (1, 0, 0), up=(0, .8, .5)); a = mix(a, c, 1 - ss(t, 15, 23)); a.ball = bl; a.meta['release'] = rel; return a
@clip
def passBounce():
    b = C['hold'](); n = 22; i = np.zeros(n, int); a = Anim(b.root[i].copy(), b.R[i].copy()); t = fr(n); drop(a, -.17 * np.sin(np.pi * np.clip(t / 20, 0, 1))); leg(a, 'Right', a.P()[:, I['RightFoot']] + np.outer(np.sin(np.pi * np.clip(t / 20, 0, 1)), [-.26, 0, .12])); lean(a, 18 * np.sin(np.pi * np.clip(t / 20, 0, 1)), roll=9 * np.sin(np.pi * np.clip(t / 20, 0, 1))); r = a.root * [1, 0, 1]; rel = 8
    bl = r + keys(n, (0, (-.12, 1.10, .34)), (3, (-.34, .86, .28)), (rel, (-.36, .72, .84)), (n - 1, (-.34, .7, .84))); c = a.copy(); hand(c, 'Right', bl - un(np.array([.2, -.3, 1])) * BR, (.2, -.3, 1), (0, .6, .5), 1, pole=(-.8, -.2, -.5)); a = mix(a, c, 1 - ss(t, 13, 20)); a.ball = bl; a.meta['release'] = rel; return a
@clip
def catch():
    b = C['hold'](); n = 16; i = np.zeros(n, int); a = Anim(b.root[i].copy(), b.R[i].copy()); t = fr(n); r = a.root * [1, 0, 1]; drop(a, -.05 * np.sin(np.pi * t / (n - 1))); bl = r + keys(n, (0, (0, 1.42, .62)), (4, (0, 1.36, .50)), (n - 1, (-.13, 1.10, .36))); two(a, bl, (1, .1, 0), up=(0, .8, .6)); return a

# ---------------------------------------------------------------- glass and defence
def JUMP(n, ap, t0=37, t1=72): return get('16_03', times=np.r_[np.linspace(t0, 54, ap + 1), np.linspace(54, t1, n - ap)[1:]], face='mean')
@clip
def rebound():       # two-hand snatch, chin it, elbows out
    n = 38; ap = 13; a = JUMP(n, ap); inplace(a); t = fr(n); P = a.P(); ys = P[:, [I['RightArm'], I['LeftArm']], 1].mean(1) - RIG.j[I['RightArm'], 1]; r = a.root * [1, 0, 1]; b = keys(n, (0, (0, 1.3, .35)), (6, (0, 1.9, .34)), (ap, (0, 2.42, .26)), (ap + 2, (0, 2.36, .24)), (ap + 8, (0, 1.40, .30)), (n - 1, (-.05, 1.24, .30))); b[:, 1] += ys; b += r
    leg(a, 'Left', a.P()[:, I['LeftFoot']] + np.outer(np.sin(np.pi * np.clip((t - 6) / 14, 0, 1)), [.12, .06, -.06])); leg(a, 'Right', a.P()[:, I['RightFoot']] + np.outer(np.sin(np.pi * np.clip((t - 6) / 14, 0, 1)), [-.12, .12, -.16])); op = 1 + .55 * (1 - ss(t, ap - 3, ap + 1)); w = ss(t, 1, 6); c = a.copy()
    for S, sg in (('Left', 1), ('Right', -1)): nm = np.array([-sg, 0, .12]); hand(c, S, b - un(nm) * (BR * op)[:, None], nm, (0, 1, .25), 1, pole=(sg, -.2, .1))
    a = mix(a, c, w); a.ball = b; a.meta['release'] = ap; return a
@clip
def boxout():        # low, wide, arms spread, hips back into the man
    a = get('102_24', 56, 64, n=31, face='mean'); drop(a, -.10 + .015 * cyc(a.n)); stance(a, .06); lean(a, -10, yaw=4 * cyc(a.n)); r = a.root * [1, 0, 1]; hand(a, 'Left', np.array([.72, 1.36, .02]) + r, (-.1, .1, 1), (.75, .6, 0), .95, pole=(.3, -1, -.2)); hand(a, 'Right', np.array([-.72, 1.36, .02]) + r, (.1, .1, 1), (-.75, .6, 0), .95, pole=(-.3, -1, -.2)); return loop(a, 10)
@clip
def block():
    n = 34; ap = 12; a = JUMP(n, ap, 39, 70); inplace(a); t = fr(n); P = a.P(); r = a.root * [1, 0, 1]; ys = P[:, I['RightArm'], 1] - RIG.j[I['RightArm'], 1]; p = keys(n, (0, (-.30, 1.2, .3)), (6, (-.24, 2.1, .05)), (ap - 1, (-.20, 2.44, .20)), (ap + 3, (-.06, 2.22, .62)), (ap + 8, (.10, 1.6, .6)), (n - 1, (-.4, 1.1, .4))); p[:, 1] += ys; c = a.copy(); hand(c, 'Right', p + r, (0, -.2, 1), (0, 1, .2), 1, pole=(-.8, 0, -.1)); hand(c, 'Left', np.array([.42, 1.5, .34]) + r + np.stack([0 * t, ys, 0 * t], 1), (-.2, -.6, .6), (.4, .4, .8), .8); lean(a, 0); a = mix(a, c, ss(t, 0, 4) * (1 - ss(t, 20, 32))); a.meta['release'] = ap; return a
@clip
def contest():       # closeout hop with a hand in the face
    n = 30; ap = 11; a = JUMP(n, ap, 42, 70); inplace(a); drop(a, 0); t = fr(n); r = a.root * [1, 0, 1]; P = a.P(); ys = P[:, I['RightArm'], 1] - RIG.j[I['RightArm'], 1]; c = a.copy(); up = np.stack([0 * t, ys, 0 * t], 1); hand(c, 'Right', np.array([-.20, 2.36, .34]) + r + up, (0, 0, 1), (0, 1, .1), 1); hand(c, 'Left', np.array([.44, 1.60, .40]) + r + up, (-.1, 0, 1), (.3, .9, .2), .9); a = mix(a, c, ss(t, 1, 6) * (1 - ss(t, 19, 28))); a.meta['release'] = ap; return a
@clip
def steal():
    b = C['guard'](); n = 20; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = np.sin(np.pi * np.clip(t / 16, 0, 1)); leg(a, 'Right', a.P()[:, I['RightFoot']] + np.outer(k, [.04, 0, .30]) + np.outer(np.sin(np.pi * np.clip(t / 7, 0, 1)), [0, .07, 0])); a.root[:, 2] += .16 * k; a.root[:, 1] -= .05 * k; P = a.P(); lean(a, 20 * k, yaw=24 * k); r = a.root * [1, 0, 1]; p = keys(n, (0, (-.5, 1.0, .4)), (4, (-.46, .80, .50)), (8, (-.05, .92, .92)), (12, (.22, 1.05, .74)), (n - 1, (-.5, 1.02, .42))); hand(a, 'Right', p + r, (.6, .6, .3), (.3, .1, 1), 1, pole=(-.7, 0, -.7)); a.meta['release'] = 8; return a
@clip
def screen_():
    a = get('102_24', 56, 64, n=31, face='mean'); drop(a, .08 + .01 * cyc(a.n)); stance(a, .03); lean(a, -14); r = a.root * [1, 0, 1]; hand(a, 'Left', np.array([-.04, .98, .24]) + r, (0, .1, -1), (-.9, -.35, 0), 1, pole=(1, -.2, 0)); hand(a, 'Right', np.array([.05, 1.04, .27]) + r, (0, .1, -1), (.9, -.35, 0), 1, pole=(-1, -.2, 0)); return loop(a, 10)

# ---------------------------------------------------------------- contact
@clip
def bump():          # ball handler takes a shoulder and staggers
    b = C['dribWalk'](); i = np.r_[np.arange(0, 22)]; a = Anim(b.root[i].copy(), b.R[i].copy()); n = a.n; t = fr(n); k = np.exp(-t / 7.) * np.sin(np.clip(t / 5, 0, 1) * np.pi / 2); drop(a, -.10 * k); lean(a, -20 * k, yaw=-26 * k, roll=14 * k); P = a.P(); hand(a, 'Left', np.array([.56, 1.34, .30]) + a.root * [1, 0, 1], (-.2, -.5, .8), (.7, .5, .3), .85 * k); dribble_hand(a, hi=1.0, lo=.70, x=.44, z=.34, w=.9, ph=0); bounce(a, [('Right', 0, 5), ('Right', 16, 21)]); return a
@clip
def recoil():        # defender absorbs the hit with the chest
    b = C['guard'](); n = 20; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = np.exp(-t / 6.) * np.sin(np.clip(t / 4, 0, 1) * np.pi / 2) * 1.2; drop(a, -.07 * k); a.root[:, 2] -= .14 * k; lean(a, -24 * k, yaw=10 * k); P = a.P(); leg(a, 'Right', P[:, I['RightFoot']] + np.stack([0 * t, .10 * np.sin(np.pi * np.clip((t - 2) / 8, 0, 1)), -.28 * ss(t, 2, 10) * (1 - ss(t, 14, 19))], 1)); r = a.root * [1, 0, 1]; hand(a, 'Left', np.array([.62, 1.5, .34]) + r, (-.2, -.3, 1), (.5, .8, .2), .9 * k.clip(0, 1)); hand(a, 'Right', np.array([-.62, 1.5, .34]) + r, (.2, -.3, 1), (-.5, .8, .2), .9 * k.clip(0, 1)); return a
def poseA(root, pitch, hipL, kneeL, hipR, kneeR, spine=0, roll=0, yaw=0):
    """Single authored pose as rotation matrices (degrees, +hip = thigh forward)."""
    R = np.tile(np.eye(3), (1, NB, 1, 1)); e = lambda x, y=0, z=0: Ro.from_euler('yxz', [y, x, z], degrees=True).as_matrix(); H = e(pitch, yaw, roll); R[0, :] = H
    for S, h, k, sg in (('Left', hipL, kneeL, 1), ('Right', hipR, kneeR, -1)): R[0, I[S + 'UpLeg']] = H @ e(-h, 0, 0) @ RIG.A[S + 'UpLeg']; R[0, I[S + 'Leg']] = H @ e(-h + k) @ RIG.A[S + 'Leg']; R[0, I[S + 'Foot']] = R[0, I[S + 'ToeBase']] = H @ e(-h + k - 5) @ RIG.A[S + 'Foot']
    for nme, f in (('Spine', .4), ('Spine1', .7), ('Spine2', 1), ('Neck', 1), ('Head', .8)): R[0, I[nme]] = H @ e(spine * f)
    for S, sg in (('Left', 1), ('Right', -1)):
        R[0, I[S + 'Shoulder']] = R[0, I['Spine2']]
        for k in ('Arm', 'ForeArm', 'Hand'): R[0, I[S + k]] = R[0, I['Spine2']] @ e(0, 0, -sg * 72) @ RIG.A[S + k]
    return Anim(np.array([root], float), R)
def seq(n, *ks):
    """Blend authored poses/clips on keys (frame, Anim, index)."""
    fs = [k[0] for k in ks]; a = Anim(np.zeros((n, 3)), np.zeros((n, NB, 3, 3)))
    for t in range(n):
        i = max(0, min(len(ks) - 2, int(np.searchsorted(fs, t, 'right')) - 1)); w = ss(t, fs[i], fs[i + 1]); A, p = ks[i][1], ks[i][2]; B, q = ks[i + 1][1], ks[i + 1][2]; a.R[t] = slerpR(A.R[p], B.R[q], w); a.root[t] = A.root[p] * (1 - w) + B.root[q] * w
    return a.follow()
def floorfix(a):
    P = a.P(); 
    for k in ('Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'):
        pad = dict(Hips=.13, Spine2=.16, Head=.10, LeftLeg=.07, RightLeg=.07).get(k, .05); low = np.maximum(pad - P[:, I[k], 1], 0); a.root[:, 1] += low; P = a.P()
    return ground(a, 0.)
@clip
def fall():          # charge drawn: knocked onto the back, slide, get up
    g = C['guard'](); n = 72; off = poseA((0, .72, -.35), -32, 42, 70, 30, 60, -10); sit = poseA((0, .17, -.62), -42, 62, 84, 50, 78, -8); lie = poseA((0, .13, -.85), -78, 62, 74, 40, 66, -2); up1 = poseA((0, .18, -.80), -22, 70, 100, 62, 92, 22); kn = poseA((0, .52, -.62), 24, 96, 104, 12, 92, 12)
    a = seq(n, (0, g, 0), (6, off, 0), (12, sit, 0), (18, lie, 0), (32, lie, 0), (44, up1, 0), (56, kn, 0), (71, g, 0)); r = a.root * [1, 0, 1]; t = fr(n); w = ss(t, 2, 9) * (1 - ss(t, 58, 70))
    Lp = keys(n, (0, (.5, 1.0, .4)), (6, (.62, 1.12, .12)), (12, (.50, .05, -.30)), (18, (.62, .05, -.30)), (32, (.60, .05, -.30)), (44, (.40, .05, -.30)), (56, (.36, .60, .36)), (71, (.5, 1.0, .4))); hand(a, 'Left', Lp + r, (0, -1, 0), (.5, 0, -.6), w, pole=(.8, .3, -.4)); hand(a, 'Right', Lp * [-1, 1, 1] + r, (0, -1, 0), (-.5, 0, -.6), w, pole=(-.8, .3, -.4)); return floorfix(a)
@clip
def stumble():       # ankle breaker: feet tangle, one hand down, recover
    g = C['guard'](); n = 46; s1 = poseA((-.12, .80, .02), 22, 46, 64, 4, 40, 10, roll=20, yaw=14); s2 = poseA((-.30, .50, -.05), 30, 92, 104, 18, 78, 14, roll=24, yaw=24); a = seq(n, (0, g, 0), (8, s1, 0), (17, s2, 0), (26, s2, 0), (45, g, 0)); t = fr(n); r = a.root * [1, 0, 1]; w = ss(t, 3, 12) * (1 - ss(t, 26, 40)); hand(a, 'Left', np.array([.30, .05, .42]) + r, (0, -1, 0), (.2, 0, 1), w * ss(t, 8, 16), pole=(.8, .3, -.2)); hand(a, 'Right', np.array([-.74, 1.15, .05]) + r, (0, -1, .2), (-.9, .2, .2), w, pole=(-.2, -1, -.2)); P = a.P(); return floorfix(a)
@clip
def crash():         # full ankle breaker: lands on the seat
    g = C['guard'](); n = 60; s1 = poseA((.10, .74, -.10), -14, 60, 80, 10, 50, 4, roll=-14); sit = poseA((.16, .16, -.42), -30, 66, 80, 54, 72, 6); kn = poseA((.05, .52, -.30), 24, 96, 104, 12, 92, 12); a = seq(n, (0, g, 0), (8, s1, 0), (15, sit, 0), (32, sit, 0), (45, kn, 0), (59, g, 0)); t = fr(n); r = a.root * [1, 0, 1]; w = ss(t, 3, 10) * (1 - ss(t, 46, 58)); hand(a, 'Left', np.array([.40, .05, -.34]) + r, (0, -1, 0), (.5, 0, -.6), w * ss(t, 8, 15) * (1 - ss(t, 34, 44)), pole=(.8, .4, -.3)); hand(a, 'Right', np.array([-.40, .05, -.34]) + r, (0, -1, 0), (-.5, 0, -.6), w * ss(t, 8, 15) * (1 - ss(t, 34, 44)), pole=(-.8, .4, -.3)); return floorfix(a)

# ---------------------------------------------------------------- emotion, bench, officials
@clip
def fist():          # pump and roar
    b = C['idle'](); n = 50; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 2, 9) * (1 - ss(t, 38, 49)); p = np.sin(np.pi * np.clip((t - 10) / 7, 0, 1)) + np.sin(np.pi * np.clip((t - 19) / 7, 0, 1)) + np.sin(np.pi * np.clip((t - 28) / 7, 0, 1)); drop(a, -.10 * k - .04 * p); stance(a, .08, k); lean(a, 8 * k + 10 * p, yaw=-8 * k); r = a.root * [1, 0, 1]; hand(a, 'Right', np.stack([0 * t - .30, 1.52 - .30 * p, 0 * t + .34], 1) + r, (.9, 0, -.2), (0, .9, .4), k, pole=(-.6, -.8, -.2)); hand(a, 'Left', np.stack([0 * t + .34, 1.16 - .05 * p, 0 * t + .28], 1) + r, (-.9, 0, -.2), (0, .3, 1), k, pole=(.8, -.6, -.4)); a.grip = {'L': 'fist', 'R': 'fist'}; return a
@clip
def raise_():        # arms up to the crowd
    b = C['idle'](); n = 56; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 2, 12) * (1 - ss(t, 44, 55)); w = np.sin(t * .55) * .06; lean(a, -11 * k); r = a.root * [1, 0, 1]; hand(a, 'Right', np.stack([0 * t - .46, 2.22 + w, 0 * t + .06], 1) + r, (0, .4, 1), (-.2, 1, 0), k, pole=(-1, 0, -.1)); hand(a, 'Left', np.stack([0 * t + .46, 2.22 + w, 0 * t + .06], 1) + r, (0, .4, 1), (.2, 1, 0), k, pole=(1, 0, -.1)); return a
@clip
def leap():          # jumping celebration
    n = 44; a = JUMP(n, 14, 38, 74); inplace(a); t = fr(n); r = a.root * [1, 0, 1]; ys = a.P()[:, I['RightArm'], 1] - RIG.j[I['RightArm'], 1]; k = ss(t, 3, 11) * (1 - ss(t, 30, 43)); up = np.stack([0 * t, ys, 0 * t], 1); hand(a, 'Right', np.array([-.30, 2.42, .10]) + r + up, (.6, 0, .6), (0, 1, 0), k); hand(a, 'Left', np.array([.40, 2.24, .12]) + r + up, (-.6, 0, .6), (0, 1, 0), k); a.grip = {'L': 'fist', 'R': 'fist'}; return a
@clip
def high5():
    b = C['idle'](); n = 34; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 0, 10) * (1 - ss(t, 18, 32)); lean(a, 5 * k, yaw=16 * k); r = a.root * [1, 0, 1]; hand(a, 'Right', keys(n, (0, (-.3, 1.4, .2)), (6, (-.34, 2.02, .16)), (13, (-.14, 2.02, .52)), (33, (-.3, 1.2, .3))) + r, (0, 0, 1), (0, 1, .1), k); return a
@clip
def clap():
    b = C['idle'](); n = 21; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = np.arange(n) / (n - 1); s = .035 + .12 * (.5 - .5 * np.cos(4 * np.pi * t)); r = a.root * [1, 0, 1]; 
    for S, sg in (('Left', 1), ('Right', -1)): hand(a, S, np.stack([sg * s, 0 * t + 1.36, 0 * t + .42], 1) + r, (-sg, 0, 0), (sg * .1, .65, .75), 1, pole=(sg, -.6, -.1))
    return loop(a, 5)
@clip
def dejected():      # hands on hips / head down after a loss
    b = C['idle'](); a = b.copy(); lean(a, 13 + 1.5 * cyc(a.n)); P = a.P(); r = a.root; hand(a, 'Left', r + np.array([.185, .06, .03]), (-1, -.1, 0), (.1, -.5, .8), 1, pole=(1, 0, -.5)); hand(a, 'Right', r + np.array([-.185, .06, .03]), (1, -.1, 0), (-.1, -.5, .8), 1, pole=(-1, 0, -.5)); a.R[:, I['Head']] = Ro.from_euler('x', 22, degrees=True).as_matrix() @ a.R[:, I['Head']]; return a
def SIT(n, lean_=12):
    p = poseA((0, .545, -.02), -4, 80, 82, 78, 84, lean_); p.R = np.tile(p.R, (n, 1, 1, 1)); p.root = np.tile(p.root, (n, 1)); t = cyc(n); lean(p, 1.5 * t); P = p.P(); 
    for S, sg in (('Left', 1), ('Right', -1)): leg(p, S, np.array([sg * .20, RIG.ankle, .44]))
    return p.follow()
@clip
def sit():
    a = SIT(61, 22); P = a.P(); 
    for S, sg in (('Left', 1), ('Right', -1)): hand(a, S, P[:, I[S + 'Leg']] + np.array([-sg * .03, .075, -.06]), (0, -1, 0), (-sg * .3, -.15, 1), 1, pole=(sg, .2, -.6))
    a.meta['loop'] = True; return a
@clip
def sitclap():
    a = SIT(21, 6); n = 21; t = np.arange(n) / (n - 1); s = .035 + .10 * (.5 - .5 * np.cos(4 * np.pi * t)); P = a.P(); y = P[:, I['Spine2'], 1]
    for S, sg in (('Left', 1), ('Right', -1)): hand(a, S, np.stack([sg * s, y + .02, P[:, I['Spine2'], 2] + .40], 1), (-sg, 0, 0), (sg * .1, .6, .8), 1, pole=(sg, -.6, -.1))
    a.meta['loop'] = True; return a
@clip
def refThree():      # both arms straight up
    b = C['idle'](); n = 46; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 0, 8) * (1 - ss(t, 34, 45)); r = a.root * [1, 0, 1]; hand(a, 'Right', np.array([-.26, 2.5, .05]) + r, (.2, 0, 1), (0, 1, 0), k); hand(a, 'Left', np.array([.26, 2.5, .05]) + r, (-.2, 0, 1), (0, 1, 0), k); return a
@clip
def refFoul():       # fist up, then point
    b = C['idle'](); n = 56; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 0, 7) * (1 - ss(t, 46, 55)); r = a.root * [1, 0, 1]; hand(a, 'Right', np.array([-.22, 2.46, .02]) + r, (0, 0, 1), (0, 1, 0), k * (1 - ss(t, 24, 30)) + 1e-4); k2 = ss(t, 24, 31) * (1 - ss(t, 46, 55)); hand(a, 'Right', np.array([-.40, 1.55, .72]) + r, (0, -1, 0), (-.2, 0, 1), k2); a.grip = {'R': 'fist'}; return a
@clip
def refCharge():     # hand behind the head, other arm points up court
    b = C['idle'](); n = 56; a = Anim(b.root[:n].copy(), b.R[:n].copy()); t = fr(n); k = ss(t, 0, 8) * (1 - ss(t, 46, 55)); r = a.root * [1, 0, 1]; hand(a, 'Right', np.array([-.12, 1.82, -.12]) + r, (.2, 0, 1), (.8, .5, 0), k, pole=(-1, .3, .1)); hand(a, 'Left', np.array([.66, 1.58, .45]) + r, (0, -1, 0), (.8, 0, .6), k * ss(t, 14, 22)); return a
@clip
def kneel():         # baseline photographer
    p = poseA((0, .50, -.05), 8, 92, 96, 6, 92, 6); n = 41; p.R = np.tile(p.R, (n, 1, 1, 1)); p.root = np.tile(p.root, (n, 1)); lean(p, 2 * cyc(n), yaw=3 * cyc(n, .25)); P = p.P(); e = P[:, I['Head']] + np.array([0, .06, .20]); hand(p, 'Left', e + [.04, -.07, .10], (0, 1, -.2), (-.6, .2, .7), 1, pole=(.5, -1, .2)); hand(p, 'Right', e + [-.10, -.03, .02], (1, 0, .2), (.2, .5, .8), 1, pole=(-.6, -1, 0)); p.meta['loop'] = True; return floorfix(p)
def all_(only=None):
    out = {}
    for k, f in C.items():
        if only and k not in only: continue
        a = f()
        if k not in ('tired', 'dejected', 'fall', 'stumble', 'crash', 'reverse'):   # eyes up: level the head towards the body's heading
            h = a.R[:, I['Head']]; z = h @ np.array([0, 0, 1.]); yaw = np.arctan2(z[:, 0], z[:, 2]); L = Ro.from_euler('yx', np.stack([yaw, np.full(a.n, np.radians(4))], 1)).as_matrix(); a.R[:, I['Head']] = slerpR(h, L, .72); a.R[:, I['Neck']] = slerpR(a.R[:, I['Neck']], slerpR(a.R[:, I['Spine2']], L, .6), .6)
        out[k] = a.follow()
    return out
