# One detailed human head for every man in the game: many faces, real expressions, eyes, teeth, lashes, brows, hair, and the ground a beard grows on.
# Plain numpy and Pillow; Blender is not needed. Shapes and pictures come from the MakeHuman assets (CC0, makehumancommunity.org), see human.py.
# Writes assets/face/heads.bin (a small header, then packed numbers, read by src/client/heads.ts) and the pictures beside it.
# Usage: MH=<folder> python head.py <assets/face>
import sys, os, json, struct, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import human as hm
from PIL import Image, ImageFilter
OUT = sys.argv[1]; SYS = hm.MH + '/sys'; base = hm.Base(); MIX = hm.macro(old=.3, muscle=.8, weight=.55); H = hm.Human(base, MIX); KEEP, W = hm.fold(H); ix = {b: i for i, b in enumerate(KEEP)}; G = base.G

# ---------- faces ----------
def sliders(**k):
    """nose_hump=.6 pushes a sculpting control up, -.6 down; both halves of the face move together"""
    names = set(base.names); m = {}
    for a, x in k.items():
        a = a.replace('_', '-'); s, y = ('incr', x) if x > 0 else ('decr', -x); found = 0
        for full in [n[8:] for n in names if n.startswith('targets/') and 'expression' not in n and 'macro' not in n]:
            t = full.split('/')[-1]; t0 = t[2:] if t[:2] in ('l-', 'r-') else t
            if t0 in (f'{a}-{s}', a if x > 0 else '\0') or (a, s, t0) in PAIRS: m[full] = m.get(full, 0) + y; found += 1
        assert found, a
    return m
PAIRS = {(a, s, t) for a, up, dn in (('chin-jaw', 'chin-jaw-drop-incr', 'chin-jaw-drop-decr'), ('nose-point', 'nose-point-up', 'nose-point-down'), ('nose-base', 'nose-base-up', 'nose-base-down'), ('eyebrows-trans', 'eyebrows-trans-up', 'eyebrows-trans-down'), ('brow-out', 'eyebrows-trans-forward', 'eyebrows-trans-backward'), ('eyebrows-angle', 'eyebrows-angle-up', 'eyebrows-angle-down'), ('eye-corner1', 'eye-corner1-up', 'eye-corner1-down'), ('eye-corner2', 'eye-corner2-up', 'eye-corner2-down'), ('eyefold', 'eye-eyefold-down', 'eye-eyefold-up'), ('mouth-angles', 'mouth-angles-up', 'mouth-angles-down'), ('laugh-lines', 'mouth-laugh-lines-in', 'mouth-laugh-lines-out'), ('eye-trans', 'eye-trans-out', 'eye-trans-in'), ('mouth-trans', 'mouth-trans-up', 'mouth-trans-down'), ('nose-curve', 'nose-curve-convex', 'nose-curve-concave'), ('eye-push', 'eye-push1-out', 'eye-push1-in'), ('forehead-trans', 'forehead-trans-forward', 'forehead-trans-backward'), ('ear-wing', 'ear-wing-incr', 'ear-wing-decr')) for s, t in (('incr', up), ('decr', dn))}
FACES = {
    'captain': dict(chin_bones=.55, chin_width=.35, chin_prominent=.35, cheek_bones=.45, cheek_volume=-.35, nose_hump=.25, nose_scale_horiz=-.1, brow_out=.5, eyebrows_trans=-.35, eye_height2=-.25, mouth_scale_horiz=.25, mouth_upperlip_volume=-.35, mouth_lowerlip_volume=-.2, head_rectangular=.35, chin_cleft=.35, eyefold=.3),
    'lad': dict(head_age=-.7, head_oval=.4, cheek_volume=.25, nose_scale_vert=-.25, nose_point=.45, chin_bones=-.35, chin_width=-.25, eye_scale=.25, eyebrows_trans=.25, mouth_upperlip_volume=.3, ear_wing=.7, nose_scale_depth=-.2),
    'veteran': dict(head_age=.9, eye_bag=.9, eyefold=.8, nose_hump=.7, nose_scale_vert=.35, nose_volume=.3, cheek_volume=-.45, laugh_lines=.7, mouth_upperlip_volume=-.7, mouth_lowerlip_volume=-.5, brow_out=.5, mouth_angles=-.5, neck_double=.3, ear_lobe=.6, ear_scale=.4),
    'brawler': dict(head_square=.65, chin_width=.75, chin_bones=.6, nose_width1=.8, nose_width2=.7, nose_scale_horiz=.4, nose_hump=-.4, nose_curve=-.4, brow_out=.9, eyebrows_trans=-.6, eye_scale=-.35, eye_height2=-.3, mouth_scale_horiz=.4, cheek_bones=.3, neck_scale_horiz=.4, forehead_trans=-.4),
    'gaunt': dict(cheek_volume=-1., cheek_inner=-.6, cheek_bones=.8, head_fat=-.6, head_scale_horiz=-.35, nose_scale_vert=.45, nose_width3=-.3, nose_hump=.4, eye_bag=.6, eye_push=-.4, chin_height=.35, chin_width=-.3, mouth_lowerlip_volume=-.4, head_age=.35),
    'stout': dict(head_fat=.9, cheek_volume=.8, neck_double=.9, chin_width=.3, nose_volume=.7, nose_flaring=.5, nose_scale_horiz=.4, eye_scale=-.2, head_round=.5, mouth_upperlip_volume=.2, eye_bag=.4, chin_prominent=-.2),
    'hawk': dict(nose_hump=1., nose_scale_depth=.6, nose_point=-.7, nose_width1=-.3, nose_scale_vert=.3, eyebrows_angle=.6, brow_out=.4, eye_height2=-.4, eye_corner1=-.3, cheek_bones=.6, cheek_volume=-.4, chin_triangle=.4, mouth_scale_horiz=-.2, mouth_upperlip_volume=-.5),
    'jaw': dict(chin_prognathism=.8, chin_width=.6, chin_height=.6, chin_cleft=.7, head_rectangular=.6, nose_scale_horiz=.15, eye_trans=-.3, mouth_lowerlip_volume=.45, mouth_scale_horiz=.3, forehead_trans=-.3, eyebrows_trans=-.3, cheek_bones=.2),
    'wide': dict(head_scale_horiz=.35, eye_trans=.55, eye_scale=-.35, nose_scale_vert=-.35, nose_scale_horiz=.35, nose_point=.3, mouth_scale_horiz=.5, head_diamond=.3, cheek_bones=.6, chin_height=-.3, eyebrows_trans=-.2, mouth_lowerlip_volume=.2),
    'long': dict(head_scale_vert=.35, nose_scale_vert=.7, nose_scale_depth=.4, chin_prominent=-.6, chin_prognathism=-.5, chin_width=-.3, eye_trans=-.35, eyebrows_trans=.4, eyebrows_angle=-.4, eyefold=.4, ear_scale=.5, ear_wing=.5, mouth_scale_horiz=-.2, cheek_volume=-.2),
    'moor': dict(nose_scale_horiz=.75, nose_flaring=.6, nose_width1=.4, nose_hump=-.3, mouth_upperlip_volume=.7, mouth_lowerlip_volume=.7, mouth_scale_horiz=.25, cheek_bones=.5, chin_bones=.3, brow_out=.3, eye_height2=-.1, head_oval=.3),
    'lord': dict(head_invertedtriangular=.55, cheek_bones=.9, cheek_volume=-.7, nose_scale_vert=.35, nose_width1=-.4, nose_scale_horiz=-.35, nose_hump=.45, eyebrows_angle=.7, eyebrows_trans=-.4, eye_height2=-.35, eye_corner2=.35, mouth_upperlip_volume=-.7, mouth_scale_horiz=-.1, mouth_angles=-.6, chin_prominent=.5, chin_triangle=.4, head_age=.25, laugh_lines=.4, eye_bag=.3),
}
EX = 'expression/units/caucasian/'; both = lambda n, k: {f'eyebrows-{s}-{n}': k for s in ('left', 'right')}; eye = lambda n, k: {f'eye-{s}-{n}': k for s in ('left', 'right')}; nose = lambda n, k: {f'nose-{s}-{n}': k for s in ('left', 'right')}
LOOKS = {  # the order matters: src/client/rig.ts sets them by number
    'shout': {'mouth-open': .74, 'mouth-retraction': .12, 'mouth-upward-retraction': .30, **both('down', .7), 'nose-compression': .5, **nose('elevation', .5), **eye('slit', .15)},
    'pain': {'mouth-retraction': .9, 'mouth-part-later': .7, 'mouth-open': .18, **eye('slit', 1.), **eye('closure', .35), **both('down', .8), **both('inner-up', .4), 'nose-compression': 1.},
    'blink': {**eye('closure', 1.)},
    'anger': {**both('down', 1.), 'nose-compression': .45, 'mouth-compression': .6, **nose('dilatation', .8), **eye('slit', .35)},
    'fear': {**both('inner-up', .9), **both('up', .5), **eye('opened-up', 1.), 'mouth-parling': .5, 'mouth-open': .14, 'mouth-retraction': .3},
    'grit': {'mouth-retraction': .55, 'mouth-upward-retraction': .75, 'mouth-part-later': .9, **both('down', .85), 'nose-compression': .7, **nose('elevation', .7), **eye('slit', .45)},
    'slack': {'mouth-open': .30, **eye('closure', .55), 'mouth-depression': .2},
}

# ---------- which faces of the model belong to a head ----------
F0 = np.array([f for f, g in zip(base.F, G) if g == 'body']); T0 = np.array([f for f, g in zip(base.FT, G) if g == 'body']); v0 = H.v
hd = sum(W[:, ix[n]] for n in ('head', 'neck'))[F0].mean(1); k = (hd > .42) & (v0[F0].mean(1)[:, 2] > 1.452); F0, T0 = F0[k], T0[k]
group = lambda *n: (np.array([f for f, g in zip(base.F, G) if g in n]), np.array([f for f, g in zip(base.FT, G) if g in n]))
# islands of the skin picture
par = list(range(len(base.T)))
def root(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for q in T0:
    for i in q[1:]: par[root(i)] = root(q[0])
isl = np.array([root(q[0]) for q in T0]); ATLAS = (1024, 1408); AW, AH = ATLAS
def spot(px, py, w, h): return px / AW, 1 - (py + h) / AH, w / AW, h / AH                                    # pixels from the top left -> uv from the bottom left
ROOM = {'face': (6, 8, 716, 1392), 'neck': (738, 8, 276, 150), 'mouth': (738, 176, 276, 200), 'eye': (738, 394, 276, 276), 'sockL': (738, 690, 130, 170), 'sockR': (884, 690, 130, 170), 'teeth': (738, 880, 130, 100), 'tongue': (884, 880, 130, 100)}
sheet = []                                                                                                    # (source box in the old picture, room in the new one)
faces, uvs, kind = [], [], []
def put(F, T, k):
    for f, t in zip(F, T):
        for a, b, c in ((0, 1, 2), (0, 2, 3)): faces.append([f[a], f[b], f[c]]); uvs.append([t[a], t[b], t[c]]); kind.append(k)
def move(T, room, grow=.004, src=None):
    a, b = (T.reshape(-1, 2).min(0) - grow, T.reshape(-1, 2).max(0) + grow) if src is None else src; x, y, w, h = spot(*ROOM[room]); sheet.append((a, b, room)); return np.array([x, y]) + (T - a) / (b - a) * np.array([w, h])
order = sorted(set(isl), key=lambda r: -(isl == r).sum()); print('islands', [(int((isl == r).sum())) for r in order])
for r in order:
    q = isl == r; T = base.T[T0[q]]; P = v0[F0[q]].reshape(-1, 3); n = 'face' if q.sum() > 2000 else 'sockL' if P[:, 2].min() > 1.60 and P[:, 0].mean() > 0 else 'sockR' if P[:, 2].min() > 1.60 else 'neck' if T[..., 1].mean() > .8 else 'mouth'; put(F0[q], move(T, n), 0. if n in ('face', 'neck') else 1.)
# teeth and tongue: their own small patches
for g, room, a, b in (('helper-upper-teeth', 'teeth', 0, .5), ('helper-lower-teeth', 'teeth', .5, 1), ('helper-tongue', 'tongue', 0, 1)):
    F, T = group(g); pm = v0[F].mean(1); fnn = np.cross(v0[F[:, 2]] - v0[F[:, 0]], v0[F[:, 3]] - v0[F[:, 1]]); wrong = (fnn * (pm - np.array([0, -.055, pm[:, 2].mean()]))).sum(1).mean() < 0 and room == 'teeth'
    if wrong: F, T = F[:, ::-1], T[:, ::-1]; print(g, 'turned round')
    T = base.T[T]; lo, hi = T.reshape(-1, 2).min(0), T.reshape(-1, 2).max(0); T = (T - lo) / (hi - lo); T[..., 1] = a + T[..., 1] * (b - a); x, y, w, h = spot(*ROOM[room]); put(F, np.array([x, y]) + (.04 + .92 * T) * np.array([w, h]), 2.)
# an eyeball: a sphere of our own on the place the model gives for it, painted straight from the front
BALL = 15, 22; X = [v0]; Wx = [W]; nb = len(v0)
def ball_of(v, s): F, _ = group(f'helper-{s}-eye'); i = np.unique(F); c = (v[i].min(0) + v[i].max(0)) / 2; return c, float(np.ptp(v[i], axis=0)[[0, 2]].mean() / 2)
def ball_pts(v, s):
    c, r = ball_of(v, s); P = []
    for i in range(BALL[0]):
        a = math_pi * .60 * i / (BALL[0] - 1)
        for j in range(BALL[1]): b = 2 * math_pi * j / BALL[1]; R = r * (1 + .075 * max(0, 1 - (a / .52) ** 2)); P.append(c + R * np.array([np.sin(a) * np.cos(b), -np.cos(a), np.sin(a) * np.sin(b)]))     # the clear front of an eye bulges
    return np.array(P)
math_pi = float(np.pi); ew = np.zeros((BALL[0] * BALL[1], W.shape[1])); ew[:, ix['head']] = 1
def whole(v): return np.concatenate([v, ball_pts(v, 'l'), ball_pts(v, 'r')])
x, y, w, h = spot(*ROOM['eye'])
for s in (0, 1):
    o = nb + s * BALL[0] * BALL[1]
    for i in range(BALL[0] - 1):
        for j in range(BALL[1]):
            def e(i, j): a = math_pi * .60 * i / (BALL[0] - 1); b = 2 * math_pi * j / BALL[1]; q = min(a, 1.45) / 1.45 * .49; return [x + w * (.5 + q * np.cos(b)), y + h * (.5 + q * np.sin(b))]
            A, B, C, D = (i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j); id_ = lambda p: o + p[0] * BALL[1] + p[1] % BALL[1]
            for t in ((A, D, C), (A, C, B)): faces.append([id_(p) for p in t]); uvs.append([e(*p) for p in t]); kind.append(3.)
P0 = whole(v0); Wa = np.concatenate([W, ew, ew]); faces = np.array(faces); uvs = np.array(uvs, float); kind = np.array(kind)
# split the points wherever the skin picture has a seam
key = {}; ids, uv, kd, tri = [], [], [], []
for f, t, k in zip(faces, uvs, kind):
    q = []
    for i, u in zip(f, t):
        z = (int(i), round(u[0] * 8192), round(u[1] * 8192), k)
        if z not in key: key[z] = len(ids); ids.append(int(i)); uv.append(u); kd.append(k)
        q.append(key[z])
    tri.append(q)
ids = np.array(ids); uv = np.array(uv); kd = np.array(kd); tri = np.array(tri); print('head: points', len(ids), 'triangles', len(tri))
def normals(P, F=faces):
    n = np.zeros_like(P); a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; fn = np.cross(b - a, c - a); [np.add.at(n, F[:, j], fn) for j in range(3)]; return n / np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))
def up(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)                                                     # Blender's z up, facing -y  ->  the game's y up, facing +z
raw = lambda mix: hm.z_up(base.shape(mix)); ROOT = P0[:, 2]
low = np.clip((ROOT - 1.480) / .06, 0, 1)[:, None]; low = low * low * (3 - 2 * low)                            # the neck stays as it is where it meets the clothes
def shaped(extra): m = dict(MIX); [m.__setitem__(a, m.get(a, 0) + b) for a, b in extra.items()]; r = raw(m); return r, whole(H.fit(r))

# ---------- brows, lashes and hair: strips that ride on the skin ----------
class Clothes:
    def __init__(s, d, n):
        L = open(f'{SYS}/{d}/{n}/{n}.mhclo').read().split('\n'); s.sc = {}; s.rows = []; on = False
        for l in L:
            p = l.split()
            if not p or l[0] == '#': continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): s.sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'verts': on = True
            elif on and p[0].lstrip('-').isdigit(): s.rows.append([float(q) for q in p])
        V, T, F, FT = [], [], [], []
        for l in open(f'{SYS}/{d}/{n}/{n}.obj'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': V.append(1)
            elif p[0] == 'vt': T.append([float(q) for q in p[1:3]])
            elif p[0] == 'f': q = [x.split('/') for x in p[1:]]; F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q])
        assert len(V) == len(s.rows), (n, len(V), len(s.rows)); s.T = np.array(T); s.F = F; s.FT = FT
    def fit(s, shape):
        """points in our rest pose, for a body whose raw MakeHuman points are `shape`; and how they follow the bones"""
        shape = np.stack([shape[:, 0], shape[:, 2], -shape[:, 1]], 1) * 10                                     # back to MakeHuman's own axes
        r = {'xyz'[i]: abs(shape[a, i] - shape[b, i]) / d for i, (a, b, d) in enumerate(s.sc[k] for k in 'xyz')}; k = np.array([r['x'], r['y'], r['z']]); P = np.zeros((len(s.rows), 3)); w = np.zeros((len(s.rows), H.W.shape[1]))
        for i, q in enumerate(s.rows):
            if len(q) == 1: P[i] = shape[int(q[0])]; w[i] = H.W[int(q[0])]; continue
            a = [int(q[0]), int(q[1]), int(q[2])]; b = np.array(q[3:6]); P[i] = b @ shape[a] + np.array(q[6:9]) * k; w[i] = b @ H.W[a]
        w = np.clip(w, 0, None); w /= w.sum(1, keepdims=True); z = hm.z_up(P); o = np.zeros_like(z)
        for i, b in enumerate(H.bones): M, t = H.T[b]; o += w[:, i:i + 1] * (z @ M.T + t)
        fw = np.zeros((len(P), len(KEEP)))
        for i, b in enumerate(H.bones): fw[:, ix[b if b in ix else 'hand' + b[-1]]] += w[:, i]
        return o, fw
def tris_of(F, T): return [([f[0], f[i], f[i + 1]], [t[0], t[i], t[i + 1]]) for f, t in zip(F, T) for i in range(1, len(f) - 1)]

# ---------- everything is packed as small whole numbers ----------
blob, head = [], {'parts': {}, 'faces': list(FACES), 'looks': list(LOOKS), 'bones': KEEP}
def pack(a, t, s=1.):
    a = np.asarray(a, float) * s; i = np.iinfo(t); a = np.clip(np.round(a), i.min, i.max).astype(t); at = sum(len(b) for b in blob); b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); return [at, int(a.size), a.dtype.name]
Q = 16000.                                                                                                      # 1 / 16 mm
def part(name, ids, uv, tri, P, Nn, W_, faces_, looks_, extra=None):
    top = np.argsort(-W_, 1)[:, :4]; w4 = np.take_along_axis(W_, top, 1); w4 = np.where(w4 < .01, 0, w4); w4 /= w4.sum(1, keepdims=True); d = {'n': len(ids), 'pos': pack(up(P)[ids].ravel(), np.int16, Q), 'nor': pack(up(Nn)[ids].ravel(), np.int8, 127), 'uv': pack(uv.ravel(), np.uint16, 65535), 'idx': pack(tri.ravel(), np.uint16), 'si': pack(top[ids].ravel(), np.uint8), 'sw': pack(w4[ids].ravel(), np.uint8, 255)}
    if extra is not None: d['tag'] = pack(extra.ravel(), np.uint8, 255)
    d['faces'] = [(pack(up(p - P)[ids].ravel(), np.int16, Q), pack(up(n - Nn)[ids].ravel(), np.int8, 63)) for p, n in faces_]; d['looks'] = [(pack(up(p - P)[ids].ravel(), np.int16, Q), pack(up(n - Nn)[ids].ravel(), np.int8, 63)) for p, n in looks_]; head['parts'][name] = d; print(name, 'points', len(ids), 'triangles', len(tri))
N0 = normals(P0); shapes = {}
for n, k in FACES.items(): r, p = shaped(sliders(**k)); shapes[n] = (r, P0 + (p - P0) * low)
raw0 = raw(MIX); looks = {}
for n, k in LOOKS.items():
    for a in k: assert 'targets/' + EX + a in base.names, a
    r, p = shaped({EX + a: b for a, b in k.items()}); looks[n] = (r, P0 + (p - P0) * low)
# where beards, moustaches and hair grow: 0..1 for every point
p3 = P0[ids]; ax, ay, az = np.abs(p3[:, 0]), p3[:, 1], p3[:, 2]; cl = lambda a: np.clip(a, 0, 1); lip = 1.5680
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(cl((x - a) / (b - a)))
skin = (kd == 0)
mouth_ = cl(1 - ((ax / .0310) ** 2 + ((az - lip) / .0080) ** 2)) ** .3 * (ay < -.06)
chin_ = smooth(1.5635, 1.5570, az) * smooth(1.500, 1.522, az) * smooth(.012, -.030, ay) + 0
ear_ = smooth(.0735, .0705, ax + np.clip((ay + .030) * .35, 0, .02) * (az > 1.565))
jaw_ = ear_ * smooth(.0275, .0400, ax) * smooth(1.6060, 1.5760, az - np.clip((ay + .07) * .80, 0, .050)) * smooth(1.502, 1.526, az) * smooth(.016, .000, ay)
burn_ = ear_ * smooth(.060, .068, ax) * smooth(1.660, 1.640, az) * smooth(1.56, 1.58, az) * smooth(-.004, -.012, ay) * smooth(-.052, -.036, ay)
beard = cl(np.maximum(np.maximum(chin_, jaw_), burn_ * .9) - mouth_) * skin; tash = smooth(.040, .032, ax) * smooth(1.5705, 1.5740, az) * smooth(1.5930, 1.5870, az) * (ay < -.085) * cl(1 - mouth_ * 1.6) * skin
CY = -.020; ang = np.degrees(np.arctan2(ax, -(ay - CY))); line = np.interp(ang, (0, 22, 40, 54, 64, 74, 84, 94, 118, 132, 150, 180), (1.708, 1.706, 1.698, 1.690, 1.668, 1.640, 1.636, 1.668, 1.664, 1.622, 1.572, 1.562)); scalp = smooth(-.004, .012, az - line) * skin
part('head', ids, uv, tri, P0, N0, Wa, [(p, normals(p)) for _, p in shapes.values()], [(p, normals(p)) for _, p in looks.values()], np.stack([beard, tash, scalp, kd / 3], 1))

def strips(name, C, uvmap, looks_too=True):
    P, w = C.fit(raw0); key, id2, uv2, tr2 = {}, [], [], []
    for f, t in tris_of(C.F, C.FT):
        q = []
        for i, j in zip(f, t):
            if (i, j) not in key: key[(i, j)] = len(id2); id2.append(i); uv2.append(uvmap(C.T[j]))
            q.append(key[(i, j)])
        tr2.append(q)
    F = np.array([f for f, _ in tris_of(C.F, C.FT)]); nm = lambda p: normals(p, F); fs = [C.fit(r)[0] for r, _ in shapes.values()]; ls = [C.fit(r)[0] for r, _ in looks.values()] if looks_too else []; part(name, np.array(id2), np.array(uv2), np.array(tr2), P, nm(P), w, [(p, nm(p)) for p in fs], [(p, nm(p)) for p in ls])
# the brows are lifted onto the ridge of the bone and laid on the skin itself, so that they move with it
def lay(P, F, V):
    """for every point of P the nearest place on the faces F of V: the three corners and how much of each"""
    A, B, C = (V[F[:, i]] for i in range(3)); ab, ac = B - A, C - A; n = np.cross(ab, ac); d00, d01, d11 = (ab * ab).sum(1), (ab * ac).sum(1), (ac * ac).sum(1); den = np.maximum(d00 * d11 - d01 * d01, 1e-18); out = []
    for q in P:
        w = q - A; d20, d21 = (w * ab).sum(1), (w * ac).sum(1); v_, w_ = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den; b = np.clip(np.stack([1 - v_ - w_, v_, w_], 1), 0, 1); b /= b.sum(1, keepdims=True); c = b[:, :1] * A + b[:, 1:2] * B + b[:, 2:] * C; i = np.linalg.norm(c - q, axis=1).argmin(); out.append((F[i], b[i]))
    return out
C = Clothes('eyebrows', 'eyebrow001'); BP, _ = C.fit(raw0); mid = {}; ax_ = np.abs(BP[:, 0]); fitz = np.polyfit(ax_, BP[:, 2], 2); BP[:, 2] = np.polyval(fitz, ax_) + .0105 - .10 * np.clip(ax_ - .045, 0, 1) + (BP[:, 2] - np.polyval(fitz, ax_)) * 1.45
near_ = faces[(kind == 0) & (P0[faces].mean(1)[:, 2] > 1.635) & (P0[faces].mean(1)[:, 2] < 1.70) & (P0[faces].mean(1)[:, 1] < -.03)]; B3 = lay(BP, near_, P0); on = lambda p, n: np.array([w @ p[t] + (w @ n[t]) * .0009 for t, w in B3])
CS = [Clothes('eyebrows', f'eyebrow00{k}') for k in (1, 4, 8, 9)]; assert all(c.F == C.F for c in CS); key, id2, uv2, tr2 = {}, [], [], []    # four kinds of brow, each with its own layout of the picture
for (f, _), *ts in zip(tris_of(C.F, C.FT), *[[t for _, t in tris_of(c.F, c.FT)] for c in CS]):
    q = []
    for i, *j in zip(f, *ts):
        if (i, *j) not in key: key[(i, *j)] = len(id2); id2.append(i); uv2.append([c.T[a] for c, a in zip(CS, j)])
        q.append(key[(i, *j)])
    tr2.append(q)
uv2 = np.array(uv2)
on_n = lambda n: (lambda a: a / np.linalg.norm(a, axis=1, keepdims=True))(np.array([w @ n[t] for t, w in B3])); both_ = lambda p: (lambda n: (on(p, n), on_n(n)))(normals(p))
bp, bn = both_(P0); part('brows', np.array(id2), uv2[:, 0], np.array(tr2), bp, bn, np.array([w @ Wa[t] for t, w in B3]), [both_(p) for _, p in shapes.values()], [both_(p) for _, p in looks.values()]); head['parts']['brows']['kinds'] = [pack(uv2[:, k].ravel(), np.uint16, 65535) for k in range(4)]
for n in ('short02', 'short04', 'short01'): strips(n, Clothes('hair', n), lambda t: t, False)
# lashes: the model has strips for them; root and tip are told apart by how near they are to the lid
LF, LT = [], []
for g in ('2',):                                                                                               # only the upper lid: the lower ones look painted on
    for s in 'lr': f, t = group(f'helper-{s}-eyelashes-{g}'); LF.append(f); LT.append(t)
lf = np.concatenate(LF); c = {s: ball_of(v0, s) for s in 'lr'}; li = np.unique(lf); used = np.unique(F0); far = np.array([np.linalg.norm(v0[used] - v0[i], axis=1).min() if i in set(li) else 0 for i in range(len(v0))]); ends = {int(i): max(far[np.unique(f)].max(), 1e-4) for f in LF for i in np.unique(f)}; far = np.array([far[i] / ends[i] if i in ends else 0 for i in range(len(far))]); re = {int(i): k for k, i in enumerate(li)}; lt = np.array([[re[f[a]], re[f[b]], re[f[d]]] for f in lf.tolist() for a, b, d in ((0, 1, 2), (0, 2, 3))]); P = v0[li]
luv = np.stack([(np.abs(P[:, 0]) - .012) / .042, 1 - far[li] * .98], 1); part('lashes', np.arange(len(li)), np.clip(luv, 0, 1), lt, P, normals(P, lt), W[li], [(p[li], normals(p[li], lt)) for _, p in shapes.values()], [(p[li], normals(p[li], lt)) for _, p in looks.values()])
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(f'{OUT}/heads.bin', 'wb').write(struct.pack('<I', len(j)) + j + b''.join(blob)); print('heads.bin', (4 + len(j) + sum(map(len, blob))) // 1024, 'KB')

# ---------- pictures ----------
SKINS = {'young': 'young_caucasian_male/young_lightskinned_male_diffuse', 'fair': 'young_caucasian_male2/young_lightskinned_male_diffuse2', 'middle': 'middleage_caucasian_male/middleage_lightskinned_male_diffuse', 'old': 'old_caucasian_male/old_lightskinned_male_diffuse', 'dark': 'young_african_male/young_darkskinned_male_diffuse'}
ey = Image.open(f'{SYS}/eyes/materials/grey_eye.png').convert('RGB'); es = ey.size[0]; ex, ez, er = .706, .296, .295; eb = ey.crop([int(q * es) for q in (ex - er, ez - er, ex + er, ez + er)])
for n, f in SKINS.items():
    src = Image.open(f'{SYS}/skins/{f}.png').convert('RGB'); S = src.size[0]; avg = tuple(int(q) for q in np.array(src.crop((int(.86 * S), int(.42 * S), int(.90 * S), int(.45 * S)))).reshape(-1, 3).mean(0)); im = Image.new('RGB', ATLAS, avg)
    for a, b, room in sheet: x, y, w, h = ROOM[room]; q = src.crop([int(round(z)) for z in (a[0] * S, (1 - b[1]) * S, b[0] * S, (1 - a[1]) * S)]).resize((w, h), Image.LANCZOS); im.paste(q, (x, y))
    x, y, w, h = ROOM['eye']; im.paste(eb.resize((w, h), Image.LANCZOS), (x, y))
    x, y, w, h = ROOM['teeth']; u = np.linspace(0, 1, w)[None, :]; t = np.linspace(0, 1, h)[:, None]; gap = np.clip(np.abs(((u * 15) % 1) - .5) * 2, 0, 1) ** 14; gum = np.clip((np.abs(t - .5) * 2 - .62) / .2, 0, 1); c = np.array([206, 190, 158.]) * (1 - .30 * gap[..., None]); c = c * (1 - gum[..., None]) + np.array([126, 58, 54.]) * gum[..., None]; im.paste(Image.fromarray(np.broadcast_to(c, (h, w, 3)).clip(0, 255).astype('uint8')), (x, y))
    x, y, w, h = ROOM['tongue']; im.paste((112, 50, 50), (x, y, x + w, y + h)); im.save(f'{OUT}/skin_{n}.webp', quality=82, method=6); print(n, os.path.getsize(f'{OUT}/skin_{n}.webp') // 1024, 'KB')
def tame(p, size, thick=1.):
    """hair pictures in grey, so that the game can give them any colour"""
    q = Image.open(p).convert('RGBA'); a = np.asarray(q).astype(float); al = a[..., 3] / 255; l = a[..., :3] @ [.3, .59, .11]; m = (l * al).sum() / al.sum(); s = np.sqrt((((l - m) ** 2) * al).sum() / al.sum()); g = np.clip(140 + (l - m) / max(s, 1) * 42, 18, 255); g = np.where(al > .02, g, 120); return Image.merge('LA', (Image.fromarray(g.astype('uint8')), Image.fromarray((255 * np.clip(al * thick, 0, 1) ** (1 / thick)).astype('uint8')))).resize((size, size), Image.LANCZOS)
B = Image.new('LA', (1024, 512), (120, 0))
for i, k in enumerate((1, 4, 8, 9)): B.paste(tame(f'{SYS}/eyebrows/eyebrow00{k}/eyebrow00{k}.png', 256, 1.7), (i * 256, 0))
R = np.random.default_rng(3); L = np.zeros((256 * 2, 1024)); yy = np.arange(512) / 511.                          # lashes: thin curved hairs from the lid outwards
for i in range(120):
    x0 = (i + R.random()) / 120 * 1024; ln = .55 + .45 * R.random(); lean = (x0 / 1024 - .45) * 90 + R.normal() * 14
    for r in range(int(512 * ln)): t = r / (512 * ln); cx = x0 + lean * t ** 1.5; wd = 3.4 * (1 - t) ** .7 + .7; a, b = int(cx - wd / 2), int(cx + wd / 2) + 1; L[r, max(0, a):max(0, min(1024, b))] = 255 * (1 - t * .5)
B.paste(Image.merge('LA', (Image.new('L', (1024, 256), 60), Image.fromarray(L.astype('uint8')).resize((1024, 256), Image.LANCZOS))), (0, 256)); B.convert('RGBA').save(f'{OUT}/brows.webp', quality=86, method=6)
for n in ('short02', 'short04', 'short01'):
    p = f'{SYS}/hair/{n}/{n}_diffuse.png'; tame(p, 1024).convert('RGBA').save(f'{OUT}/{n}.webp', quality=78, method=6)
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})
