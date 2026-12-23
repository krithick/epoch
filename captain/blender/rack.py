# The pictures on the rack: every weapon lying flat, all at the same scale. Usage: python rack.py folder, and then with any Python that has Pillow: python rack.py folder assets/rack.webp
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
KEYS = 'sword falchion hatchet mace flail daggers long great spear axe hammer halberd bow cross'.split(); W, H = 640, 120
if len(sys.argv) > 2:
    from PIL import Image
    out = Image.new('RGBA', (W, H * len(KEYS))); [out.paste(Image.open(f'{sys.argv[1]}/rack_{k}.png'), (0, i * H)) for i, k in enumerate(KEYS)]; out.save(sys.argv[2], quality=82, method=6); sys.exit()
import bpy
from mathutils import Matrix, Vector as V
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); WIDE = 2.62
bpy.ops.wm.read_factory_settings(use_empty=True)
for f in ('weapons', 'arms'): bpy.ops.import_scene.gltf(filepath=os.path.join(A, f + '.glb'))
sc = bpy.context.scene; O = {o.name: o for o in sc.objects if o.type == 'MESH'}
for i in range(8): l = O['link'].copy(); sc.collection.objects.link(l); O[f'l{i}'] = l; u = (i + .5) / 8; l.matrix_world = Matrix.Translation(V((0, -math.sin(u * math.pi) * .03, .478 + .243 * u))) @ Matrix.Rotation(math.pi / 2 * (i % 2), 4, 'Z') @ O['link'].matrix_world
O['cross'].matrix_world = Matrix.Rotation(math.radians(44), 4, 'Z') @ O['cross'].matrix_world; O['bolt'].matrix_world = Matrix.Rotation(math.radians(44), 4, 'Z') @ Matrix.Translation(V((0, -.036, .25))) @ O['bolt'].matrix_world
d2 = O['dagger'].copy(); sc.collection.objects.link(d2); O['d2'] = d2; O['daggers'] = O.pop('dagger'); d2.matrix_world = Matrix.Translation(V((0, .085, .10))) @ d2.matrix_world; O['daggers'].matrix_world = Matrix.Translation(V((0, -.075, 0))) @ O['daggers'].matrix_world
O['flailball'].matrix_world = Matrix.Translation(V((0, 0, .478 + .243))) @ Matrix.Rotation(math.pi, 4, 'X') @ O['flailball'].matrix_world
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = WIDE; cam.rotation_euler = (0, math.radians(90), 0); cam.matrix_world = Matrix(((0, 0, 1, 5), (-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
# the camera looks along -x; the picture's right is up along the weapon
cam.matrix_world = Matrix.Translation(V((5, 0, .25))) @ Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0))).to_4x4()
for p, e, s in ((V((4, -3, 2)), 95, 2), (V((3, 3, -1)), 30, 3), (V((5, 0, 3)), 40, 3)): l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = e; l.data.size = s; l.location = p; l.rotation_euler = (V((0, 0, .3)) - p).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(l)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .74, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = 'Standard'
for i, k in enumerate(KEYS):
    on = {k} | ({'flailball'} | {f'l{j}' for j in range(8)} if k == 'flail' else {'d2'} if k == 'daggers' else {'bolt'} if k == 'cross' else set())
    for n, o in O.items(): o.hide_render = n not in on
    ends = [(O[k].matrix_world @ V(c)).z for c in O[k].bound_box]; mid = (min(ends) + max(ends)) / 2 + (.12 if k == 'flail' else 0); cam.location.z = mid; sc.render.filepath = os.path.abspath(f'{sys.argv[1]}/rack_{k}.png'); bpy.ops.render.render(write_still=True)
