import pickle; from export import *
from man import Man
def finish(o,name,T,hold=.45,A=None,smooth=1,group='Being hit',extra=None):
    """physical take -> finished clip: starts exactly on Stand_ready, travels on the root, ends without any movement"""
    t,L,P=local(A,o,T=T); n=len(t)
    def sm(q):
        q=q.copy()
        for _ in range(smooth): r=q.copy(); r[1:-1]=.25*q[:-2]+.5*q[1:-1]+.25*q[2:]; q=r
        return q
    for k in L: q=sm(L[k]); L[k]=q/np.linalg.norm(q,axis=1,keepdims=True)
    P=sm(P); e=S01((t-(T-hold))/(hold-.08))       # fade into the last pose, the last frames are identical
    for k in L: end=L[k][-1].copy(); L[k]=np.array([slerp(L[k][i],end,float(e[i])) if e[i]>0 else L[k][i] for i in range(n)])
    P=P+(P[-1]-P)*e[:,None]; H=P.copy(); g=np.exp(-.5*(np.arange(-6,7)/2.5)**2); g/=g.sum(); X=np.stack([np.convolve(np.pad(P[:,k]-P[0,k],6,mode='edge'),g,'valid') for k in(0,2)],1); w=S01(t/.12)[:,None]; X=X*w; X+=(P[-1,[0,2]]-P[0,[0,2]]-X)*e[:,None]; root=np.zeros_like(P); root[:,0]=X[:,0]; root[:,2]=X[:,1]; H-=root; H[0]=P[0]
    # the thud: when the ground takes most of his fall
    M=A.M; m=M.m; mass=np.array([m.body_mass[M.bid[k]] for k in o['names']]); com=np.einsum('tb,b->t',np.array(o['p'])[:,:,1],mass)/mass.sum(); dt=o['t'][1]-o['t'][0]; v=np.gradient(com,dt); a=np.convolve(np.gradient(v,dt),np.ones(5)/5,'same'); k=int(np.argmax(np.where((o['t']>.35)&(o['t']<1.6),a,-9))); land=round(float(o['t'][k]),2); mv=root[-1]; ex=dict(group=group,loop=False,landsAt=land,moves=round(float(np.hypot(mv[0],mv[2])),2)); ex.update(extra or {}); print(name,'length %.2f s, %d frames'%(t[-1],n),ex,'fall speed at impact %.1f m/s'%(-v.min()),'travel left %.2f back %.2f'%(mv[0],-mv[2])); return dict(t=t,rot=L,hips=H,root=root,extras=ex)
