from factory import *
NAME='beheaded'; T=2.45; CHECK=False; REST=3.; TIMES=[.1,.3,.5,.65,.8,.95,1.1,1.3,1.55,2.35]; VIEWS=(35,-90)
def setup(A): light(A,neck=.6,head=1.2)      # the game takes off the head or only half the skull
SPEC=Spec(dict(imp=(4,26),dirx=(-1,1),sway=(-7,9),swayside=(-7,7),y0=(.80,.86),tk=(.92,1.06),t0=(.44,.56),y2=(.42,.52),z2=(.02,.34),p1=(-4,10),p2=(0,24),slump=(16,48),leg=(.1,.5),hip2=(0,26),knee2=(88,128),out=(0,18),stand=(1.02,1.24),nudge=(4,38),trunk=(.18,.6),hipT=(.12,.7),turnout=(-26,26),lie=(.03,.07),armT=(.03,.14),w=(.45,1.),rollout=(-22,22)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); st=c['stand']; t0=c['t0']; tk=c['tk']; hang=dict(aL=(9,4,-6,16),aR=(9,2,-6,18)); r0=M.q0[:3]; yaw0=-24.
    keys=[(.05,{}),
      (.40,P(fwd=c['sway'],side=c['swayside'],lL=(20,4,6,30),lR=(4,4,0,34),**hang)),
      (t0,P(fwd=c['sway']+4,side=c['swayside'],lL=(20,4,6,32),lR=(4,4,0,36),**hang)),
      (tk,P(fwd=c['slump'],side=c['swayside'],lL=(c['hip2'],c['out'],4,c['knee2']),lR=(c['hip2'],c['out'],0,c['knee2']),feet=20,**hang)),
      (st,P(fwd=c['slump']*.9,side=c['swayside'],lL=(c['hip2'],c['out'],4,c['knee2']),lR=(c['hip2'],c['out'],0,c['knee2']),feet=30,**hang)),
      (st+.45,P(fwd=6,turn=2,aL=(34,20,-10,40),aR=(30,26,-10,46),lL=(10,10,10,30),lR=(6,9,8,22),feet=32)),
      (st+.85,P(fwd=1,aL=(36,14,-10,34),aR=(32,18,-10,40),lL=(5,10,16,16),lR=(3,9,14,10),feet=36))]
    lie=c['lie']; f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x))
    def tone(t):
        g=1. if t<t0 else f(t,1.,c['leg'],t0,t0+.22) if t<tk else f(t,c['leg'],c['hipT'],tk,tk+.08) if t<st else f(t,c['hipT'],lie,st,st+.2); tr=f(t,1.,c['trunk'],t0-.1,tk) if t<st else f(t,c['trunk'],lie*1.5,st,st+.22); ar=f(t,.8,c['armT'],.06,.34)
        return dict(spine=tr,head=.02,armL=ar,armR=ar,legL=g,legR=g)
    def guide(t):
        if t<.06 or t>st+.05: return None
        p=path(t,[(.06,r0),(.30,(r0[0]+.01,c['y0'],r0[2]-.02)),(t0,(r0[0],c['y0']-.02,r0[2]+.02)),(t0+(tk-t0)*.55,(r0[0]*.6,(c['y0']+c['y2'])/2+.02,c['z2']*.45-.02)),(tk,(r0[0]*.5,c['y2'],c['z2'])),(st,(r0[0]*.5,c['y2']-.01,c['z2']+.03))]); a=path(t,[(.06,[0.,yaw0,0]),(.35,[c['p1'],yaw0*.9,0]),(tk,[c['p2'],yaw0*.6+c['turnout']*.4,c['rollout']*.3]),(st,[c['p2']+8,yaw0*.5+c['turnout'],c['rollout']*.6])]); w=c['w']*float(S01((t-.06)/.12)*(1-S01((t-st+.08)/.12))); return w,p,upright(a[0],a[1],a[2]),w
    J=c['imp']*np.array([c['dirx'],0,-.5])
    return A.run(keys,tone,[('chest',(0,.12,0),.0,.06,J),('chest',(0,.05,0),st,.14,np.array([c['rollout']*.5,0,c['nudge']]))],T=T,rec=rec,check=check,guide=guide)
def land(v):
    kL,kR=v.h('shinL','thighL'),v.h('shinR','thighR'); k1,k2=min(kL,kR),max(kL,kR); body=v.h('chest','spine2','spine','upperL','upperR'); arms=v.h('foreL','foreR','handL','handR'); X=v.X('hips'); hy=X[:,1]; stood=float(hy[v.at(.45)]); C=v.M('chest'); up=float(C[v.at(.45),1,1]); side=float(np.abs(X[:,0]-X[0,0]).max()); hang=float(max(v.X('handL')[v.at(.5),1],v.X('handR')[v.at(.5),1])); vm=v.speed(.1,k1); lat=float(np.abs(v.bend()[:,2]).max()); J=v.bend(); fwd=float(J[(v.t>.5)&(v.t<body),0].max())
    s=2.-5*hump(k1,.88,1.06,.1)-4*hump(k2-k1,0,.10,.1)-5*hump(body,1.28,1.62,.1)-3*max(0,.76-stood)/.1-3*max(0,.93-up)/.1-2*max(0,hang-.72)/.1-1.5*max(0,side-.30)/.1-.08*max(0,vm-18)-1.0*max(0,lat-24)/10-1.0*max(0,fwd-52)/10-1.5*hump(float(X[v.at(k1 if k1<2 else 1.),2]-X[0,2]),-.05,.45,.1)
    return float(s),dict(knees=(round(k1,2),round(k2,2)),body=round(body,2),arms=round(arms,2),stood=round(stood,2),up=round(up,2),hang=round(hang,2),side=round(side,2),lat=round(lat),fwd=round(fwd),vmax=round(vm))
def rest(v):
    i=v.lying(2.1); s=-1.2*hump(i['move'][2],.05,.85,.1)+3*min(-i['face'],.9)/.9; i2=dict(i,high=min(i['high'],9)); s+=flat({**i2,'high':float(max(v.X(k)[-1,1] for k in('chest','hips','foreL','foreR','handL','handR')))},.27)-1.0*max(0,i['foot']-.35)/.1; return float(s),i
