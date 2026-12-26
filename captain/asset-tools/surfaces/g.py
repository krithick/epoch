import json,struct,numpy as np,io
CT={5126:'<f4',5123:'<u2',5121:'u1',5122:'<i2',5120:'i1',5125:'<u4'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,p):
        b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.b=b[28+n:]; s.N=s.j['nodes']; s.id={x.get('name'):i for i,x in enumerate(s.N)}; s.par={c:i for i,x in enumerate(s.N) for c in x.get('children',[])}
    def acc(s,i,raw=False):
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; t=np.dtype(CT[a['componentType']]); c=NC[a['type']]; st=v.get('byteStride') or c*t.itemsize; o=v.get('byteOffset',0)+a.get('byteOffset',0); r=np.ndarray((a['count'],c),t,s.b,o,(st,t.itemsize)).copy()
        if raw: return r
        r=r.astype(float); return np.maximum(r/np.iinfo(t).max,-1) if a.get('normalized') else r
    def loc(s,i):
        x=s.N[i]
        if 'matrix' in x: return np.array(x['matrix'],float).reshape(4,4).T
        q=np.array(x.get('rotation',[0,0,0,1]),float); a,b,c,d=q; R=np.array([[1-2*(b*b+c*c),2*(a*b-c*d),2*(a*c+b*d)],[2*(a*b+c*d),1-2*(a*a+c*c),2*(b*c-a*d)],[2*(a*c-b*d),2*(b*c+a*d),1-2*(a*a+b*b)]]); M=np.eye(4); M[:3,:3]=R*np.array(x.get('scale',[1,1,1]),float); M[:3,3]=x.get('translation',[0,0,0]); return M
    def world(s,i): return (s.world(s.par[i]) if i in s.par else np.eye(4))@s.loc(i)
    def mesh(s,name):
        i=s.id[name]; pr=s.j['meshes'][s.N[i]['mesh']]['primitives'][0]; o={k:s.acc(a) for k,a in pr['attributes'].items()}; o['F']=s.acc(pr['indices'],True).reshape(-1,3); o['mat']=pr.get('material')
        if 'skin' in s.N[i]:
            k=s.j['skins'][s.N[i]['skin']]; o['names']=[s.N[q]['name'] for q in k['joints']]; o['ibm']=s.acc(k['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); o['root']=k['joints'][0]
            M=np.stack([s.world(q)@b for q,b in zip(k['joints'],o['ibm'])]); J=o['JOINTS_0'].astype(int); W=o['WEIGHTS_0']; W=W/W.sum(1,keepdims=True); P=np.c_[o['POSITION'],np.ones(len(J))]; o['V']=np.einsum('vk,vkij,vj->vi',W,M[J],P)[:,:3]; o['bind']=np.stack([np.linalg.inv(b) for b in o['ibm']])
        return o
