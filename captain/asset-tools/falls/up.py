"""getting up from the last pose of Down_back: over the left hand and the right foot, onto the left knee, and into the guard"""
from factory import *
import knock
NAME='up'; RISE=True; T=1.12; CHECK=False; REST=3.; TIMES=[.02,.12,.22,.32,.42,.52,.62,.74,.88,1.1]; VIEWS=(60,-60); DOWN=1.2; S0=None
def setup(A):
    """run Down_back once more and start from where he lies"""
    global S0
    A.R0=dict(A.ready); A.Q0=A.M.q0.copy(); knock.play(A,TAKES['Down_back']['values'],T=DOWN); q=A.M.d.qpos.copy(); A.M.q0=q
    A.ready={**{n:q[a:a+4].copy() for n,a in zip(BALL,A.bq)},**{n:float(q[a]) for n,a in zip(HINGE,A.hq)}}; S0=q[:3].copy(); A.look_at=9999; global MS; MS=np.array([A.M.m.body_mass[A.M.bid[n]] for n in A.M.bn[1:]])
SPEC=Spec(dict(t1=(.16,.26),t2=(.40,.54),t3=(.66,.86),y1=(.12,.26),y2=(.36,.56),y3=(.62,.80),z1=(-.05,.22),z2=(.08,.42),z3=(.24,.52),x1=(-.02,.16),x2=(-.05,.14),p1=(-60,-10),p2=(20,75),p3=(10,48),r1=(5,45),yw1=(0,50),yw2=(-30,30),f1=(35,75),f2=(20,58),f3=(2,46),aLu=(15,60),aLf=(-80,-20),aLe=(5,40),bLu=(10,50),bLf=(0,60),hR1=(80,115),kR1=(105,135),hR2=(80,118),kR2=(90,132),hL1=(40,90),kL1=(90,130),hL2=(-5,40),kL2=(85,120),hR3=(25,60),kR3=(35,75),hL3=(15,60),kL3=(35,85),w=(.7,1.5),hu=(0,46),z4=(.28,.50),x4=(-.12,.12)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); s=S0; h0=A.Q0[1]
    keys=[(.02,{}),(c['t1'],P(fwd=c['f1'],turn=10,head=(16,6,0),aL=(c['aLu'],c['aLf'],0,c['aLe']),aR=(40,60,0,50),lR=(c['hR1'],8,0,c['kR1']),lL=(c['hL1'],22,20,c['kL1']),feet=5)),
      (c['t2'],P(fwd=c['f2'],turn=0,head=(-c['hu'],0,0),aL=(c['bLu'],c['bLf'],0,14),aR=(30,50,0,70),lR=(c['hR2'],6,0,c['kR2']),lL=(c['hL2'],6,0,c['kL2']),feet=8)),
      (c['t3'],P(fwd=c['f3'],turn=0,head=(-c['hu'],0,0),aL=(34,50,0,80),aR=(34,40,0,80),lR=(c['hR3'],5,0,c['kR3']),lL=(c['hL3'],6,0,c['kL3']),feet=6)),(1.02,A.R0)]
    tone=lambda t:dict(spine=1.,head=.9,armL=.9,armR=.8,legL=1.,legR=1.)
    r0=A.Q0; q0=M.q0[3:7]; O=lambda p,y,r:upright(p,y,r)
    K=[(.0,q0),(c['t1'],O(c['p1'],-24+c['yw1'],c['r1'])),(c['t2'],O(c['p2'],-24+c['yw2'],c['r1']*.25)),(c['t3'],O(c['p3'],-24+c['yw2']*.3,0)),(1.0,A.Q0[3:7])]
    X=[(.0,s),(c['t1'],(s[0]+c['x1'],c['y1'],s[2]+c['z1'])),(c['t2'],(s[0]+c['x2'],c['y2'],s[2]+c['z2'])),(c['t3'],(s[0]+c['x4']*.6,c['y3'],s[2]+c['z3'])),(1.0,(s[0]+c['x4'],h0,s[2]+c['z4']))]
    # through the points without stopping at each of them
    tx=np.array([k[0] for k in X]); px=np.array([np.asarray(k[1],float) for k in X]); mm=np.zeros_like(px); mm[1:-1]=[(px[i+1]-px[i-1])/(tx[i+1]-tx[i-1]) for i in range(1,len(tx)-1)]
    def hermite(t):
        if t>=tx[-1]: return px[-1]
        i=int(np.searchsorted(tx,t,'right'))-1; h=tx[i+1]-tx[i]; u=(t-tx[i])/h; return (2*u**3-3*u*u+1)*px[i]+(u**3-2*u*u+u)*h*mm[i]+(-2*u**3+3*u*u)*px[i+1]+(u**3-u*u)*h*mm[i+1]
    def guide(t):
        i=min(int(np.searchsorted(tx,t,'right'))-1,len(K)-2); u=np.clip((t-K[i][0])/(K[i+1][0]-K[i][0]),0,1); a,b=K[i][1],K[i+1][1]; e=slerp(a,b,.5*float(u)+.5*float(S01(u))); w=c['w']*float(S01(t/.10)); return w*1.3,hermite(t),e,w*2.6
    o=A.run(keys,tone,[],T=T,rec=rec,guide=guide); return o
def land(v):
    t=v.t; X=v.X; y=lambda k:X(k)[:,1]; w=lambda a,b:(t>=a)&(t<=b); H=X('hips'); vm=float(np.abs(v.o['v'][:,6:]).max()); hv=np.gradient(H,t[1]-t[0],axis=0); acc=float(np.linalg.norm(np.gradient(hv,t[1]-t[0],axis=0),axis=1)[3:-3].max())
    lh=float(y('handL')[w(.12,.42)].min()); lhi=float(np.median(y('handL')[w(.18,.38)])); knee=float(y('shinL')[w(.36,.62)].min()); rf=X('footR')[w(.32,.98)]; slipR=float(np.linalg.norm(rf[:,[0,2]].max(0)-rf[:,[0,2]].min(0))); lf=X('footL')[w(.90,1.12)]; slipL=float(np.linalg.norm(lf[:,[0,2]].max(0)-lf[:,[0,2]].min(0)))
    mono=float(np.maximum(0,-np.diff(H[w(.12,1.1),1])).sum()); head=float(np.maximum(0,-np.diff(y('head')[w(.05,1.1)])).sum()); low=float(min(y('footL').min(),y('footR').min()))
    com=np.einsum('tbk,b->tk',v.p,MS)/MS.sum(); ft=lambda k:X(k)*.45+X('toe'+k[-1])*.55; R,L=ft('footR'),ft('footL'); bal=lambda a,b,far:float(np.maximum(0,np.minimum(np.linalg.norm((com-R)[w(a,b)][:,[0,2]],axis=1),np.linalg.norm((com-(R+L)/2)[w(a,b)][:,[0,2]],axis=1))-far).mean()); off=bal(.54,.68,.24)+1.6*bal(.68,1.12,.13); C=v.M('chest'); lean=float(C[w(.52,.78)][:,2,1].mean()); seat=float(H[w(.16,.36),1].max()); face=float(v.M('head')[w(.60,.95)][:,1,2].min())
    s=4.-3.*max(0,-.42-face)/.2-5*off/.05-2.5*max(0,.38-lean)/.2-1.5*max(0,seat-.24)/.06-1.2*max(0,vm-13)/4-1.5*max(0,lhi-.13)/.08-2*max(0,knee-.11)/.06-1.6*max(0,slipR-.07)/.06-1.0*max(0,slipL-.05)/.05-3*mono/.05-1.5*head/.08-.8*max(0,acc-22)/10-3*max(0,.075-low)/.03
    return float(s),dict(vm=round(vm),lh=round(lhi,2),knee=round(knee,2),slipR=round(slipR,2),slipL=round(slipL,2),mono=round(mono,3),head=round(head,3),acc=round(acc),low=round(low,3),off=round(off,3),lean=round(lean,2),seat=round(seat,2),face=round(face,2))
def rest(v):
    H=v.X('hips'); d=H[-1]-H[0]; go=float(np.hypot(d[0],max(0,abs(d[2]-.38)-.08))); hy=float(H[-1,1]); up=float(v.M('chest')[-1][1,1]); hd=float(v.X('head')[-1,1]); fl=float(v.X('footL')[-1,1]); fr=float(v.X('footR')[-1,1]); sp=float(np.linalg.norm((v.X('footL')-v.X('footR'))[-1])); s=3-3*max(0,.79-hy)/.05-2*max(0,go-.12)/.1-2*max(0,.93-up)/.05-2*max(0,max(fl,fr)-.13)/.04-1.5*abs(sp-SP)/.15
    return float(s),dict(go=round(go,2),d=np.round(d,2).tolist(),hy=round(hy,2),up=round(up,2),hd=round(hd,2),feet=(round(fl,2),round(fr,2)),sp=round(sp,2))
SP=.46
