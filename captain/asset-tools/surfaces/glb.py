"""Small, dependency-light GLB reader/writer + forward kinematics (numpy only)."""
import json, struct, numpy as np
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,path):
        b=open(path,'rb').read(); assert b[:4]==b'glTF'
        n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.bin=b[28+n:]; s.path=path
        s.N=s.j['nodes']; s.par=[-1]*len(s.N)
        for i,x in enumerate(s.N):
            for c in x.get('children',[]): s.par[c]=i
        s.name={x.get('name'):i for i,x in enumerate(s.N)}
        s.order=[]; st=[i for i,p in enumerate(s.par) if p<0]
        while st:
            i=st.pop(); s.order.append(i); st+=s.N[i].get('children',[])
        s._c={}
    def acc(s,i):
        if i in s._c: return s._c[i]
        a=s.j['accessors'][i]; d=np.dtype(CT[a['componentType']]); c=NC[a['type']]
        if 'bufferView' not in a: r=np.zeros((a['count'],c))
        else:
            v=s.j['bufferViews'][a['bufferView']]; st=v.get('byteStride',d.itemsize*c)
            r=np.ndarray((a['count'],c),d,s.bin,v.get('byteOffset',0)+a.get('byteOffset',0),(st,d.itemsize))
            r=r.astype(np.float64) if d.kind=='f' or a.get('normalized') else r.copy()
            if a.get('normalized'): r=np.maximum(r/np.iinfo(d).max,-1)
        s._c[i]=r; return r
    def image(s,i):
        v=s.j['bufferViews'][s.j['images'][i]['bufferView']]; o=v.get('byteOffset',0); return s.bin[o:o+v['byteLength']]
    def rest(s,i):
        x=s.N[i]
        if 'matrix' in x: raise ValueError('matrix node '+str(x.get('name')))
        return (np.array(x.get('translation',[0,0,0]),float),np.array(x.get('rotation',[0,0,0,1]),float),np.array(x.get('scale',[1,1,1]),float))
    def clips(s): return [a['name'] for a in s.j.get('animations',[])]
    def anim(s,name): return next(a for a in s.j['animations'] if a['name']==name)
    def sample(s,name,fps=60,times=None):
        """-> times, T[n,F,3], R[n,F,4], S[n,F,3], W{node:[F,k]}"""
        a=s.anim(name); dur=max(s.j['accessors'][x['input']]['max'][0] for x in a['samplers'])
        if times is None: F=int(round(dur*fps))+1; times=np.arange(F)/fps
        F=len(times); n=len(s.N); T=np.zeros((n,F,3)); R=np.zeros((n,F,4)); S=np.ones((n,F,3)); W={}
        for i in range(n):
            t,r,c=s.rest(i); T[i]=t; R[i]=r; S[i]=c
        for c in a['channels']:
            sm=a['samplers'][c['sampler']]; k=s.acc(sm['input'])[:,0]; v=s.acc(sm['output']); i=c['target']['node']; p=c['target']['path']; ip=sm.get('interpolation','LINEAR')
            if p=='weights': v=v.reshape(len(k),-1)
            idx=np.clip(np.searchsorted(k,times,side='right')-1,0,len(k)-1); nx=np.minimum(idx+1,len(k)-1); d=k[nx]-k[idx]
            u=np.where(d>0,(np.clip(times,k[0],k[-1])-k[idx])/np.where(d>0,d,1),0)[:,None]
            if ip=='STEP': o=v[idx]
            elif p=='rotation':
                q0,q1=v[idx],v[nx].copy(); dt=(q0*q1).sum(1,keepdims=True); q1=np.where(dt<0,-q1,q1); dt=np.abs(dt)
                th=np.arccos(np.clip(dt,-1,1)); sn=np.sin(th); w0=np.where(sn>1e-6,np.sin((1-u)*th)/np.where(sn>1e-6,sn,1),1-u); w1=np.where(sn>1e-6,np.sin(u*th)/np.where(sn>1e-6,sn,1),u)
                o=w0*q0+w1*q1; o/=np.linalg.norm(o,axis=1,keepdims=True)
            else: o=v[idx]*(1-u)+v[nx]*u
            if p=='translation': T[i]=o
            elif p=='rotation': R[i]=o
            elif p=='scale': S[i]=o
            else: W[i]=o
        return times,T,R,S,W
    def world(s,T,R,S):
        n,F=T.shape[:2]; M=np.zeros((n,F,4,4)); L=trs(T,R,S)
        for i in s.order: M[i]=L[i] if s.par[i]<0 else M[s.par[i]]@L[i]
        return M
def q2m(q):
    x,y,z,w=np.moveaxis(q/np.linalg.norm(q,axis=-1,keepdims=True),-1,0); m=np.empty(q.shape[:-1]+(3,3))
    m[...,0,0]=1-2*(y*y+z*z); m[...,0,1]=2*(x*y-z*w); m[...,0,2]=2*(x*z+y*w)
    m[...,1,0]=2*(x*y+z*w); m[...,1,1]=1-2*(x*x+z*z); m[...,1,2]=2*(y*z-x*w)
    m[...,2,0]=2*(x*z-y*w); m[...,2,1]=2*(y*z+x*w); m[...,2,2]=1-2*(x*x+y*y); return m
def m2q(m):
    m=np.asarray(m); sh=m.shape[:-2]; m=m.reshape(-1,3,3); q=np.empty((len(m),4))
    K=np.empty((len(m),4)); t=m[:,0,0]+m[:,1,1]+m[:,2,2]
    K[:,0]=1+2*m[:,0,0]-t; K[:,1]=1+2*m[:,1,1]-t; K[:,2]=1+2*m[:,2,2]-t; K[:,3]=1+t; k=K.argmax(1)
    for c in range(4):
        i=np.where(k==c)[0]; a=m[i]; r=np.sqrt(np.maximum(K[i,c],1e-12)); s=.5/r
        if c==3: q[i]=np.stack([(a[:,2,1]-a[:,1,2])*s,(a[:,0,2]-a[:,2,0])*s,(a[:,1,0]-a[:,0,1])*s,r/2],1)
        else:
            j,l=(c+1)%3,(c+2)%3; o=np.empty((len(i),4)); o[:,c]=r/2; o[:,j]=(a[:,j,c]+a[:,c,j])*s; o[:,l]=(a[:,l,c]+a[:,c,l])*s; o[:,3]=(a[:,l,j]-a[:,j,l])*s; q[i]=o
    return (q/np.linalg.norm(q,axis=1,keepdims=True)).reshape(sh+(4,))
def trs(T,R,S):
    M=np.zeros(T.shape[:-1]+(4,4)); M[...,:3,:3]=q2m(R)*S[...,None,:]; M[...,:3,3]=T; M[...,3,3]=1; return M
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(a,-1,0); bx,by,bz,bw=np.moveaxis(b,-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(a): return a*np.array([-1,-1,-1,1.])
def qang(a,b): return 2*np.degrees(np.arccos(np.clip(np.abs((a*b).sum(-1)),0,1)))
