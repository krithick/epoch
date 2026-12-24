# Adds our own motion clips to assets/moves.json, next to the ones from the library (see extract.py).
# The .glb must stand on the soldiers' skeleton. Kept are, 30 times a second, the turn of each bone away from the rest pose in the character's own space,
# and where the hips are. A track on "soldier" (the travel) is added to the hips; how much of it the game keeps is decided in rig.ts.
# Usage: python add.py clip.glb assets/moves.json [name ...]       the clip's extras (landsAt ...) are kept beside it
import sys, json, struct, base64, numpy as np
FPS = 30; CT = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5122: '<i2', 5120: 'i1', 5125: '<u4'}; NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def qmul(a, b):
    x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
qinv = lambda q: q * np.array([-1, -1, -1, 1.0]); rot = lambda q, v: qmul(qmul(q, np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1)), qinv(q))[..., :3]
def m2q(m):      # rotation part of a 4x4, scale taken out
    m = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0); K = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]]) / 3; w, v = np.linalg.eigh(K); return v[:, -1]
class Glb:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); s.b = b[28 + n:]; s.N = s.j['nodes']; s.par = {c: i for i, x in enumerate(s.N) for c in x.get('children', [])}; s.id = {x.get('name'): i for i, x in enumerate(s.N)}
        sk = s.j['skins'][0]; ib = s.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); s.bind = {s.N[i]['name']: np.linalg.inv(ib[k]) for k, i in enumerate(sk['joints'])}
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; st = v.get('byteStride') or c * t.itemsize; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); r = np.ndarray((a['count'], c), t, s.b, o, (st, t.itemsize)).astype(float); return r / np.iinfo(t).max if a.get('normalized') else r
    def tracks(s, an):
        out = {}
        for c in an['channels']: m = an['samplers'][c['sampler']]; out[(c['target']['node'], c['target']['path'])] = (s.acc(m['input'])[:, 0], s.acc(m['output']))
        return out
def main(glb, moves, *names):
    g = Glb(glb); lib = json.load(open(moves)); raw = np.frombuffer(base64.b64decode(lib['data']), '<i2').copy()
    for an in g.j['animations']:
        name = an['name']
        if names and name not in names: continue
        T = g.tracks(an); dur = max(float(t[-1]) for t, _ in T.values()); F = int(round(dur * FPS)) + 1; tm = np.linspace(0, dur, F)
        def at(i, path, rest):
            if (i, path) not in T: return np.tile(np.array(rest, float), (F, 1))
            t, v = T[(i, path)]
            if path == 'rotation':
                v = v.copy()
                for k in range(1, len(v)): v[k] *= -1 if (v[k] * v[k - 1]).sum() < 0 else 1
            r = np.stack([np.interp(tm, t, v[:, c]) for c in range(v.shape[1])], 1); return r / np.linalg.norm(r, axis=1, keepdims=True) if path == 'rotation' else r
        cache = {}
        def world(i):
            if i in cache: return cache[i]
            x = g.N[i]; q = at(i, 'rotation', x.get('rotation', [0, 0, 0, 1])); p = at(i, 'translation', x.get('translation', [0, 0, 0])); s0 = np.array(x.get('scale', [1, 1, 1]), float)
            if i in g.par: Q, P, S = world(g.par[i]); p = P + rot(Q, p * S); q = qmul(Q, q); s0 = S * s0
            cache[i] = (q, p, s0); return cache[i]
        row = []
        for n in lib['bones']:
            q, p, _ = world(g.id[n]); D = qmul(q, np.tile(qinv(m2q(g.bind[n])), (F, 1)))
            for k in range(1, F): D[k] *= -1 if (D[k] * D[k - 1]).sum() < 0 else 1
            row.append(D)
        hip = world(g.id['hips'])[1] - g.bind['hips'][:3, 3]; m = np.concatenate([np.concatenate(row, 1) * 32000, hip * 8000], 1); w = m.shape[1]
        if np.abs(m).max() > 32767: raise SystemExit(f'{name}: the hips move further than the format can hold (4 m)')
        if name in lib['clips']:      # replace: cut the old one out and move the rest up
            o = lib['clips'].pop(name); a, L = o['at'], o['n'] * w; raw = np.concatenate([raw[:a], raw[a + L:]])
            for c in lib['clips'].values(): c['at'] -= L if c['at'] > a else 0
        e = an.get('extras', {}); lib['clips'][name] = dict(at=int(raw.size), n=F, dur=round(dur, 4), **({'lands': e['landsAt']} if 'landsAt' in e else {})); raw = np.concatenate([raw, np.rint(m).astype('<i2').ravel()]); print(f'{name:14s} {F} frames, {dur:.2f} s, lands at {e.get("landsAt")}, hips travel {hip[-1][0] - hip[0][0]:+.2f} to his left, {hip[-1][2] - hip[0][2]:+.2f} forward')
    lib['data'] = base64.b64encode(raw.tobytes()).decode(); json.dump(lib, open(moves, 'w')); print(len(open(moves).read()) // 1024, 'KB')
if __name__ == '__main__': main(*sys.argv[1:])
