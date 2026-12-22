# A real human body for the soldiers. Shape, faces, expressions and skin come from the MakeHuman assets (CC0, makehumancommunity.org).
# The body is fitted, joint by joint, onto the skeleton of the Universal Animation Library (CC0, Quaternius), in that skeleton's own rest pose.
# Every motion clip then plays on it exactly as it was animated: nothing has to be translated from one skeleton to another.
# Needs a folder with: base.obj, default.mhskel, default_weights.mhw, targets.npz (from the makehuman wheel), sys/ (makehuman_system_assets_cc0.zip unpacked)
import json, os, numpy as np
MH = os.environ.get('MH', '/tmp/captain-models/mh')
# ---------- the skeleton of the motion library: rest positions in metres, z up, facing -y ----------
J = {'hips': (0, .050, .917), 'spine': (0, .016, 1.051), 'spine2': (0, 0, 1.174), 'chest': (0, .005, 1.315), 'neck': (0, .011, 1.488), 'head': (0, -.005, 1.569)}
PARENT = {'hips': None, 'spine': 'hips', 'spine2': 'spine', 'chest': 'spine2', 'neck': 'chest', 'head': 'neck'}
for s, n in ((1, 'L'), (-1, 'R')):
    J.update({'shoulder' + n: (.019 * s, -.071, 1.458), 'upper' + n: (.192 * s, .065, 1.441), 'fore' + n: (.466 * s, .070, 1.441), 'hand' + n: (.739 * s, .065, 1.441), 'thigh' + n: (.089 * s, -.001, .932), 'shin' + n: (.089 * s, .001, .532), 'foot' + n: (.089 * s, .036, .104), 'toe' + n: (.089 * s, -.113, .015)})
    PARENT.update({'shoulder' + n: 'chest', 'upper' + n: 'shoulder' + n, 'fore' + n: 'upper' + n, 'hand' + n: 'fore' + n, 'thigh' + n: 'hips', 'shin' + n: 'thigh' + n, 'foot' + n: 'shin' + n, 'toe' + n: 'foot' + n})
BACK = .012
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
def set_fingers(pos):
    """pos: {'index1L': (x, y, z), ...} read from the library's own rest pose"""
    for k, p in pos.items():
        J[k] = p; seg = int(k[-2]); PARENT[k] = 'hand' + k[-1] if seg == 1 else k[:-2] + str(seg - 1) + k[-1]
f_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fingers.json')
GRIP = {}
if os.path.exists(f_): d_ = json.load(open(f_)); set_fingers({k: (v[0], -v[2], v[1]) for k, v in d_['rest'].items()}); GRIP = d_['grip']        # stored y up, facing +z

class Base:
    def __init__(s):
        V, T, F, FT, G = [], [], [], [], []; g = ''
        for l in open(f'{MH}/base.obj'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': V.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
            elif p[0] == 'g': g = p[1]
            elif p[0] == 'f': q = [x.split('/') for x in p[1:]]; F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q]); G.append(g)
        s.V = np.array(V); s.T = np.array(T); s.F = F; s.FT = FT; s.G = np.array(G); z = np.load(f'{MH}/targets.npz'); s.z = z; s.names = [k[:-6] for k in z.files if k.endswith('.index')]
        s.sk = json.load(open(f'{MH}/default.mhskel')); w = json.load(open(f'{MH}/default_weights.mhw'))['weights']; s.w = w
    def target(s, name): i = s.z[f'targets/{name}.index']; v = s.z[f'targets/{name}.vector']; return i, v.astype(np.float64) * (1 if v.dtype.kind == 'f' else 1e-3)
    def shape(s, mix):
        v = s.V.copy()
        for n, k in mix.items():
            if abs(k) > 1e-4: i, d = s.target(n); v[i] += d * k
        return v
def macro(sex='male', old=.2, muscle=.75, weight=.5, race='caucasian', ideal=.4):
    """The same recipe MakeHuman uses: every corner of the space (age, muscle, weight) is its own sculpt; we mix the corners."""
    m = {}; ages = {'young': 1 - old, 'old': old}; mu = {'averagemuscle': 1 - abs(muscle - .5) * 2, ('maxmuscle' if muscle > .5 else 'minmuscle'): abs(muscle - .5) * 2}; we = {'averageweight': 1 - abs(weight - .5) * 2, ('maxweight' if weight > .5 else 'minweight'): abs(weight - .5) * 2}
    for a, ka in ages.items():
        m[f'macrodetails/{race}-{sex}-{a}'] = ka
        for u, ku in mu.items():
            for w, kw in we.items(): m[f'macrodetails/universal-{sex}-{a}-{u}-{w}'] = ka * ku * kw; m[f'macrodetails/proportions/{sex}-{a}-{u}-{w}-idealproportions'] = ka * ku * kw * ideal
    return m

GROUP = {}  # MakeHuman's 163 bones, gathered into the ones the library moves
def gather(names):
    for n in names:
        b = n.split('.')[0]; s = n[-1] if '.' in n else ''
        if b in ('root', 'pelvis', 'spine05'): g = 'hips'
        elif b in ('spine04', 'spine03'): g = 'spine'
        elif b == 'spine02': g = 'spine2'
        elif b in ('spine01', 'breast'): g = 'chest'
        elif b.startswith('neck'): g = 'neck' if b != 'neck03' else 'head'
        elif b == 'clavicle': g = 'shoulder' + s
        elif b in ('shoulder01', 'upperarm01', 'upperarm02'): g = 'upper' + s
        elif b.startswith('lowerarm'): g = 'fore' + s
        elif b in ('wrist',) or b.startswith('metacarpal'): g = 'hand' + s
        elif b.startswith('finger'): g = FINGERS[int(b[6]) - 1] + b[8] + s
        elif b.startswith('upperleg'): g = 'thigh' + s
        elif b.startswith('lowerleg'): g = 'shin' + s
        elif b == 'foot': g = 'foot' + s
        elif b.startswith('toe'): g = 'toe' + s
        else: g = 'head'
        GROUP[n] = g
# where each of our joints sits in MakeHuman's own skeleton
AT = {'hips': 'root____head', 'spine': 'spine04____head', 'spine2': 'spine03____head', 'chest': 'spine02____head', 'neck': 'neck01____head', 'head': 'head____head'}
for n in 'LR':
    AT.update({'shoulder' + n: f'clavicle.{n}____head', 'upper' + n: f'upperarm01.{n}____head', 'fore' + n: f'lowerarm01.{n}____head', 'hand' + n: f'wrist.{n}____head', 'thigh' + n: f'upperleg01.{n}____head', 'shin' + n: f'lowerleg01.{n}____head', 'foot' + n: f'foot.{n}____head', 'toe' + n: f'toe2-1.{n}____head'})
    for i, f in enumerate(FINGERS):
        for k in (1, 2, 3): AT[f'{f}{k}{n}'] = f'finger{i + 1}-{k}.{n}____head'
NEXT = {'hips': 'spine', 'spine': 'spine2', 'spine2': 'chest', 'chest': 'neck', 'neck': 'head', 'shoulder': 'upper', 'upper': 'fore', 'fore': 'hand', 'thigh': 'shin', 'shin': 'foot', 'foot': 'toe', 'hand': 'middle1'}
def turn(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a.dot(b); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def z_up(v): return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1) * .1

class Human:
    """verts (our rest pose, metres), faces, uvs, groups, weights per bone; `morph` gives the same body with a different face"""
    def __init__(s, base, mix):
        s.b = base; s.mix = mix; v = z_up(base.shape(mix)); gather(base.sk['bones']); s.jm = {k: v[base.sk['joints'][a]].mean(0) for k, a in AT.items()}; jm = s.jm
        s.bones = [k for k in J if not k.startswith(('sk', 'scab'))]; ix = {k: i for i, k in enumerate(s.bones)}; W = np.zeros((len(v), len(s.bones)))
        for n, l in base.w.items():
            g = GROUP.get(n, 'head'); g = g if g in ix else 'hand' + g[-1]
            for i, k in l: W[int(i), ix[g]] += k
        t = W.sum(1); W[t < 1e-6, ix['head']] = 1; W /= W.sum(1, keepdims=True); s.W = W
        k0 = (J['neck'][2] - J['footL'][2]) / (jm['neck'][2] - jm['footL'][2]); s.k = k0; T = {}
        h, n_ = np.array(jm['hips']), np.array(jm['neck']); kz = (J['neck'][2] - J['hips'][2]) / (n_[2] - h[2]); trunk = np.diag([k0 * 1.03, k0 * 1.03, kz]); t0 = np.array([0, BACK, J['hips'][2] - kz * h[2]])        # the whole trunk moves as one piece, so it keeps its shape
        for b in s.bones:
            a = np.array(jm[b]); A = np.array(J[b]); side = b[-1] if b[-1] in 'LR' and b not in ('hips',) else ''; core = b[:-1] if side else b; nx = NEXT.get(core); nx = (nx + side if side else nx) if nx else None
            if core[:-1] in FINGERS: seg = int(core[-1]); nx = f'{core[:-1]}{seg + 1}{side}' if seg < 3 else None
            if nx and nx in J and core not in ('hips', 'spine', 'spine2', 'chest', 'neck'):
                d, D = np.array(jm[nx]) - a, np.array(J[nx]) - A
                if core == 'foot': d[0] = 0; D[0] = 0
                R = turn(d, D); u = D / np.linalg.norm(D); g = np.linalg.norm(D) / np.linalg.norm(d); S = np.eye(3) * k0 + np.outer(u, u) * (g - k0); M = S @ R
                if core == 'hand': M = np.eye(3) * k0 * .5 @ R + .5 * M
            elif core[:-1] in FINGERS: M = T[f'{core[:-1]}2{side}'][0]
            elif core == 'toe': M = np.eye(3) * k0
            elif core == 'head': M = np.eye(3) * k0 * 1.06; A = A + np.array([0, .004, .030])
            else: M = trunk
            T[b] = (M, A - M @ a) if core not in ('hips', 'spine', 'spine2', 'chest', 'neck') else (trunk, t0)
        for n in 'LR': a = np.array(jm['upper' + n]); T['shoulder' + n] = (trunk, np.array(J['upper' + n]) - trunk @ a)
        s.T = T; s.v = s.fit(v); s.raw = v
    def fit(s, v):
        o = np.zeros_like(v)
        for i, b in enumerate(s.bones): M, t = s.T[b]; w = s.W[:, i:i + 1]; o += w * (v @ M.T + t)
        return o
    def morph(s, extra): m = dict(s.mix); [m.__setitem__(k, m.get(k, 0) + v) for k, v in extra.items()]; return s.fit(z_up(s.b.shape(m)))

def qmat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def grip(h, v, amount=1.0):
    """Close both hands round a grip, the way the library's swordsman does, and fold the finger weights into the hand."""
    A = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]); o = np.zeros_like(v); X = np.diag([-1, 1, 1.])
    for i, b in enumerate(h.bones):
        w = h.W[:, i:i + 1]; core, side = b[:-1], b[-1]
        if core[:-1] in FINGERS:
            f, seg = core[:-1], int(core[-1]); M, t = np.eye(3), np.zeros(3)
            for k in range(1, seg + 1):
                R = A @ qmat(np.array(GRIP[f'{f}{k}'])) @ A.T; prev = A @ qmat(np.array(GRIP[f'{f}{k - 1}'])) @ A.T if k > 1 else np.eye(3); L = prev.T @ R
                if side == 'L': L = X @ L @ X
                c = np.array(J[f'{f}{k}{side}']); m, u = L, c - L @ c; t = M @ u + t; M = M @ m
            o += w * (v @ M.T + t)
        else: o += w * v
    return o
def fold(h):
    """weights on the bones the game moves; fingers belong to the hand"""
    keep = [b for b in h.bones if b[:-2] not in FINGERS]; W = np.zeros((len(h.W), len(keep)))
    for i, b in enumerate(h.bones): W[:, keep.index(b if b in keep else 'hand' + b[-1])] += h.W[:, i]
    return keep, W
