"""Assembles Player.blend / Player.glb: body, clothes, two detail levels, body morphs, 71 actions. Run: python3 build.py"""
import bpy, json, sys, os, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import mh, character as C, anim, clips
from poly import Mesh, join
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); os.makedirs(OUT, exist_ok=True); SRC = OUT.replace('assets', 'models'); os.makedirs(SRC, exist_ok=True)
G2B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])     # glTF -> Blender axes
I = mh.IDX
body, jh, jt, eyes = C.build(); cloth, T = C.garments(body, jh); gear = C.gear(body, jh, T, eyes); staff = C.staff(body, jh, T); skin = C.skin(body, jh)
anim.RIG = clips.RIG = anim.Rig(jh, jt)
parts = {'Skin': skin, **cloth, 'Gear': join([gear.pop('Sock'), gear.pop('Shoe'), gear.pop('Eyes')]), **gear}
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = 30; col = sc.collection
arm = bpy.data.armatures.new('HarborRig'); rig = bpy.data.objects.new('HarborRig', arm); col.objects.link(rig); bpy.context.view_layer.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for k, n in enumerate(mh.NAMES):
    b = arm.edit_bones.new('mixamorig' + n); h, t = G2B @ jh[k], G2B @ jt[k]
    if np.linalg.norm(t - h) < .01: t = h + np.array([0, 0, .03])
    b.head, b.tail = h, t; b.parent = arm.edit_bones['mixamorig' + mh.NAMES[mh.PAR[k]]] if mh.PAR[k] >= 0 else None
b = arm.edit_bones.new('Ball'); b.head, b.tail = (0, 0, 0), (0, 0, .12)
bpy.ops.object.mode_set(mode='OBJECT')
MAT = {}
def mat(n):
    if n not in MAT: MAT[n] = bpy.data.materials.new(n); MAT[n].use_nodes = True
    return MAT[n]
MN = lambda k: 'Hair' if k.startswith(('Hair', 'Beard', 'Brow')) else k if k in ('Skin', 'Jersey', 'Shorts', 'Polo', 'Pants') else 'Gear'
def add(name, m, ratio=1., morph=('Big', 'Lean', 'FaceB', 'FaceC')):
    key = name.split('_', 1)[1]; me = bpy.data.meshes.new(name); V = m.V[0] @ G2B.T; me.from_pydata(V.tolist(), [], m.F); me.update(); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for u in m.UV for c in u], float).ravel())
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    if ratio < 1:
        bpy.context.view_layer.objects.active = o; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
        if key in ('Jersey', 'Shorts', 'Polo', 'Pants'):      # keep hems and piping crisp
            edge = set(); cnt = m.edges(); [edge.update(k) for k, v in cnt.items() if v == 1]
            for f, u in zip(m.F, m.UV):
                if u[0] == (.5, .985): edge.update(f)
            grow = set(edge); [grow.update(f) for f in m.F if edge & set(f)]; g = o.vertex_groups.new(name='free'); g.add([i for i in range(len(V)) if i not in grow], 1., 'REPLACE'); g.add(list(grow), .12 if name[1] == '0' else .4, 'REPLACE'); d.vertex_group = 'free'; d.vertex_group_factor = 1.
        e = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = e; me = e; me.name = name
    P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    if ratio < 1 and key in ('Jersey', 'Shorts'):      # decimation smears UVs across the side seams: project them again
        w, lo, hi = (.33, 1.04, 1.78) if key == 'Jersey' else (.31, .64, 1.2); ul = me.uv_layers[0].data
        for f in me.polygons:
            v = np.array([ul[i].uv[:] for i in f.loop_indices]); c = P[list(f.vertices)]; px, py, pz = c[:, 0], c[:, 2], -c[:, 1]
            if (v[:, 1] > .97).sum() >= 2: new = [(.5, .985)] * len(v)
            else: front = pz.mean() > np.interp(py.mean(), [1.1, 1.3, 1.5, 1.7], [.005, .0, -.02, -.03]); q = np.clip(px / w * .25, -.245, .245); new = [(.25 + a if front else .75 - a, min(.965, (b - lo) / (hi - lo))) for a, b in zip(q, py)]
            for i, t in zip(f.loop_indices, new): ul[i].uv = t
    if ratio < 1:       # carry weights and morphs over from the full mesh
        tri = [[f[0], f[q], f[q + 1]] for f in m.F for q in range(1, len(f) - 1)]; bv = BVHTree.FromPolygons(V.tolist(), tri); idx, bar = [], []
        for p in P:
            loc, _, k, _ = bv.find_nearest(Vector(p)); a, b_, c = V[tri[k][0]], V[tri[k][1]], V[tri[k][2]]; M = np.stack([a - c, b_ - c], 1); s = np.linalg.lstsq(M, np.array(loc) - c, rcond=None)[0]; w = np.clip([s[0], s[1], 1 - s.sum()], 0, 1); idx.append(tri[k]); bar.append(w / w.sum())
        idx, bar = np.array(idx), np.array(bar); W = (m.W[idx] * bar[:, :, None]).sum(1); D = [((m.V[q][idx] - m.V[0][idx]) * bar[:, :, None]).sum(1) for q in range(5)]
    else: W = m.W; D = [m.V[q] - m.V[0] for q in range(5)]
    top = np.argsort(-W, 1)[:, :4]; mask = np.zeros_like(W); np.put_along_axis(mask, top, 1, 1); W = W * mask; W[W < .01] = 0; W /= W.sum(1, keepdims=True); gr = {}; o.vertex_groups.clear()
    for v, k in zip(*np.nonzero(W)): gr.setdefault(k, []).append((int(v), W[v, k]))
    for k, L in gr.items():
        g = o.vertex_groups.new(name='mixamorig' + mh.NAMES[k])
        for v, w in L: g.add([v], float(w), 'REPLACE')
    if morph:
        o.shape_key_add(name='Basis')
        for q, n in enumerate(C.SHAPES):
            if n in morph and np.abs(D[q]).max() > 1e-3: s = o.shape_key_add(name=n); s.value = 0; s.data.foreach_set('co', (P + D[q] @ G2B.T).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(mat(MN(key))); o.parent = rig; md = o.modifiers.new('Rig', 'ARMATURE'); md.object = rig; return len(me.loop_triangles) or sum(len(p.vertices) - 2 for p in me.polygons)
R0 = {'Skin': .78, 'Jersey': .40, 'Shorts': .5, 'Beard': .5, 'HairLocs': 1, 'HairRows': .8}; R1 = {'Skin': .15, 'Jersey': .085, 'Shorts': .13, 'Gear': .34, 'Beard': .14, 'SleeveR': .8, 'SleeveL': .8, 'KneeR': .8, 'KneeL': .8, 'HairLocs': .34, 'HairRows': .3}
tot = [0, 0]; BODY = ('Big', 'Lean'); HEADM = ('FaceB', 'FaceC')
for k, m in parts.items():
    mo = {'Skin': BODY + HEADM, 'Gear': BODY + HEADM}.get(k, HEADM if k.startswith(('Hair', 'Beard', 'Brow', 'Headband')) else BODY)
    tri = add('L0_' + k, m, R0.get(k, 1.), mo); always = k in ('Skin', 'Jersey', 'Shorts', 'Gear'); tot[0] += tri * always
    if k not in ('Brow',): t1 = add('L1_' + k, m, R1.get(k, 1. if k.startswith('Hair') else .5), mo); tot[1] += t1 * always; print(k, tri, t1)
for k, m in staff.items(): print(k, add('L1_' + k, m, .24, None))
print('always-on triangles per player: near', tot[0], 'far', tot[1])
# ---- actions
B = {n: np.array(arm.bones['mixamorig' + n].matrix_local.to_3x3()) for n in mh.NAMES}
from scipy.spatial.transform import Rotation as Ro
rig.animation_data_create(); meta = {}; A = clips.all_(); CORE = [n for n in mh.NAMES if not n[-1].isdigit()]
for p in rig.pose.bones: p.rotation_mode = 'QUATERNION'
P0 = {n: rig.pose.bones['mixamorig' + n] for n in mh.NAMES}
for name, a in A.items():
    act = bpy.data.actions.new(name); rig.animation_data.action = act; fr = np.arange(a.n) + 1.; Rb = G2B @ a.R @ G2B.T
    def curve(path, vals):
        for i in range(vals.shape[1]):
            fc = act.fcurve_ensure_for_datablock(rig, path, index=i); fc.keyframe_points.add(len(fr)); co = np.empty(len(fr) * 2); co[::2] = fr; co[1::2] = vals[:, i]; fc.keyframe_points.foreach_set('co', co); fc.keyframe_points.foreach_set('interpolation', [1] * len(fr)); fc.update()
    for n in CORE:
        k = I[n]; L = Rb[:, k] if mh.PAR[k] < 0 else np.swapaxes(Rb[:, mh.PAR[k]], 1, 2) @ Rb[:, k]; q = Ro.from_matrix(B[n].T @ L @ B[n]).as_quat()[:, [3, 0, 1, 2]]; s = np.cumprod(np.r_[1, np.where((q[1:] * q[:-1]).sum(1) < 0, -1, 1)]); curve('pose.bones["mixamorig%s"].rotation_quaternion' % n, q * s[:, None])
    curve('pose.bones["mixamorigHips"].location', (a.root - jh[0]) @ G2B.T @ B['Hips'])
    if a.ball is not None: bb = np.array(arm.bones['Ball'].matrix_local.to_3x3()); curve('pose.bones["Ball"].location', a.ball @ G2B.T @ bb)
    m = dict(n=a.n, dur=round((a.n - 1) / 30, 4))
    for k in ('speed', 'dir', 'release', 'hang'):
        if k in a.meta: m[k] = a.meta[k] if k != 'release' else round(a.meta[k] / 30, 4)
    if a.meta.get('loop'): m['loop'] = 1
    if a.grip: m['grip'] = a.grip
    if a.ball is not None: m['ball'] = 1
    if 'release' in a.meta and a.ball is not None: m['at'] = [round(float(v), 3) for v in a.ball[a.meta['release']]]
    if 'path' in a.meta:
        p = a.meta['path'] - a.meta['path'][0]; t = np.linspace(0, a.n - 1, 13); m['path'] = [[round(float(np.interp(x, np.arange(a.n), p[:, i])), 3) for i in (0, 1)] for x in t]
    h = anim.soles(a); P = a.P(); fv = []
    for S in ('Left', 'Right'): fp = P[:, I[S + 'ToeBase']]; fv.append(np.abs(fp[:, 1] - jh[I[S + 'ToeBase'], 1]))
    if 'dir' in m: m['dir'] = [round(v, 3) for v in m['dir']]; m['speed'] = round(m['speed'], 3)
    meta[name] = m
    tr = rig.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, act); tr.mute = True; rig.animation_data.action = None
# ---- finger poses (local quaternions, glTF space bones are handled at runtime from the rest pose)
def fingers(S, curl, spread=0., thumb=(0, 0, 0)):
    """curl: per-finger (mcp, pip, dip) degrees. returns local rotation deltas in armature axes."""
    out = {}; d, pn, _ = anim.RIG.palm[S]; sg = 1 if S == 'Left' else -1
    for f, c in zip(('Index', 'Middle', 'Ring', 'Pinky'), curl):
        for q in (1, 2, 3):
            k = I['%sHand%s%d' % (S, f, q)]; ax = np.cross(anim.un(jt[k] - jh[k]), pn); ax /= np.linalg.norm(ax); r = Ro.from_rotvec(ax * np.radians(c[q - 1])); 
            if q == 1: r = Ro.from_rotvec(pn * np.radians(spread * {'Index': -1, 'Middle': -.2, 'Ring': .5, 'Pinky': 1.2}[f] * -sg)) * r
            out['%s%d' % (f, q)] = r
    for q in (1, 2, 3): k = I['%sHandThumb%d' % (S, q)]; ax = np.cross(anim.un(jt[k] - jh[k]), pn); out['Thumb%d' % q] = Ro.from_rotvec(ax / np.linalg.norm(ax) * np.radians(thumb[q - 1]))
    return out
PO = dict(relax=([(8, 14, 10), (12, 18, 12), (16, 22, 14), (20, 24, 16)], 0, (4, 6, 6)), ball=([(6, 14, 10), (2, 14, 10), (4, 15, 10), (10, 17, 12)], 7, (-8, 8, 8)), open=([(-6, 2, 2), (-6, 2, 2), (-5, 3, 2), (-4, 4, 2)], 9, (-12, -4, 0)), fist=([(72, 92, 60), (76, 95, 60), (78, 96, 60), (80, 96, 60)], 0, (26, 38, 45)), rim=([(38, 62, 44), (38, 62, 44), (40, 62, 44), (44, 62, 44)], 2, (10, 18, 16)))
fp = {}
for n, (c, s, t) in PO.items():
    fp[n] = {}
    for S in ('Left', 'Right'):
        for k, r in fingers(S, c, s, t).items(): full = S + 'Hand' + k; b = B[full]; fp[n][full] = [round(float(v), 4) for v in Ro.from_matrix(b.T @ (G2B @ r.as_matrix() @ G2B.T) @ b).as_quat()]
meta['_fingers'] = fp; meta['_rest'] = dict(hip=round(float(jh[0, 1]), 4), leg=round(float(anim.RIG.leg), 4), shoulder=round(float(jh[I['LeftArm'], 1]), 4))
open(OUT + '/clips.mjs', 'w').write('// generated by tools/build.py\nexport const CLIPS = ' + json.dumps(meta, separators=(',', ':')) + ';\n')
sc.frame_set(1); bpy.ops.wm.save_as_mainfile(filepath=SRC + '/Player.blend', compress=True)
bpy.ops.export_scene.gltf(filepath=SRC + '/Player.glb', export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True, export_morph_normal=True, export_animations=True, export_frame_range=False, export_extras=False)
np.savez_compressed('/tmp/crowdsrc.npz', jh=jh, jt=jt)
import pickle; pickle.dump({k: (m.V, m.W, m.F, m.tag) for k, m in {**parts, **staff}.items()}, open('/tmp/parts.pkl', 'wb'))
print('clips', len(A), os.path.getsize(SRC + '/Player.glb') // 1024, 'KB raw')
