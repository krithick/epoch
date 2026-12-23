# Seven more weapons for the rack: falchion, battle axe, mace, flail, greatsword, war hammer, halberd. The hand is at the origin, the point is up (+z), the edge faces -y.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from props import blade, baked, only, BRASS, WOOD
import props

def slab(name, outline, t, edge):
    """a flat piece of steel from its outline (y, z), thin where `edge` says so (0 at the edge, 1 in the body)"""
    n = len(outline); c = (sum(p[0] for p in outline) / n, sum(p[1] for p in outline) / n); vs = []
    for s in (1, -1):
        vs += [(s * t * .5 * max(.05, edge(y, z)), y, z) for y, z in outline]; k = [(c[0] + (y - c[0]) * .55, c[1] + (z - c[1]) * .55) for y, z in outline]; vs += [(s * t * .5 * max(.05, edge(y, z)), y, z) for y, z in k]; vs.append((s * t * .5 * max(.05, edge(*c)), c[0], c[1]))
    m = 2 * n + 1; fs = []
    for i in range(n):
        j = (i + 1) % n; fs += [(i, j, n + j, n + i), (n + i, n + j, 2 * n), (m + j, m + i, m + n + i, m + n + j), (m + n + j, m + n + i, m + 2 * n), (j, i, m + i, m + j)]
    o = mesh(name, vs, fs); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); smooth(o, False); return o
def haft(z0, z1, r=.017): return paint(loft('shaft', [((0, 0, z0 + (z1 - z0) * k / 5), r, r) for k in range(6)], 10), WOOD())
def grip(z0=-.075, z1=.055, r=.0165): return paint(loft('grip', [((0, 0, z0), r * .9, r * 1.05), ((0, 0, (z0 + z1) / 2), r, r * 1.2), ((0, 0, z1), r * .9, r * 1.05)], 12), LEATHER())
def crescent(y0, y1, z0, z1, neck0, neck1, n=12):
    """an axe blade: a neck at the shaft that spreads to a curved edge"""
    out = [(y0, neck1)] + [(y0 + (y1 - y0) * .55, neck1 + (z1 - neck1) * .35)]; zc, h = (z0 + z1) / 2, (z1 - z0) / 2
    for k in range(n + 1): a = 1 - 2 * k / n; out.append((y1 * (.80 + .20 * math.sqrt(max(0, 1 - a * a))), zc + h * a))
    out += [(y0 + (y1 - y0) * .55, neck0 + (z0 - neck0) * .35), (y0, neck0)]; return out
def falchion():
    out = [(.020, .075), (.021, .30), (.020, .50), (.016, .62), (-.004, .700), (-.034, .735), (-.056, .690), (-.061, .60), (-.052, .48), (-.036, .32), (-.026, .18), (-.023, .075)]
    ed = lambda y, z: min(1, max(0, (y + .064 - .03 * max(0, 1 - z / .5)) / .030)) if z > .1 else 1
    return [paint(slab('b', out, .0085, ed), STEEL()), paint(loft('guard', [((0, -.085, .050), .009, .009), ((0, -.05, .062), .011, .010), ((0, 0, .066), .014, .013), ((0, .06, .064), .010, .010), ((0, .085, .078), .008, .008)], 10), STEEL()), grip(), paint(ball('pom', (0, 0, -.098), .025, 14, 10), STEEL())]
def hatchet():
    ed = lambda y, z: min(1, max(0, (y + .178) / .075)); h = slab('axe', crescent(-.012, -.178, .455, .715, .545, .635), .030, ed)
    return [haft(-.20, .665, .0165), paint(h, STEEL()), paint(box('sock', (0, .004, .590), (.044, .050, .105), bevel=.008), STEEL()), paint(box('poll', (0, .046, .590), (.030, .048, .055), bevel=.008), STEEL()), paint(box('lang', (0, 0, .47), (.040, .013, .19), bevel=.003), STEEL()), grip(-.10, .07, .0185), paint(loft('end', [((0, 0, -.225), .013, .013), ((0, 0, -.19), .021, .021)], 10), STEEL())]
def mace():
    p = [paint(loft('shaft', [((0, 0, -.17), .0135, .0135), ((0, 0, .10), .0135, .0135), ((0, 0, .50), .0125, .0125)], 12), STEEL()), paint(loft('core', [((0, 0, .47), .016, .016), ((0, 0, .50), .026, .026), ((0, 0, .60), .029, .029), ((0, 0, .665), .018, .018), ((0, 0, .70), .010, .010), ((0, 0, .715), .003, .003)], 14), STEEL()), grip(-.09, .07, .0180), paint(loft('ring', [((0, 0, .076), .026, .026), ((0, 0, .086), .026, .026)], 14), STEEL()), paint(ball('pom', (0, 0, -.185), .023, 12, 8), STEEL())]
    for k in range(7):
        a = k * math.tau / 7; f = slab('fl', [(-.020, .485), (-.046, .515), (-.070, .572), (-.052, .625), (-.020, .660)], .013, lambda y, z: .45 + .55 * min(1, max(0, (y + .070) / .03))); f.data.transform(Matrix.Rotation(a, 4, 'Z')); p.append(paint(f, STEEL()))
    return p
def flail(): return [haft(-.20, .43, .0175), paint(loft('cap', [((0, 0, .34), .021, .021), ((0, 0, .43), .022, .022), ((0, 0, .455), .012, .012)], 12), STEEL()), paint(loft('eye', [((0, 0, .455), .008, .008), ((0, 0, .478), .008, .008)], 8), STEEL()), grip(-.10, .07, .0190), paint(loft('end', [((0, 0, -.222), .014, .014), ((0, 0, -.18), .022, .022)], 10), STEEL())]
def flailball():
    """hangs from the origin: a short eye, then the ball with its spikes"""
    p = [paint(ball('ball', (0, 0, -.062), .046, 18, 12), STEEL()), paint(loft('eye', [((0, 0, -.022), .010, .010), ((0, 0, .004), .007, .007)], 8), STEEL())]; g = math.pi * (3 - math.sqrt(5))
    for k in range(16):
        z = 1 - 2 * (k + .5) / 16; r = math.sqrt(1 - z * z); d = V((math.cos(g * k) * r, math.sin(g * k) * r, z))
        if d.z > .88: continue
        c = V((0, 0, -.062)); s = loft('sp', [((0, 0, 0), .0095, .0095), ((0, 0, .030), .0012, .0012)], 6); s.data.transform(Matrix.Translation(c + d * .043) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); p.append(paint(s, STEEL()))
    return p
def link():
    n, k, R1, R2, r = 12, 6, .0105, .0185, .0036; vs, fs = [], []
    for i in range(n):
        a = i * math.tau / n; c = V((0, math.cos(a) * R1, math.sin(a) * R2)); d = V((0, math.cos(a) / R1, math.sin(a) / R2)).normalized()
        for j in range(k): b = j * math.tau / k; vs.append(c + d * math.cos(b) * r + V((1, 0, 0)) * math.sin(b) * r)
    for i in range(n):
        for j in range(k): a, b, c, d = i * k + j, i * k + (j + 1) % k, ((i + 1) % n) * k + (j + 1) % k, ((i + 1) % n) * k + j; fs.append((a, d, c, b))
    return [paint(mesh('link', vs, fs), STEEL())]
def great():
    p = [paint(blade('b', .235, 1.36, .0290, .0165, .0065, .08), STEEL()), paint(box('ric', (0, 0, .160), (.013, .046, .17), bevel=.003), STEEL()), paint(loft('guard', [((0, -.190, .062), .010, .010), ((0, -.12, .070), .011, .012), ((0, 0, .075), .016, .015), ((0, .12, .070), .011, .012), ((0, .190, .062), .010, .010)], 10), STEEL()), paint(loft('grip', [((0, 0, -.31), .0140, .0165), ((0, 0, -.16), .0160, .0195), ((0, 0, -.02), .0170, .0205), ((0, 0, .062), .0155, .0185)], 12), LEATHER()), paint(ball('pom', (0, 0, -.335), .030, 14, 10), STEEL())]
    for s in (1, -1): p.append(paint(slab('lug', [(s * .020, .205), (s * .070, .262), (s * .024, .245)], .010, lambda y, z: .6), STEEL()))
    for s in (.115, -.115): p.append(paint(ball('kn', (0, s * 1.70, .060), .013, 8, 6), STEEL()))
    return p
def hammer():
    p = [haft(-.62, .94), paint(box('sock', (0, 0, .915), (.050, .054, .115), bevel=.007), STEEL()), paint(box('neck', (0, -.055, .915), (.036, .07, .040), bevel=.006), STEEL()), paint(box('head', (0, -.112, .915), (.066, .058, .066), bevel=.007), STEEL()), paint(box('lang', (0, 0, .76), (.044, .013, .36), bevel=.003), STEEL()), paint(blade('top', .965, 1.10, .012, .007, .010, .05), STEEL())]
    for x in (-1, 1):
        for z in (-1, 1): s = loft('pr', [((0, 0, 0), .013, .013), ((0, 0, .024), .003, .003)], 4); s.data.transform(Matrix.Translation(V((x * .019, -.140, .915 + z * .019))) @ V((0, -1, 0)).to_track_quat('Z', 'Y').to_matrix().to_4x4()); p.append(paint(s, STEEL()))
    p.append(paint(loft('beak', [((0, .02, .920), .017, .021), ((0, .075, .922), .013, .017), ((0, .135, .905), .007, .010), ((0, .180, .876), .0015, .002)], 8), STEEL())); return p
def halberd():
    ed = lambda y, z: min(1, max(0, (y + .235) / .085)); h = slab('axe', crescent(-.014, -.235, .905, 1.250, 1.015, 1.165), .024, ed)
    return [haft(-.62, 1.06), paint(h, STEEL()), paint(box('sock', (0, 0, 1.09), (.046, .050, .20), bevel=.007), STEEL()), paint(box('lang', (0, 0, .90), (.044, .013, .34), bevel=.003), STEEL()), paint(slab('hook', [(.018, 1.130), (.070, 1.135), (.128, 1.105), (.160, 1.050), (.118, 1.072), (.070, 1.078), (.018, 1.070)], .016, lambda y, z: max(.15, 1 - y / .18)), STEEL()), paint(blade('top', 1.17, 1.50, .0165, .0075, .0095, .06), STEEL())]
if __name__ == '__main__':
    clear(); props.MUD[0] = .0; done = []
    for n, f, z in (('falchion', falchion, 256), ('hatchet', hatchet, 256), ('mace', mace, 256), ('flail', flail, 128), ('flailball', flailball, 128), ('link', link, 32), ('great', great, 256), ('hammer', hammer, 256), ('halberd', halberd, 256)):
        if os.environ.get('ONLY') and n not in os.environ['ONLY'].split(): continue
        ps = f(); done.append(only(ps, lambda: baked(n, ps, z)))
    for q in done: q.hide_set(False); q.hide_render = False; select(q); bpy.ops.object.shade_smooth()
    keep = set(done); [bpy.data.objects.remove(q) for q in list(bpy.data.objects) if q not in keep]; [q.data.color_attributes.remove(a) for q in done for a in list(q.data.color_attributes)]; export('arms')
    if os.environ.get('SHOT'):
        for i, q in enumerate(done): q.rotation_euler = (0, 0, math.radians(90 - 20)); q.location = ((i - len(done) / 2 + .5) * .42, 0, 0)
        shot('arms', (0, -5.6, .5), (0, 0, .36), (1500, 860), 46)
