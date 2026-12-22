# Builds the soldiers of the ford in Blender, from code: body, clothes, mail, plate, helmets, weapons, shields.
# Each man is one skinned mesh on a shared skeleton, with a painted and baked texture. Run with the bpy module.
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix, noise
MUD = [1.0]
OUT = sys.argv[-1] if len(sys.argv) > 1 else 'assets'
os.makedirs(OUT, exist_ok=True)
V = Vector
# ---------- skeleton (metres, z up, facing -y) ----------
BONES = {  # name: (parent, head, tail)
 'hips': (None, (0, 0, .98), (0, 0, 1.10)), 'spine': ('hips', (0, 0, 1.10), (0, .005, 1.28)), 'chest': ('spine', (0, .005, 1.28), (0, .01, 1.50)), 'neck': ('chest', (0, .01, 1.50), (0, -.005, 1.60)), 'head': ('neck', (0, -.005, 1.60), (0, -.01, 1.84)),
}
for s, n in ((1, 'L'), (-1, 'R')):
    BONES.update({
     f'shoulder{n}': ('chest', (.03 * s, .01, 1.455), (.175 * s, .015, 1.465)), f'upper{n}': (f'shoulder{n}', (.185 * s, .015, 1.45), (.345 * s, .02, 1.225)), f'fore{n}': (f'upper{n}', (.345 * s, .02, 1.225), (.485 * s, -.01, 1.01)), f'hand{n}': (f'fore{n}', (.485 * s, -.01, 1.01), (.54 * s, -.02, .92)),
     f'thigh{n}': ('hips', (.10 * s, 0, .95), (.115 * s, -.012, .51)), f'shin{n}': (f'thigh{n}', (.115 * s, -.012, .51), (.12 * s, .015, .095)), f'foot{n}': (f'shin{n}', (.12 * s, .015, .095), (.13 * s, -.15, .03)) })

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
def cut_face(o, w, lo, hi):
    dense(o, 2); bm = bmesh.new(); bm.from_mesh(o.data)
    def inside(c): z = (c.z - (lo + hi) / 2) / ((hi - lo) / 2); return c.y < -.02 and abs(z) < 1 and abs(c.x) < w * math.sqrt(1 - z * z * .72)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if inside(f.calc_center_median())], context='FACES'); bm.to_mesh(o.data); bm.free(); s = o.modifiers.new('sm', 'SMOOTH'); s.iterations = 3; apply(o); smooth(o)
def rumple(o, amp, freq, axis=None, seed=0):
    """cloth folds: push the surface along its normals with stretched noise"""
    o.data.update(); no = [v.normal.copy() for v in o.data.vertices]
    for v, n in zip(o.data.vertices, no): p = V((v.co.x * freq[0], v.co.y * freq[1], v.co.z * freq[2])) + V((seed, seed * 2.1, 0)); v.co += n * amp * noise.noise(p)
    o.data.update()

# ---------- materials: simple painted shaders, baked to one texture ----------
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
        if sign[0] == 'cross': f = ma('MAXIMUM', ma('MULTIPLY', ma('LESS_THAN', ma('ABSOLUTE', X), .022), ma('GREATER_THAN', Z, 1.14)), ma('MULTIPLY', ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', Z, 1.325)), .022), ma('LESS_THAN', ma('ABSOLUTE', X), .115)))
        elif sign[0] == 'scross': f = ma('MAXIMUM', ma('LESS_THAN', ma('ABSOLUTE', X), .035), ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', Z, .08)), .035))
        elif sign[0] == 'sbend': f = ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', ma('SUBTRACT', Z, .0), ma('MULTIPLY', X, 1.1))), .062)
        else: f = ma('LESS_THAN', ma('ABSOLUTE', ma('SUBTRACT', ma('SUBTRACT', Z, 1.24), ma('MULTIPLY', X, 1.25))), .042)
        base = mix(f, base, mix(ramp(nz(40, 5, .7), (0, 0, 0, 1), (1, 1, 1, 1), .3, .5), base, (*sign[1], 1)))
    h = None
    if kind == 'mail':
        w = N.new('ShaderNodeTexVoronoi'); w.inputs['Scale'].default_value = 95; L.new(tc.outputs['Object'], w.inputs['Vector']); h = w.outputs['Distance']; base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .15, .6), col, tuple(c * .22 for c in col[:3]) + (1,)); 
    elif kind == 'cloth': h = nz(60, 3, .7, stretch=(1, 1, .35)); base = mix(.35, base, ramp(nz(130, 2), (.35, .35, .35, 1), (1, 1, 1, 1)), 'MULTIPLY')
    elif kind == 'quilt':
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'X'; w.inputs['Scale'].default_value = 7.5; w.inputs['Distortion'].default_value = .4; L.new(tc.outputs['Object'], w.inputs['Vector']); h = w.outputs[1]; base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .02, .3), tuple(c * .35 for c in col[:3]) + (1,), base)
    elif kind == 'steel': h = nz(26, 6, .7); base = mix(ramp(nz(7, 6, .7), (0, 0, 0, 1), (1, 1, 1, 1), .52, .72), base, (.16, .10, .06, 1)); 
    elif kind == 'leather': h = nz(38, 6, .75)
    elif kind == 'wood': h = nz(10, 5, .6, stretch=(1, 1, .08) if name != 'planks' else (6, 6, .5)); base = mix(ramp(h, (0, 0, 0, 1), (1, 1, 1, 1), .3, .7), col2, col)
    elif kind == 'skin': h = nz(45, 5); base = mix(ramp(nz(11), (0, 0, 0, 1), (1, 1, 1, 1), .4, .7), base, (min(1, col[0] * 1.08), col[1] * .78, col[2] * .72, 1))
    # wear on edges, dirt in the hollows and mud from the ground up: this is what makes painted things look used
    g = N.new('ShaderNodeNewGeometry'); pt = ramp(g.outputs['Pointiness'], (0, 0, 0, 1), (1, 1, 1, 1), .5, .58); worn = tuple(min(1, c * 1.7 + .08) for c in col[:3]) + (1,) if kind != 'steel' else (.78, .79, .80, 1)
    base = mix(ramp(g.outputs['Pointiness'], (1, 1, 1, 1), (0, 0, 0, 1), .43, .5), base, tuple(c * .3 for c in col[:3]) + (1,)); base = mix(pt, base, mix(.45 if kind != 'steel' else .8, base, worn))
    sx = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sx.inputs[0]); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .62; mr.inputs[2].default_value = .02; L.new(sx.outputs['Z'], mr.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mr.inputs[4].default_value = MUD[0]; L.new(mr.outputs[0], mu.inputs[0]); L.new(ramp(nz(16, 6, .7), (0, 0, 0, 1), (1, 1, 1, 1), .38, .62), mu.inputs[1]); base = mix(mu.outputs[0], base, (.085, .06, .035, 1))
    L.new(base, b.inputs['Base Color']); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if h is not None: bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = {'mail': .9, 'steel': .12, 'quilt': .55}.get(kind, .3); bu.inputs['Distance'].default_value = .004 if kind != 'quilt' else .012; L.new(h, bu.inputs['Height']); L.new(bu.outputs[0], b.inputs['Normal'])
    m['orm'] = (rough, metal); return m
def paint(o, m): o.data.materials.clear(); o.data.materials.append(m); return o
def tag(o, *bones, rigid=False, swing=None, face=0., plate=0.):
    o['bones'] = ','.join(bones); o['rigid'] = 1 if rigid else 0; a = o.data.color_attributes.new(name='Tag', type='BYTE_COLOR', domain='POINT')
    for i, v in enumerate(o.data.vertices): a.data[i].color_srgb = (max(0, min(1, swing(v.co))) if swing else 0, face, plate, 1)
    return o
def hang(top, low): return lambda c: max(0, (top - c.z) / (top - low)) ** 1.15

SKIN = lambda: mat('skin', (.56, .34, .235), .62, 0, 'skin'); STEEL = lambda: mat('steel', (.46, .475, .50), .36, 1, 'steel', (.30, .31, .335)); DARK = lambda: mat('darksteel', (.19, .195, .21), .42, 1, 'steel', (.12, .12, .135))
MAIL = lambda: mat('mail', (.36, .37, .39), .5, .8, 'mail'); LEATHER = lambda: mat('leather', (.17, .095, .05), .7, 0, 'leather'); BOOT = lambda: mat('boot', (.10, .06, .036), .75, 0, 'leather'); HOSE = lambda: mat('hose', (.17, .145, .115), .95, 0, 'cloth')
HAIR = lambda c=(.12, .07, .035): mat('hair', c, .85, 0, 'cloth')
SIDES = ('L', 1), ('R', -1)

def head(beard, open_face=True):
    h = [ball('a', (0, .012, 1.735), (.079, .098, .108), 24, 16), ball('jaw', (0, -.030, 1.665), (.057, .062, .058)), ball('chin', (0, -.074, 1.634), (.026, .022, .020)), ball('brow', (0, -.077, 1.747), (.057, .018, .012)), ball('nose', (0, -.099, 1.703), (.0135, .020, .026)), ball('bridge', (0, -.090, 1.727), (.009, .013, .02)), ball('lip', (0, -.084, 1.664), (.024, .012, .009))]
    for s in (1, -1): h += [ball('cheek', (.038 * s, -.062, 1.697), (.024, .022, .019)), ball('ear', (.08 * s, .012, 1.713), (.010, .02, .028)), ball('wing', (.0105 * s, -.094, 1.692), (.008, .01, .008))]
    h.append(loft('neck', [((0, .012, 1.46), .066, .062), ((0, .008, 1.56), .056, .058), ((0, .0, 1.66), .058, .06)], 14)); o = remesh(join('head', *h), .0068, 5, 2600)
    for v in o.data.vertices:                                      # eye sockets
        for s in (1, -1):
            d = (v.co - V((.030 * s, -.094, 1.727))).length
            if d < .021: v.co.y += .0115 * (1 - (d / .021) ** 2)
    parts = [tag(paint(o, SKIN()), 'head', 'neck', 'chest', face=1.)]
    for s in (1, -1): parts.append(tag(paint(ball('eye', (.030 * s, -.0772, 1.7255), .0098, 12, 8), mat('eye', (.46, .43, .39), .25, 0, 'plain', (.1, .07, .05))), 'head', rigid=True, face=1.)); parts.append(tag(paint(ball('lid', (.030 * s, -.0772, 1.7300), (.0122, .0112, .0088), 12, 8), SKIN()), 'head', rigid=True, face=1.)); parts.append(tag(paint(ball('lid2', (.030 * s, -.0765, 1.7185), (.0118, .0106, .0062), 12, 8), SKIN()), 'head', rigid=True, face=1.)); parts.append(tag(paint(ball('eb', (.031 * s, -.0905, 1.7475), (.0165, .0055, .0042), 10, 6), HAIR()), 'head', rigid=True, face=1.)); parts.append(tag(paint(ball('pupil', (.030 * s, -.0860, 1.7248), (.0043, .0022, .0043), 8, 6), mat('pupil', (.035, .022, .012), .2, 0, 'plain')), 'head', rigid=True, face=1.))
    if beard: b = remesh(join('beard', ball('b1', (0, -.052, 1.630), (.055, .048, .040)), ball('b2', (0, -.070, 1.605), (.034, .03, .034)), ball('b3', (.044, -.028, 1.665), (.018, .034, .04)), ball('b4', (-.044, -.028, 1.665), (.018, .034, .04)), ball('m1', (.017, -.095, 1.676), (.021, .01, .008)), ball('m2', (-.017, -.095, 1.676), (.021, .01, .008))), .008, 2, 700); rumple(b, .010, (70, 70, 18)); parts.append(tag(paint(b, HAIR()), 'head', rigid=True, face=1.))
    return parts

def body(coat, coatkind, coat2=None, length=.62, tabard=None, over=.0, plate=False, belt=True, scab=True):
    parts = []; C = mat('coat', coat, .92, 0, coatkind, coat2)
    # torso and skirt of the coat
    t = loft('torso', [((0, .0, 1.06), .150, .112), ((0, 0, 1.12), .142, .108), ((0, .004, 1.2), .148, .112), ((0, .004, 1.3), .176, .126), ((0, .008, 1.39), .196, .130), ((0, .012, 1.455), .180, .110), ((0, .012, 1.495), .128, .092), ((0, .010, 1.53), .082, .076), ((0, .008, 1.56), .07, .07)], 28, power=2.25); parts.append(tag(paint(t, C), 'spine', 'chest', 'hips', 'neck', 'shoulderL', 'shoulderR'))
    k = 28; rings = []
    for j in range(7): u = j / 6; rings.append(((0, .0, 1.10 - u * (1.10 - length)), .150 + .075 * u ** .8, .115 + .075 * u ** .8, (0, 0, 1)))
    sk = loft('skirt', rings, 48, cap=False, power=2.1); 
    for v in sk.data.vertices: a = math.atan2(v.co.y, v.co.x); u = (1.10 - v.co.z) / (1.10 - length); f = 1 + .055 * u * math.sin(a * 11 + 1.3) + .03 * u * math.sin(a * 5); v.co.x *= f; v.co.y *= f
    solid(sk, .010, -1); parts.append(tag(paint(sk, C), 'hips', 'thighL', 'thighR', swing=hang(1.05, length)))
    for n, s in SIDES:
        a = loft('arm', [((.105 * s, .014, 1.462), .050, .056), ((.150 * s, .014, 1.460), .068, .072), ((.202 * s, .016, 1.432), .075, .076), ((.255 * s, .018, 1.352), .060, .060), ((.315 * s, .02, 1.268), .055, .055), ((.345 * s, .02, 1.225), .054, .055), ((.385 * s, .012, 1.163), .054, .054), ((.435 * s, .0, 1.087), .046, .046), ((.468 * s, -.006, 1.036), .040, .040)], 16); rumple(a, .012, (18, 18, 30), seed=s); parts.append(tag(paint(a, C), f'upper{n}', f'fore{n}', f'shoulder{n}', 'chest'))
        # a hand closed round a grip that runs front to back, with real fingers
        c = V((.505 * s, -.014, .978)); out = V((s, 0, -.25)).normalized(); dn = V((-.25 * s, 0, -1)).normalized(); h = [ball('palm', c + V((-.004 * s, .002, .026)), (.027, .040, .026)), ball('back', c + V((.012 * s, .002, .020)), (.022, .038, .026)), loft('cuff', [((.452 * s, -.004, 1.060), .046, .046), ((.476 * s, -.008, 1.022), .036, .038), ((.492 * s, -.011, 1.000), .032, .037)], 14)]
        for q in range(4):
            y = -.034 + q * .0235; r0 = .0285 - .001 * abs(q - 1.4); pts = []
            for k in range(7): a = math.radians(62 - k * 40); pts.append(((c.x + s * math.cos(a) * r0, c.y + y, c.z + math.sin(a) * r0), .0112 - .0007 * k, .0112 - .0007 * k))
            h.append(loft('fing', pts, 8))
        h.append(loft('thumb', [((c.x - s * .016, c.y - .030, c.z + .024), .0125, .0125), ((c.x - s * .030, c.y - .034, c.z + .004), .0120, .0120), ((c.x - s * .022, c.y - .030, c.z - .018), .0108, .0108), ((c.x - s * .004, c.y - .026, c.z - .027), .0095, .0095)], 8)); g = remesh(join('hand', *h), .0052, 1, 1300 if plate else 1000); parts.append(tag(paint(g, LEATHER()), f'hand{n}', f'fore{n}'))
        if plate:
            for q in range(2): parts.append(tag(paint(solid(loft('gaunt', [((c.x + s * (.004 + q * .010), c.y + .002, c.z + .056 - q * .024), .038, .043 - q * .003, (.30 * s, 0, -1)), ((c.x + s * (.012 + q * .012), c.y + .002, c.z + .030 - q * .024), .036, .042 - q * .003, (.45 * s, 0, -1))], 16, False), .004), STEEL()), f'hand{n}', rigid=True, plate=1.))
        lg = loft('leg', [((.085 * s, .0, .99), .092, .104), ((.102 * s, -.002, .88), .089, .098), ((.108 * s, -.006, .74), .078, .086), ((.113 * s, -.012, .60), .064, .068), ((.115 * s, -.014, .51), .058, .062), ((.116 * s, .004, .42), .057, .064), ((.118 * s, .014, .32), .054, .062), ((.12 * s, .016, .20), .043, .047), ((.12 * s, .015, .12), .040, .044)], 16); rumple(lg, .010, (16, 16, 26), seed=s + 5); parts.append(tag(paint(lg, HOSE()), f'thigh{n}', f'shin{n}', 'hips'))
        bt = remesh(join('boot', loft('b', [((.12 * s, .012, .34), .063, .070), ((.12 * s, .016, .22), .052, .056), ((.12 * s, .02, .10), .048, .056), ((.12 * s, .02, .045), .046, .060)], 14), ball('toe', (.128 * s, -.095, .034), (.043, .085, .034)), ball('heel', (.12 * s, .03, .034), (.042, .05, .036)), ball('in', (.123 * s, -.035, .06), (.043, .075, .042))), .011, 3, 800)
        for v in bt.data.vertices: v.co.z = max(.0, v.co.z)
        parts.append(tag(paint(bt, BOOT()), f'shin{n}', f'foot{n}')); parts.append(tag(paint(loft('fold', [((.12 * s, .012, .355), .069, .076), ((.12 * s, .012, .315), .068, .074), ((.12 * s, .013, .30), .060, .067)], 14, False), BOOT()), f'shin{n}', rigid=True))
    if belt:
        q = (.014 if tabard else 0) + over * .5
        parts.append(tag(paint(loft('belt', [((0, 0, 1.080), .155 + q, .120 + q, (0, 0, 1)), ((0, 0, 1.085), .163 + q, .129 + q, (0, 0, 1)), ((0, 0, 1.125), .160 + q, .127 + q, (0, 0, 1)), ((0, 0, 1.13), .150 + q, .116 + q, (0, 0, 1))], 28, False, 2.25), LEATHER()), 'hips', 'spine')); parts.append(tag(paint(box('buckle', (0, -.131 - q, 1.107), (.045, .012, .045), bevel=.004), mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08))), 'hips', rigid=True)); parts.append(tag(paint(remesh(join('pouch', box('p', (.135, -.075, 1.03), (.065, .05, .085)), box('p2', (.135, -.092, 1.055), (.07, .03, .04))), .008, 3, 260), LEATHER()), 'hips', rigid=True))
    if scab:
        a, b_ = V((.175 + over, .035, 1.055)), V((.262 + over, .30, .42)); parts.append(tag(paint(loft('scab', [(a, .026, .012, b_ - a), (a.lerp(b_, .06), .027, .013, b_ - a), (a.lerp(b_, .9), .019, .010, b_ - a), (b_, .010, .008, b_ - a)], 12), LEATHER()), 'hips', rigid=True)); [parts.append(tag(paint(loft('loc', [(a.lerp(b_, u), .0285 - .008 * u, .0145 - .003 * u, b_ - a), (a.lerp(b_, u + .05), .0280 - .008 * u, .0142 - .003 * u, b_ - a)], 12), mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08))), 'hips', rigid=True, plate=1.)) for u in (.01, .32, .93)]
        parts.append(tag(paint(loft('strap', [((.10, -.128 - over, 1.11), .012, .004), ((.15 + over, -.06, 1.085), .012, .004), ((.180 + over, .03, 1.05), .012, .004)], 8), LEATHER()), 'hips', rigid=True))
    if tabard:
        T = mat('tabard', tabard[0], .95, 0, 'cloth', tabard[1], tabard[2] if len(tabard) > 2 else None); m = 18
        for sgn in (-1, 1):
            vs, fs = [], []; rows = 26
            for j in range(rows + 1):
                u = j / rows; z = 1.49 - u * (1.49 - .56)
                for i in range(m + 1):
                    x = (i / m - .5); w = .30 - .05 * max(0, min(1, (z - 1.38) / .1)) + .045 * max(0, min(1, (1.38 - z) / .2)) + max(0, (1.1 - z)) * .22; X = x * w; rx = .19 if z > 1.33 else .152 + max(0, 1.12 - z) * .17; ry = (.134 if z > 1.24 else .126) + max(0, 1.12 - z) * (.30 if over > .005 else .17) + over * (1 - .75 * math.exp(-((z - 1.105) / .05) ** 2)) - .010 * math.exp(-((z - 1.105) / .035) ** 2)
                    y = sgn * math.sqrt(max(.08, 1 - (X / (rx + .06)) ** 2)) * (ry + .013) + (.008 if sgn > 0 else 0) + .01 * math.sin(X * 38 + sgn) * max(0, 1.1 - z) * 2; vs.append((X, y, z))
            for j in range(rows):
                for i in range(m): a = j * (m + 1) + i; f = (a, a + 1, a + m + 2, a + m + 1); fs.append(f if sgn < 0 else tuple(reversed(f)))
            tb = mesh('tabard', vs, fs); solid(tb, .007, 0); parts.append(tag(paint(tb, T), 'chest', 'spine', 'hips', 'thighL', 'thighR', swing=hang(1.05, .54)))
    return parts

def strip(name, z, h, a, b, cy, a0, a1, off, deep=.012, p=2.0, n=14):
    """A narrow band that follows the curve of a helmet: a slit, a brow, a trim. Angles in degrees from straight ahead."""
    vs, fs = [], []
    for k in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * k / n); sx, cs = math.sin(t), math.cos(t); x = math.copysign(abs(sx) ** (2 / p), sx); y = -abs(cs) ** (2 / p)
        for r, dz in ((off, h), (off, -h), (-deep, -h), (-deep, h)): vs.append((x * (a + r), cy + y * (b + r), z + dz * .5))
        if k: i = (k - 1) * 4; fs += [(i + j, i + (j + 1) % 4, i + 4 + (j + 1) % 4, i + 4 + j) for j in range(4)]
    fs += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]; me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return o
def coif():
    o = loft('coif', [((0, .012, 1.385), .222, .158), ((0, .012, 1.45), .198, .140), ((0, .012, 1.505), .146, .118), ((0, .010, 1.555), .100, .102), ((0, .006, 1.61), .087, .098), ((0, .014, 1.68), .093, .104), ((0, .018, 1.75), .095, .108), ((0, .018, 1.82), .072, .086), ((0, .018, 1.85), .03, .035)], 28)
    cut_face(o, .066, 1.622, 1.80); rumple(o, .008, (14, 14, 22)); return tag(paint(solid(o, .008), MAIL()), 'head', 'neck', 'chest', 'shoulderL', 'shoulderR', swing=lambda c: .12 * max(0, (1.5 - c.z) / .12))
def helmet(kind):
    st = STEEL(); out = []
    if kind == 'kettle': out.append(loft('k', [((0, .006, 1.752), .175, .195, (0, 0, 1)), ((0, .008, 1.768), .155, .175, (0, 0, 1)), ((0, .01, 1.784), .108, .128, (0, 0, 1)), ((0, .012, 1.81), .102, .121, (0, 0, 1)), ((0, .012, 1.855), .086, .102, (0, 0, 1)), ((0, .012, 1.888), .052, .063, (0, 0, 1)), ((0, .012, 1.90), .01, .012, (0, 0, 1))], 28))
    if kind == 'nasal': out.append(loft('n', [((0, .012, 1.752), .100, .118, (0, 0, 1)), ((0, .012, 1.80), .097, .115, (0, 0, 1)), ((0, .012, 1.86), .072, .086, (0, 0, 1)), ((0, .010, 1.905), .036, .043, (0, 0, 1)), ((0, .008, 1.93), .006, .007, (0, 0, 1))], 26)); out.append(loft('band', [((0, .012, 1.745), .103, .121, (0, 0, 1)), ((0, .012, 1.775), .103, .121, (0, 0, 1))], 26, False)); out.append(box('nose', (0, -.116, 1.722), (.020, .010, .085), Matrix.Rotation(-.08, 4, 'X'), .003))
    if kind == 'great':
        g = loft('g', [((0, -.002, 1.575), .108, .128, (0, 0, 1)), ((0, -.002, 1.66), .112, .134, (0, 0, 1)), ((0, .0, 1.76), .112, .132, (0, 0, 1)), ((0, .004, 1.83), .099, .115, (0, 0, 1)), ((0, .006, 1.872), .082, .094, (0, 0, 1)), ((0, .006, 1.880), .02, .025, (0, 0, 1))], 30, power=2.2); out.append(g); out.append(strip('slit', 1.738, .011, .112, .1325, 0, -56, 56, .0016, p=2.2)); out.append(box('rib', (0, -.137, 1.70), (.016, .012, .20), None, .004)); out.append(strip('rib2', 1.752, .013, .112, .132, 0, -64, 64, .0065, p=2.2)); out.append(strip('rib3', 1.725, .010, .112, .1325, 0, -64, 64, .0055, p=2.2))
    if kind == 'visor':
        out.append(loft('v', [((0, .018, 1.60), .103, .116, (0, 0, 1)), ((0, .014, 1.70), .108, .124, (0, 0, 1)), ((0, .012, 1.79), .104, .122, (0, 0, 1)), ((0, .012, 1.86), .078, .094, (0, 0, 1)), ((0, .022, 1.915), .032, .040, (0, 0, 1)), ((0, .03, 1.935), .004, .005, (0, 0, 1))], 28)); out.append(loft('snout', [((0, -.06, 1.70), .097, .078, (0, -1, -.12)), ((0, -.11, 1.692), .082, .066, (0, -1, -.12)), ((0, -.16, 1.68), .046, .042, (0, -1, -.12)), ((0, -.19, 1.672), .012, .012, (0, -1, -.12))], 20)); [out.append(strip(f'eye{q}', 1.7735, .0105, .1055, .1225, .013, *q2, .0016)) for q, q2 in enumerate(((7, 44), (-44, -7)))]; out.append(strip('brow', 1.7865, .012, .1050, .1220, .013, -62, 62, .0060))
    black = mat('void', (.008, .008, .009), .9, 0, 'plain'); 
    for o in out: paint(o, black if o.name.startswith(('slit', 'eye', 'hole')) else st); tag(o, 'head', rigid=True, plate=0. if o.name.startswith(('slit', 'eye')) else 1.)
    return out
def plates(kind):
    out = []; st = STEEL()
    if kind == 'plate':
        cp = loft('cuirass', [((0, -.004, 1.14), .153, .124, (0, 0, 1)), ((0, -.006, 1.2), .160, .134, (0, 0, 1)), ((0, -.008, 1.3), .182, .150, (0, 0, 1)), ((0, -.004, 1.38), .186, .146, (0, 0, 1)), ((0, .004, 1.44), .160, .122, (0, 0, 1)), ((0, .01, 1.475), .118, .098, (0, 0, 1))], 30, False, 2.2); solid(cp, .008); out.append(tag(paint(cp, st), 'chest', 'spine', plate=1.))
        for j in range(3): out.append(tag(paint(solid(loft('fauld', [((0, 0, 1.14 - j * .045), .160 + j * .012, .130 + j * .012, (0, 0, 1)), ((0, 0, 1.085 - j * .045), .175 + j * .013, .145 + j * .013, (0, 0, 1))], 28, False, 2.2), .006), st), 'hips', 'spine', plate=1.))
    if kind in ('plate', 'half'):
        for n, s in SIDES:
            for j in range(3): c = V((.205 * s, .016, 1.440)) + V((.026 * s, .001, -.036)) * j; p = ball('paul', c, (.084 - j * .006, .088 - j * .006, .062), 18, 10); bm = bmesh.new(); bm.from_mesh(p.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < c.z - .012 - .02 * 0 and True], context='FACES'); bm.to_mesh(p.data); bm.free(); solid(p, .006); out.append(tag(paint(p, st), f'upper{n}', f'shoulder{n}', rigid=False, plate=1.))
            out.append(tag(paint(ball('cop', (.350 * s, .034, 1.222), (.052, .052, .052), 14, 10), st), f'upper{n}', f'fore{n}', plate=1.)); out.append(tag(paint(solid(loft('vam', [((.375 * s, .014, 1.178), .058, .058), ((.425 * s, .002, 1.10), .052, .052), ((.468 * s, -.006, 1.036), .044, .044)], 16, False), .005), st), f'fore{n}', rigid=True, plate=1.)); out.append(tag(paint(ball('knee', (.115 * s, -.030, .515), (.062, .056, .066), 16, 10), st), f'thigh{n}', f'shin{n}', plate=1.))
            if kind == 'plate': out.append(tag(paint(solid(loft('greave', [((.116 * s, .000, .47), .066, .074), ((.118 * s, .010, .34), .076, .084), ((.12 * s, .015, .14), .060, .066)], 18, False), .005), st), f'shin{n}', rigid=True, plate=1.)); out.append(tag(paint(solid(loft('cuisse', [((.105 * s, -.006, .80), .092, .100), ((.112 * s, -.012, .57), .074, .080)], 18, False), .005), st), f'thigh{n}', rigid=True, plate=1.))
    if kind == 'plate':
        for sx in (1, -1): out.append(tag(paint(loft('str', [((.085 * sx, -.145, 1.40), .014, .004), ((.095 * sx, -.115, 1.475), .014, .004), ((.095 * sx, .012, 1.515), .014, .004), ((.095 * sx, .10, 1.45), .014, .004)], 8), LEATHER()), 'chest', rigid=True)); out.append(tag(paint(ball('rond', (.212 * sx, -.075, 1.405), (.040, .012, .040), 14, 8), st), 'chest', 'shoulderL' if sx > 0 else 'shoulderR', rigid=True, plate=1.))
        for k in range(9): a = math.pi * (k / 8 - .5) * 1.5; out.append(tag(paint(ball('riv', (math.sin(a) * .160, -math.cos(a) * .133 - .003, 1.155), .0052, 6, 4), mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08))), 'spine', rigid=True, plate=1.))
        rg = loft('ridge', [((0, -.139, 1.17), .004, .004), ((0, -.166, 1.30), .006, .005), ((0, -.153, 1.40), .004, .004)], 6); out.append(tag(paint(rg, st), 'chest', rigid=True, plate=1.))
    if kind == 'mail':
        o = loft('hauberk', [((0, 0, .82), .242, .208, (0, 0, 1)), ((0, 0, .95), .212, .176, (0, 0, 1)), ((0, 0, 1.08), .166, .130, (0, 0, 1)), ((0, 0, 1.12), .160, .122, (0, 0, 1)), ((0, .004, 1.3), .182, .136, (0, 0, 1)), ((0, .008, 1.39), .204, .140, (0, 0, 1)), ((0, .012, 1.47), .165, .110, (0, 0, 1)), ((0, .012, 1.50), .10, .09, (0, 0, 1))], 34, False, 2.2); solid(o, .008); out.append(tag(paint(o, MAIL()), 'chest', 'spine', 'hips', 'thighL', 'thighR', swing=lambda c: .55 * max(0, (1.04 - c.z) / .24)))
        for n, s in SIDES: a = solid(loft('sleeve', [((.090 * s, .014, 1.470), .040, .050), ((.120 * s, .014, 1.472), .062, .070), ((.158 * s, .014, 1.462), .078, .083), ((.208 * s, .016, 1.424), .083, .084), ((.262 * s, .018, 1.342), .071, .071), ((.325 * s, .02, 1.255), .068, .068)], 18, False), .007); out.append(tag(paint(a, MAIL()), f'upper{n}', f'shoulder{n}', 'chest'))
    return out
def hood(col):
    o = loft('hood', [((0, .012, 1.37), .215, .158), ((0, .012, 1.46), .175, .130), ((0, .014, 1.54), .105, .105), ((0, .016, 1.62), .093, .104), ((0, .02, 1.70), .104, .120), ((0, .024, 1.77), .101, .122), ((0, .032, 1.84), .072, .092), ((0, .05, 1.875), .02, .03)], 26); cut_face(o, .072, 1.60, 1.81); rumple(o, .018, (12, 12, 18)); solid(o, .010); q = loft('tail', [((0, .10, 1.80), .05, .05), ((0, .17, 1.70), .035, .035), ((0, .19, 1.56), .022, .022), ((0, .185, 1.47), .012, .012)], 10); return [tag(paint(o, mat('hood', col, .95, 0, 'cloth')), 'head', 'neck', 'chest', 'shoulderL', 'shoulderR'), tag(paint(q, mat('hood', col, .95, 0, 'cloth')), 'head', 'chest', swing=lambda c: max(0, (1.78 - c.z) / .3))]

# ---------- skinning by distance to the allowed bones, then bake, then export ----------
def seg(p, a, b): ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (p - (a + ab * t)).length
def skeleton():
    a = bpy.data.armatures.new('rig'); o = link(bpy.data.objects.new('rig', a)); select(o); bpy.ops.object.mode_set(mode='EDIT')
    for n, (p, h, t) in BONES.items(): b = a.edit_bones.new(n); b.head, b.tail = h, t; b.roll = 0; b.parent = a.edit_bones[p] if p else None
    bpy.ops.object.mode_set(mode='OBJECT'); return o
def bind(parts, rig):
    import numpy as np
    for o in parts:
        names = o['bones'].split(','); gs = [o.vertex_groups.new(name=n) for n in names]; nv = len(o.data.vertices)
        if o['rigid'] or len(names) == 1: gs[0].add(list(range(nv)), 1, 'REPLACE'); continue
        W = np.array([[1 / (seg(v.co, V(BONES[n][1]), V(BONES[n][2])) + .016) ** 4 for n in names] for v in o.data.vertices]); W /= W.sum(1, keepdims=True); E = np.array([e.vertices[:] for e in o.data.edges])
        if len(E):
            for _ in range(5):
                S = np.zeros_like(W); c = np.zeros((nv, 1)); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); W = W * .5 + .5 * np.where(c > 0, S / np.maximum(c, 1), W)
        if len(names) > 4: cut = np.sort(W, 1)[:, -4][:, None]; W = np.where(W >= cut, W, 0)
        W = np.where(W < .015, 0, W); W /= W.sum(1, keepdims=True)
        for k, g in enumerate(gs):
            for v in np.nonzero(W[:, k])[0]: g.add([int(v)], float(W[v, k]), 'REPLACE')
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def bake(o, name, size=1024, samples=20):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.bake.margin = 6
    select(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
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
def grow(parts):
    for o in parts:
        b = o['bones'].split(',')[0]
        if b == 'head':
            for v in o.data.vertices: k = max(0, min(1, (v.co.z - 1.50) / .12)) * .07; p = V((0, .01, 1.56)); v.co = p + (v.co - p) * (1 + k)
        elif b.startswith('hand'):
            c = V((.505 * (1 if b[-1] == 'L' else -1), -.014, .985))
            for v in o.data.vertices: v.co = c + (v.co - c) * 1.12
def finish(name, parts, rig, target=9000, size=1024):
    grow(parts)
    bind(parts, rig); o = join(name, *parts)
    if tris(o) > target: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = target / tris(o); apply(o)
    t = o.modifiers.new('t', 'TRIANGULATE'); apply(o); smooth(o); ims = bake(o, name, size); m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = next(q for q in N if q.type == 'BSDF_PRINCIPLED')
    tx = {}
    for k in ('col', 'nrm', 'orm'): q = N.new('ShaderNodeTexImage'); q.image = ims[k]; tx[k] = q
    L.new(tx['col'].outputs[0], b.inputs['Base Color']); nm = N.new('ShaderNodeNormalMap'); L.new(tx['nrm'].outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal']); s = N.new('ShaderNodeSeparateColor'); L.new(tx['orm'].outputs[0], s.inputs[0]); L.new(s.outputs[1], b.inputs['Roughness']); L.new(s.outputs[2], b.inputs['Metallic'])
    o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); o.data.color_attributes.active_color = o.data.color_attributes['Tag']; o.parent = rig; a = o.modifiers.new('arm', 'ARMATURE'); a.object = rig; print(name, 'triangles', tris(o)); return o
def export(name):
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=76, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_yup=True, export_tangents=False)
    print(name, os.path.getsize(f'{OUT}/{name}.glb') // 1024, 'KB')
def shot(name, cam=(1.6, -3.1, 1.55), look=(0, 0, .98), size=(560, 900), lens=50):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size; c = bpy.data.cameras.new('c'); c.lens = lens; co = link(bpy.data.objects.new('c', c)); co.location = cam; co.rotation_euler = (V(look) - V(cam)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 5; sc.view_settings.look = 'AgX - Medium High Contrast'; l.angle = .08; lo = link(bpy.data.objects.new('sun', l)); lo.rotation_euler = (.9, .15, .7); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.42, .5, .6, 1); bg.inputs[1].default_value = .35; sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)

MEN = {  # name: (coat, kind, tabard, armour, helmet, beard, hood, length)
 'captain': dict(coat=(.13, .10, .08), kind='quilt', tab=((.30, .018, .020), (.15, .008, .010), ('cross', (.62, .56, .43))), arm='plate', helm=None, coif=True, beard=True, length=.60),
 'knight': dict(coat=(.13, .10, .08), kind='quilt', tab=((.55, .50, .40), (.34, .30, .23), ('cross', (.36, .02, .02))), arm='plate', helm='visor', coif=True, beard=False, length=.60),
 'ours_sword': dict(coat=(.44, .36, .24), kind='quilt', tab=((.27, .022, .020), (.13, .010, .010), ('cross', (.52, .47, .36))), arm='mail', helm='nasal', coif=True, beard=True, length=.64),
 'ours_light': dict(coat=(.36, .055, .045), kind='quilt', tab=None, arm=None, helm='kettle', coif=False, beard=True, length=.58, hood=(.20, .15, .10)),
 'theirs_sword': dict(coat=(.16, .17, .19), kind='quilt', tab=((.030, .075, .105), (.012, .032, .048), ('bend', (.60, .47, .16))), arm='mail', helm='great', coif=True, beard=False, length=.62),
 'theirs_light': dict(coat=(.075, .125, .14), kind='quilt', tab=None, arm='half', helm='kettle', coif=True, beard=True, length=.6),
 'leader': dict(coat=(.05, .05, .055), kind='quilt', tab=((.022, .022, .026), (.010, .010, .012), ('bend', (.68, .48, .12))), arm='plate', helm='visor', coif=True, beard=False, length=.58),
}
def build(name, size=1024, target=11500):
    clear(); random.seed(4); q = MEN[name]; target = 11000 if name in ('captain', 'knight', 'leader') else 8800; rig = skeleton(); parts = body(q['coat'], q['kind'], None, q['length'], q['tab'], {'mail': .024, 'plate': .034}.get(q['arm'], .004), q['arm'] in ('plate', 'half'), True, q.get('scab', True)); parts += head(q['beard'])
    if q['coif']: parts.append(coif())
    if q.get('hood'): parts += hood(q['hood'])
    if q['arm']: parts += plates(q['arm'])
    if q['helm']: parts += helmet(q['helm'])
    return finish(name, parts, rig, target, size)
if __name__ == '__main__':
    which = os.environ.get('ONLY', ','.join(MEN)).split(',')
    for n in which: build(n, int(os.environ.get('SIZE', 1024))); export(n) if not os.environ.get('NOEXPORT') else None; shot(n) if os.environ.get('SHOT') else None
