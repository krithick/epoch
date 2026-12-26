from factory import *
NAME='belly'; T=2.15; CHECK=False; REST=3.; TIMES=[.1,.2,.32,.45,.58,.72,.9,1.08,1.3,2.1]; VIEWS=(35,-90)
SPEC=Spec(dict(imp=(20,70),low=(-.08,.10),share=(.2,.7),fold=(44,74),fold2=(40,72),kneelFwd=(18,52),head=(14,45),tL=(.05,.20),tR=(.05,.20),sink=(.10,.28),leg=(.15,.6),hip2=(0,24),knee2=(85,130),out=(0,20),stand=(.72,1.0),nudge=(0,30),trunk=(.45,1.),hipT=(.2,.9),side=(-10,10),turn=(-14,14),lie=(.03,.08),hold=(150,420),armOut=(8,45),y1=(.68,.76),z1=(-.20,-.08),y2=(.42,.53),z2=(.12,.44),tk=(.46,.56),p1=(10,38),p2=(0,28),w=(.5,1.)))
BELLY=(.0,-.07,.20)
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); st=c['stand']; hands=dict(aL=(c['armOut'],30,30,100),aR=(c['armOut'],30,30,104))
    keys=[(.03,{}),
      (.14,P(fwd=c['fold'],turn=c['turn'],side=c['side'],head=(c['head'],0,0),lL=(46,c['out'],4,62),lR=(30,c['out'],0,66),**hands)),
      (.34,P(fwd=c['fold2'],turn=c['turn'],side=c['side'],head=(c['head'],0,0),lL=(18,c['out'],4,96),lR=(10,c['out'],0,96),**hands)),
      (.60,P(fwd=c['kneelFwd'],turn=c['turn']*.7,side=c['side']*.6,head=(c['head'],0,0),lL=(c['hip2'],c['out'],4,c['knee2']),lR=(c['hip2'],c['out'],0,c['knee2']),feet=20,**hands)),
      (st,P(fwd=c['kneelFwd']*.9,turn=c['turn']*.6,side=c['side']*.6,head=(c['head'],0,0),lL=(c['hip2'],c['out'],4,c['knee2']),lR=(c['hip2'],c['out'],0,c['knee2']),feet=30,**hands)),
      (st+.42,P(fwd=10,turn=2,side=2,head=(-4,24,4),lL=(12,8,8,34),lR=(6,8,6,24),feet=30)),
      (st+.8,P(fwd=2,turn=0,side=0,head=(-4,30,3),lL=(6,9,14,18),lR=(4,8,12,12),feet=35))]
    lie=c['lie']; f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x))
    def tone(t):
        g=lambda s:f(t,1.,c['leg'],s,s+c['sink']) if t<.56 else f(t,c['leg'],c['hipT'],.56,.66) if t<st else f(t,c['hipT'],lie,st,st+.22); tr=f(t,1.,c['trunk'],.2,.5) if t<st else f(t,c['trunk'],lie*1.6,st,st+.25); ar=.75 if t<st else f(t,.75,lie,st,st+.3)
        return dict(spine=tr,head=max(tr*.55,lie),armL=ar,armR=ar,legL=g(c['tL']),legR=g(c['tR']))
    r0=M.q0[:3]; yaw0=-24.
    def guide(t):
        if t<.05 or t>st+.05: return None
        p=path(t,[(.05,r0),(.17,(r0[0],c['y1'],c['z1'])),(c['tk']*.62,(r0[0],c['y2']+.18,c['z2']*.42-.05)),(c['tk'],(r0[0]*.5,c['y2'],c['z2'])),(st,(r0[0]*.5,c['y2']-.01,c['z2']+.02))]); a=path(t,[(.05,[0.,yaw0]),(.2,[c['p1'],yaw0*.8]),(c['tk'],[c['p2'],yaw0*.4]),(st,[c['p2']+6,yaw0*.3])]); w=c['w']*float(S01((t-.05)/.08)*(1-S01((t-st+.08)/.12))); return w,p,upright(a[0],a[1]),w
    J=c['imp']*np.array([0,-.05,-1.]); q=c['share']; k=lambda t:c['hold']*float(S01((t-.06)/.12)*(1-S01((t-st-.12)/.3)))
    return A.run(keys,tone,[('spine2',(0,c['low']-.12,.12),.025,.075,J*(1-q)),('hips',(0,.05,.1),.03,.085,J*q),('chest',(0,.05,0),st,.14,np.array([0,0,c['nudge']]))],T=T,rec=rec,check=check,guide=guide,pull=[('handR',(-.07,-.02,0),'spine2',(-.055,BELLY[1]+.03,BELLY[2]),k),('handL',(.07,-.02,0),'spine2',(.055,BELLY[1]-.03,BELLY[2]),k)])
def land(v):
    kL,kR=v.h('shinL','thighL'),v.h('shinR','thighR'); k1,k2=min(kL,kR),max(kL,kR); body=v.h('chest','head','spine2','spine','foreL','foreR','handL','handR','upperL','upperR'); seat=v.h('hips'); J=v.bend(); w=(v.t>.15)&(v.t<.5); fwd=float(J[w,0].max()); lat=float(np.abs(J[:,2]).max()); hands=(v.hold('handR','spine2',(-.055,-.04,.20),.18,.8)+v.hold('handL','spine2',(.055,-.10,.20),.18,.8))/2; C=v.M('chest'); a=v.at(.75); up=float(C[a,1,1]); hy=v.X('hips'); low=float(hy[v.at(.72),1]); X=v.X('hips'); side=float(np.abs(X[:,0]-X[0,0]).max()); back=float(X[v.at(.5),2]-X[0,2]); vm=v.speed(0,k1)
    s=2.-5*hump(k1,.50,.66,.1)-4*hump(k2-k1,0,.09,.1)-5*hump(body,.90,1.25,.1)-3*max(0,.95-seat)/.3-1.5*hump(fwd,50,72,10)-1.2*max(0,lat-20)/10-2.2*max(0,hands-.13)/.1-2.2*hump(up,.1,.92,.25)-3*hump(low,.36,.62,.1)-1.5*max(0,side-.22)/.1-1.2*hump(back,-.55,-.06,.1)-.08*max(0,vm-20)
    return float(s),dict(knees=(round(k1,2),round(k2,2)),body=round(body,2),seat=round(seat,2),fwd=round(fwd),lat=round(lat),hands=round(hands,2),up=round(up,2),low=round(low,2),side=round(side,2),back=round(back,2),vmax=round(vm))
def rest(v):
    i=v.lying(1.8); s=-1.6*hump(i['move'][2],.05,.80,.1)+3*min(-i['face'],.92)/.92+flat(i,.27)-1.0*max(0,i['foot']-.35)/.1; return float(s),i
