# The workshop: shapes, paints and baking shared by the soldiers, the weapons and the scenery. Runs with the bpy module.
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix, noise
MUD = [1.0]
OUT = sys.argv[-1] if len(sys.argv) > 1 else 'assets'
os.makedirs(OUT, exist_ok=True)
V = Vector
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name, verts, faces):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in verts], [], faces); m.validate(); m.update(); return link(bpy.data.objects.new(name, m))
def select(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
def apply(o): select(o); [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
def smooth(o, on=True): o.data.polygons.foreach_set('use_smooth', [on] * len(o.data.polygons))
def loft(name, rings, n=16, cap=True, power=2.0):
    """rings: (centre, rx, ry, [tilt axis dir]) ellipses stacked along a path; power>2 squares them off."""
    vs, fs = [], []
    for k, r in enumerate(rings):
        c, rx, ry = V(r[0]), r[1], r[2]; d = V(r[3]).normalized() if len(r) > 3 else (V(rings[min(k + 1, len(rings) - 1)][0]) - V(rings[max(k - 1, 0)][0])).normalized()
        x = V((1, 0, 0)); x = (x - d * x.dot(d)); x = x.normalized() if x.length > .1 else V((0, 1, 0)); y = d.cross(x).normalized()
        for i in range(n):
            a = 2 * math.pi * i / n; ca, sa = math.cos(a), math.sin(a); e = 2 / power
            vs.append(c + x * rx * math.copysign(abs(ca) ** e, ca) + y * ry * math.copysign(abs(sa) ** e, sa))
    for k in range(len(rings) - 1):
        for i in range(n): a, b = k * n + i, k * n + (i + 1) % n; fs.append((a, b, b + n, a + n))
    if cap: fs.append(tuple(reversed(range(n)))); fs.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    o = mesh(name, vs, fs); smooth(o); return o
def ball(name, c, r, seg=16, ring=10):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1); m = bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); o = link(bpy.data.objects.new(name, m)); r = r if isinstance(r, tuple) else (r, r, r)
    m.transform(Matrix.Translation(V(c)) @ Matrix.Diagonal((*r, 1))); smooth(o); return o
def box(name, c, s, rot=None, bevel=.0, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); m = bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); o = link(bpy.data.objects.new(name, m)); M = Matrix.Translation(V(c)) @ (rot or Matrix()) @ Matrix.Diagonal((*s, 1)); m.transform(M)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; apply(o)
    return o
def solid(o, t, off=1): s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = t; s.offset = off; apply(o); smooth(o); return o
def join(name, *os_): select(*os_); bpy.ops.object.join(); o = bpy.context.active_object; o.name = name; return o
def remesh(o, size, it=6, tris=None):
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = size; s = o.modifiers.new('sm', 'SMOOTH'); s.iterations = it; s.factor = .5
    if tris: apply(o); n = sum(len(p.vertices) - 2 for p in o.data.polygons); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / n)
    apply(o); smooth(o); return o
def dense(o, n=1):
    m = o.modifiers.new('sub', 'SUBSURF'); m.subdivision_type = 'SIMPLE'; m.levels = n; apply(o); return o
def rumple(o, amp, freq, axis=None, seed=0):
    """cloth folds: push the surface along its normals with stretched noise"""
    o.data.update(); no = [v.normal.copy() for v in o.data.vertices]
    for v, n in zip(o.data.vertices, no): p = V((v.co.x * freq[0], v.co.y * freq[1], v.co.z * freq[2])) + V((seed, seed * 2.1, 0)); v.co += n * amp * noise.noise(p)
    o.data.update()
def mat(name, col, rough=.8, metal=0, kind='cloth', col2=None, sign=None):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); tc = N.new('ShaderNodeTexCoord'); col = (*col, 1); col2 = (*(col2 or tuple(c * .55 for c in col[:3])), 1)
    def nz(scale, detail=4, rough_=.6, vec=None, stretch=None):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough_; src = tc.outputs['Object']
        if stretch: mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(src, mp.inputs['Vector']); src = mp.outputs['Vector']
        L.new(src, n.inputs['Vector']); return n.outputs[0]
    def ramp(f, a, c, lo=.35, hi=.65): r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = lo; r.color_ramp.elements[1].position = hi; r.color_ramp.elements[0].color = a; r.color_ramp.elements[1].color = c; L.new(f, r.inputs[0]); return r.outputs[0]
    def mix(f, a, c, mode='MIX'):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode; ins = [i for i in x.inputs if i.type == 'RGBA']; fac = [i for i in x.inputs if i.type == 'VALUE'][0]
        if isinstance(f, float): fac.default_value = f
        else: L.new(f, fac)
        for slot, v in zip(ins, (a, c)):
            if isinstance(v, tuple): slot.default_value = v
            else: L.new(v, slot)
        return [o for o in x.outputs if o.type == 'RGBA'][0]
    base = mix(ramp(nz(9 if kind != 'steel' else 14), (0, 0, 0, 1), (1, 1, 1, 1)), col2, col)
    if kind in ('cloth', 'quilt') and name not in ('hair',):
        fade = ramp(nz(2.6, 5, .65), (.62, .60, .60, 1), (1.18, 1.14, 1.08, 1), .3, .7); base = mix(1., base, fade, 'MULTIPLY'); base = mix(ramp(nz(5.5, 6, .7), (0, 0, 0, 1), (.4, .4, .4, 1), .55, .75), base, tuple(min(1, c * .55 + .09) for c in col[:3]) + (1,))
    if sign:                                                        # the badge sewn on a surcoat: a pale cross, or a pale band from shoulder to hip
        sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sp.inputs[0])
        def ma(op, a, b_=0., c_=0.):
            q = N.new('ShaderNodeMath'); q.operation = op
            for i_, v in enumerate((a, b_, c_)):
                if isinstance(v, (int, float)): q.inputs[i_].default_value = v
                else: L.new(v, q.inputs[i_])
            return q.outputs[0]
        X, Z = sp.outputs[0], sp.outputs[2]
        if sign[0] == 'cross': f = ma('MAXIMUM', ma('MULTIPLY', ma('LESS_THAN', ma('ABSOLUTE', X), .026), ma('GREATER_THAN', Z, 1.10)), ma('MULTIPLY', ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', Z, 1.275)), .022), ma('LESS_THAN', ma('ABSOLUTE', X), .115)))
        elif sign[0] == 'scross': f = ma('MAXIMUM', ma('LESS_THAN', ma('ABSOLUTE', X), .035), ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', Z, .08)), .035))
        elif sign[0] == 'sbend': f = ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', ma('SUBTRACT', Z, .0), ma('MULTIPLY', X, 1.1))), .062)
        else: f = ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', ma('SUBTRACT', Z, 1.21), ma('MULTIPLY', X, 1.25))), .042)
        base = mix(f, base, mix(ramp(nz(40, 5, .7), (0, 0, 0, 1), (1, 1, 1, 1), .3, .5), base, (*sign[1], 1)))
    h = None
    if kind == 'mail':
        w = N.new('ShaderNodeTexVoronoi'); w.inputs['Scale'].default_value = 95; L.new(tc.outputs['Object'], w.inputs['Vector']); h = w.outputs['Distance']; base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .15, .6), col, tuple(c * .22 for c in col[:3]) + (1,)); 
    elif kind == 'cloth': h = nz(60, 3, .7, stretch=(1, 1, .35)); base = mix(.35, base, ramp(nz(130, 2), (.35, .35, .35, 1), (1, 1, 1, 1)), 'MULTIPLY')
    elif kind == 'quilt':
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'X'; w.inputs['Scale'].default_value = 7.5; w.inputs['Distortion'].default_value = .4; L.new(tc.outputs['Object'], w.inputs['Vector']); h = w.outputs[1]; base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .02, .3), tuple(c * .35 for c in col[:3]) + (1,), base)
    elif kind == 'steel': h = nz(26, 6, .7); base = mix(ramp(nz(7, 6, .7), (0, 0, 0, 1), (1, 1, 1, 1), .52, .72), base, (.16, .10, .06, 1)); 
    elif kind == 'leather': h = nz(38, 6, .75)
    elif kind == 'hair': h = nz(1, 4, .7, stretch=(150, 60, 34)); base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .36, .66), tuple(c * .3 for c in col[:3]) + (1,), tuple(min(1, c * 1.7) for c in col[:3]) + (1,))
    elif kind == 'wood': h = nz(10, 5, .6, stretch=(1, 1, .08) if name != 'planks' else (6, 6, .5)); base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .3, .7), col2, col)
    elif kind == 'skin': h = nz(45, 5); base = mix(ramp(nz(11), (0, 0, 0, 1), (1, 1, 1, 1), .4, .7), base, (min(1, col[0] * 1.08), col[1] * .78, col[2] * .72, 1))
    # wear on edges, dirt in the hollows and mud from the ground up: this is what makes painted things look used
    g = N.new('ShaderNodeNewGeometry'); pt = ramp(g.outputs['Pointiness'], (0, 0, 0, 1), (1, 1, 1, 1), .5, .58); worn = tuple(min(1, c * 1.7 + .08) for c in col[:3]) + (1,) if kind != 'steel' else (*[min(.80, c * 1.75 + .02) for c in col[:3]], 1)
    base = mix(ramp(g.outputs['Pointiness'], (1, 1, 1, 1), (0, 0, 0, 1), .43, .5), base, tuple(c * .3 for c in col[:3]) + (1,)); base = mix(pt, base, mix(.45 if kind != 'steel' else .8, base, worn))
    sx = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sx.inputs[0]); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .62; mr.inputs[2].default_value = .02; L.new(sx.outputs['Z'], mr.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mr.inputs[4].default_value = MUD[0]; L.new(mr.outputs[0], mu.inputs[0]); L.new(ramp(nz(16, 6, .7), (0, 0, 0, 1), (1, 1, 1, 1), .38, .62), mu.inputs[1]); base = mix(mu.outputs[0], base, (.085, .06, .035, 1))
    L.new(base, b.inputs['Base Color']); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if h is not None: bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = {'mail': .9, 'steel': .12, 'quilt': .55}.get(kind, .3); bu.inputs['Distance'].default_value = .004 if kind != 'quilt' else .012; L.new(h, bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal'])
    m['orm'] = (rough, metal); return m
def paint(o, m): o.data.materials.clear(); o.data.materials.append(m); return o
def strip(name, z, h, a, b, cy, a0, a1, off, deep=.012, p=2.0, n=14):
    """A narrow band that follows the curve of a helmet: a slit, a brow, a trim. Angles in degrees from straight ahead."""
    vs, fs = [], []
    for k in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * k / n); sx, cs = math.sin(t), math.cos(t); x = math.copysign(abs(sx) ** (2 / p), sx); y = -math.copysign(abs(cs) ** (2 / p), cs)
        for r, dz in ((off, h), (off, -h), (-deep, -h), (-deep, h)): vs.append((x * (a + r), cy + y * (b + r), z + dz * .5))
        if k: i = (k - 1) * 4; fs += [(i + j, i + (j + 1) % 4, i + 4 + (j + 1) % 4, i + 4 + j) for j in range(4)]
    fs += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]; me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return o
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def bake(o, name, size=1024, samples=20, keep_uv=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.bake.margin = 6
    select(o)
    if not keep_uv: bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
    ims = {}
    def run(key, typ, setup=None, noncolor=False, **kw):
        im = bpy.data.images.new(f'{name}_{key}', size, size); im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'; undo = []
        for m in o.data.materials:
            N = m.node_tree.nodes; t = N.new('ShaderNodeTexImage'); t.image = im; [setattr(q, 'select', False) for q in N]; t.select = True; N.active = t; undo.append((N, t))
            if setup: setup(m)
        bpy.ops.object.bake(type=typ, use_clear=True, **kw); [N.remove(t) for N, t in undo]; ims[key] = im
    metals = {}
    def nometal(m): b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); metals[m.name] = b.inputs['Metallic'].default_value; b.inputs['Metallic'].default_value = 0
    run('col', 'DIFFUSE', nometal, pass_filter={'COLOR'}); sc.cycles.samples = 48; run('ao', 'AO', noncolor=True); sc.cycles.samples = 4; run('nrm', 'NORMAL', noncolor=True)
    import numpy as np
    n = size * size * 4; col = np.empty(n, 'f'); ao = np.empty(n, 'f'); ims['col'].pixels.foreach_get(col); ims['ao'].pixels.foreach_get(ao); a = ao.reshape(-1, 4)[:, :1]; c = col.reshape(-1, 4); c[:, :3] *= .42 + .58 * np.clip(a, 0, 1) ** 1.15
    ims['col'].pixels.foreach_set(c.ravel()); ims['col'].update()
    def orm(m):
        N, L = m.node_tree.nodes, m.node_tree.links; e = N.new('ShaderNodeEmission'); e.name = 'ORM'; e.inputs[0].default_value = (1, m['orm'][0], m['orm'][1], 1); out = next(q for q in N if q.type == 'OUTPUT_MATERIAL'); L.new(e.outputs[0], out.inputs[0])
    sc.cycles.samples = 1; run('orm', 'EMIT', orm, noncolor=True)
    for m in o.data.materials:                                    # put the shared paint back as it was, for the next thing that uses it
        N, L = m.node_tree.nodes, m.node_tree.links; [N.remove(q) for q in list(N) if q.name.startswith('ORM')]; b = next(q for q in N if q.type == 'BSDF_PRINCIPLED'); L.new(b.outputs[0], next(q for q in N if q.type == 'OUTPUT_MATERIAL').inputs[0]); b.inputs['Metallic'].default_value = metals.get(m.name, 0)
    return ims
def export(name):
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=84, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_morph=True, export_morph_normal=False, export_yup=True, export_tangents=False)
    print(name, os.path.getsize(f'{OUT}/{name}.glb') // 1024, 'KB')
def shot(name, cam=(1.6, -3.1, 1.55), look=(0, 0, .98), size=(560, 900), lens=50):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size; c = bpy.data.cameras.new('c'); c.lens = lens; co = link(bpy.data.objects.new('c', c)); co.location = cam; co.rotation_euler = (V(look) - V(cam)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 5; sc.view_settings.look = 'AgX - Medium High Contrast'; l.angle = .08; lo = link(bpy.data.objects.new('sun', l)); lo.rotation_euler = (.9, .15, .7); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.42, .5, .6, 1); bg.inputs[1].default_value = .35; sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
SKIN = lambda: mat('skin', (.56, .34, .235), .62, 0, 'skin'); STEEL = lambda: mat('steel', (.46, .475, .50), .36, 1, 'steel', (.30, .31, .335)); DARK = lambda: mat('darksteel', (.19, .195, .21), .42, 1, 'steel', (.12, .12, .135))
MAIL = lambda: mat('mail', (.36, .37, .39), .5, .8, 'mail'); LEATHER = lambda: mat('leather', (.17, .095, .05), .7, 0, 'leather'); BOOT = lambda: mat('boot', (.10, .06, .036), .75, 0, 'leather'); HOSE = lambda: mat('hose', (.17, .145, .115), .95, 0, 'cloth')
HAIR = lambda c=(.12, .07, .035): mat('hair', c, .85, 0, 'cloth')
