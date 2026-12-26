"""make.py Name : one of the falls in takes.json -> Name.glb on the enemy man-at-arms
make.py Name recipe seed:rank length [landing parts] : the same from a take of your own search (recipe_seed.pkl); add it to takes.json if you keep it"""
import sys,pickle,importlib; from factory import *; import export; from export import *; import finish as FI
LAND={'Down_back':['hips','thighL','thighR'],'Die_thrown':['hips','thighL','thighR']}; BODY=['chest','head','spine2','hips','upperL','upperR']
def fall(name,take=None,write_it=True):
    take=take or TAKES[name]; m=importlib.import_module(take['recipe']); T=take['length']; export.RISE=False; A=Fast(); getattr(m,'setup',lambda a:0)(A); o=m.play(A,take['values'],T=T+.2,rec=125); v=View(o); body=v.h(*take.get('land',LAND.get(name,BODY))); kn=min(v.h('shinL','thighL'),v.h('shinR','thighR')); ex=dict(landsAt=round(body,2))
    if kn<body-.12: ex['kneesAt']=round(kn,2)
    c=FI.finish(o,name,T,A=A,extra=ex)
    if write_it: write(name+'.glb',{name:c},small=1024)
    return c
def rise():
    """Up_back: from the last pose of Down_back to the guard"""
    import up as m; export.RISE=True; A=Fast(); m.setup(A); o=m.play(A,TAKES['Up_back']['values'],T=1.12,rec=125); T0,T1=.06,1.12     # the first moments are only him lying there
    o={**o,'t':(o['t']-T0)[o['t']>=T0-1e-6],**{k:o[k][o['t']>=T0-1e-6] for k in('p','q','v')}}; t,L,P=local(A,o,T=T1-T0,ease=.22); n=len(t)
    def sm(q):
        r=q.copy(); r[1:-1]=.25*q[:-2]+.5*q[1:-1]+.25*q[2:]; return r
    for k in L: q=L[k].copy(); [q.__setitem__(i,-q[i]) for i in range(1,n) if q[i]@q[i-1]<0]; q=sm(sm(q)); L[k]=q/np.linalg.norm(q,axis=1,keepdims=True)
    P=sm(sm(P)); a=S01((t-.34)/.22)*(1-S01((t-.80)/.24))      # he looks at his enemy while he comes up
    for k,d in(('neck',16.),('head',24.)): L[k]=np.array([qmul(L[k][i],exp([-d*D2R*a[i],0,0])) for i in range(n)])
    D=fall('Down_back',write_it=False); w=1-S01(t/.14)          # starts exactly where Down_back ends
    for k in L:
        if k in D['rot']: d=log(qmul(L[k][0]*CJ,D['rot'][k][-1])); L[k]=np.array([qmul(L[k][i],exp(d*w[i])) for i in range(n)])
    P[:,1]+=(D['hips'][-1,1]-P[0,1])*w; g=D['hips'][0]                        # hips: height and place of the guard at the end
    P+= (np.array([g[0]+P[-1,0]-g[0],g[1],P[-1,2]])-P[-1])*S01((t-t[-1]+.22)/.22)[:,None]
    u=S01(t/t[-1])[:,None]; X=P[:,[0,2]]-P[0,[0,2]]; root=np.zeros_like(P); root[:,[0,2]]=u*X[-1]; H=P-root; H[:,[0,2]]+=-H[-1,[0,2]]+g[[0,2]]*1.; c={**D,'t':t,'rot':L,'hips':H,'root':root,'extras':dict(group='Being hit',loop=False,moves=round(float(np.hypot(*X[-1])),2))}
    print('Up_back travels',X[-1].round(2),'start hips',(H+root)[0].round(3),'end',(H+root)[-1].round(3))
    write('Up_back.glb',{'Up_back':c},small=1024); return c
if __name__=='__main__':
    n=sys.argv[1]
    if len(sys.argv)>2: m=importlib.import_module(sys.argv[2]); sd,r=(sys.argv[3].split(':')+['0'])[:2]; b=pickle.load(open(f'{m.NAME}_{sd}.pkl','rb'))[int(r)]; t=dict(recipe=sys.argv[2],length=float(sys.argv[4]),values=m.SPEC.unpack(b[1])); t.update({'land':sys.argv[5].split(',')} if len(sys.argv)>5 else {}); print(json.dumps({n:t},indent=1)); fall(n,t)
    elif n=='Up_back': rise()
    else: fall(n)
