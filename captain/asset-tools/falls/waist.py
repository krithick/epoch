from factory import *
NAME='waist'; T=1.95; CHECK=False; REST=3.; TIMES=[.08,.2,.32,.44,.54,.64,.76,.9,1.2,1.9]; VIEWS=(35,-90)
UP=['neck','head','shoulderL','upperL','foreL','handL','shoulderR','upperR','foreR','handR']
def setup(A): lose(A,*UP); light(A,chest=5.,spine2=4.)      # cut straight through, or from the shoulder to the hip
SPEC=Spec(dict(imp=(6,40),ix=(-1,1),y0=(.76,.84),t0=(.20,.32),th=(.56,.70),yh=(.16,.30),xh=(-.22,.22),zh=(-.34,.10),p2=(-60,20),r2=(-46,46),yw=(-30,30),w=(.25,.9),leg=(.04,.3),hipL=(20,80),kneeL=(70,122),outL=(-4,30),hipR=(20,80),kneeR=(70,122),outR=(-4,30),lie=(.03,.07)))
def play(A,c,T=T,rec=125,check=None):
    M=A.M; P=lambda **k:pose(M,**k); r0=M.q0[:3]; yaw0=-24.; t0,th=c['t0'],c['th']; L=lambda k:(c['hip'+k],c['out'+k],4,c['knee'+k])
    keys=[(.03,{}),(t0,P(lL=(26,4,6,40),lR=(10,4,0,44))),(th-.04,P(lL=L('L'),lR=L('R'),feet=8)),(th+.2,P(lL=(c['hipL']*.8,c['outL'],6,c['kneeL']*.8),lR=(c['hipR']*.8,c['outR'],0,c['kneeR']*.8),feet=16)),(1.1,P(lL=(20,14,14,32),lR=(16,14,12,28),feet=26)),(1.55,P(lL=(8,14,18,16),lR=(6,13,16,14),feet=34))]
    lie=c['lie']; f=lambda t,a,b,x,y:a+(b-a)*S01((t-x)/(y-x))
    def tone(t): g=1. if t<t0 else f(t,1.,c['leg'],t0,t0+.16) if t<.85 else f(t,c['leg'],lie,.85,1.1); s_=f(t,1.,.12,t0-.05,t0+.2) if t<.85 else f(t,.12,lie*1.5,.85,1.1); return dict(spine=s_,head=.02,armL=.02,armR=.02,legL=g,legR=g)
    def guide(t):
        if t<.05 or t>th+.05: return None
        p=path(t,[(.05,r0),(t0,(r0[0],c['y0'],r0[2])),(th,(r0[0]+c['xh'],c['yh'],r0[2]+c['zh']))])
        if t>t0: u=min(1,(t-t0)/(th-t0)); p[1]=c['y0']+(c['yh']-c['y0'])*u**1.75
        a=path(t,[(.05,[0.,yaw0,0]),(t0,[0,yaw0,0]),(th,[c['p2'],yaw0+c['yw'],c['r2']])]); w=c['w']*float(S01((t-.05)/.08)*(1-S01((t-th+.02)/.07))); return w,p,upright(a[0],a[1],a[2]),w*.8
    return A.run(keys,tone,[('hips',(0,.1,0),.02,.06,c['imp']*np.array([c['ix'],0,-.6]))],T=T,rec=rec,check=check,guide=guide)
def land(v):
    first=v.h('shinL','shinR','thighL','thighR','hips'); hip=v.h('hips','spine'); X=v.X('hips'); stood=float(X[v.at(.24),1]); drift=float(np.hypot(X[:,0]-X[0,0],X[:,2]-X[0,2])[v.t<.8].max()); vm=v.speed(.06,first)
    s=3.-6*hump(first,.52,.80,.1)-4*hump(hip,.56,.90,.1)-3*max(0,.70-stood)/.1-2*max(0,drift-.40)/.1-.08*max(0,vm-22)
    return float(s),dict(first=round(first,2),hip=round(hip,2),stood=round(stood,2),drift=round(drift,2),vmax=round(vm))
def rest(v): i=v.lying(1.6); H=float(v.M('hips')[-1][1,2]); Z=lambda k:float(v.X(k)[-1,1]); s=3*min(abs(H),.9)/.9+flat({**i,'high':Z('hips')},.25,.2,.17)-1.0*max(0,i['foot']-.4)/.1; i['face']=round(H,2); i['high']=round(Z('hips'),2); return float(s),i
