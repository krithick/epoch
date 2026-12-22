# Weapons, shields and the scenery of the ford, modelled and painted in Blender from code.
# Weapons get baked textures; scenery carries its colour and soft shadow in the vertices, so it stays small.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np
R = random.Random(7)

# ---------- weapons: the hand is at the origin, the point is up (+z), the cutting edge faces -y ----------
def blade(name, z0, z1, w0, w1, t, tip):
    vs, fs = [], []; rows = 12
    for j in range(rows + 1):
        u = j / rows; z = z0 + (z1 - z0) * u; w = w0 + (w1 - w0) * u; q = t * (1 - .35 * u); f = q * .42 if u < .7 else q
        if j == rows: w, q, f = .001, .001, .001; z = z1 + tip
        vs += [(0, -w, z), (q, -w * .42, z), (f, 0, z), (q, w * .42, z), (0, w, z), (-q, w * .42, z), (-f, 0, z), (-q, -w * .42, z)]
    for j in range(rows):
        for i in range(8): a, b = j * 8 + i, j * 8 + (i + 1) % 8; fs.append((a, b, b + 8, a + 8))
    fs.append(tuple(reversed(range(8)))); return mesh(name, vs, fs)
def BRASS(): return mat('brass', (.52, .36, .13), .38, 1, 'steel', (.36, .23, .07))
def WOOD(): return mat('wood', (.21, .125, .065), .75, 0, 'wood', (.10, .055, .028))
def sword(long=1.0, fancy=False):
    g = BRASS() if fancy else STEEL(); p = [paint(blade('b', .075, .80 * long, .0265, .016, .0055, .06), STEEL()), paint(loft('guard', [((0, -.115, .058), .009, .008), ((0, -.09, .062), .010, .010), ((0, 0, .066), .013, .012), ((0, .09, .062), .010, .010), ((0, .115, .058), .009, .008)], 10), g), paint(loft('grip', [((0, 0, -.075), .0145, .017), ((0, 0, -.02), .0165, .020), ((0, 0, .055), .0145, .017)], 12), LEATHER()), paint(loft('pom', [((-.011, 0, -.10), .012, .012), ((-.009, 0, -.10), .026, .026), ((.009, 0, -.10), .026, .026), ((.011, 0, -.10), .012, .012)], 16), g)]; return p
def longsword():                       # the upper hand is at the origin, the lower one 15 cm below it
    return [paint(blade('b', .082, 1.02, .0275, .015, .006, .07), STEEL()), paint(loft('guard', [((0, -.145, .066), .009, .009), ((0, -.10, .070), .010, .011), ((0, 0, .073), .014, .013), ((0, .10, .070), .010, .011), ((0, .145, .066), .009, .009)], 10), STEEL()), paint(loft('grip', [((0, 0, -.225), .0135, .016), ((0, 0, -.12), .0155, .019), ((0, 0, -.02), .0165, .020), ((0, 0, .062), .0150, .018)], 12), LEATHER()), paint(loft('wire', [((0, 0, -.10), .0168, .0200, (0, 0, 1)), ((0, 0, -.085), .0170, .0202, (0, 0, 1))], 12), STEEL()), paint(loft('pom', [((0, 0, -.225), .013, .014), ((0, 0, -.240), .024, .026), ((0, 0, -.262), .022, .024), ((0, 0, -.275), .010, .011)], 14), STEEL())]
def knife(): return [paint(blade('b', .06, .27, .015, .009, .004, .035), STEEL()), paint(loft('grip', [((0, 0, -.06), .013, .016), ((0, 0, .06), .012, .015)], 10), WOOD()), paint(box('g', (0, 0, .06), (.018, .05, .01), bevel=.003), STEEL())]
def spear(): return [paint(loft('shaft', [((0, 0, z), .0155, .0155) for z in (-.95, -.4, .1, .6, 1.25)], 9), WOOD()), paint(loft('sock', [((0, 0, 1.20), .019, .019), ((0, 0, 1.33), .012, .012)], 9), STEEL()), paint(blade('b', 1.32, 1.52, .034, .017, .007, .05), STEEL()), paint(loft('butt', [((0, 0, -1.0), .004, .004), ((0, 0, -.95), .018, .018), ((0, 0, -.86), .017, .017)], 9), STEEL())]
def poleaxe():
    p = [paint(loft('shaft', [((0, 0, z), .017, .017) for z in (-.62, -.2, .2, .6, .98)], 9), WOOD())]; vs = [(.0, -.03, .86), (0, -.03, .98), (.0, -.13, 1.03), (0, -.175, .99), (0, -.195, .92), (0, -.175, .85), (0, -.13, .81)]; hd = mesh('axe', vs, [tuple(range(7))]); solid(hd, .018, 0); smooth(hd, False)
    for v in hd.data.vertices: v.co.x *= max(.08, 1 - (abs(v.co.y) / .2) ** 1.5)
    p += [paint(hd, STEEL()), paint(box('ham', (0, .065, .92), (.042, .10, .046), bevel=.006), STEEL()), paint(blade('top', 1.0, 1.16, .012, .006, .010, .05), STEEL()), paint(box('lang', (0, 0, .80), (.044, .012, .42), bevel=.003), STEEL()), paint(box('sockt', (0, 0, .94), (.044, .046, .14), bevel=.006), STEEL())]; return p
def bow():
    pts = [((0, .0 + .16 * (abs(u) ** 2.1) , u * .82), .0085 + .0075 * (1 - abs(u)), .011 + .011 * (1 - abs(u))) for u in [k / 9 - 1 for k in range(19)]]; return [paint(loft('bow', pts, 8), WOOD()), paint(loft('grip', [((0, .0, -.055), .021, .025), ((0, 0, .055), .021, .025)], 10), LEATHER())]
def arrow():
    p = [paint(loft('s', [((0, 0, -.38), .0045, .0045), ((0, 0, .34), .0045, .0045)], 6), WOOD()), paint(blade('h', .34, .375, .010, .006, .004, .02), STEEL())]
    for k in range(3): a = k * 2.094; f = mesh('f', [(math.cos(a) * .004, math.sin(a) * .004, -.37), (math.cos(a) * .026, math.sin(a) * .026, -.355), (math.cos(a) * .024, math.sin(a) * .024, -.27), (math.cos(a) * .004, math.sin(a) * .004, -.24)], [(0, 1, 2, 3)]); solid(f, .0015, 0); p.append(paint(f, mat('feather', (.55, .52, .45), .95, 0, 'cloth')))
    return p
def heater(col, col2, sign):
    vs, fs = [], []; W, H, n, m = .30, .74, 14, 16
    half = lambda u: W if u < .38 else W * math.sqrt(max(0, 1 - ((u - .38) / .62) ** 1.9))
    for j in range(m + 1):
        u = j / m * .996
        for i in range(n + 1): x = (i / n * 2 - 1) * max(.006, half(u)); vs.append((x, -.075 + .52 * x * x + .03 * (u - .4) ** 2, .32 - u * H))
    for j in range(m):
        for i in range(n): a = j * (n + 1) + i; fs.append((a, a + n + 1, a + n + 2, a + 1))
    s = mesh('sh', vs, fs); rim = [i for i in range(n + 1)] + [j * (n + 1) + n for j in range(1, m + 1)] + [m * (n + 1) + i for i in range(n - 1, -1, -1)] + [j * (n + 1) for j in range(m - 1, 0, -1)]; pts = [V(vs[i]) for i in rim]
    solid(s, .016, 1); paint(s, mat('shield' + sign[0], col, .7, 0, 'cloth', col2, ('s' + sign[0], sign[1])))
    ring = []; k = len(pts)
    rv, rf = [], []
    for i, q in enumerate(pts):
        t = (pts[(i + 1) % k] - pts[i - 1]).normalized(); no = V((0, -1, 0)); b = t.cross(no).normalized()
        for c in range(6): a = c * math.pi / 3; rv.append(q + V((0, -.006, 0)) + no * math.cos(a) * .012 + b * math.sin(a) * .014)
    for i in range(k):
        for c in range(6): a, b = i * 6 + c, i * 6 + (c + 1) % 6; a2, b2 = ((i + 1) % k) * 6 + c, ((i + 1) % k) * 6 + (c + 1) % 6; rf.append((a, b, b2, a2))
    r = mesh('rim', rv, rf); smooth(r); parts = [s, paint(r, DARK())]
    for q in range(8): a = pts[int(q * k / 8)] * .9; parts.append(paint(ball('riv', (a.x, a.y - .008 + .0, a.z), .009, 8, 6), DARK()))
    parts.append(paint(box('strap', (0, -.045, .02), (.05, .012, .26), bevel=.003), LEATHER())); return parts

# shield badges are drawn in the shield's own coordinates
_old = mat
def baked(name, parts, size):
    o = join(name, *parts); t = o.modifiers.new('t', 'TRIANGULATE'); apply(o); smooth(o)
    m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = .7; apply(o); ims = bake(o, name, size); mt = bpy.data.materials.new(name); mt.use_nodes = True; N, L = mt.node_tree.nodes, mt.node_tree.links; b = next(q for q in N if q.type == 'BSDF_PRINCIPLED'); tx = {}
    for k in ('col', 'nrm', 'orm'): q = N.new('ShaderNodeTexImage'); q.image = ims[k]; tx[k] = q
    L.new(tx['col'].outputs[0], b.inputs['Base Color']); nm = N.new('ShaderNodeNormalMap'); L.new(tx['nrm'].outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal']); s = N.new('ShaderNodeSeparateColor'); L.new(tx['orm'].outputs[0], s.inputs[0]); L.new(s.outputs[1], b.inputs['Roughness']); L.new(s.outputs[2], b.inputs['Metallic'])
    o.data.materials.clear(); o.data.materials.append(mt); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); print(name, tris(o)); return o

# ---------- scenery ----------
def stone(c=(.36, .345, .31), k=0): return mat(f'stone{k}', c, .92, 0, 'leather', tuple(x * .62 for x in c))
def block(c, s, k): o = box('bl', (0, 0, 0), s, bevel=min(s) * .09, seg=1); o.data.transform(Matrix.Translation(V(c)) @ Matrix.Rotation(R.uniform(-.025, .025), 4, 'Z') @ Matrix.Rotation(R.uniform(-.02, .02), 4, 'Y')); return paint(o, stone(((.38, .36, .32), (.33, .32, .30), (.42, .385, .32))[k % 3], k % 3))
def ragged(name, cells, T, size=.075, rough=.030, target=2600):
    """a mass of rubble masonry: boxes of (x0, x1, z0, z1), fused, worn and uneven"""
    ps = [box('c', ((a + b) / 2, 0, (c + d) / 2), (b - a + .004, T, d - c)) for a, b, c, d in cells]; o = join(name, *ps) if len(ps) > 1 else ps[0]; r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = size; m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 2; m.factor = .4; apply(o); o.data.update(); no = [v.normal.copy() for v in o.data.vertices]
    for v, n in zip(o.data.vertices, no): p = v.co; k = noise.noise(V((p.x * 3.1, p.y * 3.1, p.z * 5.2)) + V((T, 0, 0))) + .6 * noise.noise(V((p.x * 8, p.y * 8, p.z * 12))); v.co = p + n * rough * k
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, target / tris(o)); apply(o); smooth(o); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = .9; apply(o); return paint(o, mat('masonry', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8)))
def wall(L, T, H, broken=.5, arch=False, windows=()):
    """what is left of a wall: the courses have fallen away in steps, and lancet windows still stand in it"""
    cells, x, w = [], -L / 2, .23; seed = R.uniform(0, 50)
    while x < L / 2 - .02:
        x1 = min(L / 2, x + w); c = (x + x1) / 2; top = H * (1 - broken * (.42 + .42 * math.sin(c * 1.15 + seed) + .30 * noise.noise(V((c * 1.6, seed, 0))))); top = max(.5 if H > 1.2 else .3, min(H, math.floor(top / .19) * .19 + .04 * noise.noise(V((c * 9, seed, 3))))); z = -1.0; gaps = []
        for wx, ww, z0, z1 in windows:
            u = abs(c - wx) / (ww / 2)
            if u < 1: gaps.append((z0, z1 + ww * .85 * math.sqrt(max(0, 1 - u ** 1.4))))                      # a pointed arch
        for a, b in sorted(gaps):
            if min(a, top) > z: cells.append((x, x1, z, min(a, top)))
            z = max(z, b)
        if top > z + .08: cells.append((x, x1, z, top))
        x = x1
    out = [ragged('wall', cells, T, .075 if H > 1.2 else .06, target=3400 if L > 8 else 2300 if H > 1.2 else 1000)]
    for wx, ww, z0, z1 in windows:                                                                         # dressed stone round the windows
        pts = [(wx - ww / 2 - .06, z0 - .05)] + [(wx - ww / 2 - .06, z1)] + [(wx + (ww / 2 + .06) * math.copysign(1, k) * abs(k), z1 + (ww * .85 + .06) * math.sqrt(max(0, 1 - abs(k) ** 1.4))) for k in np.linspace(-1, 1, 11)] + [(wx + ww / 2 + .06, z1), (wx + ww / 2 + .06, z0 - .05)]; keep = [p for p in pts if p[1] < H * .97]
        if len(keep) > 3: o = loft('frame', [((a, 0, b), .075, T / 2 + .035, (0, 0, 1) if i < 2 or i > len(keep) - 3 else (1, 0, 0)) for i, (a, b) in enumerate(keep)], 4, True, 2.0); [f for f in ()]; bpy.data.objects.remove(o)
    for k in range(int(L * (1.3 if H > 1.2 else .7))):
        s_ = R.uniform(.09, .22); sx = R.choice((-1, 1)); b = box('fallen', (0, 0, 0), (s_ * 1.7, s_ * 1.2, s_), bevel=s_ * .16, seg=1); b.data.transform(Matrix.Translation((R.uniform(-L / 2, L / 2), sx * (T / 2 + R.uniform(.05, .55)), s_ * .30)) @ Matrix.Rotation(R.uniform(0, 3), 4, 'Z') @ Matrix.Rotation(R.uniform(-.3, .3), 4, 'X')); out.append(paint(b, mat('masonry', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8))))
    return out
def rock(s, seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); m = bpy.data.meshes.new('rock'); bm.to_mesh(m); bm.free(); o = link(bpy.data.objects.new('rock', m)); cuts = [(V((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-.1, 1))).normalized(), R.uniform(.62, .86)) for _ in range(9)]
    for v in o.data.vertices:                                                                              # split faces, then weather
        p = v.co.copy(); [setattr(p, 'x', p.x) for _ in ()]
        for n, d in cuts:
            q = p.dot(n)
            if q > d: p -= n * (q - d) * .92
        f = 1 + .16 * noise.noise(p * 1.3 + V((seed, 0, 0))) + .07 * noise.noise(p * 3.6 + V((0, seed, 0))) + .025 * noise.noise(p * 9); v.co = V((p.x * f, p.y * f * .88, max(-.45, p.z * f * .80))) * s
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .34; apply(o); smooth(o); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = .75; apply(o); return [paint(o, mat('masonry', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8)))]
def tree(seed, big):
    """an oak: a flared bole, a few heavy limbs that fork three times, twigs of real leaves at every end"""
    r = random.Random(seed); wood, leaves = [], []
    def limb(p, d, rad, ln, depth):
        n = [7, 5, 3, 2][depth]; sides = [10, 6, 4, 3][depth]; pts = []; q = V(p); dd = V(d).normalized()
        for j in range(n + 1): u = j / n; flare = 1 + (1.1 * math.exp(-u * 9) if depth == 0 else 0); k = rad * (1 - .42 * u) * flare; pts.append((q.copy(), k, k)); q = q + dd * ln / n; dd = (dd + V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.1, .75))) * [.07, .20, .24, .22][depth]).normalized()
        o = loft('limb', pts, sides, cap=False); ul = o.data.uv_layers.new(name='UVMap'); rep = max(1, round(rad * 6.28 / .7)); acc = 0
        for f in o.data.polygons:
            ring_, i = divmod(f.index, sides); us = (i, i + 1, i + 1, i); vsn = (ring_, ring_, ring_ + 1, ring_ + 1)
            for l, a, b in zip(f.loop_indices, us, vsn): ul.data[l].uv = (a / sides * rep, b / n * ln / 1.1)
        wood.append(o); end = pts[-1][0]
        if depth == 3: leaves.append((end, dd.copy(), r.uniform(.50, .72)))
        if depth >= 2: [leaves.append((pts[k][0].copy(), (dd + V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.2, .6)))).normalized(), r.uniform(.42, .62))) for k in range(1, n)]
        if depth < 3:
            m = [6, 4, 3][depth]; a0 = r.uniform(0, 6.28)
            for k in range(m):
                a = a0 + k * 6.283 / m + r.uniform(-.35, .35); u = (.50 + .50 * k / (m - 1)) if depth == 0 else r.uniform(.4, 1); j = min(n, int(u * n + .5)); b = pts[j][0]; up_ = r.uniform(.05, .55) if depth == 0 else r.uniform(-.1, .5); dn = (dd * [.35, .7, .8][depth] + V((math.cos(a), math.sin(a), up_))).normalized(); limb(b, dn, pts[j][1] * [.52, .60, .62][depth], ln * [.62, .60, .60][depth], depth + 1)
    limb((0, 0, -.35), (r.uniform(-.08, .08), r.uniform(-.08, .08), 1), .24 * big, 4.1 * big, 0); w = join('trunk', *wood); paint(w, mat('bark', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8))); vs, fs, uv = [], [], []; cen = sum((c for c, _, _ in leaves), V((0, 0, 0))) / len(leaves); far = max((c - cen).length for c, _, _ in leaves)
    for c, d, s in leaves:
        for k in range(2):
            y = (d + V((r.uniform(-.35, .35), r.uniform(-.35, .35), r.uniform(-.2, .35)))).normalized(); x = y.cross(V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)))).normalized(); b = c - y * s * .18; i = len(vs); vs += [b - x * s, b + x * s, b + x * s + y * s * 2, b - x * s + y * s * 2]; fs.append((i, i + 1, i + 2, i + 3)); q = r.randrange(4); ux, uy = (q % 2) * .5, (q // 2) * .5; uv += [(ux, uy), (ux + .5, uy), (ux + .5, uy + .5), (ux, uy + .5)]
    lf = mesh('leaf', vs, fs); ul = lf.data.uv_layers.new(name='UVMap'); [setattr(ul.data[l.index], 'uv', uv[l.vertex_index]) for l in lf.data.loops]; a = lf.data.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
    for v in lf.data.vertices: e = (v.co - cen); k = min(1, e.length / far); g = .34 + .66 * k ** 1.3 * (.72 + .28 * max(-1, min(1, e.z / far * 1.6))); a.data[v.index].color_srgb = (g, g, g, 1)
    lf.data.normals_split_custom_set_from_vertices([((v.co - cen).normalized() * .85 + V((0, 0, .30))).normalized() for v in lf.data.vertices]); return w, lf
def cart():
    p = [box('bed', (0, 0, .62), (2.5, 1.15, .07), bevel=.01)] + [box('side', (0, s * .56, .82), (2.5, .05, .30), bevel=.01) for s in (1, -1)] + [box('end', (s * 1.24, 0, .80), (.05, 1.1, .28), bevel=.01) for s in (1, -1)] + [box('pole', (1.95, s * .36, .55), (1.6, .07, .07), bevel=.01) for s in (1, -1)]
    for s in (1, -1):
        rim = bpy.ops.mesh.primitive_torus_add(major_radius=.52, minor_radius=.045, major_segments=26, minor_segments=6, location=(0, s * .70, .53), rotation=(math.pi / 2, 0, 0)); p.append(bpy.context.active_object); p.append(loft('hub', [((0, s * .62, .53), .09, .09), ((0, s * .80, .53), .08, .08)], 10)); p += [box('sp', (0, s * .70, .53), (.045, .035, 1.02), Matrix.Rotation(k * math.pi / 5, 4, 'Y')) for k in range(5)]
    for o in p: select(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); paint(o, mat('planks', (.23, .155, .09), .9, 0, 'wood', (.10, .065, .038)))
    for k in range(5): o = ball('sack', (-.9 + k * .42, R.uniform(-.25, .25), .80 + .1 * (k % 2)), (.27, .24, .19), 12, 8); rumple(o, .05, (7, 7, 7), seed=k); p.append(paint(o, mat('sack', (.36, .29, .19), .97, 0, 'cloth')))
    return p
def barrel():
    p = [paint(loft('b', [((0, 0, 0), .27, .27), ((0, 0, .18), .325, .325), ((0, 0, .46), .35, .35), ((0, 0, .74), .325, .325), ((0, 0, .92), .27, .27)], 18), mat('planks', (.23, .155, .09), .9, 0, 'wood', (.10, .065, .038)))]
    return p + [paint(loft('h', [((0, 0, z), r, r, (0, 0, 1)), ((0, 0, z + .05), r + .003, r + .003, (0, 0, 1))], 18, False), DARK()) for z, r in ((.10, .312), (.30, .348), (.58, .348), (.78, .312))]
def column(H):
    M_ = mat('masonry', (.8, .8, .8), .95, 0, 'plain', (.8, .8, .8)); o = loft('col', [((0, 0, -.6), .46, .46, (0, 0, 1)), ((0, 0, .10), .46, .46, (0, 0, 1)), ((0, 0, .16), .42, .42, (0, 0, 1)), ((0, 0, .24), .43, .43, (0, 0, 1)), ((0, 0, .32), .34, .34, (0, 0, 1))] + [((.012 * math.sin(z * 9), .010 * math.cos(z * 7), z), .325 - .010 * (k % 2), .325 - .010 * (k % 2), (0, 0, 1)) for k, z in enumerate(np.arange(.42, H, .24))] + ([((0, 0, H), .34, .34, (0, 0, 1)), ((0, 0, H + .10), .44, .44, (0, 0, 1)), ((0, 0, H + .26), .47, .47, (0, 0, 1))] if H > 3 else [((.05, .03, H + .06), .24, .20, (.2, .1, 1))]), 18); dense(o, 1)
    for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); k = 1 - .035 * (v.co.z > .4) * (v.co.z < H) * abs(math.sin(a * 5)) + .03 * noise.noise(v.co * 5); v.co.x *= k; v.co.y *= k; v.co.z += (.10 * noise.noise(V((v.co.x * 5, v.co.y * 5, H))) if v.co.z > H - .02 and H < 3 else 0)
    smooth(o); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = .6; apply(o); return [paint(o, M_)]
def bridge(L, W):
    p = []; n = int(L / .27)
    for k in range(n): o = box('pl', (0, 0, 0), (W * 2 + R.uniform(-.12, .12), .245, .07), bevel=.012); o.data.transform(Matrix.Translation(V((R.uniform(-.05, .05), -L / 2 + (k + .5) * L / n, R.uniform(-.012, .012)))) @ Matrix.Rotation(R.uniform(-.03, .03), 4, 'Z')); p.append(paint(o, mat('planks', (.25, .18, .11), .92, 0, 'wood', (.12, .085, .05))))
    for s in (1, -1): p.append(paint(box('beam', (s * W * .72, 0, -.13), (.2, L, .2), bevel=.02), WOOD())); p += [paint(loft('post', [((s * W * .98, y, -2.0), .085, .085), ((s * W * .98, y, .95), .07, .07)], 8), WOOD()) for y in (-L / 2 + .3, -L / 6, L / 6, L / 2 - .3)]; p.append(paint(box('rail', (s * W * .98, 0, .82), (.07, L - .3, .09), bevel=.012), WOOD()))
    return p
def cross(): return [ragged('cross', [(-.12, .12, -.4, 1.12), (-.33, .33, .70, .92)], .16, .035, .012, 420)]
def pole(): return [paint(loft('p', [((0, 0, -.6), .04, .04), ((0, 0, 3.6), .028, .028)], 8), WOOD()), paint(ball('k', (0, 0, 3.64), .055, 10, 8), BRASS()), paint(loft('bar', [((-.02, 0, 3.45), .018, .018), ((1.05, 0, 3.45), .014, .014)], 6), WOOD())]
def fire(): return [paint(loft('log', [((math.cos(a) * .42, math.sin(a) * .42, .05), .06, .06), ((-math.cos(a) * .06, -math.sin(a) * .06, .30), .045, .045)], 7), mat('char', (.045, .036, .03), .97, 0, 'wood')) for a in (0, 1.05, 2.1, 3.14, 4.19, 5.24)] + [paint(o, stone((.25, .24, .23), 7)) for k in range(9) for o in [ball('st', (math.cos(k * .698) * .62, math.sin(k * .698) * .62, .06), (.14, .11, .10), 8, 6)]]
def vcol(o):
    """bake colour and soft shadow into the vertices"""
    t = o.modifiers.new('t', 'TRIANGULATE'); apply(o); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; a = o.data.color_attributes; 
    for n in ('Color', 'AO'): a.new(name=n, type='FLOAT_COLOR', domain='POINT')
    for m in o.data.materials: b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value = 0
    select(o); a.active_color = a['Color']; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, target='VERTEX_COLORS'); a.active_color = a['AO']; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    n = len(o.data.vertices) * 4; c = np.empty(n, 'f'); s = np.empty(n, 'f'); a['Color'].data.foreach_get('color', c); a['AO'].data.foreach_get('color', s); c = c.reshape(-1, 4); c[:, :3] *= .35 + .65 * np.clip(s.reshape(-1, 4)[:, :1], 0, 1); c[:, 3] = 1; a['Color'].data.foreach_set('color', c.ravel()); a.remove(a['AO']); a.active_color = a['Color']; a.render_color_index = 0
    m = bpy.data.materials.new('v'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; q = N.new('ShaderNodeVertexColor'); q.layer_name = 'Color'; L.new(q.outputs[0], next(x for x in N if x.type == 'BSDF_PRINCIPLED').inputs['Base Color']); o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); print(o.name, tris(o)); return o
def only(o, f):
    keep = set(o); 
    for q in list(bpy.data.objects): q.hide_render = q not in keep; q.hide_set(q not in keep)
    r = f(); return r
if __name__ == '__main__':
    part = os.environ.get('PART', 'weapons'); clear(); done = []
    if part == 'weapons':
        MUD[0] = .0; S = 256
        for n, f, z in (('sword', lambda: sword(), S), ('fancy', lambda: sword(1.08, True), S), ('long', longsword, S), ('knife', knife, 128), ('spear', spear, S), ('axe', poleaxe, S), ('bow', bow, S), ('arrow', arrow, 64), ('shield0', lambda: heater((.27, .022, .020), (.13, .01, .01), ('cross', (.60, .54, .42))), 512), ('shield1', lambda: heater((.030, .075, .105), (.012, .032, .048), ('bend', (.60, .47, .16))), 512)):
            ps = f(); done.append(only(ps, lambda: baked(n, ps, z)))
    else:
        walls = [(4.8, 3.9, .50), (6, 2.6, .85), (6, 3.0, .75), (4, 4.6, .55), (10.9, 5.9, .45), (3, 4.7, .45), (3.4, 3.6, .65)]
        win = {0: [(.2, .8, 1.3, 2.2)], 3: [(0, .85, 1.4, 2.6)], 4: [(-3.1, .85, 1.5, 2.7), (0, 1.25, 1.3, 3.3), (3.1, .85, 1.5, 2.7)], 2: [(-1.2, .8, 1.2, 1.9)]}; jobs = [(f'wall{i}', lambda L=L, H=H, b=b, i=i: wall(L, .9, H, b, False, win.get(i, ()))) for i, (L, H, b) in enumerate(walls)] + [('low0', lambda: wall(5.4, .62, .95, .25)), ('low1', lambda: wall(4.8, .62, .95, .35)), ('low2', lambda: wall(4.4, .62, .95, .3)), ('rock0', lambda: rock(1, 3)), ('rock1', lambda: rock(1, 9)), ('cart', cart), ('barrel', barrel), ('col0', lambda: column(3.2)), ('col1', lambda: column(1.3)), ('col2', lambda: column(2.2)), ('bridge', lambda: bridge(11, 1.45)), ('cross', cross), ('pole', pole), ('fire', fire)]
        for n, f in jobs: ps = f(); o = join(n, *ps); done.append(only([o], lambda: vcol(o)))
        for k in range(3): w, lf = tree((11, 23, 42)[k], 1); w.name = f'trunk{k}'; done.append(only([w], lambda: vcol(w))); lf.name = f'leaf{k}'; done.append(lf)
    for q in done: q.hide_set(False); q.hide_render = False; select(q); bpy.ops.object.shade_smooth() if part == 'weapons' else None
    keep = set(done); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in keep]
    [q.data.color_attributes.remove(a) for q in done if part == 'weapons' for a in list(q.data.color_attributes)]; export(part)
    if os.environ.get('SHOT'):
        for i, q in enumerate(done): q.location = ((i - len(done) / 2) * (.5 if part == 'weapons' else 4), 0, 0)
        shot(part, (0, -6, 1.2) if part == 'weapons' else (0, -60, 14), (0, 0, .3) if part == 'weapons' else (0, 0, 2), (1400, 700), 40 if part == 'weapons' else 34)
