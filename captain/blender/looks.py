# Pictures of the soldiers before they are baked: posed on the skeleton, lit like a dull morning.
import json, os, math, numpy as np, bpy
from mathutils import Vector, Matrix, Quaternion
import human as hm
A = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
def poseof(m, D, hip=(0, 0, 0)):
    """D: bone -> rotation away from rest, in the man's own space (y up, facing +z), as the game stores it"""
    P = {}; R = {b: A @ (Quaternion((D[b][3], D[b][0], D[b][1], D[b][2])).to_matrix() if b in D else Matrix.Identity(3)) @ A.transposed() for b in m.bones}
    for b in m.bones: p = hm.PARENT[b]; P[b] = Vector(hm.J[b]) + A @ Vector(hip) if not p else P[p] + R[p] @ (Vector(hm.J[b]) - Vector(hm.J[p]))
    return R, P
def deform(m, o, R, P):
    n = len(o.data.vertices); co = np.empty(n * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); W = np.zeros((n, len(m.bones))); names = [g.name for g in o.vertex_groups]
    for v in o.data.vertices:
        for g in v.groups: W[v.index, m.ix[names[g.group]]] = g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9); out = np.zeros_like(co)
    for b, i in m.ix.items(): r = np.array(R[b]); out += W[:, i:i + 1] * ((co - np.array(hm.J[b])) @ r.T + np.array(P[b]))
    o.data.vertices.foreach_set('co', out.ravel()); o.data.update()
def cloak(m, col, col2, ragged=0.):
    """a cloak for the pictures; in the game it is real cloth, worked out live"""
    import army as A_; rows, n, vs, fs = 26, 30, [], []
    for j in range(rows + 1):
        u = j / rows; z = 1.475 - 1.12 * u
        for i in range(n + 1):
            k = i / n * 2 - 1; half = .19 + .20 * u ** .8; y = .150 + .16 * u - .10 * k * k * (1 - .4 * u) + .022 * math.sin(k * 13 + 1) * u + .012 * math.sin(k * 29) * u - (.10 * max(0, .12 - u) / .12); vs.append((k * half, y, z - .03 * k * k + (ragged * .10 * max(0, math.sin(k * 37 + 2) * math.sin(k * 11)) * max(0, (u - .85) / .15))))
    for j in range(rows):
        for i in range(n): a = j * (n + 1) + i; fs.append((a, a + n + 1, a + n + 2, a + 1))
    o = A_.solid(A_.mesh('cloak', vs, fs), .006, 0); P = np.array([v.co for v in o.data.vertices]); W = np.zeros((len(P), len(m.bones))); u = np.clip((1.40 - P[:, 2]) / .5, 0, 1); W[:, m.ix['chest']] = 1 - u; W[:, m.ix['hips']] = u; m.add(A_.paint(o, A_.mat('cloak', col, .95, 0, 'cloth', col2)), W)
def shoot(m, name, OUT):
    m.extra = []
    if 'captain' in name or 'leader' in name: cloak(m, *{'a': ((.16, .014, .014), (.07, .006, .006)), 'b': ((.45, .018, .016), (.26, .010, .010)), 'c': ((.05, .040, .034), (.022, .018, .015), 1.)}[name[0] if name[1] == '_' else 'a'] if 'captain' in name else {'a': ((.022, .023, .026), (.010, .010, .012)), 'b': ((.62, .42, .06), (.40, .26, .03)), 'c': ((.018, .018, .019), (.008, .008, .008), 1.)}[name[0] if name[1] == '_' else 'a'])
    st = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stands.json'))); D = st.get(os.environ.get('POSE', 'guard')); R, P = poseof(m, D['D'], D['hip'])
    for o in m.parts: n = len(o.data.vertices); co = np.empty(n * 3, 'f'); o.data.vertices.foreach_get('co', co); at = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', co); deform(m, o, R, P)
    def at_rest():                                                  # patterns are painted in the rest pose
     for mt in bpy.data.materials:
         if not mt.node_tree: continue
         N, L = mt.node_tree.nodes, mt.node_tree.links
         for t in [x for x in N if x.type == 'TEX_COORD']:
             for l in list(t.outputs['Object'].links): a = N.get('rest') or N.new('ShaderNodeAttribute'); a.name = 'rest'; a.attribute_name = 'rest'; to = l.to_socket; L.remove(l); L.new(a.outputs['Vector'], to)
    import props; q3 = lambda q: Quaternion((q[3], q[0], -q[2], q[1])).to_matrix().to_4x4(); p3 = lambda p: Vector((p[0], -p[2], p[1])); st = os.environ.get('STYLE', name[0] if name[1] == '_' else 'a'); side = 0 if ('captain' in name or 'ours' in name or name == 'knight') else 1
    make = {'sword': lambda: props.sword(1.08 if 'captain' in name or 'leader' in name else 1.0, 'captain' in name or 'leader' in name), 'axe': props.poleaxe, 'long': props.longsword, 'spear': props.spear}[D['key']]
    def rest_(o): n = len(o.data.vertices); co = np.empty(n * 3, 'f'); o.data.vertices.foreach_get('co', co); o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', co); return o
    for o in map(rest_, make()): o.data.transform(Matrix.Translation(p3(D['weapon']['p'])) @ q3(D['weapon']['q'])); m.extra.append(o)
    if D['shield']:
        cols = {'a': (((.27, .022, .020), (.13, .01, .01), ('cross', (.60, .54, .42))), ((.030, .075, .105), (.012, .032, .048), ('bend', (.60, .47, .16)))), 'b': (((.56, .025, .022), (.36, .012, .012), ('cross', (.92, .84, .62))), ((.02, .13, .36), (.01, .07, .21), ('bend', (.90, .64, .10)))), 'c': (((.085, .012, .012), (.04, .006, .006), ('cross', (.26, .22, .17))), ((.030, .036, .040), (.012, .016, .018), ('bend', (.20, .19, .17))))}[st][side]
        for o in map(rest_, props.heater(*cols)): o.data.transform(Matrix.Translation(p3(D['shield']['p'])) @ q3(D['shield']['q'])); m.extra.append(o)
    at_rest(); low = min((v.co.z for o in m.parts for v in o.data.vertices)); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = int(os.environ.get('SAMPLES', 20)); sc.cycles.use_denoising = False; sc.render.film_transparent = bool(os.environ.get('CLEAR')); w, h = [int(x) for x in os.environ.get('RES', '420x620').split('x')]; sc.render.resolution_x, sc.render.resolution_y = w, h
    g = bpy.data.meshes.new('g'); g.from_pydata([(-9, -9, low), (9, -9, low), (9, 9, low), (-9, 9, low)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go); go.hide_render = bool(os.environ.get('CLEAR')); gm = bpy.data.materials.new('g'); gm.use_nodes = True; b = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.16, .15, .135, 1); b.inputs['Roughness'].default_value = .95; g.materials.append(gm)
    wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; bg = next(n for n in wo.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.46, .52, .58, 1); bg.inputs[1].default_value = .55; sc.view_settings.look = 'AgX - Medium High Contrast'
    for e, r, col, a in ((4.6, (.85, .15, .75), (1, .92, .80), .10), (3.0, (1.15, 0, -2.4), (.72, .84, 1), .15), (.9, (1.2, 0, -.9), (1, .9, .8), .6)): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = a; lo = bpy.data.objects.new('s', l); lo.rotation_euler = r; sc.collection.objects.link(lo)
    for k, (ang, ht, dist, lens, aim) in enumerate(json.loads(os.environ.get('CAMS', '[[25,1.35,4.4,62,0.93]]'))):
        c = bpy.data.cameras.new('c'); c.lens = lens; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); t = math.radians(ang); co.location = (math.sin(t) * dist, -math.cos(t) * dist, ht + low); co.rotation_euler = (Vector((0, 0, aim + low)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.filepath = f'{OUT}/look_{name}_{k}.png'; bpy.ops.render.render(write_still=True)
