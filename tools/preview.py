"""Cycles contact sheet for the character (headless check)."""
import bpy, os, sys, numpy as np
sys.path.insert(0, '.')
import character as C, mh
def tomesh(name, m, q=0, mats=()):
    me = bpy.data.meshes.new(name); V = m.V[q]; me.from_pydata([(p[0], -p[2], p[1]) for p in V], [], m.F); me.update()
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for u in m.UV for c in u]).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for x in mats: me.materials.append(x)
    me.polygons.foreach_set('use_smooth', [True] * len(m.F)); return o
def mat(name, col=None, img=None, rough=.6):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    if col: b.inputs['Base Color'].default_value = (*col, 1)
    if img: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img) if isinstance(img, str) else img; m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    return m
def palette():
    im = bpy.data.images.new('pal', 16, 1); c = dict(sole=(.9,.9,.9), mid=(.95,.95,.95), upper=(.02,.06,.1), accent=(.1,.9,.7), lace=(.95,.95,.95), sock=(.95,.95,.95), trim=(.1,.8,.6), band=(.95,.95,.95), white=(.85,.85,.83), iris=(.12,.05,.02), pupil=(0,0,0), dark=(.01,.01,.01), sleeve=(.02,.02,.03), cloth=(.02,.1,.2), sockline=(.1,.8,.6), gum=(.5,.3,.15))
    px = np.ones((16, 4)); 
    for k, v in C.PAL.items(): px[v, :3] = c[k]
    im.pixels = px.ravel(); return im
def scene(hair='HairFade', q=0, acc=('Headband', 'SleeveR', 'WristL', 'KneeL', 'Beard')):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    b, jh, jt, eyes = C.build(); g, T = C.garments(b, jh); L = C.gear(b, jh, T, eyes); sk = C.skin(b, jh)
    A = os.environ.get('SKINS', '/home/claude/dl/npm/ara/package/assets/textures') + '/'
    M = {'skin': mat('Skin', img=A + 'skin_young_african_male.jpg', rough=.5), 'j': mat('J', (.015, .07, .13), rough=.75), 't': mat('T', (.05, .75, .5)), 'p': mat('P', img=palette(), rough=.6), 'h': mat('H', (.012, .009, .008), rough=.9)}
    tomesh('Skin', sk, q, [M['skin']])
    for k, m in g.items(): o = tomesh(k, m, q, [M['j'], M['t']]); o.data.polygons.foreach_set('material_index', m.tag)
    for k, m in L.items():
        if k.startswith('Hair') and k != hair: continue
        if k in ('Headband', 'SleeveL', 'SleeveR', 'WristL', 'WristR', 'KneeL', 'KneeR', 'Beard') and k not in acc: continue
        tomesh(k, m, q, [M['h'] if k.startswith(('Hair', 'Be', 'Br')) else M['p']])
    for n, m in [('skin', sk), *g.items(), *L.items()]: print(n, m.V.shape[1], 'tris', sum(len(f) - 2 for f in m.F))
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.max_bounces = 3
    w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .6, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 260; l.size = 2; o = bpy.data.objects.new('k', l); o.location = (2, -3, 4); o.rotation_euler = (.75, 0, .6); s.collection.objects.link(o)
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co
    return s, co
def shot(s, co, path, at, dist, az, el, lens=60, res=(480, 800)):
    from mathutils import Vector
    import math
    a, e = math.radians(az), math.radians(el); at = Vector(at); co.location = at + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (at - co.location).to_track_quat('-Z', 'Y').to_euler(); co.data.lens = lens; s.render.resolution_x, s.render.resolution_y = res; s.render.filepath = path; bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    import cv2
    s, co = scene(); O = '/home/claude/work/'
    for i, a in enumerate(((0, 0, 1.0), )): pass
    V = [((0, 0, 1.0), 4.6, 20, 4), ((0, 0, 1.0), 4.6, 100, 4), ((0, 0, 1.0), 4.6, 190, 4), ((0, 0, 1.84), 1.3, 25, 5), ((.2, 0, .12), 1.5, 60, 25), ((0, 0, 1.84), 1.3, 95, 5)]
    ims = []
    for i, (at, d, az, el) in enumerate(V): shot(s, co, O + 'p%d.png' % i, at, d, az, el); ims.append(cv2.imread(O + 'p%d.png' % i))
    cv2.imwrite(O + 'prev.png', np.hstack(ims))
