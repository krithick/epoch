# Takes motion clips from the CC0 Universal Animation Library 1 and 2 (Quaternius) and stores them for the game.
# Our soldiers stand on the library's own skeleton, so nothing is changed: per bone we keep the rotation away from the rest pose, in the
# character's own space, and where the hips are. Also writes how the fingers close round a grip, which the models are built with.
# Usage: python extract.py lib1.glb lib2.glb out.json fingers.json
import sys, json, base64, numpy as np
from gltf import Lib, qmul, qinv, rot
BONES = ['hips', 'spine', 'spine2', 'chest', 'neck', 'head'] + [b + s for s in 'LR' for b in ('shoulder', 'upper', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe')]
FPS = 30
def main(a, b, out, fingers):
    libs = [Lib(a, 1), Lib(b, 2)]; clips, blob, at = {}, [], 0
    for name in json.load(open(__file__.replace('extract.py', 'clips.json'))):
        l = next(q for q in libs if name in q.clips); (R, P), F, dur = l.sample(name, FPS); row = []
        for n in BONES:
            i = l.map[n]; D = qmul(R[i], np.tile(qinv(l.bind[0][i][0]), (F, 1)))
            for k in range(1, F):
                if (D[k] * D[k - 1]).sum() < 0: D[k] *= -1
            row.append(D)
        hip = P[l.map['hips']] - l.bind[1][l.map['hips']][0]; m = np.concatenate([np.concatenate(row, 1) * 32000, hip * 8000], 1); clips[name] = dict(at=at, n=F, dur=round(float(dur), 4)); at += m.size; blob.append(np.clip(np.rint(m), -32767, 32767).astype('<i2').ravel())
        e = [float(np.linalg.norm(np.diff(P[l.map[k]], axis=0), axis=1).max() * FPS) for k in ('handR', 'handL', 'footR')]; print(f'{name:24s} {F:4d} frames {dur:5.2f}s  fastest hand R {e[0]:5.1f} L {e[1]:5.1f}  foot {e[2]:5.1f} m/s')
    json.dump(dict(bones=BONES, clips=clips, data=base64.b64encode(np.concatenate(blob).tobytes()).decode()), open(out, 'w')); print(len(open(out).read()) // 1024, 'KB')
    # the right hand as it holds the sword, and every joint of the resting fingers
    l = libs[0]; (R, P), F, _ = l.sample('Sword_Idle', FPS); J, G = {}, {}; h = l.map['handR']; Dh = qmul(R[h][0], qinv(l.bind[0][h][0]))
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for k in (1, 2, 3):
            for s in 'LR': J[f'{f}{k}{s}'] = [round(float(x), 5) for x in l.bind[1][l.finger(f, k, s)][0]]
            i = l.finger(f, k, 'R'); D = qmul(R[i][0], qinv(l.bind[0][i][0])); G[f'{f}{k}'] = [round(float(x), 5) for x in qmul(qinv(Dh), D)]
    json.dump(dict(rest=J, grip=G), open(fingers, 'w'))
if __name__ == '__main__': main(*sys.argv[1:5])
