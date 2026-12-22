# The soldiers, second generation. A real human body (human.py) standing on the motion library's own skeleton; every layer he wears is cut
# from the body's own surface, pushed outwards and smoothed, so that it fits him and bends where he bends.
# Usage: python army.py <out>        ONLY=captain,knight  SIZE=1024
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np, human as hm
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
BASE = None
# Skirts hang on ten little chains of three links round the hips. In the game each chain swings, falls and slides off the legs by itself (src/client/rig.ts).
RING, LINKS, HANG = 10, 3, ((1.00, .165, .140), (.86, .205, .180), (.72, .230, .205), (.56, .250, .228)); SCAB = (.205, .02, 1.035); CHAINS = [f'sk{i}{j}' for i in range(RING) for j in range(LINKS)]
def chain_at(i, j): z, rx, ry = HANG[j]; a = 2 * math.pi * i / RING; return (math.cos(a) * rx, MID + math.sin(a) * ry, z)
def hang_chains():
    hm.J['scab'] = SCAB; hm.PARENT['scab'] = 'hips'
    for i in range(RING):
        for j in range(LINKS): hm.J[f'sk{i}{j}'] = chain_at(i, j); hm.PARENT[f'sk{i}{j}'] = f'sk{i}{j - 1}' if j else 'hips'
class Man:
    def __init__(s, mix, faces=None):
        global BASE; BASE = BASE or hm.Base(); s.h = h = hm.Human(BASE, mix); s.v = hm.grip(h, h.v); s.bones, s.W = hm.fold(h); hang_chains(); s.bones = s.bones + CHAINS + ['scab']; s.W = np.concatenate([s.W, np.zeros((len(s.W), len(CHAINS) + 1))], 1); s.ix = {b: i for i, b in enumerate(s.bones)}
        s.F = np.array([f for f, g in zip(BASE.F, BASE.G) if g == 'body']); s.FT = np.array([f for f, g in zip(BASE.FT, BASE.G) if g == 'body']); s.used = np.unique(s.F); s.c = s.v[s.F].mean(1); s.kd = KDTree(len(s.used)); [s.kd.insert(s.v[i], int(i)) for i in s.used]; s.kd.balance(); s.outer = [s.surface(s.F, s.v)]
        n = np.zeros_like(s.v); a, b, c, d = (s.v[s.F[:, k]] for k in range(4)); fn = np.cross(c - a, d - b); [np.add.at(n, s.F[:, k], fn) for k in range(4)]; s.n = n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True)); s.fw = s.W[s.F].mean(1); s.parts = []
    def surface(s, F, v): return BVHTree.FromPolygons([tuple(p) for p in v], [tuple(int(i) for i in f) for f in F])
    def g(s, *names): return sum(s.fw[:, s.ix[n]] for n in names)
    def weights(s, P, k=8):
        """the way the body under each point moves"""
        o = np.zeros((len(P), len(s.bones)))
        for i, p in enumerate(P):
            for _, j, d in s.kd.find_n(p, k): o[i] += s.W[j] / (d + .004) ** 2
        return o / o.sum(1, keepdims=True)
    def add(s, o, W=None, bone=None, swing=None, face=0., plate=0., spread=0, keep=True):
        P = np.array([v.co for v in o.data.vertices])
        if bone: W = np.zeros((len(P), len(s.bones))); tot = sum(bone.values()) if isinstance(bone, dict) else 1; [W.__setitem__((slice(None), s.ix[b]), k / tot) for b, k in (bone if isinstance(bone, dict) else {bone: 1}).items()]
        elif W is None: W = s.weights(P)
        if spread: W = blur(o, W, spread)
        a = o.data.color_attributes.new(name='Tag', type='BYTE_COLOR', domain='POINT'); t = np.zeros((len(P), 4), 'f'); t[:, 3] = 1; t[:, 1] = face; made = o.data.materials[0].name.split('.')[0] if len(o.data.materials) else ''; t[:, 2] = 1 if plate > .5 else .56 if made == 'mail' else .32 if made in ('tabard', 'coat', 'hood', 'hose', 'jack') else 0     # what it is made of, for the fine detail the game adds
        if swing: t[:, 0] = [max(0, min(1, swing(p))) for p in P]
        a.data.foreach_set('color_srgb', t.ravel()) if hasattr(a.data[0], 'color_srgb') else a.data.foreach_set('color', t.ravel()); W = np.where(W < .012, 0, W)
        if W.shape[1] > 4: cut = np.sort(W, 1)[:, -4][:, None]; W = np.where(W >= cut, W, 0)
        W /= W.sum(1, keepdims=True)
        for i, b in enumerate(s.bones):
            nz = np.nonzero(W[:, i])[0]
            if len(nz): g = o.vertex_groups.new(name=b); [g.add([int(q)], float(W[q, i]), 'REPLACE') for q in nz]
        if plate > .5:
            o['rigid'] = 1; bm = bmesh.new(); bm.from_mesh(o.data)
            for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > .62)
            bm.to_mesh(o.data); bm.free()
        s.parts.append(o); return o
    def cut(s, name, mask, off, even=0, hold=0, fit=None):
        """A layer: the part of the body under `mask`, pushed out by `off` (number or function of the point) and evened out `even` times."""
        F = s.F[mask]; ids, inv = np.unique(F, return_inverse=True); F = inv.reshape(F.shape); P = s.v[ids].copy(); N = s.n[ids].copy(); E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]), 1), axis=0); cnt = np.zeros(len(P)); np.add.at(cnt, E.ravel(), 1)
        q, c = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]), 1), axis=0, return_counts=True); edge = np.zeros(len(P), bool); edge[q[c == 1].ravel()] = True; eb = q[c == 1]
        def even_(X, k):
            for _ in range(k):
                S = np.zeros_like(X); np.add.at(S, E[:, 0], X[E[:, 1]]); np.add.at(S, E[:, 1], X[E[:, 0]]); Y = X * .5 + .5 * S / cnt[:, None]; S2 = np.zeros_like(X); k2 = np.zeros(len(X)); np.add.at(S2, eb[:, 0], X[eb[:, 1]]); np.add.at(S2, eb[:, 1], X[eb[:, 0]]); np.add.at(k2, eb.ravel(), 1); Y[edge] = X[edge] * .5 + .5 * (S2[edge] / np.maximum(1, k2[edge, None])); X = Y
            return X
        N = even_(N, min(even, 14)); N /= np.linalg.norm(N, axis=1, keepdims=True); P2 = even_(P, even); o_ = np.array([off(p) for p in P]) if callable(off) else np.full(len(P), off); P2 = P2 + N * o_[:, None]
        d = ((P2 - P) * N).sum(1); low = o_ * .55 - d; P2 += N * np.maximum(0, low)[:, None]                          # never thinner than half the layer
        if fit: P2 = np.array([fit(V(p)) for p in P2])
        o = mesh(name, P2, F.tolist()); smooth(o); o['ids'] = [int(i) for i in ids]; return o
    def own(s, o): return s.W[np.array(o['ids'][:])]
    def wear(s, o, thick=0., W=None, **k):
        """Put a cut layer on. `thick` gives its hem an edge."""
        W = s.own(o) if W is None else W
        if thick:
            n0 = len(o.data.vertices); solid(o, thick, 1); n1 = len(o.data.vertices); W = np.concatenate([W, W])[:n1] if n1 == 2 * n0 else None
        return s.add(o, W, **k)
    def girth(s, z, ang, objs=(), near=.6):
        """how far the clothes already reach at this height, in this direction from the middle of the body"""
        d = V((math.cos(ang), math.sin(ang), 0)); best = .05
        for t in list(s.outer) + list(objs):
            h = t.ray_cast(V((0, MID, z)) + d * near, -d, near)
            if h[0] is not None: best = max(best, near - h[3])
        return best
    def layer(s, o): s.outer.append(BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]))
    def ring(s, name, zs, offs, n=40, even=6, arms=.27):
        """a band round the waist or hips that lies on whatever is worn beneath"""
        rows = []
        for z, off in zip(zs, offs):
            r = np.array([min(arms, s.girth(z, 2 * math.pi * i / n)) for i in range(n)])
            for _ in range(even): r = .5 * r + .25 * (np.roll(r, 1) + np.roll(r, -1))
            rows += [(math.cos(2 * math.pi * i / n) * (r[i] + off), MID + math.sin(2 * math.pi * i / n) * (r[i] + off), z) for i in range(n)]
        f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(zs) - 1) for i in range(n)]; o = mesh(name, rows, [tuple(reversed(q)) for q in f] if zs[0] < zs[-1] else f)
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); smooth(o); return o
MID = -.015
SIDES = ((1, 'L'), (-1, 'R'))
def blur(o, W, n):
    E = np.array([e.vertices[:] for e in o.data.edges])
    for _ in range(n): S = np.zeros_like(W); c = np.zeros((len(W), 1)); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); W = W * .5 + .5 * np.where(c > 0, S / np.maximum(c, 1), W)
    return W
def clear_of(m, o, gap, top=1.37):
    """push a layer out until it lies over everything worn beneath it"""
    for w in o.data.vertices:
        p = w.co
        if p.z < top: a = math.atan2(p.y - MID, p.x); r = math.hypot(p.x, p.y - MID); need = min(.26, m.girth(p.z, a)) + gap; k = need / r if r < need else 1; p.x *= k; p.y = MID + (p.y - MID) * k
    s_ = o.modifiers.new('s', 'SMOOTH'); s_.factor = .5; s_.iterations = 2; apply(o)
def hang(top, low, k=1.15): return lambda p: max(0, (top - p[2]) / (top - low)) ** k
def legs(m, P, slit=False):
    """skirts: the hips hold the top, below that every point follows the two chains it hangs between; a slit belongs to one side or the other"""
    W = np.zeros((len(P), len(m.bones))); st = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    u = (np.arctan2(P[:, 1] - MID, P[:, 0]) / (2 * math.pi) % 1) * RING; i0 = np.floor(u).astype(int) % RING; f = st(u - np.floor(u))
    if slit: f = np.where(i0 == 7, (u - np.floor(u) > .5).astype(float), f)
    z = P[:, 2]; top = st((1.02 - z) / .07); a = st((HANG[1][0] + .03 - z) / .06); b = st((HANG[2][0] + .03 - z) / .06); W[:, m.ix['hips']] = 1 - top
    for j, w in enumerate((top * (1 - a), top * a * (1 - b), top * a * b)):
        for k, g in ((0, 1 - f), (1, f)): np.add.at(W, (np.arange(len(P)), np.array([m.ix[f'sk{(q + k) % RING}{j}'] for q in i0])), w * g)
    return W

# ---------- the head: his own face, with real expressions ----------
EX = 'expression/units/caucasian/'
SHAPES = {
    'shout': {'mouth-open': 1., 'mouth-retraction': .25, 'eyebrows-left-down': .75, 'eyebrows-right-down': .75, 'nose-compression': .5},
    'pain': {'mouth-retraction': 1., 'mouth-part-later': .8, 'eye-left-slit': 1., 'eye-right-slit': 1., 'eyebrows-left-down': 1., 'eyebrows-right-down': 1., 'nose-compression': 1.},
    'blink': {'eye-left-closure': 1., 'eye-right-closure': 1.},
}
def face(m, skin, beard=None, hair=None, tris_=5200, cap=9., low=1.46):
    """the visible head; `cap` leaves out what a helmet hides"""
    h = m.h; v = m.v; c = m.c; hd = m.g('head', 'neck'); keep = (hd > .55) & (c[:, 2] > low) & ~((c[:, 2] > cap) & (c[:, 1] > -.06)); F = m.F[keep]; FT = m.FT[keep]; ids, inv = np.unique(F, return_inverse=True); F = inv.reshape(F.shape); P = v[ids].copy(); push = np.zeros(len(P))
    if beard:
        z, y, x = P[:, 2], P[:, 1], np.abs(P[:, 0]); lip = 1.578; k = np.clip((1.600 - z) / .026, 0, 1) * np.clip((z - 1.505) / .02, 0, 1) * np.clip((.045 - y) / .03, 0, 1); side = np.clip((x - .030) / .030, 0, 1) ** .8 * np.clip((1.636 - z) / .042, 0, 1) * np.clip((z - 1.52) / .02, 0, 1) * np.clip((.040 - y) / .02, 0, 1); mo = np.clip(1 - (((x) / .021) ** 2 + ((z - lip) / .0085) ** 2), 0, 1) ** .3 * (y < -.06); mask = np.clip(np.maximum(k, side) - mo * 1.4, 0, 1)
        nz = np.array([noise.noise(V((p[0] * 150, p[1] * 150, p[2] * 45))) for p in P]); push = mask * (.0035 + beard[1] * (.5 + .7 * nz)); P += m.n[ids] * push[:, None]; m.beard = (P.copy(), mask)
    o = mesh('head', P, F.tolist()); smooth(o); uv = o.data.uv_layers.new(name='src'); uv.data.foreach_set('uv', BASE.T[FT.ravel()].ravel().astype('f')); T = BASE.T[FT.ravel()]; a, b = T.min(0), T.max(0); T2 = (T - a) / (b - a) * .985 + .0075; u2 = o.data.uv_layers.new(name='uv'); u2.data.foreach_set('uv', T2.ravel().astype('f')); o.data.uv_layers.active = u2; u2.active_render = True
    mt = bpy.data.materials.new('face'); mt.use_nodes = True; N, L = mt.node_tree.nodes, mt.node_tree.links; bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{hm.MH}/sys/skins/{skin}'); um = N.new('ShaderNodeUVMap'); um.uv_map = 'src'; L.new(um.outputs[0], im.inputs[0]); col = im.outputs[0]
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 34; nz.inputs['Detail'].default_value = 7; L.new(tc.outputs['Object'], nz.inputs[0]); rp = N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .46; rp.color_ramp.elements[1].position = .72; rp.color_ramp.elements[1].color = (.42, .42, .42, 1); L.new(nz.outputs[0], rp.inputs[0])
    def mixc(f, a_, b_):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; i = [q for q in x.inputs if q.type == 'RGBA']; fc = [q for q in x.inputs if q.type == 'VALUE'][0]
        if isinstance(f, float): fc.default_value = f
        else: L.new(f, fc)
        for q, w in zip(i, (a_, b_)): L.new(w, q) if not isinstance(w, tuple) else setattr(q, 'default_value', w)
        return [q for q in x.outputs if q.type == 'RGBA'][0]
    col = mixc(rp.outputs[0], col, (.13, .085, .055, 1))                                                            # a morning's dirt
    if beard:
        at = o.data.attributes.new('beard', 'FLOAT', 'POINT'); at.data.foreach_set('value', mask.astype('f')); an = N.new('ShaderNodeAttribute'); an.attribute_name = 'beard'; hn = N.new('ShaderNodeTexNoise'); hn.inputs['Scale'].default_value = 1; hn.inputs['Detail'].default_value = 3; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (420, 420, 60); L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], hn.inputs[0]); hr = N.new('ShaderNodeValToRGB'); hr.color_ramp.elements[0].position = .32; hr.color_ramp.elements[1].position = .68; bc = beard[0]; hr.color_ramp.elements[0].color = (*[q * .35 for q in bc], 1); hr.color_ramp.elements[1].color = (*[min(1, q * 1.5) for q in bc], 1); L.new(hn.outputs[0], hr.inputs[0]); ad = N.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; L.new(an.outputs['Fac'], ad.inputs[0]); ad.inputs[1].default_value = 1.35; ad.inputs[2].default_value = 0; m2 = N.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; L.new(ad.outputs[0], m2.inputs[0]); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .25; mr.inputs[2].default_value = .5; mr.inputs[3].default_value = .5; L.new(hn.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], m2.inputs[1]); cl = N.new('ShaderNodeClamp'); L.new(m2.outputs[0], cl.inputs[0]); col = mixc(cl.outputs[0], col, hr.outputs[0])
    L.new(col, bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .58; mt['orm'] = (.58, 0); o.data.materials.append(mt); W = m.W[ids]; src = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in f) for f in F]); m.face = dict(ids=ids, F=F, P=P, tree=src, n=m.n[ids], push=push)
    q = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if q > tris_: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris_ / q; apply(o)
    P3 = np.array([w.co for w in o.data.vertices]); own = np.zeros((len(P3), len(m.bones))); bar = []
    for i, p in enumerate(P3):
        loc, nn, fi, _ = src.find_nearest(V(p)); ids4 = F[fi]; d = np.array([1 / ((V(P[j]) - loc).length + 1e-4) ** 2 for j in ids4]); d /= d.sum(); own[i] = (W[ids4] * d[:, None]).sum(0); bar.append((ids4, d))
    m.face['bar'] = bar; m.add(o, own, face=1.); m.head = o; return o
def expressions(m):
    """after everything is joined and painted: the same face shouting, hurting, blinking"""
    o = m.head; f = m.face; o.shape_key_add(name='Basis')
    for k, mix in SHAPES.items():
        d = hm.grip(m.h, m.h.morph({EX + a: b for a, b in mix.items() if 'targets/' + EX + a in BASE.names})) - m.v; d = d[f['ids']]; sk = o.shape_key_add(name=k)
        for i, (j, w) in enumerate(f['bar']): sk.data[i].co = V(o.data.vertices[i].co) + V((d[j] * w[:, None]).sum(0))
def eyes(m, col=(.10, .055, .02)):
    for s, n in ((1, 'l'), (-1, 'r')):
        i = np.unique(np.concatenate([f for f, g in zip(BASE.F, BASE.G) if g == f'helper-{n}-eye'])); c = m.v[i].mean(0); r = float(np.ptp(m.v[i], axis=0).max() / 2) * .985; b = ball('eye', tuple(c), r, 14, 10); m.add(paint(b, mat('eye', (.62, .58, .54), .18, 0, 'plain', (.55, .48, .44))), bone='head', face=1.); d = V((s * .10, -1, .0)).normalized()
        for rr, q, cc, nm in ((.0066, .985, col, 'iris'), (.0031, 1.0, (.004, .004, .004), 'pupil')):
            p = ball(nm, (0, 0, 0), (rr, rr, .0016), 12, 6); p.data.transform(Matrix.Translation(V(c) + d * (r * q)) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()); m.add(paint(p, mat(nm, cc, .12, 0, 'plain', tuple(x * .5 for x in cc))), bone='head', face=1.)
def brows(m, col):
    for s in (1, -1):
        pts = [((s * x, y, z), a, b) for x, y, z, a, b in ((.013, -.1115, 1.6585, .0022, .0050), (.023, -.1105, 1.6605, .0024, .0056), (.035, -.1040, 1.6625, .0022, .0046), (.047, -.0920, 1.6600, .0014, .0022))]; P = []
        for p, a, b in pts: loc = m.face['tree'].find_nearest(V(p))[0]; P.append((loc + V((0, -.0006, 0)), a, b))
        m.add(paint(loft('brow', P, 8), mat('browhair', tuple(min(1, q * 1.7 + .03) for q in col), .9, 0, 'hair')), bone='head', face=1.)
def hairline(p, line=1.700):
    """how far above the hairline a point is; below it the number turns negative"""
    a = math.degrees(math.atan2(abs(p[0]), -(p[1] - CY))); return p[2] - float(np.interp(a, (0, 22, 40, 54, 64, 74, 84, 94, 118, 132, 150, 180), (line + .012, line + .010, line - .002, line - .012, 1.668, 1.634, 1.632, 1.668, 1.664, 1.622, 1.584, 1.576))) + .0035 * noise.noise(V((p[0] * 90, p[1] * 90, p[2] * 90)))
def hair(m, col, length=.016, line=1.700):
    """cropped hair: a cap of it for the mass, and locks over that (see strands)"""
    c = m.c; e = np.array([hairline(p, line) if p[2] > 1.55 else -1 for p in c]); k = (m.g('head') > .7) & (e > -.016)
    def grow(p): t = min(1, max(0, (hairline(p, line) + .003) / .020)); t = t * t * (3 - 2 * t); return -.0045 + t * (.0060 + length * (.72 + .5 * noise.noise(V((p[0] * 60, p[1] * 22, p[2] * 30)))))
    o = m.cut('hair', k, grow, 0); dense(o, 1); m.scalp = (o, col, line); m.add(paint(o, mat('hair', tuple(q * .8 for q in col), .82, 0, 'hair')), bone='head')
def strands(m, name):
    """locks of hair and tufts of fur: small tapering strips with their own colour, one mesh of their own"""
    vs, fs, no, cs, ws = [], [], [], [], []; R = np.random.default_rng(4)
    def scatter(o, n):
        A = np.array([f.area for f in o.data.polygons]); o.data.calc_loop_triangles(); T = o.data.loop_triangles; A = np.array([t.area for t in T]); pick = R.choice(len(T), n, p=A / A.sum())
        for i in pick: u, w = R.random(2); u, w = (1 - u, 1 - w) if u + w > 1 else (u, w); a, b, c = (o.data.vertices[k].co for k in T[i].vertices); yield a + (b - a) * u + (c - a) * w, T[i].normal.copy()
    def lock(ps, ns, wd, tint, tip, W):
        n0 = len(vs)
        for q, (p, n) in enumerate(zip(ps, ns)):
            d = (ps[min(q + 1, len(ps) - 1)] - ps[max(q - 1, 0)]).normalized(); side = n.cross(d).normalized(); u = q / (len(ps) - 1); w = wd * (1 - u ** 1.6) + .0002; sh = .55 + .45 * min(1, u * 1.6); c = tuple(min(1, (t * (1 - u * u) + e * u * u) * sh) for t, e in zip(tint, tip))
            for k in (-1, 1): vs.append(p + side * w * .5 * k); no.append((n + side * k * .45).normalized()); cs.append((*c, 1)); ws.append(W)
        for q in range(len(ps) - 1): a = n0 + q * 2; fs.append((a, a + 1, a + 3, a + 2))
    if getattr(m, 'scalp', None):
        o, col, line = m.scalp; o.data.update(); tree = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons]); crown = V((.012, CY + .040, 1.835)); hb = {'head': 1.}
        for p, n in scatter(o, 2300):
            e = hairline(p, line)
            if e < -.001: continue
            d = p - crown; d += V((-d.y, d.x, 0)) * .35; d += V((R.normal() * .02, R.normal() * .02, R.normal() * .02)); d -= n * d.dot(n); d.normalize(); L = (.022 + .016 * R.random()) * (.55 + .45 * min(1, e / .03)); ps, ns = [], []; q = p.copy()
            for i in range(4):
                near, nn, _, _ = tree.find_nearest(q); u = i / 3; ps.append(near + nn * (.0004 + .0050 * math.sin(u * 2.2) * (.5 + .8 * R.random()))); ns.append(nn.copy()); d = (d - nn * d.dot(nn) + V((0, 0, -.12))).normalized(); q = near + d * L / 3
            g = .55 + 1.25 * R.random() ** 1.5; lock(ps, ns, .0050 + .0045 * R.random(), tuple(t * g for t in col), tuple(t * g * 1.5 for t in col), hb)
    for o in [q for q in m.parts if q.name.split('.')[0] == 'fur']:
        kd = KDTree(len(o.data.vertices)); [kd.insert(w.co, w.index) for w in o.data.vertices]; kd.balance(); gn = {g.index: g.name for g in o.vertex_groups}; base = m.furcol
        for p, n in scatter(o, 2400):
            if n.z < -.6: continue
            out = V((p.x, p.y - .010, 0)).normalized(); d = (out * .55 + V((0, 0, -.8)) + V((R.normal(), R.normal(), R.normal())) * .28); d -= n * d.dot(n) * .8; d.normalize(); L = .016 + .016 * R.random(); W = {gn[g.group]: g.weight for g in o.data.vertices[kd.find(p)[1]].groups}; g = .35 + 1.0 * R.random(); ps = [p - n * .002, p + n * .0065 + d * L * .4, p + n * .0075 + d * L * .75, p + n * .0045 + d * L]; lock(ps, [n, n, (n + d * .3).normalized(), (n + d * .6).normalized()], .0042 + .003 * R.random(), tuple(t * g for t in base), tuple(min(.8, t * g * 1.6 + .05) for t in base), W)
    if not vs: return None
    o = mesh('hairs', vs, fs); smooth(o); a = o.data.color_attributes.new(name='Tag', type='BYTE_COLOR', domain='POINT'); a.data.foreach_set('color', np.array(cs, 'f').ravel()); o.data.normals_split_custom_set_from_vertices([tuple(n) for n in no]); mt = bpy.data.materials.new('hairs'); mt.use_nodes = True; b = next(x for x in mt.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .62; b.inputs['Metallic'].default_value = 0; o.data.materials.append(mt); o.data.color_attributes.active_color = a
    gs = {}
    for i, W in enumerate(ws):
        for k, w in W.items(): (gs.get(k) or gs.setdefault(k, o.vertex_groups.new(name=k))).add([i], w, 'REPLACE')
    print(name, 'locks and tufts, triangles', tris(o)); return o

# ---------- cloth ----------
TOP, ARMS = 1.500, ('upperL', 'upperR', 'foreL', 'foreR')
def torso(m, lo=.95, hi=TOP, arms=0., neck=.42):
    c = m.c; return (c[:, 2] > lo) & (c[:, 2] < hi) & (np.abs(c[:, 0]) < .178 + arms) & (m.g('head') < .3) & (m.g('neck') < neck + .2) & (m.g('handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR') < .72)
def hose(m, col=None):
    c = m.c; k = (c[:, 2] < .99) & (c[:, 2] > .10) & (np.abs(c[:, 0]) < .3) & (m.g('handL', 'handR', 'foreL', 'foreR') < .1); o = m.cut('hose', k, .007, 4); rumple(o, .010, (18, 18, 34), seed=2); m.wear(paint(o, mat('hose', col or (.17, .145, .115), .95, 0, 'cloth'))); m.layer(o)
def boots(m, top=.37, col=(.085, .050, .028), cuffs=True):
    B = mat('boot', col, .62, 0, 'leather', tuple(c * .4 for c in col)); c = m.c; k = (c[:, 2] < top) & (c[:, 2] > .055) & (np.abs(c[:, 0]) < .3) & (m.g('handL', 'handR', 'foreL', 'foreR') < .1); o = m.cut('boot', k, .015, 8); rumple(o, .013, (18, 18, 52), seed=7); m.wear(paint(o, B)); m.layer(o)
    for s, n in SIDES:
        vs, fs, a = [], [], 24; rows = [(-.218, .012, .030, 0.), (-.205, .034, .040, 0.), (-.170, .046, .052, 0.), (-.125, .052, .064, .0), (-.075, .051, .082, 0.), (-.030, .047, .108, 0.), (.015, .044, .128, 0.), (.050, .044, .120, 0.), (.082, .040, .100, 0.), (.104, .026, .070, 0.), (.112, .008, .045, 0.)]
        for y, w, hgt, z0 in rows:                                                                    # heel to toe, each slice a flat-bottomed arch
            cx = s * (.090 + .016 * max(0, (-y) / .2) - .010 * max(0, (-y - .15) / .06))
            for i_ in range(a): t = 2 * math.pi * i_ / a; cz, sx = math.cos(t), math.sin(t); vs.append((cx + w * math.copysign(abs(sx) ** .8, sx), y, max(0.004, (hgt * .5) + hgt * .5 * math.copysign(abs(cz) ** .7, cz))))
        for r in range(len(rows) - 1):
            for i_ in range(a): fs.append((r * a + i_, (r + 1) * a + i_, (r + 1) * a + (i_ + 1) % a, r * a + (i_ + 1) % a))
        fs += [tuple(range(a)), tuple(reversed(range((len(rows) - 1) * a, len(rows) * a)))]; f = mesh('foot', vs, fs); bm = bmesh.new(); bm.from_mesh(f.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(f.data); bm.free(); smooth(f); rumple(f, .006, (30, 30, 30), seed=s); P = np.array([w.co for w in f.data.vertices]); W = np.zeros((len(P), len(m.bones))); t = np.clip((-.085 - P[:, 1]) / .06, 0, 1); u = np.clip((P[:, 2] - .085) / .05, 0, 1) * .5; W[:, m.ix['toe' + n]] = t; W[:, m.ix['foot' + n]] = (1 - t) * (1 - u); W[:, m.ix['shin' + n]] = (1 - t) * u; m.add(paint(f, B), W)
        sl = f.copy(); sl.data = f.data.copy(); link(sl); sl.name = 'sole'
        for w in sl.data.vertices: w.co.x = s * .094 + (w.co.x - s * .094) * 1.07; w.co.y = -.05 + (w.co.y + .05) * 1.03; w.co.z = min(w.co.z, .016)
        sl.vertex_groups.clear(); sl.data.color_attributes.remove(sl.data.color_attributes['Tag']); m.add(paint(sl, mat('sole', (.035, .022, .014), .9, 0, 'leather')), W)
        if cuffs: m.add(paint(solid(loft('cuff', [((.089 * s, .030, top + .014), .068, .079), ((.089 * s, .029, top - .012), .073, .083), ((.089 * s, .028, top - .058), .073, .081), ((.089 * s, .028, top - .062), .066, .073)], 22, False), .005), mat('fold', tuple(min(1, x * 1.9) for x in col), .8, 0, 'leather')), bone='shin' + n)
        m.add(paint(loft('strap', [((math.cos(t) * .050 + .090 * s, .026 + math.sin(t) * .062, .118 + .006 * math.sin(t)), .0045, .011, (-math.sin(t), math.cos(t), 0)) for t in np.linspace(0, 2 * math.pi, 21)], 8, False), mat('leather', (.17, .095, .05), .66, 0, 'leather')), bone='shin' + n)
def coat(m, col, kind='quilt', length=.60, col2=None, thick=.024, sleeves=.715, name='coat', under=False, bare_=False, shown=0.):
    C = mat(name, col, .93, 0, kind, col2); c = m.c; x = np.abs(c[:, 0]); k = torso(m, .97) | ((c[:, 2] > 1.25) & (x > .15) & (x < sleeves) & (m.g(*ARMS, 'shoulderL', 'shoulderR', 'chest') > .5) & (m.g('head', 'neck') < .3))
    if shown: k &= x > shown                                                                           # mail over it: only the lower sleeves can ever be seen
    def off(p): ax = abs(p[0]); return thick * (1 if ax < .2 else .78 if ax < .45 else .62) * (1 + .10 * math.sin(ax * 62) * (ax > .26)) * (.42 if under and ax > .20 else 1)
    o = m.cut('coat', k, off, 14); rumple(o, .012, (9, 14, 14), seed=3); m.wear(paint(o, C), .006); m.layer(o)
    if not bare_: skirt(m, C, 1.03, length, .004, .052, folds=9, amp=.06)
def skirt(m, C, z0, z1, off, flare, folds=11, amp=.07, rows=9, n=60, swing=1., solid_=.008, slit=None, tag='skirt'):
    a = m.ring('top', [z0], [0], n); base = np.array([w.co for w in a.data.vertices]); bpy.data.objects.remove(a); r0 = np.hypot(base[:, 0], base[:, 1] - MID); hip = np.array([m.girth(.93, 2 * math.pi * i / n) for i in range(n)]); hip = np.minimum(hip, .25); vs = []
    for j in range(rows + 1):
        u = j / rows; z = z0 + (z1 - z0) * u
        for i in range(n):
            t = 2 * math.pi * i / n; r = r0[i] * (1 - min(1, u * 2.2)) + max(r0[i], hip[i]) * min(1, u * 2.2) + off + flare * u ** .85; r *= 1 + amp * u * (math.sin(t * folds + 1.1) * .7 + math.sin(t * (folds // 2) + .4) * .5); vs.append((math.cos(t) * r, MID + math.sin(t) * r * 1.02, z + .012 * u * math.sin(t * 5 + 2)))
    for turn, (dr, dz) in enumerate(((-.0035, -.003), (-.008, .002), (-.009, .020))):                      # the hem, folded inwards
        for i in range(n): p = V(vs[rows * n + i]); q = V((p.x, p.y - MID, 0)).normalized(); vs.append((p.x + q.x * dr, p.y + q.y * dr, p.z + dz))
    rows += 3; f = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(rows) for i in range(n)]
    if slit: f = [q for q in f if not any(abs(((2 * math.pi * ((q[0] % n) + .5) / n) - sl + math.pi) % (2 * math.pi) - math.pi) < math.pi / n * 1.01 and (q[0] // n) >= 1 for sl in slit)]
    o = mesh(tag, vs, f); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); P = np.array([w.co for w in o.data.vertices]); m.add(paint(o, C), legs(m, P, bool(slit)), swing=lambda p: .16, plate=0.); o['cloth'] = 1; m.layer(o); return o
def surcoat(m, col, col2, sign, length=.52, ragged=0., thick=.013):
    T = mat('tabard', col, .95, 0, 'cloth', col2, sign); c = m.c; x = np.abs(c[:, 0]); k = torso(m, 1.0, 1.497) & (x < np.where(c[:, 2] > 1.36, .150, .20)); base = max(.012, thick); grown = m.layers_off
    o = m.cut('surcoat', k, lambda p: grown + base, 18); rumple(o, .012, (10, 10, 6), seed=5); clear_of(m, o, .005); W0 = m.own(o); m.wear(paint(o, T), W=W0); m.layer(o); s = skirt(m, T, 1.04, length, .016, .092, folds=8, amp=.06, rows=12, slit=(math.pi * 1.5,), solid_=.005, tag='skirts')
    if ragged:
        for w in s.data.vertices:
            u = max(0, (length + .16 - w.co.z) / .16); w.co.z += u * ragged * .12 * max(0, noise.noise(V((w.co.x * 30, w.co.y * 30, 1.5))) + .2)
def belt(m, z=1.045, w=.040, col=(.17, .095, .05), pouch=True, scab=True, fancy=False):
    L_ = mat('leather', col, .66, 0, 'leather'); br = mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08)); o = m.ring('belt', [z - w / 2, z - w / 2 + .003, z + w / 2 - .003, z + w / 2], [.001, .007, .007, .001], 44, 5); P = np.array([q.co for q in o.data.vertices]); W = np.zeros((len(P), len(m.bones))); W[:, m.ix['hips']] = .55; W[:, m.ix['spine']] = .45; m.add(paint(o, L_), W); r = lambda a: m.girth(z, a) + .010
    y = MID - r(math.pi * 1.5); fr = join('buckle', *[box('b', p, q, bevel=.002) for p, q in (((0, y, z + w * .62), (.052, .007, .007)), ((0, y, z - w * .62), (.052, .007, .007)), ((.024, y, z), (.007, .007, w * 1.3)), ((-.024, y, z), (.007, .007, w * 1.3)), ((-.004, y - .002, z), (.042, .005, .005)))]); m.add(paint(fr, br), bone={'hips': 55, 'spine': 45}, plate=1.); m.add(paint(box('tail', (.045, y + .004, z - .055), (.022, .006, .13), Matrix.Rotation(.12, 4, 'Y'), .002), L_), bone='hips', swing=lambda p: max(0, (z - .03 - p[2]) / .3))
    if pouch: a = math.radians(-150); q = V((math.cos(a) * (r(a) + .022), MID + math.sin(a) * (r(a) + .022), z - .065)); o = remesh(join('pouch', box('p', q, (.075, .05, .085), Matrix.Rotation(a + math.pi / 2, 4, 'Z')), box('p2', q + V((0, 0, .022)) + V((math.cos(a), math.sin(a), 0)) * .012, (.082, .040, .045), Matrix.Rotation(a + math.pi / 2, 4, 'Z'))), .008, 3, 300); m.add(paint(o, L_), bone='hips')
    if scab:
        a0 = math.radians(8); p0 = V((math.cos(a0) * (r(a0) + .028), .02, z - .035)); p1 = p0 + V((.050, .36, -.66)); d = p1 - p0; m.add(paint(loft('scab', [(p0, .027, .013, d), (p0.lerp(p1, .06), .028, .014, d), (p0.lerp(p1, .9), .020, .011, d), (p1, .010, .008, d)], 12), L_), bone='scab'); [m.add(paint(loft('loc', [(p0.lerp(p1, u), .0300 - .009 * u, .0158 - .003 * u, d), (p0.lerp(p1, u + .05), .0295 - .009 * u, .0154 - .003 * u, d)], 12), br if fancy else STEEL()), bone='scab', plate=1.) for u in (.005, .30, .94)]; b = math.radians(-60); q0 = V((math.cos(b) * r(b), MID + math.sin(b) * r(b), z - .01)); m.add(paint(loft('hanger', [(q0, .012, .004), (q0.lerp(p0, .5) + V((.012, 0, -.004)), .012, .004), (p0 + V((.0, 0, -.03)), .012, .004)], 8), L_), bone='scab')
def gloves(m, col=(.20, .125, .07), cuff=True):
    G = mat('glove', col, .7, 0, 'leather'); c = m.c; k = (np.abs(c[:, 0]) > .700); o = m.cut('glove', k, .0042, 1); q = tris(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 2300 / q); apply(o); m.add(paint(o, G))
    if cuff:
        for s, n in SIDES: m.add(paint(solid(loft('cuff', [((.735 * s, .066, 1.440), .036, .044), ((.700 * s, .067, 1.440), .043, .050), ((.650 * s, .068, 1.440), .056, .062)], 18, False), .004), G), bone='fore' + n)

# ---------- mail ----------
def mail(m, length=.76, sleeve=.45, thick=.030, neck=True, under=False):
    c = m.c; x = np.abs(c[:, 0]); k = torso(m, .97) | ((c[:, 2] > 1.2) & (x > .15) & (x < sleeve) & (m.g(*ARMS, 'shoulderL', 'shoulderR', 'chest') > .5) & (m.g('head', 'neck') < .3)); o = m.cut('mail', k, lambda p: thick * (1 if abs(p[0]) < .2 else .45 if under else .95 + .45 * max(0, (abs(p[0]) - .36) / .1)), 16); rumple(o, .010, (10, 12, 12), seed=9); m.wear(paint(o, MAIL())); m.layer(o); skirt(m, MAIL(), 1.03, length, .002, .018, folds=8, amp=.03, rows=7, solid_=.005, tag='mailskirt')
def aventail(m, up=True, col=None):
    """the mail hood: over the head and shoulders, or pushed back round the neck"""
    M = MAIL() if col is None else mat('hood', col, .95, 0, 'cloth'); c = m.c; ax = np.abs(c[:, 0])
    if up: k = (m.g('head', 'neck') > .35) & (c[:, 2] > 1.44) & ~((c[:, 1] < -.050) & (ax < .060) & (c[:, 2] > 1.530) & (c[:, 2] < 1.700 - ax * .35)); o = m.cut('coif', k, .013 if col is None else .016, 12); rumple(o, .006, (24, 24, 30)); m.wear(paint(o, M), .005); m.layer(o)
    rings = []; n = 40
    for z, rx, ry, cy in ((1.575 if up else 1.565, .086, .094, -.018), (1.535, .098, .104, -.012), (1.50, .128, .122, -.004), (1.474, .172, .140, .004), (1.446, .206, .160, .010), (1.418, .226, .172, .012)): rings.append(((0, cy, z + (.0 if up else -.004)), rx, ry, (0, 0, 1)))
    o = loft('mantle', rings, n, False, 2.15)
    for w in o.data.vertices: a = math.atan2(w.co.y, w.co.x); w.co.z += (.030 * math.sin(a) ** 2 * (w.co.y > 0) - .02 * abs(math.cos(a)) + .012 * math.sin(a * 9)) * max(0, (1.50 - w.co.z) / .11)
    if not up:                                                                                         # the hood lies in folds behind the neck
        for w in o.data.vertices:
            if w.co.z > 1.52: b = max(0, w.co.y / .1); w.co += V((w.co.x * .30, .045 * b + .008, -.012 + .018 * b)); w.co.z += .010 * math.sin(math.atan2(w.co.y, w.co.x) * 5)
    dense(o, 1); rumple(o, .010, (16, 16, 26), seed=4); solid(o, .006); P = np.array([w.co for w in o.data.vertices]); W = m.weights(P); W[:, m.ix['chest']] += .8; W /= W.sum(1, keepdims=True); m.add(paint(o, M), W, swing=lambda p: .12 * max(0, (1.46 - p[2]) / .1), spread=6)
    if col is not None and up: q = loft('tail', [((0, .075, 1.735), .045, .045), ((0, .135, 1.665), .034, .034), ((0, .160, 1.55), .022, .022), ((0, .155, 1.46), .010, .010)], 10); m.add(paint(q, M), bone='head', swing=lambda p: max(0, (1.72 - p[2]) / .3))

# ---------- plate ----------
def plate_cut(m, name, mask, off, even, bone, st, thick=.0045, fit=None, crease=None):
    o = m.cut(name, mask, off, even, fit=fit); solid(o, thick, 1); b = o.modifiers.new('b', 'BEVEL'); b.width = .0022; b.segments = 1; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; apply(o); smooth(o); m.add(paint(o, st), bone=bone, plate=1.); return o
def tube(m, name, pts, st, bone, n=22, thick=.0045, power=2.0, open_=None, plate=1.):
    """a rolled plate along a limb; `open_` keeps only the part facing that way"""
    o = loft(name, pts, n, False, power)
    if open_:
        d, k = V(open_[0]).normalized(), open_[1]; bm = bmesh.new(); bm.from_mesh(o.data); cs = [V(p[0]) for p in pts]
        def rel(c): q = min(cs, key=lambda w: (w - c).length); a = (cs[-1] - cs[0]).normalized(); e = c - q; e -= a * e.dot(a); return e.normalized().dot(d) if e.length > 1e-6 else 1
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if rel(f.calc_center_median()) < k], context='FACES'); bm.to_mesh(o.data); bm.free()
    solid(o, thick, 1); b = o.modifiers.new('b', 'BEVEL'); b.width = .002; b.segments = 1; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; apply(o); smooth(o); m.add(paint(o, st), bone=bone, plate=plate); return o
def rivets(m, pts, bone, st=None, r=.0052):
    for p in pts: m.add(paint(ball('riv', p, r, 6, 4), st or mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08))), bone=bone, plate=1.)
AY, AZ = .067, 1.441                                                                                  # the line of the arm
def arms(m, st, full=True, big=1.0):
    for s, n in SIDES:
        # the shoulder: a cap and four lames that slide over one another
        for j in range(5):
            u = j / 4; x0, x1 = .108 + .034 * j, .188 + .037 * j; r = (.104 - .008 * j) * big; k = .086 if j == 0 else r; o = loft('paul', [((x0 * s, AY - .004, AZ + (.004 if j == 0 else 0)), k * .98, k * 1.02), (((x0 + x1) / 2 * s, AY - .004, AZ), r * 1.045, r * 1.06), ((x1 * s, AY - .004, AZ), r * (1.02 + .02 * (j == 4)), r * 1.04)], 26, False)
            bm = bmesh.new(); bm.from_mesh(o.data); lim = (-.30 - .10 * j); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median().z - AZ) / r < lim - .12], context='FACES'); bm.to_mesh(o.data); bm.free(); solid(o, .0045, 1); b = o.modifiers.new('b', 'BEVEL'); b.width = .002; b.segments = 1; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; apply(o); smooth(o)
            m.add(paint(o, st), bone={'shoulder' + n: (4 - j) / 4 * .82 + .001, 'upper' + n: .18 + .82 * j / 4, 'chest': .12 * (j == 0) + .001}, plate=1.)
        if not full: continue
        tube(m, 'rere', [((.318 * s, AY, AZ), .071, .071), ((.360 * s, AY + .001, AZ), .068, .068), ((.418 * s, AY + .002, AZ), .062, .062)], st, 'upper' + n)
        tube(m, 'vam', [((.520 * s, AY + .003, AZ), .063, .062), ((.560 * s, AY + .003, AZ), .062, .061), ((.625 * s, AY + .001, AZ), .053, .052), ((.690 * s, AY - .001, AZ), .044, .044), ((.700 * s, AY - .001, AZ), .046, .046)], st, 'fore' + n)
        for q, (dx, r) in enumerate(((-.036, .066), (.036, .064))): tube(m, 'lam', [(((.466 + dx - .016) * s, AY + .004, AZ), r, r), (((.466 + dx + .016) * s, AY + .004, AZ), r, r)], st, {('upper' if q == 0 else 'fore') + n: 3, ('fore' if q == 0 else 'upper') + n: 1}, open_=((0, 1, 0), -.55))
        c = ball('cop', (.466 * s, AY + .020, AZ), (.047, .062, .066), 18, 12); fan = ball('fan', (.466 * s, AY + .010, AZ + .058), (.050, .058, .009), 16, 8); m.add(paint(c, st), bone={'upper' + n: 1, 'fore' + n: 1}, plate=1.); m.add(paint(fan, st), bone={'upper' + n: 1, 'fore' + n: 1}, plate=1.)
def gauntlets(m, st):
    for s, n in SIDES:
        tube(m, 'bell', [((.748 * s, AY - .002, AZ + .003), .040, .049), ((.722 * s, AY - .002, AZ + .002), .044, .050), ((.685 * s, AY - .001, AZ), .056, .060), ((.640 * s, AY, AZ), .068, .071)], st, {'fore' + n: 3, 'hand' + n: 1}, 22)
        for j in range(3): x = .770 + .030 * j; tube(m, 'met', [((x * s, AY - .004, AZ + .004 - .004 * j), .036, .053 - .002 * j), (((x + .036) * s, AY - .004, AZ + .001 - .005 * j), .034, .052 - .002 * j)], st, 'hand' + n, 20, .004, open_=((0, 0, 1), .10))
        for f in range(4): y = AY + .036 - .026 * f; b = ball('kn', (.872 * s, y - .004, 1.436), (.018, .0125, .014), 10, 6); m.add(paint(b, st), bone='hand' + n, plate=1.)
def leg_plates(m, st, feet=True):
    c = m.c; x = np.abs(c[:, 0]); lg = (x < .3) & (m.g('handL', 'handR', 'foreL', 'foreR') < .1)
    for s, n in SIDES:
        sd = c[:, 0] * s > 0; plate_cut(m, 'cuisse', lg & sd & (c[:, 2] > .575) & (c[:, 2] < .815) & (c[:, 1] < .035), .020, 12, 'thigh' + n, st)
        plate_cut(m, 'greave', lg & sd & (c[:, 2] > .125) & (c[:, 2] < .455), .0165, 9, 'shin' + n, st)
        for q, (dz, r) in enumerate(((.042, .076), (-.044, .072))): tube(m, 'lam', [((.089 * s, -.004, .530 + dz + .018), r, r + .006), ((.089 * s, -.006, .530 + dz - .018), r, r + .006)], st, {('thigh' if q == 0 else 'shin') + n: 3, ('shin' if q == 0 else 'thigh') + n: 1}, open_=((0, -1, 0), -.1))
        k = ball('knee', (.089 * s, -.030, .530), (.066, .052, .060), 18, 12); w = ball('wing', (.150 * s, -.004, .530), (.009, .050, .056), 14, 10); m.add(paint(k, st), bone={'thigh' + n: 1, 'shin' + n: 1}, plate=1.); m.add(paint(w, st), bone={'thigh' + n: 1, 'shin' + n: 1}, plate=1.); r_ = loft('kr', [((.089 * s, -.078, .575), .003, .003), ((.089 * s, -.086, .530), .005, .004), ((.089 * s, -.076, .485), .003, .003)], 6); m.add(paint(r_, st), bone={'thigh' + n: 1, 'shin' + n: 1}, plate=1.)
        if feet:
            for j in range(5): y = .010 - .040 * j; t = max(0, -y / .16); tube(m, 'sab', [(((.092 + .010 * t) * s, y + .018, .020), .056 - .010 * t * t, .105 - .062 * t, (0, -1, 0)), (((.092 + .012 * t) * s, y - .026, .018), .054 - .012 * t * t, .092 - .062 * t, (0, -1, 0))], st, {'foot' + n: 1} if j < 3 else {'toe' + n: 1}, 20, .004, open_=((0, 0, 1), -.05))
def cuirass(m, st, faulds=4, tassets=True, waist=1.045):
    def chest(p):
        f = max(0, min(1, (-p.y - .02) / .05)); r = math.exp(-(p.x / .052) ** 2) * f; p.y -= .013 * r * math.sin(max(0, min(1, (p.z - 1.02) / .42)) * math.pi); p.z -= max(0, 1.24 - p.z) * .42; return p
    k = torso(m, 1.055, 1.470) & (np.abs(m.c[:, 0]) < np.where(m.c[:, 2] > 1.34, .150 - (m.c[:, 2] - 1.34) * .25, .20)) & ~((m.c[:, 2] > 1.425) & (np.abs(m.c[:, 0]) < .062)); o = m.cut('cuirass', k, m.layers_off + .030, 26, fit=chest); clear_of(m, o, .007); dense(o, 1); q_ = o.modifiers.new('q', 'SMOOTH'); q_.iterations = 6; apply(o); m.layer(o); solid(o, .006, 1); b = o.modifiers.new('b', 'BEVEL'); b.width = .0032; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; apply(o); smooth(o); P = np.array([w.co for w in o.data.vertices]); W = np.zeros((len(P), len(m.bones))); u = np.clip((P[:, 2] - 1.08) / .16, 0, 1); W[:, m.ix['chest']] = u; W[:, m.ix['spine2']] = (1 - u) * .7; W[:, m.ix['spine']] = (1 - u) * .3; m.add(paint(o, st), W, plate=1.)
    for j in range(faulds):
        z = 1.070 - .036 * j; f = .006 + .0095 * j; o = m.ring('fauld', [z + .012, z - .012, z - .032], [f, f + .008, f + .013], 44, 5); solid(o, .0045, 1); b = o.modifiers.new('b', 'BEVEL'); b.width = .002; b.segments = 1; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; apply(o); smooth(o); m.add(paint(o, st), bone={'hips': 1 + j, 'spine': max(.01, 3 - j)}, plate=1.); m.layer(o)
    if tassets:
        for s, n in SIDES: z = 1.070 - .036 * faulds; r = m.girth(z, math.radians(-90 + 32 * s)) + .010; tube(m, 'tass', [((.088 * s, .020, z), .098, r * .93 + .0), ((.096 * s, .016, z - .09), .104, r * .96 + .0), ((.098 * s, .012, z - .17), .084, r * .97)], st, {'hips': 1.2, 'thigh' + n: 1}, 26, open_=((.25 * s, -1, 0), .52))
    for s, n in SIDES: L_ = mat('leather', (.17, .095, .05), .66, 0, 'leather'); o = loft('strap', [((.096 * s, -.150, 1.395), .015, .0045), ((.106 * s, -.120, 1.455), .015, .0045), ((.108 * s, -.030, 1.512), .015, .0045), ((.104 * s, .070, 1.500), .015, .0045), ((.098 * s, .135, 1.43), .015, .0045)], 8); m.add(paint(o, L_), bone='chest'); rivets(m, [(.096 * s, -.158, 1.392)], 'chest', r=.008)
def tabs(m, cols, z=1.0):                                                                              # cloth strips at the hem, for colour
    pass

# ---------- helmets: built round this head, 9 cm wide each side of the middle, crown at 1.75 ----------
CY = -.020
def helmet(m, kind, st, trim=None, crest=None):
    out = []; up = (0, 0, 1); br = trim or mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08)); black = mat('void', (.006, .006, .007), .95, 0, 'plain')
    def put(o, mt=st, pl=1., b=None): m.add(paint(o, mt), bone=b or 'head', plate=pl); return o
    def shell(pts, n=36, t=.0045, power=2.0, cap=True): o = loft('h', [((0, CY + y, z), a, b, up) for z, a, b, y in pts], n, cap, power); q = o.modifiers.new('b', 'BEVEL'); q.width = .003; q.segments = 1; q.limit_method = 'ANGLE'; q.angle_limit = .9; apply(o); return o
    if kind == 'kettle':
        put(shell([(1.690, .185, .200, 0), (1.694, .190, .205, 0), (1.702, .182, .197, 0), (1.716, .140, .156, 0), (1.724, .112, .128, .001), (1.752, .110, .126, .002), (1.790, .098, .112, .003), (1.818, .070, .080, .004), (1.834, .030, .036, .004), (1.838, .006, .007, .004)], 40)); put(strip('band', 1.728, .016, .112, .128, CY + .001, -179, 179, .003, n=44)); rivets(m, [(math.sin(a) * .116, CY + math.cos(a) * .132, 1.728) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)], 'head', st, .0045); put(loft('comb', [((0, CY - .118, 1.755), .004, .006), ((0, CY - .085, 1.815), .005, .007), ((0, CY + .004, 1.842), .005, .007), ((0, CY + .09, 1.815), .005, .007), ((0, CY + .122, 1.755), .004, .006)], 8))
        L_ = mat('leather', (.17, .095, .05), .66, 0, 'leather'); [put(loft('chin', [((.098 * s, CY + .004, 1.700), .006, .0025), ((.092 * s, CY - .004, 1.610), .006, .0025), ((.050 * s, CY - .050, 1.530), .006, .0025), ((0, CY - .070, 1.512), .006, .0025)], 6), L_, 0.) for s in (1, -1)]
    if kind == 'nasal':
        put(shell([(1.672, .102, .121, 0), (1.700, .102, .121, 0), (1.745, .096, .113, .001), (1.785, .078, .092, .002), (1.820, .048, .056, .004), (1.846, .016, .019, .005), (1.852, .003, .003, .005)], 36)); put(strip('brow', 1.682, .024, .102, .121, CY, -179, 179, .0035, n=44), st); rivets(m, [(math.sin(a) * .1065, CY + math.cos(a) * .1255, 1.682) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)], 'head', br, .0045)
        put(loft('nose', [((0, CY - .123, 1.690), .012, .004), ((0, CY - .128, 1.655), .010, .004), ((0, CY - .129, 1.620), .015, .004), ((0, CY - .126, 1.606), .010, .003)], 10)); [put(loft('rib', [((math.sin(a) * .103, CY + math.cos(a) * .122, 1.695), .005, .004), ((math.sin(a) * .080, CY + math.cos(a) * .095, 1.785), .005, .004), ((0, CY + .005, 1.853), .004, .004)], 6), st) for a in (0, math.pi / 2, math.pi, -math.pi / 2)]
    if kind == 'great':
        put(shell([(1.505, .108, .128, -.004), (1.530, .112, .134, -.004), (1.600, .113, .137, -.003), (1.680, .111, .132, 0), (1.745, .102, .120, .002), (1.795, .082, .096, .003), (1.826, .046, .054, .004), (1.838, .010, .012, .004)], 36, power=2.15)); put(strip('slit', 1.660, .011, .1115, .1335, CY - .001, -58, 58, .0016, p=2.15), black, 0.); put(strip('b1', 1.673, .013, .111, .1325, CY, -66, 66, .0065, p=2.15), br if trim else st); put(strip('b2', 1.647, .011, .1118, .1345, CY - .001, -66, 66, .0060, p=2.15), br if trim else st); put(loft('b3', [((0, CY - .142, 1.735), .008, .005), ((0, CY - .1435, 1.66), .008, .005), ((0, CY - .144, 1.60), .008, .005), ((0, CY - .137, 1.525), .008, .005)], 8), br if trim else st)
        put(strip('rim', 1.512, .012, .108, .129, CY - .004, -179, 179, .0035, n=44, p=2.15)); [put(ball('hole', (math.sin(a) * .1135, CY - .003 - math.cos(a) * .1385, z), (.0042, .0042, .0052), 6, 4), black, 0.) for z in (1.618, 1.598, 1.578, 1.558) for a in (.28, .42, .56, .70)]; rivets(m, [(math.sin(a) * .106, CY + math.cos(a) * .125, 1.742) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)], 'head', st, .0042)
    if kind in ('visor', 'bascinet', 'sallet'):
        put(shell([(1.560, .100, .108, .014), (1.620, .105, .119, .008), (1.690, .105, .121, .003), (1.745, .097, .113, .004), (1.795, .076, .092, .012), (1.835, .042, .054, .024), (1.862, .010, .013, .034), (1.866, .003, .004, .035)], 36)); rivets(m, [(math.sin(a) * .108, CY + .012 + math.cos(a) * .118, 1.572) for a in np.linspace(-2.1, 2.1, 13)], 'head', br, .0042)
        if kind == 'visor':
            v = loft('snout', [((0, CY - .070, 1.640), .101, .092, (0, -1, -.10)), ((0, CY - .110, 1.634), .090, .080, (0, -1, -.12)), ((0, CY - .150, 1.622), .062, .054, (0, -1, -.14)), ((0, CY - .184, 1.608), .032, .028, (0, -1, -.16)), ((0, CY - .200, 1.602), .010, .009, (0, -1, -.16))], 26); put(v); [put(strip(f'eye', 1.6975, .0095, .1035, .1205, CY + .002, *q, .0022), black, 0.) for q in ((9, 46), (-46, -9))]; put(strip('brow', 1.7095, .012, .1030, .1195, CY + .002, -64, 64, .0060)); [put(ball('hole', (s * (.026 + .016 * i), CY - .163 + .020 * i, 1.612 + .013 * j - .002 * i), (.0036, .0036, .0036), 6, 4), black, 0.) for s in (1, -1) for i in range(3) for j in range(3)]; [put(ball('piv', (.108 * s, CY - .004, 1.700), (.007, .014, .014), 10, 6), br) for s in (1, -1)]
    if crest:
        col, how = crest; C = mat('crest', col, .95, 0, 'cloth')
        if how == 'plume':
            for k in range(16): a = (k / 15 - .5) * 1.1; top = V((math.sin(a) * .035, CY + .055 + .02 * math.cos(k * 2.3), 1.845)); pts = [((top.x * .4, CY + .030, 1.835), .010, .008)]; [pts.append(((top.x + math.sin(a) * .10 * u, CY + .035 + .24 * u, 1.850 + .13 * math.sin(u * 2.6) - .16 * u * u), .019 * math.sin(.5 + u * 2.4) + .004, .012)) for u in (.25, .5, .75, 1.)]; m.add(paint(loft('plume', pts, 6), C), bone='head', swing=lambda p: max(0, min(1, (p[1] - .02) / .3)))
        if how == 'horns':
            for s in (1, -1): put(loft('horn', [((.060 * s, CY, 1.795), .022, .022), ((.110 * s, CY - .004, 1.840), .019, .019), ((.140 * s, CY - .010, 1.905), .013, .013), ((.138 * s, CY - .020, 1.965), .004, .004)], 12), mat('horn', (.42, .33, .20), .55, 0, 'wood', (.18, .12, .06)), 0.)
        if how == 'crown': o = strip('crown', 1.772, .016, .094, .110, CY + .003, -179, 179, .006, n=48); put(o, br); [put(ball('fleur', (math.sin(a) * .093, CY + .004 + math.cos(a) * .109, 1.796), (.007, .007, .018), 8, 6), br) for a in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
        if how == 'wrap': o = loft('torse', [((math.cos(a) * .098, CY + .003 + math.sin(a) * .114, 1.752 + .003 * math.sin(a * 9)), .013, .013, (-math.sin(a), math.cos(a), 0)) for a in np.linspace(0, 2 * math.pi, 33)], 10, False); put(o, C, 0.); [m.add(paint(loft('tail', [((.02 * s, CY + .118, 1.750), .016, .005), ((.030 * s, CY + .150, 1.66), .022, .005), ((.040 * s, CY + .165, 1.55), .026, .005), ((.045 * s, CY + .160, 1.44), .022, .004)], 8), C), bone='head', swing=lambda p: max(0, (1.75 - p[2]) / .3)) for s in (1, -1)]
def fur(m, col):
    m.furcol = col
    o = m.ring('fur', [1.445, 1.455, 1.475, 1.492], [.02] * 4, 8); bpy.data.objects.remove(o); F_ = mat('fur', col, .95, 0, 'hair'); n = 34; pts = []
    for k in range(n + 1): a = 2 * math.pi * k / n; pts.append(((math.cos(a) * .172, .010 + math.sin(a) * .150, 1.462 + .032 * math.sin(a) - .010 * abs(math.cos(a))), .046, .036, (-math.sin(a), math.cos(a), 0)))
    o = loft('fur', pts, 14, False); dense(o, 1); o.data.update(); [setattr(w, 'co', w.co + w.normal * .018 * noise.noise(w.co * 75)) for w in o.data.vertices]; P = np.array([w.co for w in o.data.vertices]); W = m.weights(P); W[:, m.ix['chest']] += 1.5; W /= W.sum(1, keepdims=True); smooth(o); m.add(paint(o, F_), W, spread=4)

# ---------- who they are ----------
YOUNG, SOBER, DARK_, OLD = 'young_caucasian_male2/young_lightskinned_male_diffuse2.png', 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png', 'middleage_african_male/middleage_darkskinned_male_diffuse.png', 'old_caucasian_male/old_lightskinned_male_diffuse.png'
RED, RED2, BONE = (.30, .020, .020), (.15, .008, .010), (.60, .54, .41)
BLUE, BLUE2, GOLD = (.028, .072, .115), (.012, .030, .050), (.62, .45, .13)
def steel(kind):
    return {'plain': lambda: mat('steel', (.27, .28, .30), .34, 1, 'steel', (.14, .145, .16)), 'bright': lambda: mat('steelb', (.40, .415, .44), .25, 1, 'steel', (.25, .26, .285)), 'black': lambda: mat('steelk', (.085, .085, .095), .40, 1, 'steel', (.045, .045, .05)), 'worn': lambda: mat('steelw', (.22, .22, .225), .46, 1, 'steel', (.105, .095, .085))}[kind]()
MEN = {
 # field-worn: what an army looks like after a month on the road
 'captain': dict(old=.30, muscle=.88, weight=.52, skin=SOBER, beard=((.085, .045, .022), .0070), hair=((.075, .040, .020), .015), coat=(.13, .10, .08), len=.62, mail=(.80, .46), tab=(RED, RED2, ('cross', BONE)), tablen=.60, arms='plain', gaunt=1, legs=1, coif='down', belt=dict(fancy=True), tris=16000, fine=1),
 'knight': dict(old=.3, muscle=.9, weight=.55, skin=SOBER, coat=(.13, .10, .08), len=.66, cuirass='bright', arms='bright', gaunt=1, legs=1, coif='up', helm='visor', belt=dict(pouch=False), tris=15000, bare=1),
 'ours_sword': dict(old=.2, muscle=.8, weight=.55, skin=YOUNG, beard=((.13, .075, .035), .0045), coat=(.40, .32, .21), len=.60, mail=(.78, .47), tab=((.27, .022, .020), (.13, .010, .010), ('cross', (.52, .47, .36))), tablen=.62, coif='up', helm='nasal', belt={}, tris=11000),
 'ours_light': dict(old=.45, muscle=.65, weight=.5, skin=SOBER, beard=((.16, .10, .06), .0060), coat=(.34, .055, .045), len=.56, hood=(.20, .15, .10), helm='kettle', belt={}, tris=10000),
 'theirs_sword': dict(old=.2, muscle=.85, weight=.62, skin=SOBER, coat=(.16, .17, .19), len=.60, mail=(.78, .47), tab=(BLUE, BLUE2, ('bend', GOLD)), tablen=.58, coif='up', helm='great', belt={}, tris=10500, bare=1),
 'theirs_light': dict(old=.5, muscle=.6, weight=.45, skin=OLD, beard=((.24, .21, .18), .0050), coat=(.060, .105, .135), len=.58, arms='half', coif='up', helm='kettle', belt={}, tris=10000),
 'leader': dict(old=.3, muscle=.95, weight=.62, skin=SOBER, coat=(.05, .05, .055), len=.60, cuirass='black', arms='black', gaunt=1, legs=1, tab=((.022, .022, .026), (.010, .010, .012), ('bend', GOLD)), tablen=.60, coif='up', helm='visor', trim=1, crest=((.42, .30, .07), 'plume'), belt=dict(pouch=False, fancy=True), tris=15500, bare=1),
 # heraldic: bright colours, gilt and crests; you can tell who is who from across the field
 'b_captain': dict(old=.22, muscle=.92, weight=.5, skin=YOUNG, beard=((.22, .12, .045), .0030), hair=((.22, .12, .045), .020), coat=(.55, .48, .36), len=.66, cuirass='bright', arms='bright', gaunt=1, legs=1, tab=((.56, .025, .022), (.36, .012, .012), ('cross', (.92, .84, .62))), tablen=.56, belt=dict(fancy=True, pouch=False)),
 'b_ours': dict(old=.1, muscle=.8, weight=.5, skin=YOUNG, coat=(.55, .46, .32), len=.60, mail=(.80, .46), tab=((.54, .025, .022), (.34, .012, .012), ('cross', (.90, .82, .60))), tablen=.58, coif='up', helm='kettle', crest=((.90, .82, .60), 'wrap'), belt={}),
 'b_theirs': dict(old=.1, muscle=.85, weight=.6, skin=SOBER, coat=(.10, .16, .30), len=.60, mail=(.80, .46), tab=((.02, .13, .36), (.01, .07, .21), ('bend', (.90, .64, .10))), tablen=.56, coif='up', helm='great', trim=1, crest=((.90, .64, .10), 'wrap'), belt={}, bare=1),
 'b_leader': dict(old=.3, muscle=.95, weight=.62, skin=SOBER, coat=(.02, .10, .28), len=.62, cuirass='bright', arms='bright', gaunt=1, legs=1, tab=((.02, .13, .36), (.01, .07, .21), ('bend', (.90, .64, .10))), tablen=.54, coif='up', helm='great', trim=1, crest=((.9, .7, .2), 'horns'), belt=dict(fancy=True, pouch=False), bare=1),
 # grim: black iron, fur and torn cloth
 'c_captain': dict(old=.55, muscle=.92, weight=.6, skin=OLD, beard=((.13, .115, .10), .0110), hair=((.11, .10, .09), .024), coat=(.07, .055, .045), len=.56, mail=(.76, .47), arms='worn', gaunt=1, legs=1, tab=((.10, .012, .012), (.045, .006, .006), ('cross', (.30, .26, .20))), tablen=.50, ragged=1., fur=(.10, .075, .055), belt=dict(fancy=False)),
 'c_ours': dict(old=.4, muscle=.75, weight=.5, skin=SOBER, beard=((.09, .06, .04), .0090), coat=(.12, .085, .06), len=.52, hood=(.055, .045, .04), helm='kettle', arms='half', tab=((.10, .012, .012), (.045, .006, .006), None), tablen=.52, ragged=1., belt={}),
 'c_theirs': dict(old=.2, muscle=.9, weight=.62, skin=SOBER, coat=(.045, .05, .055), len=.56, mail=(.76, .47), tab=((.035, .045, .050), (.015, .020, .022), None), tablen=.48, ragged=1., coif='up', helm='great', arms='half', belt={}, bare=1),
 'c_leader': dict(old=.3, muscle=1., weight=.66, skin=SOBER, coat=(.03, .03, .03), len=.58, cuirass='black', arms='black', gaunt=1, legs=1, tab=((.016, .016, .018), (.006, .006, .008), None), tablen=.42, ragged=1., coif='up', helm='visor', crest=((.35, .28, .18), 'horns'), fur=(.045, .040, .038), belt=dict(pouch=False), bare=1),
}
def dress(name):
    q = MEN[name]; random.seed(4); mix = hm.macro(old=q['old'], muscle=q['muscle'], weight=q['weight'], ideal=.5); r = random.Random(name)
    for t, k in (('nose/nose-scale-horiz-incr', r.uniform(0, .5)), ('nose/nose-hump-incr', r.uniform(0, .6)), ('chin/chin-width-incr', r.uniform(0, .6)), ('head/head-square', r.uniform(0, .5)), ('cheek/l-cheek-bones-incr', .4), ('cheek/r-cheek-bones-incr', .4), ('eyebrows/eyebrows-trans-down', r.uniform(0, .4)), ('head/head-age-incr', q['old'] * .4)): mix.update({t: k} if BASE is None or 'targets/' + t in BASE.names else {})
    if BASE is None: globals()['BASE'] = hm.Base(); mix = {k: v for k, v in mix.items() if 'targets/' + k in BASE.names}
    m = Man(mix); st = steel(q['arms'] if q.get('arms') in ('plain', 'bright', 'black', 'worn') else 'plain'); m.layers_off = .024; hose(m); boots(m, cuffs=not q.get('legs')); full = q.get('arms') in ('plain', 'bright', 'black', 'worn'); coat(m, q['coat'], length=q['len'], under=full, bare_=bool(q.get('mail') or q.get('tab')), shown=q['mail'][1] - .05 if q.get('mail') else 0.)
    if q.get('mail'): mail(m, *q['mail'], under=full); m.layers_off = .033
    if q.get('tab') and not (q.get('cuirass') and q.get('over', 1) == 0):
        if q.get('cuirass'): cuirass(m, steel(q['cuirass']), 2, False); m.layers_off += .034
        surcoat(m, *q['tab'], length=q['tablen'], ragged=q.get('ragged', 0.))
    elif q.get('cuirass'): cuirass(m, steel(q['cuirass']))
    gloves(m, cuff=not q.get('gaunt'))
    if q.get('arms'): arms(m, st, q['arms'] != 'half')
    if q.get('gaunt'): gauntlets(m, st)
    if q.get('legs'): leg_plates(m, st)
    if q.get('coif'): aventail(m, q['coif'] == 'up')
    if q.get('hood'): aventail(m, True, q['hood'])
    if q.get('fur'): fur(m, q['fur'])
    if q.get('belt') is not None: belt(m, z=1.075 - (.0 if not q.get('cuirass') else .01), **q['belt'])
    if q.get('bare'): m.head = None                                                                    # a closed helmet: no face to model
    else: face(m, q['skin'], q.get('beard'), cap=1.70 if q.get('helm') else 9.); eyes(m, (.05, .09, .12) if 'young' in q['skin'] else (.10, .055, .02)); brows(m, (q.get('beard') or q.get('hair') or ((.10, .06, .03),))[0])
    if q.get('hair') and not q.get('helm'): hair(m, *q['hair'])
    if q.get('helm'): helmet(m, q['helm'], steel(q.get('helmsteel') or q.get('cuirass') or (q['arms'] if q.get('arms') in ('black', 'worn', 'bright') else 'plain')), mat('brass', (.55, .38, .13), .35, 1, 'steel', (.4, .26, .08)) if q.get('trim') else None, q.get('crest'))
    return m
def skeleton(m):
    a = bpy.data.armatures.new('rig'); o = link(bpy.data.objects.new('rig', a)); select(o); bpy.ops.object.mode_set(mode='EDIT'); kids = {}
    [kids.setdefault(hm.PARENT[b], []).append(b) for b in m.bones]
    for b in m.bones: e = a.edit_bones.new(b); e.head = hm.J[b]; k = [c for c in kids.get(b, []) if c[:5] not in ('thigh', 'shoul')]; e.tail = V(hm.J[k[0]]) if k else V(hm.J[b]) + (V((0, 0, .15)) if b in ('head', 'chest', 'hips') else V((.09 * (1 if b[-1] == 'L' else -1), 0, 0)) if 'hand' in b else V((0, -.08, 0))); e.roll = 0; p = hm.PARENT[b]; e.parent = a.edit_bones[p] if p else None
    bpy.ops.object.mode_set(mode='OBJECT'); return o
def bury(m, reach=.045):
    """Take away every face that lies right under another layer. Nobody can see it, and once the model is slimmed down it would only poke through."""
    vs, fs, own = [], [], []
    for k, o in enumerate(m.parts):
        n = len(vs); vs += [v.co[:] for v in o.data.vertices]; fs += [tuple(n + i for i in f.vertices) for f in o.data.polygons]; own += [k] * len(o.data.polygons)
    cover = {'coat', 'mail', 'surcoat', 'cuirass', 'boot', 'foot', 'rere', 'vam', 'cuisse', 'greave', 'coif', 'h', 'glove'}; pick = lambda names: BVHTree.FromPolygons(vs, [f for f, k in zip(fs, own) if m.parts[k].name.split('.')[0] in names]); tree = pick(cover); sleeve = pick({'coat', 'mail'})
    def bends(c): ax = abs(c.x); return c.z > 1.18 and (.12 < ax < .34 or .39 < ax < .55) or c.z > 1.42 and ax < .22 or .42 < c.z < .64      # shoulders, elbows, neck, knees: what lies on top slides away when they move
    gone = tot = 0
    for k, o in enumerate(m.parts):
        if o is m.head or o.name.split('.')[0] in ('eye', 'iris', 'pupil', 'riv', 'buckle', 'hole', 'slit', 'brow', 'hair', 'plume', 'fur', 'skirts', 'surcoat', 'belt', 'pouch', 'scab', 'loc', 'paul', 'cop', 'fan', 'lam', 'knee', 'wing'): continue
        bm = bmesh.new(); bm.from_mesh(o.data); dead = []
        for f in bm.faces:
            c, n = f.calc_center_median(), f.normal; t = n.orthogonal().normalized(); b = n.cross(t); hid = True; T = sleeve if bends(c) else tree
            for d in (n, (n + t * .75).normalized(), (n - t * .75).normalized(), (n + b * .75).normalized(), (n - b * .75).normalized()):
                h = T.ray_cast(c + n * .0012, d, reach)
                if h[0] is None: hid = False; break
            if hid: dead.append(f)
        tot += len(bm.faces); gone += len(dead); bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free()
    print('buried', gone, 'of', tot)
def finish(m, name):
    """one painted body, and one painted head that can change its expression"""
    q = MEN[name]; size, fsize = (2048, 1024) if q.get('fine') else (int(os.environ.get('SIZE', 1024)), 768); rig = skeleton(m); hd = m.head; hs = strands(m, name); bury(m); cloth = [p for p in m.parts if p.get('cloth') or p.get('rigid')]; print(name, 'kept whole', sum(tris(p) for p in cloth), 'thinned from', sum(tris(p) for p in m.parts if p is not hd and p not in cloth)); body = join(name, *[p for p in m.parts if p is not hd and p not in cloth]); n = tris(body); cap = q.get('tris', 13000)
    if n > cap: d = body.modifiers.new('d', 'DECIMATE'); d.ratio = cap / n; apply(body)
    if cloth: body = join(name, body, *cloth)
    out = []
    for o, nm, sz in ((body, name, size), (hd, name + '_face', fsize)):
        if o is None: continue
        t = o.modifiers.new('t', 'TRIANGULATE'); apply(o); smooth(o); ims = bake(o, nm, sz, keep_uv=o is hd); mt = bpy.data.materials.new(nm); mt.use_nodes = True; N, L = mt.node_tree.nodes, mt.node_tree.links; b = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); tx = {}
        for k in ('col', 'nrm', 'orm') if o is body else ('col',): t = N.new('ShaderNodeTexImage'); t.image = ims[k]; tx[k] = t
        L.new(tx['col'].outputs[0], b.inputs['Base Color'])
        if o is body: nm_ = N.new('ShaderNodeNormalMap'); L.new(tx['nrm'].outputs[0], nm_.inputs['Color']); L.new(nm_.outputs[0], b.inputs['Normal']); s = N.new('ShaderNodeSeparateColor'); L.new(tx['orm'].outputs[0], s.inputs[0]); L.new(s.outputs[1], b.inputs['Roughness']); L.new(s.outputs[2], b.inputs['Metallic'])
        else: b.inputs['Roughness'].default_value = .56; b.inputs['Metallic'].default_value = 0
        o.data.materials.clear(); o.data.materials.append(mt); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); o.data.color_attributes.active_color = o.data.color_attributes['Tag']; o.name = 'body' if o is body else 'face'; o.data.name = o.name
        if o is hd: m.head = o; src = o.data.uv_layers.get('src'); src and o.data.uv_layers.remove(src); 'beard' in o.data.attributes and o.data.attributes.remove(o.data.attributes['beard']); redo(m); expressions(m)
        o.parent = rig; a = o.modifiers.new('arm', 'ARMATURE'); a.object = rig; print(name, o.name, 'triangles', tris(o)); out.append(o)
    if hs: hs.parent = rig; a = hs.modifiers.new('arm', 'ARMATURE'); a.object = rig; hs.data.name = 'hairs'; out.append(hs)
    return rig, out
def redo(m):
    f = m.face; bar = []
    for w in m.head.data.vertices: loc, _, fi, _ = f['tree'].find_nearest(w.co); j = f['F'][fi]; d = np.array([1 / ((V(f['P'][k]) - loc).length + 1e-4) ** 2 for k in j]); bar.append((j, d / d.sum()))
    f['bar'] = bar
POSES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stands.json')
if __name__ == '__main__':
    for n in os.environ.get('ONLY', ','.join(k for k in MEN if k[1] != '_')).split(','):
        clear(); m = dress(n); print(n, 'layers', {p.name: tris(p) for p in m.parts} if os.environ.get('V') else len(m.parts), 'triangles', sum(tris(p) for p in m.parts))
        if os.environ.get('LOOK'): import looks; looks.shoot(m, n, OUT); continue
        finish(m, n); export(n)
