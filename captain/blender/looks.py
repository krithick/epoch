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
def shoot(m, name, OUT):
    st = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stands.json'))); D = st.get(os.environ.get('POSE', 'guard')); R, P = poseof(m, D['D'], D['hip'])
    for o in m.parts: n = len(o.data.vertices); co = np.empty(n * 3, 'f'); o.data.vertices.foreach_get('co', co); at = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', co); deform(m, o, R, P)
    for mt in bpy.data.materials:                                    # patterns are painted in the rest pose
        if not mt.node_tree: continue
        N, L = mt.node_tree.nodes, mt.node_tree.links
        for t in [x for x in N if x.type == 'TEX_COORD']:
            for l in list(t.outputs['Object'].links): a = N.get('rest') or N.new('ShaderNodeAttribute'); a.name = 'rest'; a.attribute_name = 'rest'; to = l.to_socket; L.remove(l); L.new(a.outputs['Vector'], to)
    if D.get('sword'):
        import props; mk = props.sword; 
        for o in mk(1.0, True): r = R['handR']; ax = r @ Vector((D['axis'][0], -D['axis'][2], D['axis'][1])); g = P['handR'] + r @ Vector((D['off'][0], -D['off'][2], D['off'][1])); y = (r @ Vector((-1, 0, 0))); y = (y - ax * y.dot(ax)).normalized(); o.data.transform(Matrix.Translation(g) @ Matrix((y.cross(ax), y, ax)).transposed().to_4x4())
    low = min((v.co.z for o in m.parts for v in o.data.vertices)); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = int(os.environ.get('SAMPLES', 20)); sc.cycles.use_denoising = False; w, h = [int(x) for x in os.environ.get('RES', '420x620').split('x')]; sc.render.resolution_x, sc.render.resolution_y = w, h
    g = bpy.data.meshes.new('g'); g.from_pydata([(-9, -9, low), (9, -9, low), (9, 9, low), (-9, 9, low)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go); gm = bpy.data.materials.new('g'); gm.use_nodes = True; b = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.16, .15, .135, 1); b.inputs['Roughness'].default_value = .95; g.materials.append(gm)
    wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; bg = next(n for n in wo.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.46, .52, .58, 1); bg.inputs[1].default_value = .55; sc.view_settings.look = 'AgX - Medium High Contrast'
    for e, r, col, a in ((4.2, (.85, .15, .75), (1, .93, .82), .12), (1.6, (1.1, 0, -2.5), (.75, .85, 1), .3)): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = a; lo = bpy.data.objects.new('s', l); lo.rotation_euler = r; sc.collection.objects.link(lo)
    for k, (ang, ht, dist, lens, aim) in enumerate(json.loads(os.environ.get('CAMS', '[[25,1.35,4.4,62,0.93]]'))):
        c = bpy.data.cameras.new('c'); c.lens = lens; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); t = math.radians(ang); co.location = (math.sin(t) * dist, -math.cos(t) * dist, ht + low); co.rotation_euler = (Vector((0, 0, aim + low)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; sc.render.filepath = f'{OUT}/look_{name}_{k}.png'; bpy.ops.render.render(write_still=True)
