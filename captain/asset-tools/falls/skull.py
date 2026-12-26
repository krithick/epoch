from factory import *
NAME='skull'; T=2.0; CHECK=False; REST=3.; TIMES=[.06,.14,.24,.34,.44,.54,.68,.85,1.1,1.95]; VIEWS=(35,-90)
SPEC=Spec(dict(imp=(10,34),ix=(-.8,.8),iz=(-1.,.1),limp=(.05,.13),fade=(.05,.16),rest_=(.02,.09),yh=(.26,.40),zh=(-.22,.16),xh=(-.16,.16),th=(.44,.54),p1=(-6,20),p2=(-24,26),r2=(-30,30),yw=(-40,40),w=(.3,.95),fold=(4,40),hipL=(6,60),hipR=(4,56),kneeL=(80,128),kneeR=(76,128),outL=(-4,30),outR=(-4,30),tip=(20,95),tdir=(-3.14,3.14),tt=(.50,.66),lie=(.03,.06),slide=(.05,.30)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); r0=M.q0[:3]; yaw0=-24.
    keys=[(.03,{}),(.30,P(fwd=c['fold'],head=(34,0,0),aL=(10,10,-6,30),aR=(9,10,-6,34),lL=(c['hipL'],c['outL'],6,c['kneeL']),lR=(c['hipR'],c['outR'],0,c['kneeR']),feet=8)),(.60,P(fwd=c['fold'],head=(30,0,0),aL=(16,10,-6,24),aR=(14,10,-6,26),lL=(c['hipL'],c['outL'],6,c['kneeL']),lR=(c['hipR'],c['outR'],0,c['kneeR']),feet=14)),(1.15,P(fwd=4,head=(6,20,0),aL=(34,6,-10,26),aR=(32,6,-10,28),lL=(6,12,14,14),lR=(4,12,12,12),feet=30)),(1.6,P(fwd=0,head=(2,24,0),aL=(36,4,-10,22),aR=(34,4,-10,24),lL=(3,12,18,8),lR=(2,11,16,6),feet=36))]
    f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x)); lie=c['lie']
    def tone(t): g=f(t,1.,c['rest_'],c['limp'],c['limp']+c['fade']); g=g if t<.8 else f(t,c['rest_'],c['slide'],.7,.9) if t<1.25 else f(t,c['slide'],lie,1.25,1.5); return dict(spine=max(g,lie*1.5),head=.02,armL=g*.8+.01,armR=g*.8+.01,legL=g,legR=g)
    def guide(t):
        if t<.05 or t>c['th']+.08: return None
        p=path(t,[(.05,r0),(.14,(r0[0]+c['xh']*.1,.785,r0[2]+c['zh']*.1)),(c['th'],(r0[0]+c['xh'],c['yh'],r0[2]+c['zh']))]); 
        if t>.14: u=min(1,(t-.14)/(c['th']-.14)); p[1]=.785+(c['yh']-.785)*u**1.75
        a=path(t,[(.05,[0.,yaw0,0]),(.2,[c['p1'],yaw0,0]),(c['th'],[c['p2'],yaw0+c['yw'],c['r2']])]); w=c['w']*float(S01((t-.05)/.08)*(1-S01((t-c['th'])/.08))); return w,p,upright(a[0],a[1],a[2]),w*.8
    J=c['imp']*np.array([c['ix'],-1.1,c['iz']]); tp=c['tip']*np.array([np.sin(c['tdir']),0,np.cos(c['tdir'])])
    return A.run(keys,tone,[('head',(0,.14,.02),.02,.05,J),('chest',(0,.05,0),c['tt'],.16,tp)],T=T,rec=rec,check=check,guide=guide)
def land(v):
    first=v.h('shinL','shinR','thighL','thighR','hips'); seat=v.h('hips','thighL','thighR'); body=v.h('chest','spine2','upperL','upperR','head'); X=v.X('hips'); drift=float(np.hypot(X[:,0]-X[0,0],X[:,2]-X[0,2])[v.t<.62].max()); J=v.bend(); fwd=float(np.abs(J[:,0]).max()); lat=float(np.abs(J[:,2]).max()); hd=v.bend('chest','head'); flop=float(np.linalg.norm(hd[(v.t>.12)&(v.t<.5)],axis=1).max()); vm=v.speed(.06,first)
    J=v.bend(); back_=float(J[:,0].min()); s=2.5-1.5*max(0,-22-back_)/10-6*hump(first,.47,.62,.1)-4*hump(seat,.48,.68,.1)-4*hump(body,.78,1.12,.1)-2.5*max(0,drift-.24)/.1-1.0*max(0,fwd-58)/10-1.2*max(0,lat-26)/10+1.0*min(flop,45)/45-.08*max(0,vm-24)
    return float(s),dict(first=round(first,2),seat=round(seat,2),body=round(body,2),drift=round(drift,2),fwd=round(fwd),lat=round(lat),flop=round(flop),vmax=round(vm),backbend=round(back_))
def rest(v): i=v.lying(1.65); s=3*min(abs(i['face']),.92)/.92+flat({**i,'gap':max(.14,min(i['gap'],.62))},.26,.17,.17)-3*max(0,.5-i['reach'])/.1-1.2*max(0,float(np.hypot(i['move'][0],i['move'][2]))-.55)/.1-1.0*max(0,i['foot']-.35)/.1; return float(s),i
