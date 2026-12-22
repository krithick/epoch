# Turns clips from the CC0 Universal Animation Library (1 and 2, by Quaternius) into poses for our own skeleton.
# For every frame we keep, per bone, the rotation away from our rest pose in the character's own space, and the hip position.
# Usage: python retarget.py lib1.glb lib2.glb out.json
import sys, json, struct, base64
import numpy as np
OURS = ['hips', 'spine', 'chest', 'neck', 'head'] + [b + s for s in 'LR' for b in ('shoulder', 'upper', 'fore', 'hand', 'thigh', 'shin', 'foot')]
NEXT = {'shoulder': 'upper', 'upper': 'fore', 'fore': 'hand', 'thigh': 'shin', 'shin': 'foot'}
# our rest pose (from blender/soldiers.py, turned to y up, facing +z)
REST = {'hips': (0, .98, 0)}
for s, n in ((1, 'L'), (-1, 'R')): REST.update({'upper' + n: (.185 * s, 1.45, -.015), 'fore' + n: (.345 * s, 1.225, -.02), 'hand' + n: (.485 * s, 1.01, .01), 'shoulder' + n: (.03 * s, 1.455, -.01), 'thigh' + n: (.10 * s, .95, 0), 'shin' + n: (.115 * s, .51, .012), 'foot' + n: (.12 * s, .095, -.015)})
def names(lib):
    if lib == 1: m = dict(hips='DEF-hips', spine='DEF-spine.001', chest='DEF-spine.003', neck='DEF-neck', head='DEF-head'); p = dict(shoulder='DEF-shoulder.', upper='DEF-upper_arm.', fore='DEF-forearm.', hand='DEF-hand.', thigh='DEF-thigh.', shin='DEF-shin.', foot='DEF-foot.'); side = {'L': 'L', 'R': 'R'}
    else: m = dict(hips='pelvis', spine='spine_01', chest='spine_03', neck='neck_01', head='Head'); p = dict(shoulder='clavicle_', upper='upperarm_', fore='lowerarm_', hand='hand_', thigh='thigh_', shin='calf_', foot='foot_'); side = {'L': 'l', 'R': 'r'}
    for k, v in p.items():
        for s in 'LR': m[k + s] = v + side[s]
    return m
def qmul(a, b): x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
def qinv(a): return a * np.array([-1, -1, -1, 1.])
def rot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:4] * t + np.cross(u, t)
def between(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); q = np.append(np.cross(a, b), 1 + a.dot(b)); return q / np.linalg.norm(q)
class Lib:
    def __init__(s, path, kind):
        d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; s.j = json.loads(d[20:20 + n]); s.b = d[28 + n:]; s.N = s.j['nodes']; s.kind = kind; s.par = {c: i for i, q in enumerate(s.N) for c in q.get('children', [])}; s.id = {q.get('name'): i for i, q in enumerate(s.N)}; s.map = {k: s.id[v] for k, v in names(kind).items()}
        s.bind = s.fk({}, 1)
        ibm = s.acc(s.j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); s.bindM = {}
        for jn, m in zip(s.j['skins'][0]['joints'], ibm): s.bindM[jn] = np.linalg.inv(m)
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5122: '<i2', 5120: 'i1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; r = np.frombuffer(s.b, t, a['count'] * k, o).reshape(-1, k).astype('f8')
        return r / {'<i2': 32767, '<u2': 65535, 'i1': 127, 'u1': 255}[t] if a.get('normalized') else r
    def fk(s, tr, F):
        R, P, Sc = {}, {}, {}
        def go(i):
            if i in R: return
            q = s.N[i]; r = tr.get((i, 'rotation'), np.tile(q.get('rotation', [0, 0, 0, 1]), (F, 1))); t = tr.get((i, 'translation'), np.tile(q.get('translation', [0, 0, 0]), (F, 1))); k = tr.get((i, 'scale'), np.tile(q.get('scale', [1, 1, 1]), (F, 1)))
            if i in s.par: p = s.par[i]; go(p); R[i] = qmul(R[p], r); P[i] = P[p] + rot(R[p], t * Sc[p]); Sc[i] = Sc[p] * k
            else: R[i], P[i], Sc[i] = r, t, k
        for i in range(len(s.N)): go(i)
        return R, P
    def sample(s, name, fps=30):
        a = next(x for x in s.j['animations'] if x['name'] == name); dur = max(s.acc(q['input']).max() for q in a['samplers']); F = int(round(dur * fps)) + 1; T = np.linspace(0, dur, F); tr = {}
        for c in a['channels']:
            q = a['samplers'][c['sampler']]; t = s.acc(q['input'])[:, 0]; v = s.acc(q['output']); 
            if q.get('interpolation') == 'CUBICSPLINE': v = v.reshape(len(t), 3, -1)[:, 1]
            i = np.clip(np.searchsorted(t, T, 'right') - 1, 0, max(0, len(t) - 2)); j = np.minimum(i + 1, len(t) - 1); u = np.where(t[j] > t[i], (T - t[i]) / np.maximum(1e-9, t[j] - t[i]), 0).clip(0, 1)[:, None]
            if q.get('interpolation') == 'STEP': u = u * 0
            A, B = v[i], v[j]
            if c['target']['path'] == 'rotation': B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B)
            w = A * (1 - u) + B * u
            if c['target']['path'] == 'rotation': w /= np.linalg.norm(w, axis=1, keepdims=True)
            tr[(c['target']['node'], c['target']['path'])] = w
        return s.fk(tr, F), F, dur
def matq(m):
    m = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0); w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; x = np.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2; y = np.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2; z = np.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2
    return np.array([np.copysign(x, m[2, 1] - m[1, 2]), np.copysign(y, m[0, 2] - m[2, 0]), np.copysign(z, m[1, 0] - m[0, 1]), w])
def convert(lib, name):
    (R, P), F, dur = lib.sample(name); bq = {k: matq(lib.bindM[i]) for k, i in lib.map.items()}; bp = {k: lib.bindM[i][:3, 3] for k, i in lib.map.items()}
    face = bp['footL'] * 0; scale = REST['hips'][1] / bp['hips'][1]; out = []
    for n in OURS:
        i = lib.map[n]; D = qmul(R[i], np.tile(qinv(bq[n]), (F, 1))); base = n[:-1]
        if n[-1] in 'LR' and base in NEXT and base != 'shoulder': A = between(np.subtract(REST[NEXT[base] + n[-1]], REST[n]), bp[NEXT[base] + n[-1]] - bp[n]); D = qmul(D, np.tile(A, (F, 1)))
        if base == 'hand': A = between(np.subtract(REST['hand' + n[-1]], REST['fore' + n[-1]]), bp['hand' + n[-1]] - bp['fore' + n[-1]]); D = qmul(D, np.tile(A, (F, 1)))
        for f in range(1, F):
            if (D[f] * D[f - 1]).sum() < 0: D[f] *= -1
        out.append(D)
    hip = (P[lib.map['hips']] - bp['hips']) * scale; q = np.stack(out, 1); toe = P[lib.map['footL']][0] - P[lib.map['shinL']][0]; return q, hip, dur
if __name__ == '__main__':
    libs = {1: Lib(sys.argv[1], 1), 2: Lib(sys.argv[2], 2)}; want = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else None; clips, blob = {}, b''
    for k, L in libs.items():
        for a in L.j['animations']:
            n = a['name']
            if want and n not in want: continue
            if not want and any(w in n for w in ('Farm', 'Pistol', 'Swim', 'Sitting', 'Spell', 'Driving', 'Zombie', 'Phone', 'Rail', 'Consume', 'TPose', 'Climb')): continue
            q, h, dur = convert(L, n); F = len(q); clips[n] = {'at': len(blob) // 2, 'n': F, 'dur': round(float(dur), 3)}; blob += np.concatenate([(q.reshape(F, -1) * 32767).round().clip(-32767, 32767).astype('<i2'), (h * 8000).round().clip(-32767, 32767).astype('<i2')], 1).tobytes()
    json.dump({'bones': OURS, 'clips': clips, 'data': base64.b64encode(blob).decode()}, open(sys.argv[3], 'w')); print(len(clips), 'clips', len(blob) // 1024, 'KB'); print({k: (v['n'], v['dur']) for k, v in clips.items()})
