# Just enough of glTF to play a skeleton's clips with numpy.
import json, struct, numpy as np
def qmul(a, b): x, y, z, w = np.moveaxis(np.asarray(a, float), -1, 0); X, Y, Z, W = np.moveaxis(np.asarray(b, float), -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
def qinv(a): return np.asarray(a) * np.array([-1, -1, -1, 1.])
def rot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:4] * t + np.cross(u, t)
class Lib:
    def __init__(s, path, kind):
        d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; s.j = json.loads(d[20:20 + n]); s.b = d[28 + n:]; s.N = s.j['nodes']; s.kind = kind; s.par = {c: i for i, q in enumerate(s.N) for c in q.get('children', [])}; s.ix = {q['name']: i for i, q in enumerate(s.N)}
        s.clips = {a['name'] for a in s.j['animations']}; sd = {'L': '.L', 'R': '.R'} if kind == 1 else {'L': '_l', 'R': '_r'}
        m = dict(hips='DEF-hips', spine='DEF-spine.001', spine2='DEF-spine.002', chest='DEF-spine.003', neck='DEF-neck', head='DEF-head') if kind == 1 else dict(hips='pelvis', spine='spine_01', spine2='spine_02', chest='spine_03', neck='neck_01', head='Head')
        p = dict(shoulder='DEF-shoulder', upper='DEF-upper_arm', fore='DEF-forearm', hand='DEF-hand', thigh='DEF-thigh', shin='DEF-shin', foot='DEF-foot', toe='DEF-toe') if kind == 1 else dict(shoulder='clavicle', upper='upperarm', fore='lowerarm', hand='hand', thigh='thigh', shin='calf', foot='foot', toe='ball')
        s.sd = sd; s.map = {k: s.ix[v] for k, v in m.items()}; s.map.update({k + q: s.ix[v + sd[q]] for k, v in p.items() for q in 'LR'})
        # the rest pose the body was skinned in
        ibm = s.acc(s.j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); Rb, Pb = {}, {}
        for jn, M in zip(s.j['skins'][0]['joints'], ibm): B = np.linalg.inv(M); Rb[jn] = s.matq(B)[None]; Pb[jn] = B[:3, 3][None]
        s.bind = (Rb, Pb)
    def finger(s, f, k, side): return s.ix[(f'DEF-{f}.0{k}' if f == 'thumb' else f'DEF-f_{f}.0{k}') + s.sd[side]] if s.kind == 1 else s.ix[f'{f}_0{k}' + s.sd[side]]
    @staticmethod
    def matq(m):
        m = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0); t = np.array([1 + m[0, 0] - m[1, 1] - m[2, 2], 1 - m[0, 0] + m[1, 1] - m[2, 2], 1 - m[0, 0] - m[1, 1] + m[2, 2], 1 + np.trace(m)]); i = int(t.argmax()); r = np.sqrt(t[i]) * 2
        q = [(r / 4, (m[0, 1] + m[1, 0]) / r, (m[0, 2] + m[2, 0]) / r, (m[2, 1] - m[1, 2]) / r), ((m[0, 1] + m[1, 0]) / r, r / 4, (m[1, 2] + m[2, 1]) / r, (m[0, 2] - m[2, 0]) / r), ((m[0, 2] + m[2, 0]) / r, (m[1, 2] + m[2, 1]) / r, r / 4, (m[1, 0] - m[0, 1]) / r), ((m[2, 1] - m[1, 2]) / r, (m[0, 2] - m[2, 0]) / r, (m[1, 0] - m[0, 1]) / r, r / 4)][i]; return np.array(q)
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5122: '<i2', 5120: 'i1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        r = np.frombuffer(s.b, t, a['count'] * k, o).reshape(-1, k).astype(float); return r / {'<i2': 32767, '<u2': 65535, 'i1': 127, 'u1': 255}[t] if a.get('normalized') else r
    def sample(s, name, fps=30):
        a = next(x for x in s.j['animations'] if x['name'] == name); dur = max(s.acc(q['input']).max() for q in a['samplers']); F = int(round(dur * fps)) + 1; T = np.linspace(0, dur, F); tr = {}
        for c in a['channels']:
            q = a['samplers'][c['sampler']]; t = s.acc(q['input'])[:, 0]; v = s.acc(q['output'])
            if q.get('interpolation') == 'CUBICSPLINE': v = v.reshape(len(t), 3, -1)[:, 1]
            i = np.clip(np.searchsorted(t, T, 'right') - 1, 0, max(0, len(t) - 2)); j = np.minimum(i + 1, len(t) - 1); u = np.where(t[j] > t[i], (T - t[i]) / np.maximum(1e-9, t[j] - t[i]), 0).clip(0, 1)[:, None]
            if q.get('interpolation') == 'STEP': u = u * 0
            A, B = v[i], v[j]; r = c['target']['path'] == 'rotation'
            if r: B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B)
            w = A * (1 - u) + B * u; tr[(c['target']['node'], c['target']['path'])] = w / np.linalg.norm(w, axis=1, keepdims=True) if r else w
        R, P, K = {}, {}, {}
        def go(i):
            if i in R: return
            q = s.N[i]; r = tr.get((i, 'rotation'), np.tile(q.get('rotation', [0, 0, 0, 1]), (F, 1))); t = tr.get((i, 'translation'), np.tile(q.get('translation', [0, 0, 0]), (F, 1))); k = tr.get((i, 'scale'), np.tile(q.get('scale', [1, 1, 1]), (F, 1)))
            if i in s.par: p = s.par[i]; go(p); R[i] = qmul(R[p], r); P[i] = P[p] + rot(R[p], t * K[p]); K[i] = K[p] * k
            else: R[i], P[i], K[i] = r, t, k
        for i in range(len(s.N)): go(i)
        return (R, P), F, dur
