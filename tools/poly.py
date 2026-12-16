"""Small polygon-mesh kit: several shapes share one topology, so every body type gets matching clothes."""
import numpy as np
class Mesh:
    def __init__(s, V, W, F, UV=None, tag=None):
        s.V = np.asarray(V, float)      # (shapes, verts, 3)
        s.W = np.asarray(W, float); s.F = [list(f) for f in F]
        s.UV = [list(map(tuple, u)) for u in UV] if UV is not None else [[(0, 0)] * len(f) for f in s.F]
        s.tag = list(tag) if tag is not None else [0] * len(s.F)
    def copy(s): return Mesh(s.V.copy(), s.W.copy(), s.F, s.UV, s.tag)
    def keep(s, mask):
        k = [i for i, m in enumerate(mask) if m]
        s.F = [s.F[i] for i in k]; s.UV = [s.UV[i] for i in k]; s.tag = [s.tag[i] for i in k]
        return s.compact()
    def compact(s):
        used = np.unique(np.concatenate(s.F)) if s.F else np.zeros(0, int); m = np.full(s.V.shape[1], -1); m[used] = np.arange(len(used))
        s.V = s.V[:, used]; s.W = s.W[used]; s.F = [[int(m[i]) for i in f] for f in s.F]; s.used = used; return s
    def split(s, f, side=None):
        """Cut polygons where scalar f (per vertex) crosses zero. side=+1/-1 keeps that half only; returns face signs."""
        f = np.asarray(f, float).copy(); f[np.abs(f) < 1e-6] = 1e-6
        edge = {}; NV = []; NW = []; n0 = s.V.shape[1]
        F, U, T, S = [], [], [], []
        def cut(a, b):
            k = (a, b) if a < b else (b, a)
            if k not in edge:
                a, b = k; t = f[a] / (f[a] - f[b]); t = min(.97, max(.03, t))
                edge[k] = n0 + len(NV); NV.append(s.V[:, a] * (1 - t) + s.V[:, b] * t); NW.append(s.W[a] * (1 - t) + s.W[b] * t)
            return edge[k]
        for fa, uv, tg in zip(s.F, s.UV, s.tag):
            sg = [f[i] > 0 for i in fa]
            if all(sg) or not any(sg): F.append(fa); U.append(uv); T.append(tg); S.append(1 if sg[0] else -1); continue
            P = {True: [], False: []}; Q = {True: [], False: []}
            for q in range(len(fa)):
                a, b = fa[q], fa[(q + 1) % len(fa)]; ua, ub = uv[q], uv[(q + 1) % len(fa)]
                P[sg[q]].append(a); Q[sg[q]].append(ua)
                if sg[q] != sg[(q + 1) % len(fa)]:
                    c = cut(a, b); t = abs(f[a]) / (abs(f[a]) + abs(f[b])); uc = (ua[0] * (1 - t) + ub[0] * t, ua[1] * (1 - t) + ub[1] * t)
                    for z in (True, False): P[z].append(c); Q[z].append(uc)
            for z in (True, False):
                if len(P[z]) >= 3: F.append(P[z]); U.append(Q[z]); T.append(tg); S.append(1 if z else -1)
        if NV: s.V = np.concatenate([s.V, np.stack(NV, 1)], 1); s.W = np.concatenate([s.W, np.array(NW)])
        s.F, s.UV, s.tag = F, U, T; S = np.array(S)
        if side: s.keep(S == side); return s
        return S
    def edges(s):
        c = {}
        for f in s.F:
            for a, b in zip(f, f[1:] + f[:1]): k = (min(a, b), max(a, b)); c[k] = c.get(k, 0) + 1
        return c
    def nbr(s):
        import scipy.sparse as sp
        e = s.edges(); k = np.array(list(e)); n = s.V.shape[1]; cnt = np.array(list(e.values()))
        b = np.zeros(n, bool); b[k[cnt == 1].ravel()] = True
        A = sp.coo_matrix((np.ones(len(k)), (k[:, 0], k[:, 1])), (n, n)); A = (A + A.T).tocsr()
        B = sp.coo_matrix((np.ones((cnt == 1).sum()), (k[cnt == 1][:, 0], k[cnt == 1][:, 1])), (n, n)); B = (B + B.T).tocsr()
        # boundary vertices only average along the boundary, so hems stay clean
        D = sp.diags((~b).astype(float)) @ A + B; d = np.asarray(D.sum(1)).ravel(); d[d == 0] = 1
        return sp.diags(1 / d) @ D, b
    def smooth(s, n=1, k=.5, mask=None, border=True, weights=False):
        L, b = s.nbr(); m = np.full(s.V.shape[1], k) if mask is None else np.asarray(mask) * k
        if not border: m = m * ~b
        for _ in range(n):
            for q in range(len(s.V)): s.V[q] += (L @ s.V[q] - s.V[q]) * m[:, None]
            if weights: s.W += (L @ s.W - s.W) * m[:, None]
        return s
    def normals(s):
        N = np.zeros_like(s.V)
        for f in s.F:
            for q in range(1, len(f) - 1):
                a, b, c = f[0], f[q], f[q + 1]; n = np.cross(s.V[:, b] - s.V[:, a], s.V[:, c] - s.V[:, a])
                for i in (a, b, c): N[:, i] += n
        return N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12)
    def subdivide(s):
        """Linear 1-to-4 subdivision (quads) keeping UVs."""
        n0 = s.V.shape[1]; em = {}; NV, NW, F, U, T = [], [], [], [], []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in em: em[k] = n0 + len(NV); NV.append((s.V[:, a] + s.V[:, b]) / 2); NW.append((s.W[a] + s.W[b]) / 2)
            return em[k]
        for f, u, t in zip(s.F, s.UV, s.tag):
            n = len(f); m = [mid(f[q], f[(q + 1) % n]) for q in range(n)]; c = n0 + len(NV)
            NV.append(s.V[:, f].mean(1)); NW.append(s.W[f].mean(0)); u = np.array(u); um = (u + np.roll(u, -1, 0)) / 2; uc = u.mean(0)
            for q in range(n): F.append([f[q], m[q], c, m[q - 1]]); U.append([tuple(u[q]), tuple(um[q]), tuple(uc), tuple(um[q - 1])]); T.append(t)
        s.V = np.concatenate([s.V, np.stack(NV, 1)], 1); s.W = np.concatenate([s.W, np.array(NW)]); s.F, s.UV, s.tag = F, U, T; return s
    def hem(s, depth=.012):
        """Fold every open border inward so cloth has visible thickness."""
        N = s.normals(); e = s.edges(); n0 = s.V.shape[1]; mp = {}; NV = []; NW = []
        L, b = s.nbr(); inward = s._into(b)
        for f, u, t in list(zip(s.F, s.UV, s.tag)):
            for q, (a, c) in enumerate(zip(f, f[1:] + f[:1])):
                if e[(min(a, c), max(a, c))] != 1: continue
                for i in (a, c):
                    if i not in mp: mp[i] = n0 + len(NV); NV.append(s.V[:, i] - N[:, i] * .005 + inward[:, i] * depth); NW.append(s.W[i])
                s.F.append([c, a, mp[a], mp[c]]); s.UV.append([u[(q + 1) % len(u)], u[q], u[q], u[(q + 1) % len(u)]]); s.tag.append(t)
        if NV: s.V = np.concatenate([s.V, np.stack(NV, 1)], 1); s.W = np.concatenate([s.W, np.array(NW)])
        return s
    def _into(s, b):
        D = np.zeros_like(s.V); 
        for f in s.F:
            c = s.V[:, f].mean(1)
            for i in f:
                if b[i]: D[:, i] += c - s.V[:, i]
        L, _ = s.nbr()
        for _ in range(14):
            for q in range(len(D)): D[q] = D[q] * .4 + (L @ D[q]) * .6
        return D / np.maximum(np.linalg.norm(D, axis=2, keepdims=True), 1e-9)
def join(L):
    V, W, F, U, T = [], [], [], [], []; n = 0
    for m in L:
        V.append(m.V); W.append(m.W); F += [[i + n for i in f] for f in m.F]; U += m.UV; T += m.tag; n += m.V.shape[1]
    return Mesh(np.concatenate(V, 1), np.concatenate(W), F, U, T)
