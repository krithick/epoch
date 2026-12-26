import sys; from paths import *
from props import G
import numpy as np
SK=('hips','spine','spine2','chest','neck','head','shoulderL','shoulderR','upperL','upperR','upperL_twist1','upperL_twist2','upperR_twist1','upperR_twist2','foreL','foreR','handL','handR','thighL','thighR','shinL','shinR','footL','footR','toeL','toeR')
FING=('thumb','index','middle','ring','pinky')
class Mesh:
    """the real skinned body of the soldier, so that contact with the ground is judged on what one sees"""
    def __init__(s,path):
        s.g=g=G(path); s.V=[];s.J=[];s.W=[];s.part=[]
        for nd in g.N:
            if 'mesh' not in nd or 'skin' not in nd or nd['name'] in('weapon_mesh','shield_mesh','cape','weapon_left_mesh'): continue
            sk=g.j['skins'][nd['skin']]; names=[g.N[i]['name'] for i in sk['joints']]
            for p in g.j['meshes'][nd['mesh']]['primitives']:
                A=p['attributes']; v=g.acc(A['POSITION']); j=g.acc(A['JOINTS_0']).astype(int); w=g.acc(A['WEIGHTS_0']); w=w/w.sum(1,keepdims=True); d=[names[k] for k in j[np.arange(len(v)),w.argmax(1)]]; s.V.append(np.c_[v,np.ones(len(v))]); s.J.append(j); s.W.append(w); s.part+=d
        s.V=np.concatenate(s.V); s.J=np.concatenate(s.J); s.W=np.concatenate(s.W); s.part=np.array(s.part); s.sk=g.j['skins'][0]; s.ib=g.acc(s.sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); F=np.array([q.startswith(FING) for q in s.part]); s.part[F]=np.array(['hand'+('L' if 'L' in q else 'R') for q in s.part[F]]) if F.any() else s.part[F]; s.solid=np.isin(s.part,SK)
    def at(s,clip,t):
        s.g.pose(clip,t); M=np.array([s.g.mat(i) for i in s.sk['joints']])@s.ib; return np.einsum('vk,vkij,vj->vi',s.W,M[s.J],s.V)[:,:3]
if __name__=='__main__':
    m=Mesh(sys.argv[1]); c=sys.argv[2]; T=float(sys.argv[3]); print(sorted(set(m.part)-set(SK))[:40]); lowest={}
    for t in np.arange(0,T+.001,.05):
        v=m.at(c,float(t)); y=v[:,1]; r={q:y[m.part==q].min() for q in SK if (m.part==q).any()}; o=sorted(r.items(),key=lambda a:a[1])[:4]; print('%.2f'%t,' '.join('%s %.1f'%(a,b*100) for a,b in o),'| scabbard/skirt lowest %.1f cm'%(y[~m.solid].min()*100 if (~m.solid).any() else 0))
