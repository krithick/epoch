"""Cross-sections of a body for the wounds of the game. Every picture is a disc: radius 1 = outer edge of the skin, up = the front of the body (for the arm: up).
Drawn from general anatomical knowledge (order and place of the parts), painted in code: our own work. usage: wounds.py [name ...]"""
import numpy as np, sys, io
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
N=1024; H=1.03; c3=lambda *v:np.array(v,np.float32)
x_=(np.arange(N)+.5)/N*2*H-H; X,Y=np.meshgrid(x_,-x_); PX=N/(2*H)
def noise(cell,seed,oct=1):
    r=np.random.default_rng(seed); o=np.zeros((N,N),np.float32); a=1.; t=0; cell=cell*PX
    for k in range(oct): c=max(cell/2**k,1.6); g=r.standard_normal((int(N/c)+5,)*2); yy,xx=np.mgrid[0:N,0:N].astype(np.float32); o+=a*ndi.map_coordinates(g,[yy/c+1,xx/c+1],order=3 if c>4 else 1,mode='reflect').astype(np.float32); t+=a*a; a*=.55
    return o/np.sqrt(t)*1.15
def S(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): t=np.asarray(t)[...,None]; return a*(1-t)+np.asarray(b,np.float32)*t
def cells(U,V,size,seed):
    r=np.random.default_rng(seed); k=int(2.3/size); gx,gy=np.meshgrid(np.arange(k),np.arange(k)); P=np.stack([(gx.ravel()+.5+(gy.ravel()%2)*.5)*size-1.15,(gy.ravel()+.5)*size-1.15],1)+r.uniform(-.42,.42,(k*k,2))*size; d,i=cKDTree(P).query(np.stack([U.ravel(),V.ravel()],1),k=2,workers=2); return ((d[:,1]-d[:,0])/2).reshape(N,N).astype(np.float32),i[:,0].reshape(N,N)
def ring(tab): a=np.radians(sorted(tab)); v=np.array([tab[k] for k in sorted(tab)],float); c=CubicSpline(np.r_[a,a[0]+2*np.pi],np.r_[v,v[0]],bc_type='periodic'); return lambda t:c(np.mod(np.asarray(t)-a[0],2*np.pi)+a[0])
flat=lambda c:np.broadcast_to(c,(N,N,3)).astype(np.float32)
def paint(sp):
    """sp: size (cm from the middle to the skin), fat (cm by angle), muscles [(x,y,reach)], bones [(x,y,ring,canal)], pipes [(kind,x,y,r)], extra(function)"""
    k=1/sp['size']; F=lambda cm,s,o=1:noise(cm*k,s+sp.get('seed',0)*100,o); big,mid,fine,grain=F(1.6,11,3),F(.45,12,3),F(.10,13,2),F(.035,14); Xw,Yw=X+k*(.10*F(1.3,1)+.02*F(.3,3)),Y+k*(.10*F(1.3,2)+.02*F(.3,4)); th=np.arctan2(Y,X); r=np.hypot(X,Y); skin=(1-r)/k; derm=skin-.17-.02*F(.3,5); fas=derm-ring(sp['fat'])(th)*(1+.10*F(1.2,6)); cm=lambda a:a/k
    B=np.full((N,N),-9.,np.float32); K=np.full((N,N),-9.,np.float32)
    for bx,by,R,cn in sp['bones']: u,v=(Xw-bx)/k,(Yw-by)/k; t=np.arctan2(v,u); q=np.hypot(u,v); B=np.maximum(B,ring(R)(t)-q); K=np.maximum(K,(ring(R)(t)*cn if np.isscalar(cn) else ring(cn)(t))*(1+.05*F(.3,7))-q)
    P=np.array([m[:2] for m in sp['muscles']],float); w=np.array([m[2] if len(m)>2 else 0 for m in sp['muscles']],float); d=np.stack([np.hypot(Xw-p[0],Yw-p[1])-q for p,q in zip(P,w)]); o=np.sort(d,0); own=d.argmin(0); cav=sp['cavity'](Xw,Yw) if 'cavity' in sp else np.full((N,N),-9.); edge=np.minimum(cm(o[1]-o[0])/2-sp.get('gap',.055)*(1+.8*mid),np.minimum(fas-.03,-B-.05)); edge=np.minimum(edge,-cav-.04); mus=(edge>0)
    lob,ln=cells(Xw,Yw,.17*k,31); lob=cm(lob); lr=np.random.default_rng(5).uniform(-1,1,ln.max()+1)[ln]; fat=mix(flat(c3(220,182,126)),c3(234,208,166),np.clip(.45+.28*lr+.25*mid,0,1)); fat=mix(fat,c3(204,112,76),np.clip(.18+.30*big+.2*fine,0,.55)); fat=mix(fat,c3(204,140,102),(1-S(.0,.03,lob))*.6); h=.30*np.sqrt(np.clip(lob/.075,0,1))+.10*mid-.35; c=fat.copy(); ro=np.full((N,N),.36,np.float32)+.06*mid; loose=(fas>0)&~mus; c[loose]=mix(fat,c3(214,186,170),np.clip(.45+.4*F(.2,15,2),0,.85))[loose]
    b1,i1=cells(Xw+.05*k*mid,Yw*1.12+.05*k*fine,.27*k,41); b2,i2=cells(Xw,Yw,.095*k,42); b1,b2=cm(b1),cm(b2); v1=np.random.default_rng(6).uniform(-1,1,i1.max()+1)[i1]; v2=np.random.default_rng(7).uniform(-1,1,i2.max()+1)[i2]; tint=np.random.default_rng(8).uniform(.86,1.08,len(P))[own][...,None]
    mc=mix(flat(c3(120,29,28)),c3(152,50,43),np.clip(.42+.30*v1+.16*v2+.24*big,0,1)); mc=mix(mc,c3(92,15,18),np.clip(.08+.26*F(.7,16,2)+.10*v2,0,.6)); mc=mix(mc,c3(196,112,96),(1-S(.003,.022,b1))*np.clip(.34+.30*mid,0,.65)); mc=mix(mc,c3(172,76,64),(1-S(.0,.013,b2))*.20)*tint; sh=1-S(.012,.05,edge); mc=mix(mc,c3(212,168,152),sh*.62*np.clip(.75+.5*mid,0,1)); mh=.30*np.sqrt(np.clip(b1/.10,0,1))+.07*np.sqrt(np.clip(b2/.035,0,1))+.12*fine-.35*sh; c[mus]=mc[mus]; h[mus]=(mh+.9*(1-np.exp(-edge/.4)))[mus]; ro[mus]=(.37+.07*mid+.05*v1)[mus]
    a=1-S(.012,.036,np.abs(fas)); c=mix(c,c3(228,212,200),a*.88); h=h+.22*a
    def lay(col,a,hh=None,rr=None):
        nonlocal c,h,ro; c=c*(1-a[...,None])+col*a[...,None]
        if hh is not None: h=h*(1-a)+hh*a
        if rr is not None: ro=ro*(1-a)+rr*a
    if 'extra' in sp: sp['extra'](dict(X=Xw,Y=Yw,k=k,F=F,lay=lay,cav=cav,mid=mid,fine=fine,big=big,cells=cells,cm=cm))
    a=S(-.02,.02,-derm); sk=mix(flat(c3(228,188,168)),c3(208,136,120),np.clip(.35+.3*mid+.25*fine,0,1)); sk=mix(sk,c3(182,126,98),1-S(.018,.05,skin)); lay(sk,a,.35+.10*fine,.42)
    ba=S(-.03,.0,B); bc=mix(flat(c3(236,221,192)),c3(216,184,148),np.clip(.30+.35*mid+.22*fine,0,1)); bc=mix(bc,c3(172,110,84),S(.95,1.4,F(.05,19))*.45); bc=mix(bc,c3(206,136,110),1-S(.0,.07,B)); bc=mix(bc,c3(182,108,80),S(-.13,-.02,K)*.7); lay(bc,ba,.55+.07*fine+.06*grain-.4*S(-.10,0,K),.44+.06*fine)
    ka=S(-.012,.012,K)*(sp.get('marrow',1)); mb,_=cells(Xw,Yw,.12*k,55); mb=cm(mb); kc=mix(flat(c3(156,48,32)),c3(220,156,82),np.clip(.42+.55*F(.16,20,2),0,1)); kc=mix(kc,c3(104,18,16),(1-S(0,.022,mb))*.8); lay(kc,ka,-1.0+.5*np.sqrt(np.clip(mb/.05,0,1))+.25*fine,.24); lum=np.zeros((N,N),np.float32)
    for ty,x,y,R in sp['pipes']:
        u,v=(Xw-x)/k,(Yw-y)/k; ex=1. if ty!='vein' else .74; q=np.hypot(u,v/ex); a=1-S(R-.02,R+.02,q); wall=R*.28 if ty=='artery' else R*.16
        if ty=='nerve': f,_=cells(Xw,Yw,min(.12,R*.75)*k,61); f=cm(f); nc=mix(flat(c3(242,228,184)),c3(200,162,124),1-S(.004,.024,f)); hh=.55+.30*np.sqrt(np.clip(f/.04,0,1))-.5*S(R*.6,R,q); rr=.36
        elif ty=='windpipe': nc=mix(flat(c3(30,4,6)),c3(232,214,206),S(R*.70,R*.76,q)); nc=mix(nc,c3(214,120,112),(1-S(R*.76,R*.80,q))*S(R*.66,R*.70,q)); hh=.8*S(R*.70,R*.76,q)-2.0*(1-S(R*.62,R*.72,q)); rr=.28
        elif ty=='gullet': q=np.hypot(u,v/.55); a=1-S(R-.02,R+.02,q); star=.18*np.abs(np.sin(np.arctan2(v,u)*3.5)); nc=mix(flat(c3(60,10,12)),c3(196,104,96),S(R*(.12+star),R*(.24+star),q)); hh=.35*S(.1,.5,q/R)-.6*(1-S(.1,.3,q/R)); rr=.28
        else: nc=mix(flat(c3(48,2,5)),c3(232,176,158) if ty=='artery' else c3(164,98,110),S(R-wall-.015,R-wall+.015,q)); hh=.55*S(R-wall-.01,R-wall+.02,q)-1.1*(1-S(R-wall-.03,R-wall,q)); rr=.24
        lum=np.maximum(lum,a); lay(nc,a,hh,rr)
    low=ndi.gaussian_filter(h,.10*k*PX)-ndi.gaussian_filter(h,.025*k*PX); film=.05+.20*S(.1,1.5,F(1.3,23,3))+.70*np.clip(low,0,1)+.34*S(.70,1.5,F(.35,24,2)); film=np.where(B>0,film*.45,film); film=np.where(derm<0,film*.6,film)*(1-.75*lum); film+=.35*np.exp(-(np.minimum(np.abs(B),.3)/.06)**2)*(B<0); film=np.clip(ndi.gaussian_filter(np.clip(film,0,1),.012*k*PX)*.86,0,1)
    mm=10/(k*PX); p=np.pad(h,1,mode='edge'); gx=(p[1:-1,2:]-p[1:-1,:-2])/(2*mm); gy=(p[2:,1:-1]-p[:-2,1:-1])/(2*mm); n=np.stack([-gx,gy,np.ones_like(gx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); col=mix(flat(c3(124,12,14)),c3(74,3,6),S(.15,.95,film)); q=S(.02,.5,film)*.93; c=c*(1-q[...,None])*(1-.35*q[...,None])+col*q[...,None]; n[...,:2]*=(1-.72*q)[...,None]; n/=np.linalg.norm(n,axis=-1,keepdims=True); out=r>1; c[out]=c3(70,10,10); return c,n
def save(nm,c,n,size=512):
    f=lambda a:a.reshape(size,N//size,size,N//size,3).mean((1,3)); a=Image.fromarray(np.clip(np.sqrt(f(np.clip(c,0,255)**2))+.5,0,255).astype(np.uint8)); m=f(n); m/=np.linalg.norm(m,axis=-1,keepdims=True); b=Image.fromarray(np.clip(m*127.5+128,0,255).astype(np.uint8)).resize((384,384),Image.LANCZOS); a.save(f'wounds/{nm}.webp',quality=84,method=6); b.save(f'wounds/{nm}_n.webp',quality=68,method=6); a.save(f'wounds/{nm}.png'); print(nm,'done',flush=True)
def arm():      # the section my colleague painted, drawn out to a round outline
    from section import SKIN,HALF; from paths import SKIN as T; T+='body_wound_'; o=[]
    r=np.hypot(X,Y); th=np.arctan2(Y,X); R=SKIN(th)*np.minimum(r,1.)*.995; u=(R*np.cos(th)+HALF)/(2*HALF)*800-.5; v=(HALF-R*np.sin(th))/(2*HALF)*800-.5
    for f in('color','normal'): im=np.asarray(Image.open(T+f+'.jpg').convert('RGB')).astype(np.float32); o.append(np.stack([ndi.map_coordinates(im[...,q],[v,u],order=1) for q in range(3)],-1))
    n=o[1]/127.5-1; n/=np.linalg.norm(n,axis=-1,keepdims=True); c=o[0]; c[r>1]=c3(70,10,10); return c,n
FT=lambda a:{0:a,90:a*.8,180:a,270:a*1.15}; E=lambda a,b:{0:a,90:b,180:a,270:b}
def bowels(e):
    X_,Y_,k,F,lay,cav,cm=(e[q] for q in('X','Y','k','F','lay','cav','cm')); a=S(-.03,.03,cav); lay(flat(c3(92,14,16))*(1+.10*e['mid'][...,None]),a,-1.6+.2*e['mid'],.22); rng=np.random.default_rng(4); pts=[]
    for _ in range(5000):
        x,y=rng.uniform(-.75,.75),rng.uniform(-.25,.72); R=rng.uniform(1.15,1.75); i,j=int((H-y)*PX),int((x+H)*PX)
        if cav[i,j]>R*.62 and all(np.hypot(x-p[0],y-p[1])>(R+p[2])*k*.86 for p in pts): pts.append((x,y,R))
    for q,(x,y,R) in enumerate(pts):
        an=rng.uniform(0,3.1); u,v=(X_-x)/k,(Y_-y)/k; u,v=u*np.cos(an)+v*np.sin(an),(-u*np.sin(an)+v*np.cos(an))/.80; d=np.hypot(u,v)+.10*F(.6,70+q); m=1-S(R-.05,R+.05,d); wall=S(R*.70,R*.76,d); col=mix(flat(c3(206,120,104)),c3(226,160,140),np.clip(.5+.4*F(.5,90+q),0,1)); fold=.5+.5*np.sin(np.arctan2(v,u)*rng.integers(7,12)+3*F(.8,110+q)); inner=mix(flat(c3(150,60,52)),c3(88,30,22),np.clip(fold*S(R*.2,R*.7,d),0,1)); inner=mix(inner,c3(46,16,10),1-S(R*.10,R*.36,d)); col=mix(inner,col,wall); lay(col,m,.9*np.sqrt(np.clip(1-(d/R)**2*.6,0,1))-1.3*(1-S(R*.3,R*.72,d)),.26)
def brain(e):
    X_,Y_,k,F,lay,cav,cm=(e[q] for q in('X','Y','k','F','lay','cav','cm')); a=S(-.03,.03,cav); w=.55*F(1.1,71,2)+.35*F(.5,72); f=np.abs(np.sin((np.abs(X_)/k*.95+w*1.2)+1.0*np.sin(Y_/k*.85+w*1.3))); gyr=S(.10,.42,f); mid_=1-S(.05,.16,np.abs(X_)/k+.05*F(.8,73)); white=S(1.7,2.5,cav)*S(.45,.8,f+.25*F(.7,74)); col=mix(flat(c3(196,134,124)),c3(222,176,162),gyr); col=mix(col,c3(236,216,200),white*.7); col=mix(col,c3(120,26,26),(1-gyr)*.75); col=mix(col,c3(84,10,12),mid_*.9); lay(col,a,.55*gyr-1.0*mid_,.24); v,_=e['cells'](X_,Y_,.9*k,77); lay(flat(c3(128,18,20)),a*(1-S(.02,.06,cm(v)))*.55)
def cord(x,y,r):
    def go(e): u,v=(e['X']-x)/e['k'],(e['Y']-y)/e['k']; q=np.hypot(u,v*1.15); e['late']=(q,r)
    return go
SPEC=dict(
 forearm=dict(size=4.2,seed=2,fat=FT(.22),muscles=[(.02,.62,.05),(-.34,.55,.02),(.36,.52,.02),(-.62,.28,.02),(.63,.25,.04),(-.05,.33),(.30,.24),(-.33,.22),(-.60,-.12,.02),(.68,-.10,.02),(-.30,-.62,.03),(.02,-.70,.02),(.34,-.58,.03),(-.02,-.38),(-.62,-.42),(.62,-.40)],bones=[(-.40,-.08,E(.62,.56),.42),(.38,-.12,{0:.66,60:.52,120:.60,180:.72,240:.52,300:.56},.45)],pipes=[('artery',.60,.42,.13),('artery',-.52,.42,.12),('vein',.50,.50,.10),('vein',-.42,.50,.10),('nerve',.02,.44,.17),('nerve',-.58,.52,.12),('nerve',.55,.56,.08),('vein',.80,.36,.13),('vein',-.82,.28,.13),('artery',0,.02,.09)]),
 thigh=dict(size=8.0,seed=3,gap=.10,fat={0:.55,90:.42,180:.62,270:.75},muscles=[(.02,.68,.06),(.55,.38,.14),(-.52,.36,.12),(.02,.34,.05),(.36,.05,.02),(-.72,.06,.02),(-.56,-.22,.04),(-.30,-.34,.05),(-.34,-.68,.08),(.08,-.66,.05),(.44,-.58,.08),(.62,-.20,.02)],bones=[(.03,.02,{0:1.45,60:1.38,120:1.40,180:1.42,240:1.36,300:1.40,270:1.62},.50)],pipes=[('artery',-.48,.10,.42),('vein',-.42,-.02,.44),('nerve',.10,-.36,.55),('artery',-.16,-.16,.20),('vein',-.20,-.22,.20),('nerve',-.52,.18,.18),('vein',-.80,.24,.24)]),
 shin=dict(size=5.6,seed=4,gap=.08,fat={0:.28,90:.16,180:.34,270:.45},muscles=[(.38,.42,.10),(.62,.12,.05),(.72,-.14,.03),(.05,.02,.02),(-.14,-.20,.04),(.28,-.24,.02),(.05,-.48,.16),(-.44,-.56,.14),(.48,-.60,.12)],bones=[(-.30,.40,{0:1.10,40:1.35,95:1.75,150:1.30,210:1.25,270:1.05,320:1.05},.46),(.58,-.06,{0:.52,60:.46,120:.52,180:.46,240:.52,300:.46},.40)],pipes=[('artery',-.10,-.10,.18),('vein',-.02,-.12,.17),('vein',-.18,-.06,.17),('nerve',.02,-.02,.20),('artery',.22,.14,.15),('nerve',.28,.10,.13),('artery',.40,-.16,.13),('vein',-.76,.18,.18),('vein',.02,-.88,.15)]),
 neck=dict(size=6.2,seed=5,fat={0:.30,90:.20,180:.30,270:.45},muscles=[(.62,.26,.12),(-.62,.26,.12),(.18,.70,.02),(-.18,.70,.02),(.46,-.10,.03),(-.46,-.10,.03),(.18,.08),(-.18,.08),(.66,-.26,.03),(-.66,-.26,.03),(.24,-.52,.07),(-.24,-.52,.07),(.46,-.48,.05),(-.46,-.48,.05),(.30,-.78,.08),(-.30,-.78,.08)],bones=[(0,-.14,{0:1.75,30:1.35,70:1.15,110:1.15,150:1.35,180:1.75,215:1.15,250:1.05,270:2.05,290:1.05,325:1.15},{0:.78,90:.40,180:.78,270:.62})],marrow=0,pipes=[('windpipe',0,.46,1.12),('gullet',.03,.20,.85),('artery',.36,.20,.36),('artery',-.36,.20,.36),('vein',.48,.28,.50),('vein',-.48,.28,.46),('nerve',.44,.14,.15),('nerve',-.44,.14,.15),('nerve',.0,-.17,.52),('artery',.31,-.13,.18),('artery',-.31,-.13,.18),('vein',.30,.80,.18),('vein',-.32,.78,.18)]),
 skull=dict(size=8.6,seed=6,fat={0:.25,90:.22,180:.25,270:.28},muscles=[(0,.99),(0,-.99)],bones=[],pipes=[],cavity=lambda x,y:(.885-np.hypot(x,y))*8.6,extra=brain,rimbone=True),
 waist=dict(size=15.,seed=7,gap=.12,fat={0:1.3,90:1.1,180:1.3,270:.9},muscles=[(.14,.80,.03),(-.14,.80,.03),(.62,.52,.10),(-.62,.52,.10),(.78,.02,.10),(-.78,.02,.10),(.62,-.42,.06),(-.62,-.42,.06),(.22,-.66,.12),(-.22,-.66,.12),(.40,-.56,.08),(-.40,-.56,.08),(.24,-.30,.07),(-.24,-.30,.07)],bones=[(0,-.42,{0:2.9,35:2.5,90:2.3,145:2.5,180:2.9,205:4.6,225:1.7,255:1.3,270:5.0,285:1.3,315:1.7,335:4.6},.0)],marrow=0,pipes=[('nerve',0,-.545,.85),('artery',.05,-.20,.95),('vein',-.14,-.20,1.05)],cavity=lambda x,y:np.minimum((.70-np.hypot(x*.92,(y-.12)*1.16))*15,(y+.20+.25*np.exp(-(x/.20)**2)*0)*15-1.2-1.6*np.exp(-(x/.22)**2)),extra=bowels))
if __name__=='__main__':
    for n in sys.argv[1:] or ['arm',*SPEC]:
        if n=='arm': save(n,*arm()); continue
        sp=SPEC[n]
        if sp.get('rimbone'):      # the skull: a ring of bone between scalp and brain
            c0=paint(dict(sp,bones=[])); r=np.hypot(X,Y); k=1/sp['size']; a=S(-.02,.02,(r-.885)/k)*(1-S(-.02,.02,(r-.955)/k)); F=lambda q,s,o=1:noise(q*k,s,o); sp_=S(.02,.10,.5-np.abs((r-.92)/.035)); bc=mix(flat(c3(238,224,196)),c3(196,120,88),np.clip(sp_*(.45+.4*F(.12,5,2)),0,.8)); c=c0[0]*(1-a[...,None])+bc*a[...,None]; q=S(.7,1.4,F(1.2,9,3)); c=mix(c,c3(110,10,12),q*.6*a); save(n,c,c0[1])
        else: save(n,*paint(sp))
