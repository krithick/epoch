"""The cross-section of the arm as data: which tissue lies where at this height, in centimetres.
   X = lateral (away from the ribs), Y = anterior (the biceps side). Right arm, junction of the middle and lower third of the upper arm.
   Drawn by hand from general anatomical knowledge (order and position of the parts), not traced from any picture: our own work."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
def ring(tab):
    """closed smooth radius function from {angle in degrees: value}; 0 = lateral, 90 = anterior, 180 = medial, 270 = posterior"""
    a=np.radians(sorted(tab)); v=np.array([tab[k] for k in sorted(tab)],float); c=CubicSpline(np.r_[a,a[0]+2*np.pi],np.r_[v,v[0]],bc_type='periodic'); return lambda t:c(np.mod(np.asarray(t)-a[0],2*np.pi)+a[0])
SKIN=ring({0:4.85,30:4.95,60:5.22,90:5.42,120:5.28,150:4.98,180:4.80,210:4.96,240:5.24,270:5.36,300:5.28,330:5.04})   # outer edge of the skin
DERMIS=.19                                                                                                               # thickness of the skin (real: 0.12 to 0.18)
FAT=ring({0:.34,45:.40,90:.24,135:.28,170:.50,200:.36,240:.44,270:.52,300:.48,330:.40})                                  # fat under the skin
BONE_C=(.35,.15); BONE=ring({0:1.20,45:1.06,90:1.12,135:1.04,180:1.16,225:1.02,270:.98,315:1.03}); CANAL=ring({0:.60,90:.52,180:.58,270:.50})
MUSCLES={ # closed outlines, points in cm
 'biceps':[(2.6,2.25),(2.95,2.95),(2.35,3.85),(1.0,4.62),(-.6,4.72),(-2.1,4.1),(-2.95,3.15),(-2.85,2.4),(-1.9,2.2),(-.5,2.4),(1.0,2.4),(2.0,2.15)],
 'brachialis':[(3.6,1.75),(2.75,2.0),(1.5,2.1),(.2,2.12),(-1.3,1.95),(-2.3,1.72),(-2.5,1.15),(-1.8,.55),(-.95,.4),(-.55,1.0),(.3,1.4),(1.25,1.15),(1.7,.35),(2.4,-.02),(3.35,.2),(3.95,.9)],
 'triceps_lateral':[(4.2,-.45),(4.22,-1.5),(3.65,-2.8),(2.45,-3.9),(1.15,-4.4),(.65,-3.6),(.95,-2.6),(1.7,-1.72),(2.35,-1.1),(3.2,-.8)],
 'triceps_medial':[(1.55,-.55),(1.1,-.98),(.3,-1.0),(-.5,-.75),(-.95,-.15),(-1.7,.12),(-2.6,-.15),(-3.0,-.7),(-2.55,-1.5),(-1.4,-2.1),(-.2,-2.5),(.7,-2.3),(1.5,-1.55),(2.1,-.95)],
 'triceps_long':[(-3.45,-1.0),(-4.0,-1.7),(-3.7,-2.9),(-2.6,-4.05),(-1.1,-4.55),(.2,-4.55),(.35,-3.6),(-.2,-2.85),(-1.5,-2.4),(-2.75,-1.75)]}
RETRACT={'biceps':-2.6,'brachialis':.6,'triceps_lateral':-.6,'triceps_medial':1.0,'triceps_long':-1.4}   # mm: how far each muscle pulls back (-) or stands out (+) after the cut; the biceps is not fixed to the bone here, so it pulls back most
TENDON=[(-1.35,-4.38),(0,-4.72),(1.35,-4.30),(1.2,-4.06),(0,-4.44),(-1.2,-4.14)]
# round things: name, x, y, radius, wall
PIPES=[('artery','brachial artery',-3.08,1.36,.25,.075),('vein','brachial vein 1',-2.70,1.12,.15,.035),('vein','brachial vein 2',-3.36,1.02,.17,.035),('vein','basilic vein',-4.22,.80,.21,.035),('vein','cephalic vein',3.02,3.42,.18,.035),
 ('artery','superior ulnar collateral artery',-3.12,.22,.085,.03),('artery','radial collateral artery',2.42,-.42,.085,.03),
 ('nerve','median nerve',-3.52,1.72,.24,0),('nerve','ulnar nerve',-3.42,-.12,.20,0),('nerve','radial nerve',2.80,-.52,.21,0),('nerve','musculocutaneous nerve',.35,2.27,.10,0),('nerve','medial cutaneous nerve of the forearm',-4.30,1.36,.07,0),('nerve','posterior cutaneous nerve of the forearm',3.95,.02,.07,0)]
HALF=6.6          # the square picture reaches from -HALF to +HALF cm
def grid(n):
    x=(np.arange(n)+.5)/n*2*HALF-HALF; return np.meshgrid(x,-x)      # columns = lateral, rows = anterior at the top
def noise(n,cell,seed,oct=1,m=None):
    """smooth noise, about -1..1; cell = size of a lump in pixels"""
    r=np.random.default_rng(seed); m=m or n; o=np.zeros((n,m),np.float32); a=1.; t=0
    for k in range(oct):
        c=max(cell/2**k,1.5); g=r.standard_normal((int(n/c)+4,int(m/c)+4)); yy,xx=np.mgrid[0:n,0:m].astype(np.float32); o+=a*ndi.map_coordinates(g,[yy/c+1,xx/c+1],order=3 if cell>4 else 1,mode='reflect').astype(np.float32); t+=a*a; a*=.55
    return o/np.sqrt(t)*1.15
def smooth(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def closed(P,n=16):
    P=np.array(P,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[P,P[:1]],axis=0),axis=1))]; c=CubicSpline(d,np.r_[P,P[:1]],bc_type='periodic'); return c(np.linspace(0,d[-1],len(P)*n,endpoint=False))
def sdist(poly,n):
    """signed distance in cm, positive inside"""
    im=Image.new('L',(n,n)); s=n/(2*HALF); ImageDraw.Draw(im).polygon([((x+HALF)*s,(HALF-y)*s) for x,y in poly],fill=1); m=np.array(im)>0; return ((ndi.distance_transform_edt(m)-ndi.distance_transform_edt(~m))/s).astype(np.float32)
def cells(X,Y,size,seed,area=HALF):
    """irregular cells: (distance to the cell border in cm, number of the cell)"""
    r=np.random.default_rng(seed); k=int(2*area/size); gx,gy=np.meshgrid(np.arange(k),np.arange(k)); P=np.stack([(gx.ravel()+.5+(gy.ravel()%2)*.5)*size-area,(gy.ravel()+.5)*size-area],1)+r.uniform(-.42,.42,(k*k,2))*size; d,i=cKDTree(P).query(np.stack([X.ravel(),Y.ravel()],1),k=2,workers=1); return ((d[:,1]-d[:,0])/2).reshape(X.shape).astype(np.float32),i[:,0].reshape(X.shape)
def layout(n=1240,seed=4):
    """everything the painter and the modeller need to know about the section, on an n x n grid"""
    X,Y=grid(n); px=n/(2*HALF); w1,w2=noise(n,1.1*px,seed),noise(n,1.1*px,seed+1); w3,w4=noise(n,.28*px,seed+2),noise(n,.28*px,seed+3); Xw,Yw=X+.07*w1+.018*w3,Y+.07*w2+.018*w4
    th=np.arctan2(Y,X); r=np.hypot(X,Y); skin=SKIN(th)-r; dm=skin-DERMIS-.02*w3; fat=dm-FAT(th)*(1+.10*w1); bx,by=Xw-BONE_C[0],Yw-BONE_C[1]; bt=np.arctan2(by,bx); br=np.hypot(bx,by); bone=BONE(bt)-br; canal=CANAL(bt)*(1+.05*w3)-br
    s=lambda P:ndi.map_coordinates(sdist(closed(P),n),[(HALF-Yw)*px-.5,(Xw+HALF)*px-.5],order=1,mode='nearest'); names=list(MUSCLES); D=np.stack([s(MUSCLES[k]) for k in names]); o=np.sort(D,0); own=D.argmax(0); d1,d2=o[-1],o[-2]; edge=np.minimum(np.minimum(d1+.035,(d1-d2)/2),np.minimum(fat-.03,-bone-.05)); muscle=np.where(edge>0,own+1,0)
    ten=s(TENDON); return dict(n=n,px=px,X=X,Y=Y,Xw=Xw,Yw=Yw,th=th,skin=skin,dermis=dm,fascia=fat,bone=bone,canal=canal,muscle=muscle,edge=edge,tendon=ten,names=names)
def relief(L):
    """slow height of the cut face in mm (goes into the mesh); + = out of the arm"""
    n=L['n']; e=L['edge']; h=np.full((n,n),-1.6,np.float32); m=L['muscle']
    for i,k in enumerate(L['names']): q=m==i+1; h[q]=(1.35*RETRACT[k]+3.4*(1-np.exp(-e/.42))-1.4)[q]
    f=(L['fascia']<.03)&(L['skin']>0); h[f]=-.9; q=(L['dermis']<0)&(L['skin']>0); h[q]=-1.5-1.2*np.clip(1-L['skin'][q]/DERMIS,0,1); h[L['bone']>-.06]=0
    h=np.where(L['skin']>0,h,-2.7); return ndi.gaussian_filter(h,L['px']*.055)+.55*noise(n,L['px']*1.0,77)
