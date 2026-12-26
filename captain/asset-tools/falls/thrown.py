from factory import *
NAME='thrown'; ALIVE=False; T=2.0; CHECK=False; REST=3.; TIMES=[.08,.16,.26,.36,.46,.56,.68,.85,1.1,1.95]; VIEWS=(60,-60)
SPEC=Spec(dict(J=(150,290),up=(.05,.45),low=(-.05,.10),fold=(18,52),arms=(40,105),armf=(10,70),el=(20,70),head=(8,34),hipF=(14,70),kneeF=(20,80),split=(0,30),th=(.42,.58),z1=(-.75,-.30),y1=(.62,.98),z2=(-1.35,-.75),p1=(-45,-10),yaw=(-20,20),roll=(-14,14),w=(.1,.9),tone1=(.25,.8),leg1=(.15,.7),lieA=(35,85),lieF=(-10,40),lieE=(20,80),kneeL=(55,105),hipL=(35,75),kneeR=(8,60),hipR=(4,40),out=(4,22),fwdL=(4,26)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); r0=M.q0[:3]; yaw0=-24.; th=c['th']; al=ALIVE
    fly=dict(aL=(c['arms'],c['armf'],0,c['el']),aR=(c['arms']*.9,c['armf']*.8,0,c['el']))
    keys=[(.03,{}),(.17,P(fwd=c['fold'],turn=c['yaw']*.4,head=(c['head'],0,0),lL=(c['hipF']*.8+c['split']*.5,6,0,c['kneeF']),lR=(c['hipF']*.6,6,0,c['kneeF']*.8),feet=20,**fly)),
      (th,P(fwd=c['fold']*.8,turn=c['yaw']*.3,head=(c['head'],0,0),lL=(c['hipF']+c['split'],10,0,c['kneeF']),lR=(c['hipF'],10,0,c['kneeF']*.8),feet=16,aL=(c['lieA'],-10,0,c['el']*.7),aR=(c['lieA'],-10,0,c['el']*.7))),
      (th+.32,P(fwd=c['fwdL'],turn=0,head=(c['head'] if al else 0,0 if al else 12,0),lL=(c['hipL'] if al else 8,c['out'],0,c['kneeL'] if al else 12),lR=(c['hipR'] if al else 5,c['out'],0,c['kneeR'] if al else 8),feet=14 if al else 30,aL=(c['lieA'],c['lieF']-20,0,c['lieE']),aR=(c['lieA']*.9,c['lieF']-20,0,c['lieE']*.8)))]
    f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x)); dead=.06
    def tone(t):
        if al: k=f(t,1.,c['tone1'],.05,.2) if t<th+.1 else f(t,c['tone1'],.55,th+.1,th+.4); l=f(t,1.,c['leg1'],.05,.2) if t<th+.05 else f(t,c['leg1'],.5,th+.05,th+.35); return dict(spine=max(k,.5),head=max(k,.6),armL=k,armR=k,legL=l,legR=l)
        k=f(t,1.,c['tone1'],.05,.2) if t<th else f(t,c['tone1'],dead,th,th+.25); l=f(t,1.,c['leg1'],.05,.2) if t<th else f(t,c['leg1'],dead*.8,th,th+.3); return dict(spine=max(k,dead*1.5),head=max(.6*k,dead),armL=k,armR=k,legL=l,legR=l)
    def guide(t):
        if t<.05 or t>th+.02: return None
        p=path(t,[(.05,r0),(th*.55,(r0[0],c['y1'],r0[2]+c['z1'])),(th,(r0[0],.17,r0[2]+c['z2']))]); a=path(t,[(.05,[0.,yaw0]),(th*.55,[c['p1'],yaw0+c['yaw']]),(th,[-80.,yaw0+c['yaw']])]); w=c['w']*float(S01((t-.05)/.08)*(1-S01((t-th+.05)/.07))); return w,p,upright(a[0],a[1],c['roll']*float(S01(t/th))),w*.7
    J=c['J']*(1. if al else 1.35)*np.array([0,c['up'],-1.]); return A.run(keys,tone,[('chest',(0,c['low']-.05,.12),.02,.09,J*.6),('hips',(0,.05,.1),.03,.09,J*.4)],T=T,rec=rec,check=check,guide=guide)
def land(v):
    al=ALIVE; hip=v.h('hips','thighL','thighR'); back=v.h('chest','spine2','shoulderL','shoulderR'); head=v.h('head'); hand=v.h('handL','handR','foreL','foreR','upperL','upperR'); sh=v.h('shinL','shinR'); X=v.X('hips'); dz=float(X[v.at(min(hip,1.)),2]-X[0,2]); feet=float(max(min(v.X('footL')[i,1],v.X('footR')[i,1]) for i in range(v.at(.12),v.at(min(hip,1.))+1))); J=v.bend(); fwd=float(J[(v.t<.6),0].max()); lat=float(np.abs(J[:,2]).max()); vm=v.speed(0,.4); H=v.M('chest'); hz=float(v.X('head')[:,1][(v.t>hip)&(v.t<hip+.5)].min()) if hip<2 else 9
    s=2.-6*hump(hip,.42,.60,.1)-5*hump(back-hip,.05,.24,.1)-2*max(0,hip+.05-sh)/.1-1.2*hump(fwd,16,52,10)-1.0*max(0,lat-22)/10-.06*max(0,vm-24)
    s+=(-3*hump(dz,-.95,-.50,.1)-2*max(0,feet-.45)/.1-2.*max(0,.16-hz)/.04-1.5*hump(hand-hip,-.10,.16,.1)) if al else (-3*hump(dz,-1.35,-.80,.1)-3*max(0,.20-feet)/.05-2*hump(head-back,.02,.22,.1))
    return float(s),dict(hip=round(hip,2),back=round(back,2),head=round(head,2),hand=round(hand,2),dz=round(dz,2),feet=round(feet,2),fwd=round(fwd),lat=round(lat),hz=round(hz,2),vmax=round(vm))
def rest(v):
    i=v.lying(T-.3); Z=lambda k:v.X(k)[-1]; hp=float(Z('hips')[1]); ch=float(Z('chest')[1]); kl,kr=float(Z('shinL')[1]),float(Z('shinR')[1]); a=float(max(Z('footL')[1],Z('footR')[1])); el=float(max(Z('foreL')[1],Z('foreR')[1])); i.update(hp=round(hp,2),ch=round(ch,2),kl=round(kl,2),kr=round(kr,2),a=round(a,2),el=round(el,2))
    s=3*min(i['face'],.9)/.9-8*max(0,hp-.20)-8*max(0,ch-.24)-1.*max(0,i['still']-(.9 if ALIVE else .5))
    if ALIVE: s+=-3*hump(kl,.30,.50,.1)-2*max(0,a-.16)/.1-1.2*max(0,el-.22)/.1-1.*max(0,kr-.42)/.1
    else: s+=-3*max(0,max(kl,kr)-.13)/.05-2*max(0,a-.15)/.05-1.5*max(0,el-.13)/.05-2*max(0,.74-i['reach'])/.1-1*hump(i['gap'],.2,.6,.1)
    return float(s),i
