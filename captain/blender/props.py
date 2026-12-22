# Weapons, shields and the scenery of the ford, modelled and painted in Blender from code.
# Weapons get baked textures; scenery carries its colour and soft shadow in the vertices, so it stays small.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from soldiers import *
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
def wall(L, T, H, broken=.5, arch=False):
    parts = []; z = -1.2; row = 0; hL = L / 2
    while z < H:
        h = R.uniform(.30, .42); x = -hL - (0 if row % 2 else .0); first = True
        while x < hL - .05:
            w = R.uniform(.42, .85) * (.6 if first and row % 2 else 1); first = False; w = min(w, hL - x); 
            if hL - x - w < .22: w = hL - x
            c = x + w / 2; top = H * (1 - broken * (.5 + .5 * math.sin(c * 1.7 + H * 5)) * .75); ap = arch and abs(c) < 1.05 and z + h / 2 < 3.4 - .35 * c * c and z + h > 1.1
            if z < top and not ap: parts.append(block((c, R.uniform(-.02, .02), z + h / 2), (w - .018, T * R.uniform(.96, 1.05), h - .016), R.randrange(9)))
            x += w
        z += h; row += 1
    return parts
def rock(s, seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); m = bpy.data.meshes.new('rock'); bm.to_mesh(m); bm.free(); o = link(bpy.data.objects.new('rock', m))
    for v in o.data.vertices: p = v.co.copy(); f = 1 + .34 * noise.noise(p * 1.1 + V((seed, 0, 0))) + .13 * noise.noise(p * 3.1 + V((0, seed, 0))) + .05 * noise.noise(p * 8); v.co = V((p.x * f, p.y * f * .86, max(-.5, p.z * f * .72))) * s
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .8; apply(o); smooth(o); return [paint(o, stone((.31, .305, .29), 5))]
def tree(seed, big):
    r = random.Random(seed); wood, leaves = [], []
    def limb(p, d, rad, ln, depth):
        pts = []; q = V(p); dd = V(d); n = 5
        for j in range(n + 1): u = j / n; pts.append((q.copy(), rad * (1 - .45 * u) * (1.35 if depth == 0 and j == 0 else 1), rad * (1 - .45 * u) * (1.35 if depth == 0 and j == 0 else 1))); q += dd * ln / n; dd = (dd + V((r.uniform(-.16, .16), r.uniform(-.16, .16), r.uniform(-.02, .12)))).normalized()
        o = loft('limb', pts, 8 if depth < 1 else 5 if depth < 2 else 3, cap=depth == 0); wood.append(o); end = pts[-1][0]
        if depth >= 2:
            for _ in range(3): leaves.append((end + V((r.uniform(-.6, .6), r.uniform(-.6, .6), r.uniform(-.35, .5))), r.uniform(.75, 1.2)))
        if depth < 3:
            for k in range([5, 3, 2][depth]):
                a = r.uniform(0, 6.28) if depth else k * 1.257 + r.uniform(-.3, .3); u = r.uniform(.45, 1) if depth else .5 + k * .1; b = pts[min(n, int(u * n + .5))][0]; dn = (dd * .55 + V((math.cos(a), math.sin(a), r.uniform(.12, .5)))).normalized(); limb(b, dn, rad * [.45, .5, .5][depth], ln * [.58, .62, .62][depth], depth + 1)
    limb((0, 0, -.4), (r.uniform(-.06, .06), r.uniform(-.06, .06), 1), .21 * big, 3.7 * big, 0)
    for o in wood: paint(o, mat('bark', (.155, .12, .085), .95, 0, 'wood', (.07, .053, .038)))
    w = join('trunk', *wood); vs, fs, uv, nr = [], [], [], []; cen = V((0, 0, 4.4 * big))
    for c, s in leaves:
        for k in range(2):
            a = r.uniform(0, 3.14); x = V((math.cos(a), math.sin(a), r.uniform(-.25, .25))).normalized(); y = (V((0, 0, 1)) + V((r.uniform(-.5, .5), r.uniform(-.5, .5), 0))).normalized(); i = len(vs); vs += [c - x * s - y * s, c + x * s - y * s, c + x * s + y * s, c - x * s + y * s]; fs.append((i, i + 1, i + 2, i + 3)); q = r.randrange(4); ux, uy = (q % 2) * .5, (q // 2) * .5; uv += [(ux, uy), (ux + .5, uy), (ux + .5, uy + .5), (ux, uy + .5)]
    lf = mesh('leaf', vs, fs); ul = lf.data.uv_layers.new(name='UVMap'); 
    for l in lf.data.loops: ul.data[l.index].uv = uv[l.vertex_index]
    lf.data.normals_split_custom_set_from_vertices([((v.co - cen).normalized() * .8 + V((0, 0, .35))).normalized() for v in lf.data.vertices]); return w, lf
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
def column(H): return [block((0, 0, -.6 + k * .56 + .28), (.80 if k > 0 else 1.05, .80 if k > 0 else 1.05, .55), k) for k in range(int((H + .6) / .56))] + [paint(loft('sh', [((0, 0, .5), .36, .36, (0, 0, 1)), ((0, 0, H), .33, .33, (0, 0, 1))], 14), stone())]
def bridge(L, W):
    p = []; n = int(L / .27)
    for k in range(n): o = box('pl', (0, 0, 0), (W * 2 + R.uniform(-.12, .12), .245, .07), bevel=.012); o.data.transform(Matrix.Translation(V((R.uniform(-.05, .05), -L / 2 + (k + .5) * L / n, R.uniform(-.012, .012)))) @ Matrix.Rotation(R.uniform(-.03, .03), 4, 'Z')); p.append(paint(o, mat('planks', (.25, .18, .11), .92, 0, 'wood', (.12, .085, .05))))
    for s in (1, -1): p.append(paint(box('beam', (s * W * .72, 0, -.13), (.2, L, .2), bevel=.02), WOOD())); p += [paint(loft('post', [((s * W * .98, y, -2.0), .085, .085), ((s * W * .98, y, .95), .07, .07)], 8), WOOD()) for y in (-L / 2 + .3, -L / 6, L / 6, L / 2 - .3)]; p.append(paint(box('rail', (s * W * .98, 0, .82), (.07, L - .3, .09), bevel=.012), WOOD()))
    return p
def cross(): return [block((0, 0, .35), (.24, .15, 1.5), 1), block((0, 0, .78), (.62, .14, .2), 2)]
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
        walls = [(4.8, 3.6, .35), (6, 2.4, .8), (6, 2.6, .7), (4, 4.2, .4), (10.9, 5.4, .3), (3, 4.4, .25), (3.4, 3.2, .5)]
        jobs = [(f'wall{i}', lambda L=L, H=H, b=b, i=i: wall(L, .9, H, b, i == 4)) for i, (L, H, b) in enumerate(walls)] + [('low0', lambda: wall(5.4, .62, .95, .25)), ('low1', lambda: wall(4.8, .62, .95, .35)), ('low2', lambda: wall(4.4, .62, .95, .3)), ('rock0', lambda: rock(1, 3)), ('rock1', lambda: rock(1, 9)), ('cart', cart), ('barrel', barrel), ('col0', lambda: column(3.2)), ('col1', lambda: column(1.3)), ('col2', lambda: column(2.2)), ('bridge', lambda: bridge(11, 1.45)), ('cross', cross), ('pole', pole), ('fire', fire)]
        for n, f in jobs: ps = f(); o = join(n, *ps); done.append(only([o], lambda: vcol(o)))
        for k in range(3): w, lf = tree(11 + k * 5, 1); w.name = f'trunk{k}'; done.append(only([w], lambda: vcol(w))); lf.name = f'leaf{k}'; done.append(lf)
    for q in done: q.hide_set(False); q.hide_render = False; select(q); bpy.ops.object.shade_smooth() if part == 'weapons' else None
    keep = set(done); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in keep]
    [q.data.color_attributes.remove(a) for q in done if part == 'weapons' for a in list(q.data.color_attributes)]; export(part)
    if os.environ.get('SHOT'):
        for i, q in enumerate(done): q.location = ((i - len(done) / 2) * (.5 if part == 'weapons' else 4), 0, 0)
        shot(part, (0, -6, 1.2) if part == 'weapons' else (0, -60, 14), (0, 0, .3) if part == 'weapons' else (0, 0, 2), (1400, 700), 40 if part == 'weapons' else 34)
