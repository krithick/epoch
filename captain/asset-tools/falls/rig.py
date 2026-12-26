from paths import *
import numpy as np
from props import G
PAR={'hips':None,'spine':'hips','spine2':'spine','chest':'spine2','neck':'chest','head':'neck'}
for s in 'LR': PAR.update({'shoulder'+s:'chest','upper'+s:'shoulder'+s,'fore'+s:'upper'+s,'hand'+s:'fore'+s,'thigh'+s:'hips','shin'+s:'thigh'+s,'foot'+s:'shin'+s,'toe'+s:'foot'+s})
PAR['scab']='hips'
CORE=['hips','scab','spine','spine2','chest','neck','head','shoulderL','upperL','foreL','handL','shoulderR','upperR','foreR','handR','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR']
def load(p=SRC):
    g=G(p); sk=g.j['skins'][0]; J=[g.N[i]['name'] for i in sk['joints']]; ib=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); g.bind={n:np.linalg.inv(ib[k]) for k,n in enumerate(J)}
    for m in g.bind.values(): m[:3,:3]/=np.linalg.norm(m[:3,:3],axis=0)
    return g
def m2q(R):      # -> w,x,y,z
    R=np.asarray(R); t=np.trace(R,axis1=-2,axis2=-1); q=np.empty(R.shape[:-2]+(4,)); f=R.reshape(-1,3,3); o=q.reshape(-1,4)
    for i,(m,tr) in enumerate(zip(f,np.atleast_1d(t).ravel())):
        if tr>0: s=np.sqrt(tr+1)*2; o[i]=[s/4,(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s]
        else:
            a=int(np.argmax(np.diag(m))); b,c=(a+1)%3,(a+2)%3; s=np.sqrt(max(1+m[a,a]-m[b,b]-m[c,c],1e-12))*2; v=np.zeros(4); v[0]=(m[c,b]-m[b,c])/s; v[1+a]=s/4; v[1+b]=(m[b,a]+m[a,b])/s; v[1+c]=(m[c,a]+m[a,c])/s; o[i]=v
    return q/np.linalg.norm(q,axis=-1,keepdims=True)
def q2m(q):
    w,x,y,z=np.moveaxis(np.asarray(q)/np.linalg.norm(q,axis=-1,keepdims=True),-1,0); m=np.empty(w.shape+(3,3)); m[...,0,0]=1-2*(y*y+z*z);m[...,0,1]=2*(x*y-z*w);m[...,0,2]=2*(x*z+y*w);m[...,1,0]=2*(x*y+z*w);m[...,1,1]=1-2*(x*x+z*z);m[...,1,2]=2*(y*z-x*w);m[...,2,0]=2*(x*z-y*w);m[...,2,1]=2*(y*z+x*w);m[...,2,2]=1-2*(x*x+y*y); return m
def rv(R): q=m2q(R); q=q*np.sign(q[...,:1]+1e-12); s=np.linalg.norm(q[...,1:],axis=-1,keepdims=True); return 2*np.arctan2(s,q[...,:1])*q[...,1:]/np.maximum(s,1e-9)
def turns(g):    # turn of every body part away from the T-pose, in world axes, and the joint turn seen from its parent
    D={n:(lambda M:M[:3,:3]/np.linalg.norm(M[:3,:3],axis=0))(g.mat(g.id[n]))@g.bind[n][:3,:3].T for n in CORE}; return D,{n:(D[PAR[n]].T@D[n] if PAR[n] else D[n]) for n in CORE}
