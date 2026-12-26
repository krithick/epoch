from factory import *
NAME='legoff'; T=2.15; CHECK=False; REST=3.; TIMES=[.08,.18,.28,.38,.48,.58,.70,.9,1.2,2.1]; VIEWS=(35,-90)
def setup(A): lose(A,'footR','toeR'); light(A,shinR=1.2)      # the game cuts anywhere from the ankle to the thigh
SPEC=Spec(dict(imp=(20,75),iz=(-1.,.0),xh=(-.52,-.18),yh=(.20,.34),zh=(-.26,.10),th=(.48,.60),r1=(4,26),r2=(24,78),p2=(-18,26),yw=(-30,40),w=(.35,1.),lean=(-8,30),fold=(4,34),tL=(.20,.40),leg=(.06,.35),hipL=(14,66),kneeL=(50,112),outL=(-6,26),stump=(10,64),reach=(58,112),reachf=(-20,40),reachel=(10,44),aLu=(48,112),aLf=(-20,40),aLe=(20,66),trunk=(.3,.9),armR=(.3,.95),lie=(.05,.16),aE=(48,100),aEl=(2,24),fE=(-6,12),spr=(8,26),roll=(-30,30)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); r0=M.q0[:3]; yaw0=-24.; th=c['th']
    keys=[(.03,{}),(.20,P(fwd=c['fold']*.7,side=-c['lean']*.4,head=(4,-14,8),aR=(c['reach']*.7,c['reachf'],-10,c['reachel']+20),aL=(c['aLu']*.8,c['aLf'],-10,c['aLe']),lL=(34,4,6,50),lR=(c['stump'],4,0,40))),
      (th-.06,P(fwd=c['fold'],side=-c['lean'],head=(4,-22,4),aR=(c['reach'],c['reachf'],-10,c['reachel']),aL=(c['aLu'],c['aLf'],-10,c['aLe']),lL=(c['hipL'],c['outL'],6,c['kneeL']),lR=(c['stump'],10,0,40))),
      (th+.16,P(fwd=c['fold']*.8,side=-c['lean']*.4,head=(8,-10,0),aR=(c['reach'],c['reachf']+10,-10,c['reachel']+26),aL=(c['aLu']*.8,c['aLf']+10,-10,c['aLe']),lL=(c['hipL'],c['outL'],8,c['kneeL']*.9),lR=(c['stump']*.8,12,0,40))),
      (1.0,P(fwd=5,head=(-2,22,0),aR=(c['aE'],c['fE'],-10,c['aEl']+16),aL=(c['aE']*.8,c['fE'],-10,c['aEl']+20),lL=(8,c['spr'],14,14),lR=(6,c['spr']*.8,8,8),feet=30)),(1.45,P(fwd=0,head=(-4,30,0),aR=(c['aE'],c['fE'],-10,c['aEl']),aL=(c['aE']*.8,c['fE'],-10,c['aEl']),lL=(0,c['spr'],16,4),lR=(0,c['spr']*.8,10,4),feet=40))]
    lie=c['lie']; f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x))
    def tone(t): g=f(t,1.,c['leg'],c['tL'],c['tL']+.2) if t<.8 else f(t,c['leg'],lie,.8,1.1); e=th+.22; tr=f(t,1.,c['trunk'],.12,th) if t<e else f(t,c['trunk'],lie*1.5,e,e+.3); ar=.9*c['armR']+.1 if t<th+.1 else f(t,.9*c['armR']+.1,lie,th+.1,th+.45); al=.8 if t<th else f(t,.8,lie,th,th+.4); return dict(spine=tr,head=max(tr*.7,lie),armL=al,armR=ar,legL=g,legR=max(.4*g,lie))
    def guide(t):
        if t<.05 or t>th+.05: return None
        p=path(t,[(.05,r0),(.20,(r0[0]+c['xh']*.18,.79,r0[2]+c['zh']*.25)),(th,(r0[0]+c['xh'],c['yh'],r0[2]+c['zh']))]); a=path(t,[(.05,[0.,yaw0,0]),(.24,[4,yaw0,c['r1']]),(th,[c['p2'],yaw0+c['yw'],c['r2']])]); w=c['w']*float(S01((t-.05)/.08)*(1-S01((t-th+.02)/.07))); return w,p,upright(a[0],a[1],a[2]),w*.8
    return A.run(keys,tone,[('thighR',(0,-.18,.02),.02,.06,c['imp']*np.array([.8,0,c['iz']])),('chest',(0,.05,0),th+.12,.2,np.array([-6,0,c['roll']]))],T=T,rec=rec,check=check,guide=guide)
def land(v):
    hand=v.h('handR','foreR'); hip=v.h('hips','thighR'); body=v.h('chest','spine2','upperL','upperR'); first=min(hand,hip,v.h('shinL','thighL')); H=v.M('hips'); k=v.at(min(hip,1.2)); right=float(H[k,1,0]); X=v.X('hips'); dx=float(X[v.at(.7),0]-X[0,0]); J=v.bend(); fwd=float(np.abs(J[:,0]).max()); lat=float(np.abs(J[:,2]).max()); vm=v.speed(0,first); C=v.M('chest'); hd=float(v.X('head')[v.at(.62),1])
    s=2.-6*hump(first,.46,.64,.1)-4*hump(hip,.50,.70,.1)-2.5*hump(hand,.44,.66,.1)-3*hump(body,.66,1.10,.1)+3*min(right,.8)/.8-2*hump(dx,-.75,-.22,.1)-1.0*max(0,fwd-50)/10-1.0*max(0,lat-38)/10-.08*max(0,vm-22)-1.5*max(0,.30-hd)/.1
    return float(s),dict(first=round(first,2),hand=round(hand,2),hip=round(hip,2),body=round(body,2),right=round(right,2),dx=round(dx,2),fwd=round(fwd),lat=round(lat),vmax=round(vm))
def rest(v):
    i=v.lying(1.85); Z=lambda k:v.X(k)[-1]; j={**i,'knee':float(Z('shinL')[1]),'ank':float(Z('footL')[1]),'reach':float(np.linalg.norm(Z('footL')-Z('hips'))),'gap':.3}
    el=max(float(Z('foreL')[1]),float(Z('foreR')[1])); sh=max(float(Z('upperL')[1]),float(Z('upperR')[1])); hp=float(Z('hips')[1]); kn=min(float(np.linalg.norm(Z('shinL')-Z('hips'))),float(np.linalg.norm(Z('shinR')-Z('hips')))); legs=float(np.linalg.norm(Z('shinL')-Z('shinR'))); arms=min(float(np.linalg.norm(Z('handL')-Z('chest'))),float(np.linalg.norm(Z('handR')-Z('chest'))))
    i.update(el=round(el,2),sh=round(sh,2),hp=round(hp,2),kn=round(kn,2),legs=round(legs,2),arms=round(arms,2))
    s=3*min(-i['face'],.92)/.92+flat(j,.25)-1.2*max(0,float(np.hypot(i['move'][0],i['move'][2]))-.95)/.1-1.6*max(0,el-.11)/.05-1.2*max(0,sh-.22)/.05-1.2*max(0,hp-.185)/.03-1.*max(0,.42-kn)/.05-1.*max(0,.22-legs)/.05-.8*max(0,.36-arms)/.1; return float(s),i
