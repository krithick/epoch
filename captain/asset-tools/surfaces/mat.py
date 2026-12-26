"""Procedural material kernels (numba). Heights in metres, colours linear."""
import numpy as np, numba as nb
F32=nb.float32
@nb.njit(cache=True,fastmath=True,inline='always')
def h3(i,j,k):
    n=(i*374761393+j*668265263+k*2147483647)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff; return ((n^(n>>16))&0xffffff)/16777215.
@nb.njit(cache=True,fastmath=True)
def vn(x,y,z):
    a=int(np.floor(x));b=int(np.floor(y));c=int(np.floor(z)); u=x-a;v=y-b;w=z-c; u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
    return ((h3(a,b,c)*(1-u)+h3(a+1,b,c)*u)*(1-v)+(h3(a,b+1,c)*(1-u)+h3(a+1,b+1,c)*u)*v)*(1-w)+((h3(a,b,c+1)*(1-u)+h3(a+1,b,c+1)*u)*(1-v)+(h3(a,b+1,c+1)*(1-u)+h3(a+1,b+1,c+1)*u)*v)*w
@nb.njit(cache=True,fastmath=True)
def fbm(x,y,z,o):
    s=0.;a=.5;t=0.
    for i in range(o): s+=a*vn(x,y,z); t+=a; a*=.5; x=x*2.03+17.1;y=y*2.03+3.7;z=z*2.03+9.2
    return s/t
@nb.njit(cache=True,fastmath=True,inline='always')
def ss(a,b,x):
    t=(x-a)/(b-a); t=0. if t<0 else (1. if t>1 else t); return t*t*(3-2*t)
@nb.njit(cache=True,fastmath=True)
def mail(x,y,R,w):
    """4-in-1 riveted mail. returns height, ring id hash, 1 if on a ring"""
    px=R*1.62; py=R*.98; j0=int(np.floor(y/py)); best=-R*.42; hid=0.; on=0.
    for j in range(j0-1,j0+3):
        off=.5*px if j&1 else 0.; i0=int(np.floor((x-off)/px)); s=1. if j&1 else -1.
        for i in range(i0-1,i0+3):
            dx=x-(i*px+off); dy=y-j*py; r=np.sqrt(dx*dx+dy*dy); d=abs(r-R)
            if d<w:
                z=np.sqrt(w*w-d*d)*.9+s*dx*.30-dy*.10
                if z>best: best=z; hid=h3(i,j,7); on=1.
    return best,hid,on
@nb.njit(cache=True,fastmath=True)
def tex(T,u,v):
    n=T.shape[0]; x=(u-np.floor(u))*n;y=(v-np.floor(v))*n; a=int(x);b=int(y); fx=x-a;fy=y-b; a%=n;b%=n; c=(a+1)%n;d=(b+1)%n; return (T[b,a]*(1-fx)+T[b,c]*fx)*(1-fy)+(T[d,a]*(1-fx)+T[d,c]*fx)*fy
# material ids: 0 plate 1 mail 2 cloth(quilted) 3 leather 4 brass 5 wood 6 cloth plain 7 blade 8 painted wood
@nb.njit(cache=True,fastmath=True)
def height(m,P0,P1,P2,cu,cv,qs,ed,emb,embs,S,G,seed,trim,qw):
    """surface height at one point. cu,cv chart metres; qs quilting coordinate (m around the body); ed edge distance; emb emblem signed distance (>0 inside)"""
    if m==0 or m==4:
        h=(fbm(P0*22+seed,P1*22,P2*22,3)-.5)*.0011+(vn(P0*85,P1*85,P2*85)-.5)*.00016-tex(S,cu/.16+seed*.37,cv/.16+seed*.71)*.00016
        if ed<.0052: t=(ed-.0026)/.0026; h+=.0008*np.sqrt(max(0.,1-t*t))
        if trim>0 and ed<trim: h+=.00055*ss(trim,trim-.0008,ed)
        return h
    if m==1: z,_,_=mail(cu,cv,.0078,.00150); return z
    if m==2 or m==6:
        h=(tex(G,cu/.085,cv/.085)-.5)*.00030+(fbm(P0*14,P1*5+seed,P2*14,3)-.5)*.0050
        if m==2:
            t=qs/qw; f=abs(t-np.floor(t)-.5)*2; h+=.0030*(1-f**5)-.0012*ss(.90,1.,f)
            st=P1/.0062; 
            if f>.93: h+=.0005*ss(.25,.45,abs(st-np.floor(st)-.5)*2)
        if emb>-.004:
            e=ss(-.0008,.0010,emb); h+=e*.0011
            if emb>.0035: k=embs/.0026; h+=.00028*np.sin(k*6.2832)
            elif emb>-.0012: k=embs/.0040; h+=.0006*np.sqrt(max(0.,1-((emb-.0012)/.0024)**2))*(1+.35*np.sin(k*6.2832))
        if ed<.007: h+=.0009*ss(.007,.0045,ed)
        return h
    if m==3:
        h=(vn(cu*620,cv*620,seed)-.5)*.00026+(fbm(P0*60,P1*60,P2*60,3)-.5)*.0010+(fbm(cu*150,cv*38,seed,2)-.5)*.00045
        if ed<.0075 and ed>.0035: st=(cu+cv)/.0052; h-=.0004*ss(.0075,.0065,ed)*ss(.0035,.0045,ed); h+=.0006*ss(.35,.55,abs(st-np.floor(st)-.5)*2)*ss(.0068,.0060,ed)*ss(.0045,.0053,ed)
        if ed<.003: h-=.0006*(1-ed/.003)
        return h
    if m==5: g=fbm(cu*260,cv*14,seed,3); return (g-.5)*.0009
    if m==7: return -tex(S,cu/.10+seed,cv/.10)*.00012+(vn(P0*40,P1*40,P2*40)-.5)*.0001
    if m==8: 
        h=(fbm(cu*200,cv*12,seed,3)-.5)*.0007+(tex(G,cu/.05,cv/.05)-.5)*.00006
        if emb>-.004: h+=ss(-.001,.0014,emb)*.0022
        return h
    return 0.
@nb.njit(parallel=True,cache=True,fastmath=True)
def shade(M,P,T,B,C,Q,ED,EM,ES,AO,CV,OLD,SEED,TRIM,QW,S,G,COL,EMC,mudy,wear,out_c,out_n,out_r,out_h,VERSE,VS):
    eps=.00016
    for i in nb.prange(len(M)):
        m=M[i]; sd=SEED[i]; p0,p1,p2=P[i,0],P[i,1],P[i,2]; t0,t1,t2=T[i,0],T[i,1],T[i,2]; b0,b1,b2=B[i,0],B[i,1],B[i,2]; cu,cv=C[i,0],C[i,1]; ed=ED[i,0]; em=EM[i,0]; es=ES[i,0]; qw=QW[i]; e=eps*(2.2 if m!=1 else 1.5)
        h=height(m,p0,p1,p2,cu,cv,Q[i,0],ed,em,es,S,G,sd,TRIM[i],qw)
        hu=height(m,p0+t0*e,p1+t1*e,p2+t2*e,cu+C[i,2]*e,cv+C[i,3]*e,Q[i,0]+Q[i,1]*e,ed+ED[i,1]*e,em+EM[i,1]*e,es+ES[i,1]*e,S,G,sd,TRIM[i],qw)
        hv=height(m,p0+b0*e,p1+b1*e,p2+b2*e,cu+C[i,4]*e,cv+C[i,5]*e,Q[i,0]+Q[i,2]*e,ed+ED[i,2]*e,em+EM[i,2]*e,es+ES[i,2]*e,S,G,sd,TRIM[i],qw)
        nx=-(hu-h)/e; ny=-(hv-h)/e; l=np.sqrt(nx*nx+ny*ny); mx=1.6 if m!=1 else 1.05
        if l>mx: nx*=mx/l; ny*=mx/l
        ao=AO[i]; cvx=CV[i]; n1=fbm(p0*9+3,p1*9,p2*9,4); n2=fbm(p0*38,p1*38+5,p2*38,3); n3=vn(p0*230,p1*230,p2*230); r=g=b=.5; ro=.5; me=0.; oc=1.
        if m==0 or m==4 or m==7:
            sc=tex(S,cu/.16+sd*.37,cv/.16+sd*.71) if m!=7 else tex(S,cu/.10+sd,cv/.10); k=COL[i]; br=1.; lum=.62+.52*n1+.16*(n2-.5)
            r,g,b=k[0]*lum,k[1]*lum,k[2]*lum; ro=.17+.25*n1*wear+.10*n2; me=1.
            ew=ss(.0045,.0008,ed)*(.4+.6*n2)+ss(.25,.9,cvx)*(.3+.7*n2); ew=min(1.,ew*wear); r+=(.66-r)*ew*.7; g+=(.655-g)*ew*.7; b+=(.64-b)*ew*.7; ro+=(.30-ro)*ew*.5
            r+=sc*.10; g+=sc*.10; b+=sc*.10; ro+=sc*.18
            cav=ss(.72,.20,ao)*(.45+.55*n2)*min(1.,.35+wear); r+=(.050-r)*cav*.82; g+=(.040-g)*cav*.82; b+=(.032-b)*cav*.82; ro+=(.74-ro)*cav*.7; me-=cav*.40; ln_=ss(.0085,.0055,ed)*ss(.0040,.0058,ed)*.55*wear; r*=1-ln_; g*=1-ln_*1.02; b*=1-ln_*1.05
            rs=ss(.66,.84,fbm(p0*17+sd,p1*17,p2*17,4))*wear*(m!=4)*ss(.9,.5,ao); r+=(.20-r)*rs*.45; g+=(.10-g)*rs*.45; b+=(.05-b)*rs*.45; ro+=(.74-ro)*rs*.6; me-=rs*.35
            tr=TRIM[i]
            if tr>0 and ed<tr:
                r,g,b=.80*lum+.02,.565*lum+.01,.235*lum; ro=.27+.16*n2; me=1.
                gl=ss(.0012,.0004,abs(ed-tr+.0014))+ss(.0011,.0004,abs(ed-.0062)); vv=0.
                if tr>.013 and VS[i]>=0:
                    a=VERSE.shape[0]; w=VERSE.shape[1]; yy=(ed-.0072)/(tr-.0096); 
                    if yy>0 and yy<1: xx=int(VS[i]/.0128*a)%w; vv=VERSE[int(yy*(a-1)),xx]
                else:
                    q=VS[i]/.0060; q=q-np.floor(q); 
                    if ed>.0062 and ed<tr-.0014 and VS[i]>=0: vv=ss(.16,.08,abs(q-.5-(ed-.5*(tr+.0048))*55))
                dk=min(1.,gl+vv)*.88; r*=1-dk*.86; g*=1-dk*.88; b*=1-dk*.86; ro+=dk*.35
        elif m==1:
            z,hid,on=mail(cu,cv,.0078,.00150); k=COL[i]; lum=.80+.22*hid+.35*(n1-.5)
            if on>0:
                r,g,b=k[0]*lum,k[1]*lum,k[2]*lum; ro=.33+.20*hid*wear+.12*n1; me=1.; rs=ss(.58,.80,fbm(p0*13+2,p1*13,p2*13,4))*wear*(.4+.6*hid); r+=(.21-r)*rs*.5; g+=(.115-g)*rs*.5; b+=(.065-b)*rs*.5; ro+=(.70-ro)*rs*.6; me-=rs*.30; oc=.66+.34*ss(-.0012,.0022,z)
            else: r,g,b=.030,.025,.021; ro=.90; me=.0; oc=.42
            cav=ss(.55,.15,ao)*.6; r*=1-cav*.6; g*=1-cav*.62; b*=1-cav*.65
        elif m==2 or m==6 or m==8:
            k=COL[i]; wv=tex(G,cu/.085,cv/.085); lum=.62+.56*n1+.20*(n2-.5)+.10*(wv-.5); fd=.10*ss(.5,.95,ao)*wear; r=k[0]*lum+fd*.10; g=k[1]*lum+fd*.075; b=k[2]*lum+fd*.06; ro=(.90-.08*wv) if m!=8 else .52+.25*n2; me=0.
            if m==2: t=Q[i,0]/qw; f=abs(t-np.floor(t)-.5)*2; d=ss(.80,1.,f)*.42; r*=1-d; g*=1-d; b*=1-d
            if em>-.0012:
                c=EMC[i]; a=ss(-.0008,.0010,em); th=.80+.24*n1+.13*np.sin(es/.0026*6.2832)*(em>.0035); er,eg,eb=c[0]*th,c[1]*th,c[2]*th
                if em<.0036: er,eg,eb=.52*th,.33*th,.105*th; ero=.42; em_=.55
                else: ero=.66; em_=0.
                if m==8: ero=.55; em_=0.; 
                if m==8 and em<.0036: er,eg,eb=c[0]*.62*th,c[1]*.60*th,c[2]*.55*th
                r+=(er-r)*a; g+=(eg-g)*a; b+=(eb-b)*a; ro+=(ero-ro)*a; me+=(em_-me)*a
            if m==8:
                sc=ss(.45,.9,tex(S,cu/.30+sd,cv/.30))+ss(.70,.80,fbm(p0*26,p1*26,p2*26,4))*.9*wear; sc=min(1.,sc); r+=(.17-r)*sc*.8; g+=(.115-g)*sc*.8; b+=(.07-b)*sc*.8; ro+=(.8-ro)*sc*.6
            st=ss(.60,.80,fbm(p0*7+11,p1*7,p2*7,4))*.35*wear; r*=1-st; g*=1-st*1.02; b*=1-st*1.05
            cav=ss(.6,.15,ao)*.55; r*=1-cav; g*=1-cav; b*=1-cav
        elif m==3 or m==5:
            k=COL[i]; lum=.62+.55*n1+.30*(n2-.5)+.12*(n3-.5); r,g,b=k[0]*lum,k[1]*lum,k[2]*lum; ro=.56+.22*n2; sc=ss(.3,.9,cvx)*(.3+.7*n2)*wear+ss(.004,.0008,ed)*.5*n2; sc=min(1.,sc); r+=(k[0]*1.9+.04-r)*sc*.55; g+=(k[1]*1.85+.03-g)*sc*.55; b+=(k[2]*1.8+.022-b)*sc*.55; ro+=(.72-ro)*sc*.4
            if m==3 and ed>.0045 and ed<.0068: s_=(cu+cv)/.0052; q=ss(.35,.55,abs(s_-np.floor(s_)-.5)*2); r+=(.34-r)*q*.75; g+=(.25-g)*q*.75; b+=(.15-b)*q*.75
            cav=ss(.6,.15,ao)*.6; r*=1-cav; g*=1-cav; b*=1-cav
        # mud splashed up from the ground, dust on everything low
        if mudy>0:
            q=ss(mudy,mudy*.30,p1+.16*(fbm(p0*11,p1*11,p2*11,4)-.5)*2); d=ss(.52,.70,.55*q+.45*n2+.14*(n3-.5))*ss(.0,.25,q)*wear; r+=(.105-r)*d*.88; g+=(.072-g)*d*.88; b+=(.044-b)*d*.88; ro+=(.93-ro)*d; me*=1-d*.95; 
            if d>.3: nx*=1-.5*d; ny*=1-.5*d; nx+=(n3-.5)*.5*d; ny+=(n2-.5)*.4*d
        q=1/np.sqrt(nx*nx+ny*ny+1); out_n[i,0]=nx*q; out_n[i,1]=ny*q; out_n[i,2]=q; out_c[i,0]=r; out_c[i,1]=g; out_c[i,2]=b; out_r[i,0]=(.30+.70*ao)*oc; out_r[i,1]=ro; out_r[i,2]=me; out_h[i]=h
@nb.njit(parallel=True,cache=True)
def mudmask(x,y,z):
    o=np.zeros(len(x))
    for i in nb.prange(len(x)):
        a=fbm(x[i]*13,y[i]*9,z[i]*13,4); q=ss(.79,.56,y[i]+(a-.5)*.22); o[i]=q*ss(.36,.62,.55*q+.45*fbm(x[i]*44,y[i]*44,z[i]*44,3))
    return o
def detail_maps(n=1024,seed=4):
    from PIL import Image,ImageDraw,ImageFilter
    rg=np.random.default_rng(seed); S=np.zeros((n,n),np.float32)
    for lay,(cnt,L,w,a) in enumerate(((160,(60,420),1,.55),(420,(12,110),1,.40),(14,(80,300),3,.9),(260,(4,20),2,.5))):
        im=Image.new('L',(n*3,n*3),0); d=ImageDraw.Draw(im)
        for _ in range(cnt):
            x,y=rg.random(2)*n+n; th=rg.normal(.6,.9) if lay!=2 else rg.random()*6.28; l=rg.uniform(*L); c=int(255*rg.uniform(.25,1)); dx,dy=np.cos(th)*l,np.sin(th)*l
            for ox in(-n,0,n):
                for oy in(-n,0,n): d.line([(x+ox,y+oy),(x+ox+dx*.5,y+oy+dy*.5+rg.normal(0,1)),(x+ox+dx,y+oy+dy)],fill=c,width=w)
        S=np.maximum(S,np.asarray(im.filter(ImageFilter.GaussianBlur(.7)).crop((n,n,2*n,2*n)),np.float32)/255*a)
    # twill weave
    y,x=np.mgrid[0:n,0:n]/n; k=24; u=(x*k)%1; v=(y*k)%1; iu=np.floor(x*k); iv=np.floor(y*k); over=((iu+iv)%4)<2; G=np.where(over,np.sin(np.pi*u)*(.75+.25*np.sin(np.pi*v)),np.sin(np.pi*v)*(.75+.25*np.sin(np.pi*u))*.8); G=G*(.85+.15*rg.random((k+1,k+1))[iv.astype(int),iu.astype(int)])
    return np.clip(S,0,1).astype(np.float32),G.astype(np.float32)
def verse(text,h=48):
    from PIL import Image,ImageDraw,ImageFont
    f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',int(h*.92)); w=int(f.getlength(text)); im=Image.new('L',(w,h),0); ImageDraw.Draw(im).text((0,-h*.10),text,fill=255,font=f); return (np.asarray(im,np.float32)/255)
