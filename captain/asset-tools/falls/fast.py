# the same physical man, with all muscles worked out at once instead of one by one
from act import *
def qm(a,b): w,x,y,z=a.T; W,X,Y,Z=b.T; return np.stack([w*W-x*X-y*Y-z*Z,w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W],1)
CJ=np.array([1,-1,-1,-1.])
def vlog(q): q=np.where(q[:,:1]<0,-q,q); s=np.sqrt((q[:,1:]**2).sum(1)); return q[:,1:]*(np.where(s>1e-9,2*np.arctan2(s,q[:,0])/np.maximum(s,1e-12),2.))[:,None]
def vslerp(a,b,u): c=(a*b).sum(1); b=np.where(c[:,None]<0,-b,b); c=np.clip(abs(c),0,1); w=np.arccos(c); s=np.sin(w); m=s>1e-3; k0=np.where(m,np.sin((1-u)*w)/np.where(m,s,1),1-u); k1=np.where(m,np.sin(u*w)/np.where(m,s,1),u); r=a*k0[:,None]+b*k1[:,None]; return r/np.sqrt((r**2).sum(1,keepdims=True))
class Fast(Act):
    def __init__(s,dt=.002):
        super().__init__(); s.look_at=195; s.backbone=[BALL.index(n) for n in('spine','spine2','chest')]; s.M.m.opt.timestep=dt; s.dt=dt; g=lambda x:0 if x in('spine','spine2','chest') else 1 if x in('neck','head') else (2 if x[-1]=='L' else 3) if x[:-1] in('shoulder','upper','hand') else (4 if x[-1]=='L' else 5); s.gb=np.array([g(n) for n in BALL]); s.gh=np.array([(2 if 'L' in n else 3) if n.startswith('fore') else (4 if n[-1]=='L' else 5) for n in HINGE]); s.iq=(s.bq[:,None]+np.arange(4)); s.iv=(s.bv[:,None]+np.arange(3)); s.lim=[(j,0 if n[0]=='u' else 1,1 if n[-1]=='L' else -1,n[0]) for j,n in enumerate(BALL) if n[:-1] in('upper','thigh')]
    def run(s,keys,tone,push,T=2.6,yaw=None,rec=120,pull=None,check=None,guide=None):
        M=s.M; m,d=M.m,M.d; mujoco.mj_resetData(m,d); d.qpos[:]=M.q0; mujoco.mj_forward(m,d); cur=dict(s.ready); KT=[0.]; KB=[np.array([cur[n] for n in BALL])]; KH=[np.array([cur[n] for n in HINGE])]
        for t,p in keys: cur={**cur,**p}; KT.append(t); KB.append(np.array([cur[n] for n in BALL])); KH.append(np.array([cur[n] for n in HINGE]))
        KT=np.array(KT); out=[]; hits={}; n4=int(round(.004/s.dt)); N=int(round(T/.004)); every=int(round(1/rec/.004)) or 1; tq=np.zeros(m.nv); G=['spine','head','armL','armR','legL','legR']; fl=M.floor; gb=M.gb
        for i in range(N):
            t=i*.004; k=min(int(np.searchsorted(KT,t,'right'))-1,len(KT)-1)
            if k+1<len(KT): u=float(S01((t-KT[k])/max(KT[k+1]-KT[k],1e-6))); tb=vslerp(KB[k],KB[k+1],u); th=KH[k]+(KH[k+1]-KH[k])*u
            else: tb,th=KB[k],KH[k]
            g=tone(t); g=np.array([g[x] for x in G]); q=d.qpos[s.iq]; w=d.qvel[s.iv]; e=vlog(qm(q*CJ,tb)); a=np.sqrt((e**2).sum(1)); e*=np.minimum(1,1.2/np.maximum(a,1e-6))[:,None]; kp=s.kb*g[s.gb]; tq[:]=0; f=kp[:,None]*e-(.9*np.sqrt(np.maximum(kp,1e-6)*.35))[:,None]*w; kh=s.kh*g[s.gh]; tq[s.hv]=kh*np.clip(th-d.qpos[s.hq],-1.2,1.2)-.9*np.sqrt(np.maximum(kh,1e-6)*.2)*d.qvel[s.hv]
            for j,ax,sg,ty in s.lim:
                qq=q[j] if q[j,0]>=0 else -q[j]; tw=2*np.arctan2(qq[1+ax],qq[0]); tw=(tw+np.pi)%(2*np.pi)-np.pi; qt=np.zeros(4); qt[0]=np.cos(tw/2); qt[1+ax]=np.sin(tw/2); sw=log(qmul(qq,qt*CJ)); ov=lambda x,lo,hi:(hi-x) if x>hi else (lo-x) if x<lo else 0.
                if ty=='t': F=np.array([ov(sw[0],-2.18,.38),0,ov(sw[2]*sg,-.42,.91)*sg]); ft=ov(tw*sg,-.70,.79)*sg; k_=700
                else: F=np.array([0,ov(sw[1]*sg,-2.27,.66)*sg,ov(sw[2]*sg,-1.71,1.31)*sg]); ft=ov(tw,-2.18,.79); k_=160
                if F.any(): f[j]+=q2m(q[j]).T@(F*k_)
                f[j,ax]+=ft*k_*.5
            for j in s.backbone:      # a back bends forward far, sideways a little, backwards hardly at all
                r=vlog(q[j:j+1])[0]
                if r[0]<-.14: f[j,0]+=900*(-.14-r[0])-14*min(w[j,0],0)
                if abs(r[2])>.27: f[j,2]-=700*(abs(r[2])-.27)*np.sign(r[2])
            tq[s.iv.ravel()]=f.ravel(); d.qfrc_applied[:]=tq; d.xfrc_applied[:]=0
            for bn,off,t0,L,J in push:
                if t0<=t<t0+L: F=np.asarray(J)/L*np.pi/2*np.sin(np.pi*(t-t0+.002)/L); b=M.bid[bn]; r=d.xmat[b].reshape(3,3)@np.asarray(off); d.xfrc_applied[b,:3]+=F; d.xfrc_applied[b,3:]+=np.cross(r+d.xpos[b]-d.xipos[b],F)
            if yaw: y=yaw(t); d.xfrc_applied[M.bid['chest'],4]+=y*.55; d.xfrc_applied[M.bid['hips'],4]+=y*.45
            if guide:      # the animator's hand on the hips: a soft pull towards a path and an upright, never stronger than given
                gd_=guide(t)
                if gd_:
                    w_,pt,qt,wr=gd_; b=M.bid['hips']; Rb=d.xmat[b].reshape(3,3)
                    if w_>0: d.xfrc_applied[b,:3]+=np.clip(w_*(3200*(np.asarray(pt)-d.xpos[b])-330*d.qvel[:3]),-900*w_,900*w_)
                    if wr>0: e_=log(qmul(np.asarray(qt),d.xquat[b]*CJ)); d.xfrc_applied[b,3:]+=np.clip(wr*(420*e_-42*(Rb@d.qvel[3:6])),-260*wr,260*wr)
            if pull:       # a hand that wants to be somewhere on the body
                for hb,ho,tb_,to,kf in pull:
                    K=kf(t)
                    if K>0: b=M.bid[hb]; c=M.bid[tb_]; a1=d.xpos[b]+d.xmat[b].reshape(3,3)@np.asarray(ho); a2=d.xpos[c]+d.xmat[c].reshape(3,3)@np.asarray(to); F=np.clip((a2-a1)*K,-90,90)-(d.cvel[b,3:]-d.cvel[c,3:])*np.sqrt(K)*1.2; d.xfrc_applied[b,:3]+=F; d.xfrc_applied[b,3:]+=np.cross(a1-d.xipos[b],F); d.xfrc_applied[c,:3]-=F; d.xfrc_applied[c,3:]-=np.cross(a2-d.xipos[c],F)
            if i%every==0: out.append((t,d.xpos[1:].copy(),d.xquat[1:].copy(),d.qvel.copy()))
            mujoco.mj_step(m,d,nstep=n4)
            if d.ncon and t<2.6:
                ge=d.contact.geom; mk=(ge==fl)
                if mk.any():
                    for b in set(gb[ge[:,::-1][mk]].tolist()): hits.setdefault(M.bn[b],t+.004)
            if not np.isfinite(d.qpos[0]): return None
            if check and i==s.look_at and not check(s._pack(out,hits)): break
        else: out.append((N*.004,d.xpos[1:].copy(),d.xquat[1:].copy(),d.qvel.copy())); r=s._pack(out,hits); r['full']=True; return r
        return s._pack(out,hits)
    def _pack(s,out,hits):
        M=s.M; return dict(t=np.array([o[0] for o in out]),p=np.array([o[1] for o in out]),q=np.array([o[2] for o in out]),v=np.array([o[3] for o in out]),hits=hits,names=M.bn[1:])
