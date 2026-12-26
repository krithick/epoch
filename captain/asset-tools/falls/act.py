from man import *
def qmul(a,b): w,x,y,z=a; W,X,Y,Z=b; return np.array([w*W-x*X-y*Y-z*Z,w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W])
def exp(r): r=np.asarray(r,float); a=np.linalg.norm(r); return np.r_[np.cos(a/2),(np.sin(a/2)/a if a>1e-9 else .5)*r]
def slerp(a,b,u):
    if a@b<0: b=-b
    c=min(1.,a@b); 
    if c>.9995: r=a+(b-a)*u; return r/np.linalg.norm(r)
    w=np.arccos(c); return (np.sin((1-u)*w)*a+np.sin(u*w)*b)/np.sin(w)
def log(q): q=q if q[0]>=0 else -q; s=np.linalg.norm(q[1:]); return q[1:]*(2*np.arctan2(s,q[0])/s if s>1e-9 else 2.)
S01=lambda x:(lambda x:x*x*(3-2*x))(np.clip(x,0,1))
BALL=['spine','spine2','chest','neck','head','shoulderL','upperL','handL','shoulderR','upperR','handR','thighL','footL','thighR','footR']; HINGE=['foreL','foreL_t','foreR','foreR_t','shinL','shinR']
KP=dict(spine=420,spine2=400,chest=380,neck=45,head=32,shoulder=150,upper=75,hand=6,thigh=480,foot=95,fore=48,fore_t=9,shin=330)
base=lambda n:n.replace('L_t','_t').replace('R_t','_t') if n.endswith('_t') else (n[:-1] if n[-1] in 'LR' else n)
# poses in words an animator uses, degrees. spine: forward, turn to his left, side lean to his right. arm: raise from hanging, forward, roll, elbow. leg: thigh forward, out, roll, knee
def pose(M,fwd=0,turn=0,side=0,head=(0,0,0),aL=None,aR=None,lL=None,lR=None,feet=None):
    T={}
    for n,w in(('spine',.9),('spine2',1.),('chest',1.1)): T[n]=exp(np.array([fwd*w,turn*w,side*w])*D2R/3)
    for n in('neck','head'): T[n]=exp(np.array(head)*D2R/2)
    for s,sg,a in(('L',1,aL),('R',-1,aR)):
        if a is not None: up,fo,roll,el=a; T['upper'+s]=qmul(exp(np.array([0,-sg*fo,sg*(up-90)])*D2R),exp(np.array([roll,0,0])*D2R)); T['fore'+s]=el*D2R; T['fore'+s+'_t']=0.; T['shoulder'+s]=exp([0,0,0]); T['hand'+s]=exp([0,0,0])
    for s,sg,a in(('L',1,lL),('R',-1,lR)):
        if a is not None: fl,out,roll,kn=a; T['thigh'+s]=qmul(exp(np.array([-fl,0,sg*out])*D2R),exp(np.array([0,sg*roll,0])*D2R)); T['shin'+s]=kn*D2R
        if feet is not None: T['foot'+s]=exp(np.array([feet,0,0])*D2R)
    return T
class Act:
    def __init__(s): s.M=Man(); m=s.M.m; s.bq=np.array([s.M.qa[n] for n in BALL]); s.bv=np.array([s.M.va[n] for n in BALL]); s.hq=np.array([s.M.qa[n] for n in HINGE]); s.hv=np.array([s.M.va[n] for n in HINGE]); s.ready={n:s.M.q0[a:a+4].copy() for n,a in zip(BALL,s.bq)}; s.ready.update({n:float(s.M.q0[a]) for n,a in zip(HINGE,s.hq)}); s.kb=np.array([KP[base(n)] for n in BALL],float); s.kh=np.array([KP[base(n)] for n in HINGE],float); s.head=['spine','spine2','chest','neck','head']; s.dof_all=[(M_,) for M_ in ()]
    def run(s,keys,tone,push,T=2.6,yaw=None,rec=120,start_vel=None):
        """keys: [(time, pose dict)], tone(t)->{group: strength}, push: list of (body, point offset, t0, length, impulse vector)"""
        M=s.M; m,d=M.m,M.d; mujoco.mj_resetData(m,d); d.qpos[:]=M.q0; mujoco.mj_forward(m,d); d.qpos[1]-=min(.0,0); out=[]; hits={}; n=int(T*1000); K=[(t,{**s.ready,**p}) for t,p in keys]; K=[(-1,s.ready)]+K
        # carry earlier targets forward
        cur=dict(s.ready); K2=[(-1.,dict(cur))]
        for t,p in keys: cur={**cur,**p}; K2.append((t,dict(cur)))
        grp=[ 'spine' if x in s.head[:3] else 'head' if x in s.head[3:] else 'arm'+x[-1] if x[:-1] in('shoulder','upper','hand') else 'leg'+x[-1] for x in BALL]; grh=[('arm' if x.startswith('fore') else 'leg')+('L' if 'L' in x else 'R') for x in HINGE]; tq=np.zeros(m.nv)
        for i in range(n):
            t=i/1000.
            if i%4==0:
                k=max(j for j in range(len(K2)) if K2[j][0]<=t); a=K2[k]; b=K2[min(k+1,len(K2)-1)]; u=S01((t-a[0])/max(b[0]-a[0],1e-6)) if b[0]>a[0] and a[0]>=0 else (S01(t/max(b[0],1e-6)) if a[0]<0 else 0.); g=tone(t); tq[:]=0
                for j,nm in enumerate(BALL):
                    q=d.qpos[s.bq[j]:s.bq[j]+4]; tg=slerp(a[1][nm],b[1][nm],u); e=log(qmul(q*np.array([1,-1,-1,-1]),tg)); e*=min(1,1.2/max(np.linalg.norm(e),1e-6)); kp=s.kb[j]*g[grp[j]]; w=d.qvel[s.bv[j]:s.bv[j]+3]; tq[s.bv[j]:s.bv[j]+3]=kp*e-2*.45*np.sqrt(max(kp,1e-6)*.35)*w
                    if nm[:-1] in('upper','thigh'):      # anatomical limits of shoulder and hip
                        ax=0 if nm[0]=='u' else 1; sg=1 if nm[-1]=='L' else -1; qq=q if q[0]>=0 else -q; tw=2*np.arctan2(qq[1+ax],qq[0]); tw=(tw+np.pi)%(2*np.pi)-np.pi; qt=exp(np.eye(3)[ax]*tw); sw=log(qmul(qq,qt*np.array([1,-1,-1,-1]))); lim=np.zeros(3)
                        def over(x,lo,hi): return (hi-x) if x>hi else (lo-x) if x<lo else 0.
                        if nm[0]=='t': f=np.array([over(sw[0],-125*D2R,22*D2R),0,over(sw[2]*sg,-24*D2R,52*D2R)*sg]); ft=over(tw*sg,-40*D2R,45*D2R)*sg; k_=700
                        else: f=np.array([0,over(sw[1]*sg,-130*D2R,38*D2R)*sg,over(sw[2]*sg,-98*D2R,75*D2R)*sg]); ft=over(tw,-125*D2R,45*D2R); k_=160
                        R=q2m(q); loc=R.T@(f*k_)+np.eye(3)[ax]*ft*k_*.5; tq[s.bv[j]:s.bv[j]+3]+=loc
                for j,nm in enumerate(HINGE): kp=s.kh[j]*g[grh[j]]; e=np.clip(a[1][nm]+(b[1][nm]-a[1][nm])*u-d.qpos[s.hq[j]],-1.2,1.2); tq[s.hv[j]]=kp*e-2*.45*np.sqrt(max(kp,1e-6)*.2)*d.qvel[s.hv[j]]
            d.qfrc_applied[:]=tq; d.xfrc_applied[:]=0
            for bn,off,t0,L,J in push:
                if t0<=t<t0+L: f=np.asarray(J)/L*np.pi/2*np.sin(np.pi*(t-t0)/L); b_=M.bid[bn]; r=d.xmat[b_].reshape(3,3)@np.asarray(off); d.xfrc_applied[b_,:3]+=f; d.xfrc_applied[b_,3:]+=np.cross(r+d.xpos[b_]-d.xipos[b_],f)
            if yaw: y=yaw(t); d.xfrc_applied[M.bid['chest'],4]+=y*.55; d.xfrc_applied[M.bid['hips'],4]+=y*.45
            mujoco.mj_step(m,d)
            if i%4==0:
                for c in d.contact[:d.ncon]:
                    if M.floor in(c.geom1,c.geom2): b_=M.bn[M.gb[c.geom2 if c.geom1==M.floor else c.geom1]]; hits.setdefault(b_,t)
            if i%int(1000/rec)==0: out.append((t,d.xpos[1:].copy(),d.xquat[1:].copy(),d.qvel.copy()))
            if not np.isfinite(d.qpos).all(): return None
        return dict(t=np.array([o[0] for o in out]),p=np.array([o[1] for o in out]),q=np.array([o[2] for o in out]),v=np.array([o[3] for o in out]),hits=hits,names=M.bn[1:])
