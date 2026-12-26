"""paint the pieces that none of the 14 soldiers carried. usage: paint.py item <file> <node> | helm <node>"""
import sys; import paths
from bakelib import *; import bake as BK
OUT=paths.TX.rstrip('/')
def helm(node,N=2048,steel=(.30,.30,.315),wear=1.):
    g,b=body(paths.PLAIN+'helms_plain.glb',node); V=b['V'].astype(float); F=b['F']; mr,col=BK.tri_class(b); wi,Fw,E,nw,nc,fc=components(V,F); ar=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1)/2; mat=np.zeros(len(F),int); COL=np.zeros((len(F),3)); trim=np.zeros(len(F))
    for c in range(nc):
        m=fc==c; A=ar[m].sum(); r,me=np.median(mr[m,1]),np.median(mr[m,2]); cc=np.median(col[m],0)
        if me>205:
            if cc[0]>cc[2]*1.35 and cc[0]>70: mat[m]=4; COL[m]=(.70,.47,.18)
            else: COL[m]=np.array(steel)*(1.0 if A>.02 else .95)
        elif r>212: mat[m]=6; COL[m]=s2l(cc/255)*1.1
        else: mat[m]=3; COL[m]=np.maximum(s2l(cc/255)*1.1,.02)
    region=lambda P,ot:(lambda P:np.arctan2(P[:,0],P[:,2]),np.full(len(P),.105),np.full(len(P),16),np.hypot(P[:,0],P[:,2]))
    nm=node.replace('_mesh',''); r=bake(OUT,nm,N,V,F,b['N'],mat,COL,trim,wear=wear,region=region,ao_max=.25,max_cost=6.); np.savez_compressed(f'{OUT}/{nm}.npz',**r)
if sys.argv[1]=='item': BK.item(sys.argv[2],sys.argv[3],OUT,2048)
else: helm(sys.argv[2])
