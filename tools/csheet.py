import sys, numpy as np, cv2, anim as A, time
z = np.load('/tmp/rig.npz'); A.RIG = A.Rig(z['jh'], z['jt'])
import clips, mh
I = mh.IDX
BN = [(p, i) for i, p in enumerate(mh.PAR) if p >= 0 and not mh.NAMES[i][-1].isdigit() or 'Middle1' in mh.NAMES[i]]
def strip(a, name, cols=14, W=125, H=165, s=58):
    im = np.full((H * 2, W * cols, 3), 250, np.uint8); P = a.P(); idx = np.linspace(0, a.n - 1, cols).round().astype(int); rel = a.meta.get('release')
    if rel is not None: idx[np.argmin(abs(idx - rel))] = rel
    for q, f in enumerate(idx):
        for v in range(2):
            ox, oy = q * W + W // 2, v * H + H - 14; pr = lambda p: (int(ox + (-p[0] if v == 0 else p[2]) * s), int(oy - p[1] * s))
            cv2.line(im, (ox - 55, oy), (ox + 55, oy), (200, 200, 200), 1)
            for p, i in BN: n = mh.NAMES[i]; cv2.line(im, pr(P[f, p]), pr(P[f, i]), (40, 40, 220) if 'Right' in n else (200, 90, 20) if 'Left' in n else (60, 60, 60), 2, cv2.LINE_AA)
            cv2.circle(im, pr(P[f, I['Head']] + a.R[f, I['Head']] @ [0, .12, .02]), 7, (60, 60, 60), 1, cv2.LINE_AA)
            if a.ball is not None and (rel is None or f <= rel or name == 'rebound'): cv2.circle(im, pr(a.ball[f]), int(.12 * s), (0, 140, 255), -1, cv2.LINE_AA)
            cv2.putText(im, str(f) + ('*' if f == rel else ''), (q * W + 3, v * H + 12), 0, .35, (0, 0, 0), 1)
    cv2.putText(im, f"{name} n={a.n} {a.meta.get('speed', 0):.1f}m/s {np.round(a.meta.get('dir', [0, 0]), 1)}", (4, H - 2), 0, .42, (0, 0, 255), 1); return im
if __name__ == '__main__':
    t = time.time(); out = clips.all_(sys.argv[2:] or None); print(len(out), 'clips', round(time.time() - t, 1), 's'); L = [strip(a, k) for k, a in out.items()]
    for i in range(0, len(L), 8): cv2.imwrite(f'{sys.argv[1]}{i // 8}.png', np.vstack(L[i:i + 8]))
