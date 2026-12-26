import json,struct,sys,numpy as np
# compare every prop (weapon, shield, bow, string, arrow, bolt ...) with the original files: same place relative to the hand that holds it?
D={5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}; W={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,p):
        b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.B=b[20+n+8:]; s.N=s.j['nodes']; s.par={c:i for i,x in enumerate(s.N) for c in x.get('children',[])}; s.id={x['name']:i for i,x in enumerate(s.N)}; s.anim={a['name']:a for a in s.j['animations']}; s.c={}
    def acc(s,i):
        if i in s.c: return s.c[i]
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; w=W[a['type']]; t=D[a['componentType']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0) or w*t().nbytes
        x=np.ndarray((a['count'],w),t,s.B,o,(st,t().nbytes)).astype(float)
        if a.get('normalized'): x=x/{np.int16:32767,np.uint16:65535,np.uint8:255}.get(t,1)
        s.c[i]=x; return x
    def pose(s,clip,t):
        L={}
        a=s.anim[clip]
        for ch in a['channels']:
            sm=a['samplers'][ch['sampler']]; T=s.acc(sm['input'])[:,0]; v=s.acc(sm['output']); i=int(np.clip(np.searchsorted(T,t,'right')-1,0,max(len(T)-2,0))); u=0 if len(T)<2 else float(np.clip((t-T[i])/((T[i+1]-T[i]) or 1),0,1)); x,y=v[i],v[min(i+1,len(T)-1)]
            if sm.get('interpolation')=='STEP': u=0 if t<T[min(i+1,len(T)-1)] else 1
            if ch['target']['path']=='rotation':
                if x@y<0: y=-y
                r=x+(y-x)*u; r/=np.linalg.norm(r)
            else: r=x+(y-x)*u
            L[(ch['target']['node'],ch['target']['path'])]=r
        s.L=L; s.M={}
    def mat(s,i):
        if i in s.M: return s.M[i]
        n=s.N[i]; t=s.L.get((i,'translation'),n.get('translation',[0,0,0])); q=s.L.get((i,'rotation'),n.get('rotation',[0,0,0,1])); k=s.L.get((i,'scale'),n.get('scale',[1,1,1])); x,y,z,w=q
        R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); m=np.eye(4); m[:3,:3]=R*np.array(k); m[:3,3]=t
        if i in s.par: m=s.mat(s.par[i])@m
        s.M[i]=m; return m
    def mesh_pts(s,i):
        o=[]
        def go(k,T):
            n=s.N[k]
            if 'mesh' in n and 'skin' not in n:
                for p in s.j['meshes'][n['mesh']]['primitives']:
                    x=s.acc(p['attributes']['POSITION']); lo,hi=x.min(0),x.max(0); o.append((T@np.c_[np.array([[a,b,c] for a in(lo[0],hi[0]) for b in(lo[1],hi[1]) for c in(lo[2],hi[2])]),np.ones(8)].T).T[:,:3])
        go(i,np.eye(4)); return np.concatenate(o) if o else np.array([[0,0,0],[0,.5,0]],float)
if __name__=='__main__':
    for n in sys.argv[1:]:
        A,B=G(f'site/original/{n}.glb'),G(f'out/glb/{n}.glb'); props=[k for k in('weapon','weapon_part','weapon_string_0','weapon_string_1','bolt','bow','string_0','string_1','arrow','shield','weapon_left') if k in A.id and k in B.id]; print('==',n,'props',props, 'in mine only:',[k for k in('bolt','arrow','string_0','weapon_string_0') if k in B.id and k not in A.id])
        for c in ('Draw_aim_and_loose','Three_arrows_quickly','Aim_high','Crossbow_shoot','Crossbow_load_it','Cut_from_above','Walk','Stand_ready'):
            if c not in A.anim or c not in B.anim: continue
            du=max(A.acc(s['input'])[-1,0] for s in A.anim[c]['samplers']); W0={}
            for t in np.linspace(0,du,25):
                A.pose(c,t); B.pose(c,t)
                for k in props:
                    ref='bow' if k.startswith('string') or k=='arrow' and 'bow' in A.id else 'weapon' if k!='weapon' and k!='shield' and k!='weapon_left' else None
                    if not ref or ref==k: continue
                    P=np.array([[0,0,0],[0,1,0]],float); 
                    def rel(X):
                        m=X.mat(X.id[k]); r=X.mat(X.id[ref]); R=r[:3,:3]/np.linalg.norm(r[:3,:3],axis=0); p=(m@np.c_[P,np.ones(2)].T).T[:,:3]; return (p-r[:3,3])@R, np.linalg.norm(m[:3,:3],axis=0).min()
                    (a,sa),(b,sb)=rel(A),rel(B)
                    if sa<.05 and sb<.05: continue
                    d=np.linalg.norm(a[:1]-b[:1],axis=1).max()*100; e=np.linalg.norm(a[1]-b[1])*100
                    if k not in W0 or d>W0[k][0]: W0[k]=(round(d,1),round(e,1),round(float(t),2),'hidden differs' if (sa<.05)!=(sb<.05) else '')
            print('  ',c.ljust(24),' | '.join(f'{k} start {v[0]} cm end {v[1]} cm at {v[2]} {v[3]}' for k,v in W0.items()))
