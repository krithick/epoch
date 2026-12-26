"""Generic: re-unwrap any mesh and bake procedural PBR maps (hi + lo resolution)."""
import sys,time,json,functools; print=functools.partial(print,flush=True)
from atlas import *; from mat import *; import xatlas; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree; from scipy.ndimage import distance_transform_edt
from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
VERSE_TXT='IESVS · AVTEM · TRANSIENS · PER · MEDIVM · ILLORVM · IBAT · ✠ · '
def s2l(c): c=np.asarray(c,float); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def hemi(n): i=np.arange(n)+.5; z=np.sqrt(1-i/n); r=np.sqrt(i/n); t=np.pi*(1+5**.5)*i; return np.stack([r*np.cos(t),r*np.sin(t),z],1)
def nrm(v): return v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-12)
def basis(N): a=np.where(np.abs(N[:,[1]])<.9,[[0,1.,0]],[[1.,0,0]]); t=nrm(np.cross(a,N)); return t,np.cross(N,t)
def occl(scene,P,N,n,mx=.6,off=.0006):
    t,b=basis(N); hit=np.zeros(len(P),np.float32); O=(P+N*off).astype(np.float32)
    for h in hemi(n): hit+=(scene.run(O,(t*h[0]+b*h[1]+N*h[2]).astype(np.float32),query='DISTANCE')>mx)
    return hit/n
_KEEP=[]
def scene_of(V,F): s=rtcs.EmbreeScene(); _KEEP.append(TriangleMesh(s,V[F].astype(np.float32))); return s
def weld(V): _,wi=np.unique(np.round(V*2e4).astype(np.int64),axis=0,return_inverse=True); return wi.ravel()
def components(V,F):
    wi=weld(V); Fw=wi[F]; E=np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]],Fw[:,[2,0]]]); n=wi.max()+1; nc,lab=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)),directed=False); return wi,Fw,E,n,nc,lab[Fw[:,0]]
def crossd(x,y,y0=1.300,top=1.412,bot=1.108,hw=.116,b0=.0235,b1=.0125):
    f=lambda t,L:b0+b1*np.clip(np.abs(t)/L,0,1)**2.2; v=np.minimum(f(y-y0,(top-bot)/2)-np.abs(x),np.minimum(top-y,y-bot)); h=np.minimum(f(x,hw)-np.abs(y-y0),hw-np.abs(x)); return np.maximum(v,h)
def save(out,nm,N,Y,X,c,n,r,mask):
    dist,idx=distance_transform_edt(~mask,return_indices=True); far=dist>24; idx=idx.astype(np.int32); del dist
    def im(a,fill): I=np.empty((N,N,3),np.float32); I[:]=fill; I[Y,X]=a; I=I[idx[0],idx[1]]; I[far]=fill; return I
    put(out,nm,im(c,(.2,.18,.16)),im(n,(0,0,1)),im(r,(1,.8,0)))
u8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8)
def put(out,nm,I,J,K,A=None):
    def one(s,I,J,K,A):
        J=J/np.maximum(np.linalg.norm(J,axis=2,keepdims=True),1e-6); C=u8(I) if A is None else np.dstack([u8(I),u8(A)]); Image.fromarray(C).save(f'{out}/{nm}_{s}_color.png',compress_level=3); Image.fromarray(u8(J*.5+.5)).save(f'{out}/{nm}_{s}_normal.png',compress_level=3); Image.fromarray(u8(K)).save(f'{out}/{nm}_{s}_orm.png',compress_level=3)
    h=lambda a:None if a is None else (a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4; one('hi',I,J,K,A); one('lo',h(I),h(J),h(K),h(A))
_D={}
def details():
    if not _D: _D['S'],_D['G']=detail_maps(); _D['V']=verse(VERSE_TXT)
    return _D['S'],_D['G'],_D['V']
def bake(out,nm,N,V,F,Nv,mat,COL,trim,wear=.8,mudy=0.,hid=None,occ=None,axis=None,region=None,emblem=None,emb_col=None,emb_mask=None,crease=52,edge_keep=None,ao_n=40,ao_max=.35,max_cost=5.,seeds=None,extra=None):
    """V verts (m), F tris, mat/COL/trim per triangle. axis(tri centre)->unit vector for chart alignment. region(P)->(angle fn,R,channels,radius)."""
    t0=time.time(); wi,Fw,E,nw,nc,fc=components(V,F); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); ar=np.linalg.norm(fn,axis=1)/2; fn/=np.maximum(2*ar,1e-12)[:,None]; hid=np.zeros(len(F),bool) if hid is None else hid; Nv=nrm(Nv)
    at=xatlas.Atlas(); HS=.30; parts=[]
    for h,sc_ in((~hid,1.),(hid,HS)):
        ids=np.flatnonzero(h)
        if len(ids)==0: continue
        u,inv=np.unique(F[ids],return_inverse=True); at.add_mesh((V[u]*sc_).astype(np.float32),inv.reshape(-1,3).astype(np.uint32),Nv[u].astype(np.float32)); parts.append((ids,u,sc_))
    co=xatlas.ChartOptions(); co.max_iterations=2; co.normal_deviation_weight=1.; co.roundness_weight=.01; co.straightness_weight=3.; co.normal_seam_weight=1.; co.max_cost=max_cost; po=xatlas.PackOptions(); po.resolution=N; po.padding=5; po.bilinear=True; po.rotate_charts=True; at.generate(co,po); W=max(at.width,at.height); tpu=at.texels_per_unit
    nF=[];nUV=[];src=[];chart=[];scv=[];tri=[];of=0;cof=0
    for mi,(ids,u,sc_) in enumerate(parts):
        vm,ix,uv=at[mi]; ca=np.asarray(at.get_mesh_vertex_assignment(mi)[1]).astype(np.int64); ca=np.where(ca>10**8,0,ca); nUV.append(uv*[at.width/W,at.height/W]); nF.append(ix.astype(np.int64)+of); src.append(u[vm]); chart.append(ca+cof); cof+=int(ca.max())+1; scv.append(np.full(len(vm),sc_)); tri.append(ids); of+=len(vm)
    nF,nUV,src,chart,scv,tri=map(np.concatenate,(nF,nUV,src,chart,scv,tri)); mpt=1/(tpu*N/W); print(f'  {nm}: charts {at.chart_count} use {at.utilization:.2f} px/cm {.01/mpt:.1f} (hi) {.005/mpt:.1f} (lo) verts {len(V)}->{len(src)} {time.time()-t0:.1f}s')
    T_,A_=raster(nUV*N,nF,N,1.0); Yg,Xg=np.nonzero(T_>=0); Yg=Yg.astype(np.int32); Xg=Xg.astype(np.int32); nT=len(Yg)
    p=V[src[nF]]; q=nUV[nF]*N; e1,e2=p[:,1]-p[:,0],p[:,2]-p[:,0]; d1,d2=q[:,1]-q[:,0],q[:,2]-q[:,0]; de=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; de=np.where(np.abs(de)<1e-9,1e-9,de); dPu=(e1*d2[:,[1]]-e2*d1[:,[1]])/de[:,None]; dPv=(e2*d1[:,[0]]-e1*d2[:,[0]])/de[:,None]
    fch=chart[nF[:,0]]; ncH=chart.max()+1; ax=np.broadcast_to([0,1.,0],(len(tri),3)) if axis is None else axis[tri]; gu=(dPu*ax).sum(1); gv=(dPv*ax).sum(1); wA=ar[tri]; th=np.arctan2(np.bincount(fch,gu*wA,ncH),np.bincount(fch,gv*wA,ncH)); c_,s_=np.cos(th),np.sin(th); tmm=mpt/np.where(scv[nF[:,0]]<1,HS,1.)
    # edges of every piece
    eu,inv,cnt=np.unique(np.sort(E,1),axis=0,return_inverse=True,return_counts=True); ft=np.tile(np.arange(len(F)),3); inv=inv.ravel(); od=np.argsort(inv,kind='stable'); st=np.r_[0,np.cumsum(cnt)]; f1=ft[od[st[:-1]]]; f2=np.where(cnt>1,ft[od[np.minimum(st[:-1]+1,len(od)-1)]],-1); cr=(cnt==1)|((f2>=0)&((fn[f1]*fn[f2]).sum(1)<np.cos(np.radians(crease)))); rep=np.zeros(nw,int); rep[wi]=np.arange(len(V)); ce_=np.flatnonzero(cr); ec=fc[f1[ce_]]; pa,pb=V[rep[eu[ce_,0]]],V[rep[eu[ce_,1]]]
    if edge_keep is not None: k=edge_keep(ec,pa,pb); ec,pa,pb=ec[k],pa[k],pb[k]
    cm=np.zeros(nc,int); cm[fc]=mat; trees={}
    for c in range(nc):
        k=np.flatnonzero(ec==c)
        if cm[c]==1 or len(k)==0: continue
        L=np.linalg.norm(pb[k]-pa[k],axis=1); n_=np.maximum(1,np.ceil(L/.0016).astype(int)); r_=np.repeat(np.arange(len(k)),n_); u_=np.concatenate([(np.arange(z)+.5)/z for z in n_]); pts=pa[k][r_]*(1-u_[:,None])+pb[k][r_]*u_[:,None]; trees[c]=(cKDTree(pts),pts)
    # occlusion on a coarser grid, curvature per vertex
    n4=N//4; ta,aa=raster(nUV*n4,nF,n4,1.0); yy,xx=np.nonzero(ta>=0); tt=ta[yy,xx]; a4=aa[yy,xx]; w4=np.c_[1-a4.sum(1),a4]; s4=src[nF[tt]]; P4=np.einsum('nk,nkj->nj',w4,V[s4]); N4=nrm(np.einsum('nk,nkj->nj',w4,Nv[s4])); oV,oF=occ if occ is not None else (V,F); scn=scene_of(oV,oF); G4=np.zeros((n4,n4),np.float32); G4[yy,xx]=occl(scn,P4,N4,ao_n,ao_max,.0012); idx=distance_transform_edt(ta<0,return_distances=False,return_indices=True); G4=G4[idx[0],idx[1]]; del idx,P4,N4,s4
    NW=np.zeros((nw,3)); np.add.at(NW,wi,Nv); NW=nrm(NW); VW=V[rep]; dn=NW[eu[:,1]]-NW[eu[:,0]]; dp_=VW[eu[:,1]]-VW[eu[:,0]]; kc=(dn*dp_).sum(1)/np.maximum((dp_**2).sum(1),1e-8); cvw=(np.bincount(eu[:,0],kc,nw)+np.bincount(eu[:,1],kc,nw))/np.maximum(np.bincount(eu[:,0],minlength=nw)+np.bincount(eu[:,1],minlength=nw),1)
    oc=np.zeros((nT,3),np.float32); on=np.zeros_like(oc); orr=np.zeros_like(oc); S,G,VR=details(); d=np.float64; de_=1.5e-4; wr=lambda z:(z+np.pi)%(2*np.pi)-np.pi; crad=None
    if region is not None:   # mean radius of every piece, for lettering
        smp=np.random.default_rng(1).integers(0,nT,min(nT,400000)); t=T_[Yg[smp],Xg[smp]]; a=A_[Yg[smp],Xg[smp]]; w=np.c_[1-a.sum(1),a]; ot=tri[t]; _,_,_,rad=region(np.einsum('nk,nkj->nj',w,V[src[nF[t]]]),ot)
        if rad is not None: crad=np.bincount(fc[ot],rad,nc)/np.maximum(np.bincount(fc[ot],minlength=nc),1)
    CH_=1500000
    for q0 in range(0,nT,CH_):
        sl=slice(q0,min(nT,q0+CH_)); Y,X=Yg[sl],Xg[sl]; t=T_[Y,X]; a=A_[Y,X].astype(d); w=np.c_[1-a.sum(1),a]; sv=src[nF[t]]; ot=tri[t]; tc=fc[ot]; Pp=np.einsum('nk,nkj->nj',w,V[sv]); Nn=nrm(np.einsum('nk,nkj->nj',w,Nv[sv])); Tt=dPu[t]; Tt=nrm(Tt-(Tt*Nn).sum(1,keepdims=True)*Nn); Bt=-dPv[t]; Bt=nrm(Bt-(Bt*Nn).sum(1,keepdims=True)*Nn-(Bt*Tt).sum(1,keepdims=True)*Tt); m_=len(t)
        ch=fch[t]; mm=tmm[t]; x=X+.5; y=Y+.5; ofx=(ch*7.31)%5.; C=np.stack([(x*c_[ch]-y*s_[ch])*mm+ofx,(x*s_[ch]+y*c_[ch])*mm+ofx*.7,c_[ch],s_[ch],s_[ch],-c_[ch]],1)
        ed=np.zeros((m_,3)); ed[:,0]=1.; order=np.argsort(tc,kind='stable'); bnd=np.searchsorted(tc[order],np.arange(nc+1))
        for c,(tr_,pts) in trees.items():
            ti=order[bnd[c]:bnd[c+1]]
            if len(ti)==0: continue
            dd,j=tr_.query(Pp[ti],distance_upper_bound=.03,workers=2); ok=np.isfinite(dd); jj=np.where(ok,j,0); gr=(Pp[ti]-pts[jj])/np.maximum(np.where(ok,dd,1),1e-6)[:,None]; gr[~ok]=0; ed[ti,0]=np.where(ok,dd,1.); ed[ti,1]=(gr*Tt[ti]).sum(1); ed[ti,2]=(gr*Bt[ti]).sum(1)
        if region is None: Q=np.zeros((m_,3)); QW=np.full(m_,.05); VS=np.full(m_,-1.)
        else:
            ang,R,nch,_=region(Pp,ot); an=ang(Pp); Q=np.stack([an*R,wr(ang(Pp+Tt*de_)-an)*R/de_,wr(ang(Pp+Bt*de_)-an)*R/de_],1); QW=2*np.pi*R/nch; VS=np.full(m_,-1.)
            if crad is not None: full=2*np.pi*crad[tc]; VS=(an+np.pi)*crad[tc]; flip=((Q[:,1]*-ed[:,2]-Q[:,2]*-ed[:,1])*np.sign((np.cross(Tt,Bt)*Nn).sum(1)))<0; VS=np.where(flip,full-VS,VS)   # lettering always reads the right way round
        M=mat[ot].astype(np.int64); EM=np.full((m_,3),-1.); ES=np.zeros((m_,3)); EMC=np.zeros((m_,3),np.float32)
        if emblem is not None:
            f,e_=emblem; k=np.flatnonzero(emb_mask[ot]) if emb_mask is not None else np.arange(m_); P0=Pp[k]; v=f(P0); EM[k,0]=v; EM[k,1]=(f(P0+Tt[k]*de_)-v)/de_; EM[k,2]=(f(P0+Bt[k]*de_)-v)/de_; es=e_(P0); ES[k,0]=es; clip=lambda z:np.where(np.abs(z)>3,0,z); ES[k,1]=clip((e_(P0+Tt[k]*de_)-es)/de_); ES[k,2]=clip((e_(P0+Bt[k]*de_)-es)/de_); EMC[k]=emb_col
        fx=np.clip(x/4-.5,0,n4-1.001); fy=np.clip(y/4-.5,0,n4-1.001); i0=fx.astype(int);j0=fy.astype(int);u=fx-i0;v=fy-j0; AO=np.clip(((G4[j0,i0]*(1-u)+G4[j0,i0+1]*u)*(1-v)+(G4[j0+1,i0]*(1-u)+G4[j0+1,i0+1]*u)*v)*1.12,0,1).astype(np.float32); CV=np.clip(np.einsum('nk,nk->n',w,cvw[wi][sv])/70.,0,1).astype(np.float32); seed=np.abs(np.sin(tc*12.9898)*43758.5453)%1*9; c1=np.zeros((m_,3),np.float32); n1=np.zeros_like(c1); r1=np.zeros_like(c1)
        shade(M,Pp,Tt,Bt,C,Q,ed,EM,ES,AO,CV,None,seed,trim[ot].astype(d),QW.astype(d),S,G,COL[ot].astype(d),EMC,mudy,wear,c1,n1,r1,np.zeros(m_,np.float32),VR,VS)
        if extra is not None: extra(Pp,Nn,Tt,Bt,ot,AO,ed,c1,n1,r1)
        oc[sl]=c1; on[sl]=n1; orr[sl]=r1
    Y,X=Yg,Xg
    oc=l2s(oc).astype(np.float32); save(out,nm,N,Y,X,oc,on,orr,T_>=0); print(f'  {nm} done {time.time()-t0:.1f}s'); return dict(src=src.astype(np.int32),F=nF.astype(np.int32),uv=nUV.astype(np.float32))
