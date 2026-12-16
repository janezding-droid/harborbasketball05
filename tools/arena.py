"""Hoop unit (padding, hydraulics, framed glass, shot clock, red LED), game ball and crowd figure."""
import bpy, bmesh, math as M, os, numpy as np, pickle
from mathutils import Vector, Matrix
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); MAT.clear()
MAT = {}
def mat(n, c=(.8, .8, .8), rough=.5, metal=0, alpha=1):
    if n not in MAT: m = MAT[n] = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    return MAT[n]
# local axes while modelling: X away from the court, Y across, Z up. Origin: floor under the rim centre
objs = []
def obj(name, bm, m, bevel=0, seg=3, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    objs.append(o); return o
def box(name, c, s, m, bevel=.01, seg=3, rot=None, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
        v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        if rot: v.co = rot @ v.co
        v.co += Vector(c)
    return obj(name, bm, m, bevel, seg)
def tube(name, a, b, r, m, n=16, r2=None):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r2 or r, depth=d.length); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ q, verts=bm.verts); return obj(name, bm, m, .004, 2)
def torus(name, c, R, r, m, N=64, n=12, a0=0, a1=2 * M.pi):
    bm = bmesh.new(); full = abs(a1 - a0 - 2 * M.pi) < 1e-6; V = []
    for i in range(N if full else N + 1):
        a = a0 + (a1 - a0) * i / N; V.append([bm.verts.new((c[0] + (R + r * M.cos(t)) * M.cos(a), c[1] + (R + r * M.cos(t)) * M.sin(a), c[2] + r * M.sin(t))) for t in [2 * M.pi * k / n for k in range(n)]])
    for i in range(N):
        A, B = V[i], V[(i + 1) % len(V)]
        for k in range(n): bm.faces.new((A[k], B[k], B[(k + 1) % n], A[(k + 1) % n]))
    return obj(name, bm, m)
def finish(path, apply=True):
    for o in objs:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        o.select_set(False)
    groups = {}       # one mesh per material keeps draw calls low
    for o in objs: groups.setdefault(o.name.split(':')[0] if ':' in o.name else o.data.materials[0].name, []).append(o)
    for n, L in groups.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]
        if len(L) > 1: bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name = n
    bpy.ops.wm.save_as_mainfile(filepath=path + '.blend', compress=True); bpy.ops.export_scene.gltf(filepath=path + '.glb', export_animations=False, export_morph=True); objs.clear()
def hoop():
    reset(); pad = mat('Pad', (.02, .10, .16), .62); pad2 = mat('PadTrim', (.05, .8, .62), .55); steel = mat('Steel', (.62, .66, .70), .28, 1); dark = mat('Dark', (.03, .035, .045), .45, .6); alu = mat('Frame', (.85, .87, .9), .22, 1); rimm = mat('Rim', (.95, .12, .02), .34, .25); glass = mat('Glass', (.8, .93, 1), .03, 0, .16); white = mat('Line', (.98, .98, .98), .4); blk = mat('ClockBody', (.015, .015, .02), .4); led = mat('RedLight', (.25, .01, .01), .4); face = mat('ClockFace', (0, 0, 0), .5); hose = mat('Hose', (.01, .01, .01), .7)
    bx = .42                 # glass front face
    # glass with polished aluminium frame, bolts and painted targets
    W, H, zb = 1.83, 1.07, 2.90
    box('Glass:g', (bx + .015, 0, zb + H / 2), (.026, W - .05, H - .05), glass, .002, 1)
    for s in (-1, 1): box('f', (bx + .017, s * (W / 2 - .012), zb + H / 2), (.052, .042, H + .02), alu, .008); box('f', (bx + .017, 0, zb + H / 2 + s * (H / 2 - .012)), (.052, W + .02, .042), alu, .008)
    for y in np.linspace(-.8, .8, 9):
        for z in (zb + .012, zb + H - .012): tube('b', (bx - .014, y, z), (bx - .006, y, z), .009, steel, 10)
    for s in (-1, 1): box('l', (bx - .0005, s * (.305 - .025), zb + .16 + .2286), (.003, .05, .457), white, 0); box('l', (bx - .0012, 0, zb + .16 + (.0 if s < 0 else .457) + .025 * -s), (.003, .61, .05), white, 0)
    for s in (-1, 1): box('l', (bx - .0005, s * (W / 2 - .06), zb + H / 2), (.003, .05, H - .12), white, 0); box('l', (bx - .0012, 0, zb + H / 2 + s * (H / 2 - .06)), (.003, W - .12, .05), white, 0)
    # red LED frame that lights at the buzzer
    for s in (-1, 1): box('RedLight:r', (bx + .052, s * (W / 2 - .02), zb + H / 2), (.02, .022, H - .04), led, .004, 2); box('RedLight:r', (bx + .052, 0, zb + H / 2 + s * (H / 2 - .02)), (.02, W - .04, .022), led, .004, 2)
    # bottom edge padding
    box('p', (bx + .015, 0, zb - .02), (.10, W + .07, .085), pad, .028, 5)
    for s in (-1, 1): box('p', (bx + .015, s * (W / 2 + .015), zb + .15), (.10, .06, .36), pad, .026, 5)
    # rim: breakaway plate, neck, double braces, ring and net hooks
    torus('Rim:ring', (0, 0, 3.05), .2286 + .009, .0095, rimm, 72, 12)
    torus('Rim:ring2', (0, 0, 3.012), .2286 + .012, .0055, rimm, 72, 8, M.pi * .5, M.pi * 1.5)
    box('Rim:n', (.32, 0, 3.045), (.19, .115, .035), rimm, .008); box('Rim:p', (.405, 0, 3.0), (.025, .19, .21), rimm, .008); box('Rim:s', (.33, 0, 2.985), (.13, .085, .07), rimm, .012)
    for s in (-1, 1): tube('Rim:br', (.39, s * .07, 2.93), (.175, s * .165, 3.04), .009, rimm, 10)
    for i in range(12): a = 2 * M.pi * (i + .5) / 12; p = (M.cos(a) * .238, M.sin(a) * .238); torus('Rim:h', (p[0], p[1], 3.030), .010, .0028, rimm, 12, 6)
    for y in (-.06, .06):
        for z in (2.93, 3.07): tube('b', (.385, y, z), (.394, y, z), .011, steel, 8)
    # goal support: T brace behind the glass, parallelogram arms, hydraulic ram
    box('t', (bx + .075, 0, 3.32), (.07, 1.25, .10), steel, .012); box('t', (bx + .085, 0, 3.30), (.08, .16, .74), steel, .014); box('t', (bx + .12, 0, 3.02), (.09, .34, .12), dark, .014)
    for s in (-1, 1): tube('t', (bx + .08, s * .58, 3.80), (bx + .12, s * .10, 3.32), .020, steel); tube('t', (bx + .08, s * .58, 3.0), (bx + .12, s * .10, 3.28), .020, steel)
    hx, hz = 2.95, 2.18
    for z, r in ((.40, .060), (.0, .050)):
        for s in (-1, 1): tube('arm', (bx + .14, s * .115, 3.04 + z), (hx, s * .115, hz + z), r, steel, 18); tube('arm', (hx - .06, s * .115, hz + z), (hx + .02, s * .115, hz + z), r * 1.35, dark, 18)
    for x in (.9, 1.5, 2.1, 2.6): k = (x - bx) / (hx - bx); z = 3.24 + (hz + .2 - 3.24) * k; box('arm', (x, 0, z), (.05, .22, .05), steel, .008)
    box('mast', (hx + .06, 0, 1.42), (.20, .30, 2.30), steel, .02, 3); box('mast', (hx + .06, 0, 2.60), (.24, .36, .16), dark, .03)
    tube('ram', (hx - .05, 0, .80), (2.35, 0, 1.78), .055, dark, 20); tube('ram', (2.35, 0, 1.78), (1.75, 0, 2.62), .030, steel, 20)
    for s in (-1, 1):
        pts = [Vector((hx - .1, s * .09, .75)), Vector((hx - .30, s * .15, 1.25)), Vector((2.55, s * .10, 1.62)), Vector((2.3, s * .06, 1.9))]
        for a, b in zip(pts, pts[1:]): tube('h', a, b, .012, hose, 8)
    # ballast base with heavy wrap-around padding
    box('base', (3.75, 0, .30), (2.05, 1.06, .46), dark, .05, 4); box('base', (3.9, 0, .62), (1.5, .90, .20), dark, .05, 4)
    for s in (-1, 1):
        for x in (2.95, 4.6): tube('w', (x, s * .40, .075), (x, s * .47, .075), .075, hose, 20)
    for k in range(3): box('p', (2.62 - .02, (k - 1) * .365, .60), (.20, .355, 1.14), pad, .055, 6)
    box('t2', (2.495, 0, .92), (.012, 1.08, .075), pad2, .004, 2)
    for s in (-1, 1):
        for k in range(2): box('p', (3.10 + k * .78, s * .60, .46), (.76, .16, .86), pad, .05, 6)
        box('t2', (3.49, s * .685, .70), (1.52, .012, .07), pad2, .004, 2)
    box('p', (hx - .07, 0, 1.66), (.17, .46, .98), pad, .05, 6); box('t2', (hx - .157, 0, 2.02), (.01, .44, .05), pad2, .003, 2)
    # shot clock: three-sided look, visor, speaker grille
    box('c', (bx + .22, 0, 4.36), (.16, .92, .60), blk, .03, 4); tube('cs', (bx + .22, 0, 3.80), (bx + .22, 0, 4.07), .03, steel)
    box('c', (bx + .12, 0, 4.672), (.12, .92, .02), blk, .006, 2)
    for s, n in ((-1, 'ClockFace:a'), (1, 'ClockFace:b')):
        x = bx + .22 + s * .0815; bm = bmesh.new(); y = .42; z0, z1 = 4.10, 4.62; vs = [bm.verts.new((x, -y * -s, z0)), bm.verts.new((x, y * -s, z0)), bm.verts.new((x, y * -s, z1)), bm.verts.new((x, -y * -s, z1))]; f = bm.faces.new(vs); ul = bm.loops.layers.uv.new('UVMap')
        for l, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[ul].uv = u
        bm.normal_update(); 
        if f.normal.x * s < 0: f.normal_flip()
        obj(n, bm, face, smooth=False)
    for s in (-1, 1): box('r2', (bx + .22, s * .475, 4.36), (.10, .012, .50), led, .004, 2)
    finish(OUT + '/Hoop')
def ball():
    """Eight-panel ball: grooves are modelled, pebbling is added by the game's normal map."""
    reset(); m = mat('Leather', (.78, .28, .08), .62); n, k = 96, 64; R = .12; bm = bmesh.new(); ul = bm.loops.layers.uv.new('UVMap'); cl = bm.loops.layers.color.new('Col'); V = {}
    def depth(p):
        x, y, z = p; d = [abs(x), abs(y)]; t = M.atan2(y, x); zz = .50 + .17 * M.cos(2 * t) ; d += [abs(abs(x) - 0) if False else abs(abs(z * 0 + y) - 9)]
        c = M.hypot(x, z); s = .62 - .30 * abs(y) ** 1.6; d.append(abs(abs(x) - s) if abs(y) < .98 else 9); return min(d[0], d[1], d[3])
    for j in range(k + 1):
        for i in range(n): a, b = 2 * M.pi * i / n, M.pi * j / k; p = Vector((M.sin(b) * M.cos(a), M.sin(b) * M.sin(a), M.cos(b))); g = depth(p); dn = M.exp(-(g / .022) ** 2); V[j, i] = (bm.verts.new(p * R * (1 - .020 * dn)), dn)
    for j in range(k):
        for i in range(n):
            q = [V[j, i], V[j + 1, i], V[j + 1, (i + 1) % n], V[j, (i + 1) % n]]; uv = [(i / n, j / k), (i / n, (j + 1) / k), ((i + 1) / n, (j + 1) / k), ((i + 1) / n, j / k)]
            if j == 0: q, uv = q[1:], uv[1:]; q = [V[0, 0]] + [q[0], q[1]]; uv = [uv[2], uv[0], uv[1]]
            elif j == k - 1: q, uv = [q[0], V[k, 0], q[3]], [uv[0], uv[1], uv[3]]
            f = bm.faces.new([v for v, _ in q])
            for l, u, (_, d) in zip(f.loops, uv, q): l[ul].uv = u; c = 1 - min(1, d * 1.15) * .96; l[cl] = (c, c, c, 1)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = obj('Ball', bm, m); o.modifiers.clear(); finish(OUT + '/Ball')
def crowd():
    """One low-poly fan in three poses (sit / clap / cheer) baked as morph targets; colour id sits in UV.x."""
    import anim, clips, mh, character as C; from poly import Mesh, join
    z = np.load('/tmp/crowdsrc.npz'); anim.RIG = clips.RIG = anim.Rig(z['jh'], z['jt']); P = pickle.load(open('/tmp/parts.pkl', 'rb')); L = []
    for k, c in (('Skin', 0), ('Polo', 1), ('Pants', 2), ('HairFade', 3)):
        V, W, F, t = P[k]
        if k == 'Skin': keep = [i for i, f in enumerate(F) if V[0][f, 1].mean() > 1.62 or max(W[f].sum(0)[[mh.IDX[a] for a in ('LeftForeArm', 'LeftForeArmRoll', 'RightForeArm', 'RightForeArmRoll', 'LeftHand', 'RightHand')]]) > .5 or abs(V[0][f, 0]).mean() > .3]; F = [F[i] for i in keep]
        L.append(Mesh(V, W, F, [[(.125 + .25 * c, .5)] * len(f) for f in F]).compact())
    q = L[1].V[0]; q[:, 1] -= np.clip((1.24 - q[:, 1]) / .12, 0, 1) * .10
    reset(); poses = []; S = clips.C; sit = S['sit'](); cl = S['sitclap'](); ra = S['raise'](); parts = []
    for m, ratio in zip(L, (.0065, .032, .034, .09)):
        me = bpy.data.meshes.new('m'); me.from_pydata(m.V[0].tolist(), [], m.F); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; e = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); n = len(e.vertices); p = np.empty(n * 3); e.vertices.foreach_get('co', p); p = p.reshape(-1, 3); from scipy.spatial import cKDTree; W = m.W[cKDTree(m.V[0]).query(p)[1]]; parts.append(Mesh(np.stack([p]), W, [list(f.vertices) for f in e.polygons], [[m.UV[0][0]] * len(f.vertices) for f in e.polygons])); bpy.data.objects.remove(o)
    f = join(parts)
    def skinv(a, t): R = a.R[t]; Q = a.P()[t]; loc = f.V[0][:, None] - z['jh'][None]; return np.einsum('vb,vbi->vi', f.W, np.einsum('bij,vbj->vbi', R, loc) + Q[None])
    base, clap, cheer = skinv(sit, 0), skinv(cl, 5), skinv(ra, 25); B2 = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    me = bpy.data.meshes.new('Fan'); me.from_pydata(B2(base).tolist(), [], f.F); me.update(); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for u in f.UV for c in u], float).ravel()); o = bpy.data.objects.new('Fan', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat('Fan')); o.shape_key_add(name='Basis')
    for n, v in (('Clap', clap), ('Cheer', cheer)): s = o.shape_key_add(name=n); s.value = 0; s.data.foreach_set('co', B2(v).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); print('fan tris', sum(len(p.vertices) - 2 for p in me.polygons)); bpy.ops.wm.save_as_mainfile(filepath=OUT + '/Fan.blend', compress=True); bpy.ops.export_scene.gltf(filepath=OUT + '/Fan.glb', export_animations=False, export_morph=True, export_morph_normal=False)
if __name__ == '__main__':
    import sys
    for k in sys.argv[1:] or ['hoop', 'ball', 'crowd']: globals()[k]()
