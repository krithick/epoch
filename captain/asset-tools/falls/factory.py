"""the fall factory: every fall is a module with NAMES (what may vary), play (the acting) and judge pieces land/rest. search, look and finish are shared."""
from fast import *
import os,sys,time,pickle,importlib,warnings
hump=lambda x,lo,hi,w:max(0,lo-x,x-hi)/w
class Spec:
    def __init__(s,NAMES): s.K=list(NAMES); s.LO=np.array([NAMES[k][0] for k in s.K],float); s.HI=np.array([NAMES[k][1] for k in s.K],float)
    def unpack(s,x): return dict(zip(s.K,s.LO+(s.HI-s.LO)*np.clip(x,0,1)))
    def pack(s,c): return np.clip((np.array([c[k] for k in s.K])-s.LO)/(s.HI-s.LO),.02,.98)
def path(t,keys):
    """smooth path through key values: [(time, array)]"""
    T=[k[0] for k in keys]
    if t<=T[0]: return np.asarray(keys[0][1],float)
    for (a,x),(b,y) in zip(keys,keys[1:]):
        if t<=b: return np.asarray(x,float)+(np.asarray(y,float)-np.asarray(x,float))*S01((t-a)/(b-a))
    return np.asarray(keys[-1][1],float)
def upright(pitch,yaw=0.,roll=0.): return qmul(exp([0,yaw*D2R,0]),qmul(exp([pitch*D2R,0,0]),exp([0,0,roll*D2R])))
class View:
    """what a judge wants to know about a take"""
    def __init__(s,o):
        s.o=o; s.n=o['names']; s.ix={k:i for i,k in enumerate(s.n)}; s.t=o['t']; s.p=o['p']; s.R=q2m(o['q']); s.hit=o['hits']; s.full=bool(o.get('full'))
    def X(s,k): return s.p[:,s.ix[k]]
    def M(s,k): return s.R[:,s.ix[k]]
    def at(s,x): return int(np.argmin(abs(s.t-x)))
    def h(s,*k): return min([s.hit.get(q,9.) for q in k])
    def bend(s,a='hips',b='chest'): return np.degrees(rv(np.einsum('tji,tjk->tik',s.M(a),s.M(b))))
    def hold(s,hand,part,off,a,b): W=s.X(part)+np.einsum('tij,j->ti',s.M(part),np.array(off)); w=(s.t>a)&(s.t<b); return float(np.linalg.norm(s.X(hand)-W,axis=1)[w].mean()) if w.any() else 9.
    def turned(s): H=s.M('hips'); q=m2q(np.einsum('tij,kj->tik',H,H[0])); return np.degrees(np.unwrap(2*np.arctan2(q[:,2],q[:,0])))
    def speed(s,a,b): w=(s.t>=a)&(s.t<b); return float(np.abs(s.o['v'][w][:,6:]).max()) if w.any() else 0.
    def lying(s,still=1.75):
        e=-1; Z=lambda k:s.X(k)[e]; f=(s.M('chest')[e][1,2]+s.M('hips')[e][1,2])/2; up=s.p[s.t<1.1]
        return dict(face=round(float(f),2),high=round(float(max(Z(k)[1] for k in('chest','hips','head','foreL','foreR','handL','handR'))),2),knee=round(float(max(Z('shinL')[1],Z('shinR')[1])),2),ank=round(float(max(Z('footL')[1],Z('footR')[1])),2),move=np.round(Z('hips')-s.X('hips')[0],2).tolist(),still=round(float(np.abs(s.o['v'][s.t>still]).max()) if (s.t>still).any() else 9.,2),reach=round(float(min(np.linalg.norm(Z('foot'+q)-Z('hips')) for q in 'LR')),2),gap=round(float(np.linalg.norm(Z('footL')-Z('footR'))),2),foot=round(float(max(up[:,s.ix['footL'],1].max(),up[:,s.ix['footR'],1].max())),2))
def lose(A,*names):
    """these parts of the body are gone: they weigh nothing and touch nothing"""
    m=A.M.m
    for n in names:
        b=A.M.bid[n]; m.body_mass[b]=.02; m.body_inertia[b]=1e-4
        for g in range(m.ngeom):
            if m.geom_bodyid[g]==b: m.geom_contype[g]=0; m.geom_conaffinity[g]=0
    mujoco.mj_setConst(m,A.M.d)
def light(A,**kg):
    """part of this is gone, what remains still touches the ground"""
    m=A.M.m
    for n,k in kg.items(): b=A.M.bid[n]; f=k/m.body_mass[b]; m.body_mass[b]=k; m.body_inertia[b]=np.maximum(m.body_inertia[b]*f,2e-4)
    mujoco.mj_setConst(m,A.M.d)
def flat(i,high=.25,knee=.17,ank=.16): return -9*max(0,i['high']-high)-8*max(0,i['knee']-knee)-8*max(0,i['ank']-ank)-.8*max(0,i['still']-.4)-4*max(0,.58-i['reach'])-3*max(0,.14-i['gap'])/.1-1.2*max(0,i['gap']-.62)/.1
def search(mod,seed,lim,T=None,sigma=.17,start=None):
    import cma; warnings.simplefilter('ignore'); f=f'{mod.NAME}_{seed}'; A=Fast(); getattr(mod,'setup',lambda a:0)(A); t0=time.time(); S=mod.SPEC; T=T or mod.T
    if os.path.exists(f+'.es'): es,best=pickle.load(open(f+'.es','rb'))
    else: x0=S.pack(start) if start else np.random.default_rng(seed).uniform(.35,.65,len(S.K)); es=cma.CMAEvolutionStrategy(x0,sigma,dict(popsize=16,seed=seed+1,bounds=[0,1],verbose=-9)); best=[]
    bar=np.median([b[0] for b in best[:8]])-mod.REST if len(best)>7 else -99
    while time.time()-t0<lim:
        X=es.ask(); Y=[]
        for x in X:
            o=mod.play(A,S.unpack(x),T=T,rec=62.5,check=(lambda o:mod.land(View(o))[0]>bar-3) if mod.CHECK else None)
            if o is None: s,i=-99,{}
            else:
                v=View(o); s,i=mod.land(v)
                if v.full: b,k=mod.rest(v); s+=b; i={**i,**k}
                else: s-=4
            Y.append(-s); best.append((float(s),x,i))
        es.tell(X,Y); best=sorted(best,key=lambda b:-b[0])[:16]; bar=np.median([b[0] for b in best[:8]])-mod.REST
    pickle.dump((es,best),open(f+'.es','wb')); pickle.dump(best,open(f+'.pkl','wb')); print(seed,es.countevals,'takes, sigma %.3f'%es.sigma); print('  %.2f'%best[0][0],best[0][2])
if __name__=='__main__':
    m=importlib.import_module(sys.argv[1])
    if sys.argv[2]=='look':
        import export; export.RISE=getattr(m,'RISE',False); from export import *; from see import sheet2; A=Fast(); getattr(m,'setup',lambda a:0)(A); clips={}
        for q in sys.argv[3].split(','):
            seed,r=(q.split(':')+['0'])[:2]; b=pickle.load(open(f'{m.NAME}_{seed}.pkl','rb'))[int(r)]; o=m.play(A,m.SPEC.unpack(b[1]),T=m.T+.15); v=View(o); print({**m.land(v)[1],**m.rest(v)[1]}); t,L,P=local(A,o); clips[f'{seed}#{r}']=dict(t=t,rot=L,hips=P,root=np.zeros_like(P))
        write('prev.glb',clips,small=512,bare=True); sheet2(os.path.abspath('prev.glb'),list(clips),m.TIMES,os.path.abspath(f'{m.NAME}.jpg'),views=getattr(m,'VIEWS',(20,-80)))
    else: search(m,int(sys.argv[2]),float(sys.argv[3]))
