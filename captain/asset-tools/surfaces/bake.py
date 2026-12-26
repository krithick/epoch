"""Bake outfits, helmets, shields and weapons. usage: bake.py <body|helm|shield|weapon> <name> <outdir> [size]"""
import os; from bakelib import *
import paths; U=os.path.join(paths.PAINT,'still',''); Sx=paths.PLAIN
CH={'captain':dict(tex=U+'1_captain.glb',geo=Sx+'captain_sword.glb',steel=(.355,.365,.385),trim=1,wear=.80,cloth=(.205,.012,.015),emb=(.66,.55,.37),shape='cross',quilt=1),
 'knight':dict(voider=1,tex=U+'2_knight_in_plate.glb',geo=Sx+'knight.glb',steel=(.385,.395,.415),trim=1,wear=.50,cloth=None),
 'man_at_arms':dict(tex=U+'3_man-at-arms.glb',geo=Sx+'man_at_arms.glb',steel=(.29,.29,.30),trim=0,wear=1.,cloth=(.175,.016,.016),emb=(.55,.46,.32),shape='cross',quilt=1),
 'archer':dict(hood=(.225,.172,.112),tex=U+'4_archer.glb',geo=Sx+'archer.glb',steel=(.28,.28,.29),trim=0,wear=1.,cloth=(.165,.022,.019),quilt=1),
 'levy':dict(tex=U+'5_levy.glb',geo=Sx+'levy.glb',steel=(.26,.26,.27),trim=0,wear=1.15,cloth=(.285,.215,.130),quilt=1),
 'enemy_man_at_arms':dict(tex=U+'6_enemy_man-at-arms.glb',geo=Sx+'enemy_man_at_arms.glb',steel=(.25,.26,.28),trim=0,wear=1.,cloth=(.026,.058,.084),emb=(.62,.42,.10),shape='bend',bend=(-.045,1.140,.593,.805),quilt=1),
 'enemy_spearman':dict(tex=U+'7_enemy_spearman.glb',geo=Sx+'enemy_spearman.glb',steel=(.28,.28,.30),trim=0,wear=1.,cloth=(.030,.068,.094),quilt=1),
 'enemy_leader':dict(tex=U+'8_enemy_leader.glb',geo=Sx+'enemy_leader.glb',steel=(.085,.085,.098),trim=1,wear=.70,cloth=(.021,.020,.023),emb=(.60,.40,.10),shape='bend',bend=(-.067,1.111,.601,.799),quilt=1)}
def outfit(name,out,N=4096):
    t0=time.time(); o=CH[name]; g,b=body(o['tex']); ga,ba=body(o['geo']); sk=ga.j['skins'][ga.N[ga.name['body']]['skin']]; jn=[ga.N[i]['name'] for i in sk['joints']]; ib=ga.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); B0=np.linalg.inv(ib[jn.index('hips')]); sc=np.linalg.norm(B0[:3,0]); y0=ba['V'][:,1].min()
    V=(ba['V']-[0,y0,0])/sc; F=ba['F']; Nv=ba['N']/np.linalg.norm(ba['N'],axis=1,keepdims=True); dom=np.array(jn)[ba['J'][np.arange(len(V)),ba['W'].argmax(1)]]
    # --- welded components
    wi,Fw,E,nw,nc,fc=components(V,F)
    fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); ar=np.linalg.norm(fn,axis=1)/2; fn/=np.maximum(2*ar,1e-12)[:,None]
    # --- class and colour of every triangle from the old maps
    n0=b['mr'].shape[0]; w3=np.array([[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]]); uvs=np.einsum('sk,tkj->tsj',w3,b['uv'][b['F']]); xy=np.clip((uvs*n0).astype(int),0,n0-1); mr=np.median(b['mr'][xy[...,1],xy[...,0]].astype(float),1); col=np.median(b['base'][xy[...,1],xy[...,0]].astype(float),1); assert len(col)==len(F)
    cls=np.where(mr[:,2]>205,0,np.where(mr[:,2]>120,1,np.where(mr[:,1]>212,2,3))); ccol=np.zeros((nc,3)); ccls=np.zeros(nc,int); cen=np.zeros((nc,3)); cb=[None]*nc; vis_bone=dom[F[:,0]]
    for c in range(nc):
        m=np.flatnonzero(fc==c); ccls[c]=np.bincount(cls[m],ar[m],4).argmax(); q=col[m]; ccol[c]=np.median(q,0); cen[c]=(V[F[m]].mean(1)*ar[m][:,None]).sum(0)/max(ar[m].sum(),1e-9); u,k=np.unique(vis_bone[m],return_counts=True); cb[c]=u[k.argmax()]
    mat=ccls[fc].copy(); lin=s2l(ccol/255)*np.array([.86,.834,.817]); COL=lin[fc].copy(); trim=np.zeros(len(F)); torso={'hips','spine','spine2','chest','neck'}|{f'sk{i}{j}' for i in range(10) for j in range(3)}; info=[]
    for c in range(nc):
        m=fc==c; k=ccls[c]; bone=cb[c]; A=ar[m].sum()
        if k==0:
            r,g_,bl=ccol[c]; brass=r>bl*1.22 and r>60
            if brass: mat[m]=4; COL[m]=(.70,.47,.18)
            else:
                COL[m]=np.array(o['steel'])*(1. if A>.004 else .92)
                if o['trim'] and A>.012 and bone.startswith(('upper','fore','shoulder')): trim[m]=.0085
                if o['trim'] and .010<A<.06 and bone.startswith(('shin','thigh')) and .45<cen[c][1]<.62: trim[m]=.0085
                if o['trim'] and bone.startswith('fore') and .04<A<.06 and abs(cen[c][0])>.66: trim[m]=.022
                if o['trim'] and bone.startswith('fore') and A>.06: trim[m]=.010
        elif k==1: COL[m]=np.array((.31,.31,.325) if name!='enemy_leader' else (.15,.15,.165))*(1. if name!='levy' else .9)
        elif k==2:
            main_=bone in torso and A>.15 and np.ptp(V[F[m]].reshape(-1,3)[:,1])>.25 or (o['cloth'] and np.ptp(ccol[c])>38 and A>.03 and name not in('knight',))
            if name in('archer','levy','enemy_spearman') and A>.03 and (bone.startswith(('upper','fore','shoulder')) or bone in torso) and abs(ccol[c]-ccol[np.argmax(np.where(ccls==2,np.bincount(fc,ar,nc),0))]).sum()<60: main_=True
            if bone.startswith(('thigh','shin','foot')): main_=False
            if main_ and o['cloth']: COL[m]=o['cloth']; mat[m]=2
            else: COL[m]=np.maximum(lin[c]*(1.9 if not bone.startswith(('thigh','shin')) else 1.45),.018); mat[m]=2 if bone.startswith(('upper','fore','thigh')) and A>.05 else 6
        else: COL[m]=np.maximum(lin[c]*1.7,.02)
        if o.get('voider') and k==2 and A>.3 and bone in('chest','spine2') and cen[c][1]>1.2: COL[m]=(.30,.30,.315); mat[m]=1      # mail in the armpits, between breastplate and pauldron
        if o.get('hood') and A>.03 and k in(1,2) and cen[c][1]>1.42 and abs(cen[c][0])<.06 and bone in('chest','neck','head','spine2'): COL[m]=o['hood']; mat[m]=6      # the hood is a separate, undyed cloth
        info.append((c,round(float(A),4),int(k),str(bone)))
    # --- hidden faces get less texture
    ex=[]; 
    for nm in ('face','helm','helm_mesh','hair'):
        if nm in ga.name and 'mesh' in ga.N[ga.name[nm]]:
            for p in ga.j['meshes'][ga.N[ga.name[nm]]['mesh']]['primitives']: ex.append(((ga.acc(p['attributes']['POSITION']),ga.acc(p['indices'])[:,0].reshape(-1,3).astype(int)),nm))
    # face & hair share the skeleton but have their own bind scale
    TV=[V];TF=[F];of=len(V)
    for (v,f),nm in ex:
        s2=ga.j['skins'][ga.N[ga.name[nm]].get('skin',0)]; ib2=ga.acc(s2['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); jh=[ga.N[i]['name'] for i in s2['joints']].index('head'); hb=np.eye(4); hb2=np.linalg.inv(ib[jn.index('head')]); hb[:3,:3]=hb2[:3,:3]/sc; hb[:3,3]=(hb2[:3,3]-[0,y0,0])/sc; vv=(np.c_[v,np.ones(len(v))]@ib2[jh].T)@hb.T; TV.append(vv[:,:3]); TF.append(f+of); of+=len(v)
    TV=np.concatenate(TV); TF=np.concatenate(TF); scn=scene_of(TV,TF); ce=V[F].mean(1); open_=np.maximum(occl(scn,ce,fn,24,3.),occl(scn,ce,-fn,24,3.)*.8)
    for wq in((.6,.2,.2),(.2,.6,.2),(.2,.2,.6)): open_=np.maximum(open_,occl(scn,np.einsum('k,tkj->tj',wq,V[F]),fn,16,3.))
    hid=open_<.045; print(name,'hidden area',round(float(ar[hid].sum()/ar.sum()),2),round(time.time()-t0,1),'s')
    bone=vis_bone; armt=np.array([x.startswith(('upper','fore','hand','shoulder')) for x in bone]); legt=np.array([x.startswith(('thigh','shin','foot','toe')) for x in bone]); axis=np.where(armt[:,None],[[1.,0,0]],[[0,1.,0]])
    ank=V[np.char.startswith(dom,'shin')]; zl=ank[:,2].mean(); xl=np.abs(ank[:,0]).mean(); arm=V[np.char.startswith(dom,'fore')]; ya,za=arm[:,1].mean(),arm[:,2].mean(); tz=V[dom=='spine2'][:,2].mean() if (dom=='spine2').any() else 0.
    def region(P,ot):
        reg=np.where(armt[ot],1,np.where(legt[ot],2,0)); sg=np.sign(P[:,0]); ang=lambda P:np.where(reg==1,np.arctan2(P[:,2]-za,P[:,1]-ya),np.where(reg==2,np.arctan2(P[:,0]-sg*xl,P[:,2]-zl),np.arctan2(P[:,0]*.82,P[:,2]-tz))); return ang,np.where(reg==1,.056,np.where(reg==2,.075,.165)),np.where(reg==0,30,12),np.where(reg==1,np.hypot(P[:,2]-za,P[:,1]-ya),np.where(reg==2,np.hypot(P[:,0]-sg*xl,P[:,2]-zl),.17))
    emb=None; em=None
    if o.get('emb'):
        em=np.array([x in torso for x in bone])&(mat==2)&(COL==np.array(o['cloth'])).all(1)
        if o['shape']=='cross': emb=(lambda P:crossd(P[:,0],P[:,1]),lambda P:np.where((np.abs(P[:,1]-1.30)<.036)&(np.abs(P[:,0])>.03),P[:,0],P[:,1]))
        else: bx,by,dx,dy=o['bend']; emb=(lambda P:.036-np.abs((P[:,0]-bx)*dy-(P[:,1]-by)*dx),lambda P:P[:,0]*dx+P[:,1]*dy)
    big={c:(V[F[fc==c]].reshape(-1,3)[:,1].min(),V[F[fc==c]].reshape(-1,3)[:,1].max()) for c in range(nc) if ccls[c]==0 and cb[c].startswith(('shin','thigh','foot','toe'))}
    def keep(ec,pa,pb):
        k=np.ones(len(ec),bool); ym=(pa[:,1]+pb[:,1])/2
        for c,(lo,hi) in big.items():
            m=ec==c
            if hi-lo>.12: k[m]=(ym[m]>hi-.030)|(ym[m]<lo+.030)
        return k
    def hem(P,Nn,T,B,ot,AO,ed,oc,on,orr):   # road dust and mud on the lower tunic
        m=(mat[ot]==2)&(P[:,1]<.80)&~armt[ot]&~legt[ot]; P=P[m]; q=np.array([0.]); from mat import mudmask; d=mudmask(P[:,0],P[:,1],P[:,2])*o['wear']*.8; oc[m]=oc[m]*(1-d[:,None])+np.array([.085,.060,.038],np.float32)*d[:,None]
    r=bake(out,name+'_body',N,V,F,Nv,mat,COL,trim,wear=o['wear'],mudy=.46,hid=hid,occ=(TV,TF),axis=axis,region=region,emblem=emb,emb_col=o.get('emb'),emb_mask=em,edge_keep=keep,extra=hem)
    np.savez_compressed(f'{out}/{name}_body.npz',V=V.astype(np.float32),scale=sc,y0=y0,info=json.dumps(info),**r); print(name,'body done',round(time.time()-t0,1),'s')
def tri_class(b):
    n0=b['mr'].shape[0]; w3=np.array([[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]]); xy=np.clip((np.einsum('sk,tkj->tsj',w3,b['uv'][b['F']])*n0).astype(int),0,n0-1); return np.median(b['mr'][xy[...,1],xy[...,0]].astype(float),1),np.median(b['base'][xy[...,1],xy[...,0]].astype(float),1)
def helmet(name,out,N=2048):
    o=CH[name]; g,b=body(o['geo'],'helm'); V=b['V'].astype(float); sk=g.j['skins'][g.N[g.name['helm']]['skin']]; ib=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); s=np.linalg.norm(np.linalg.inv(ib[0])[:3,0]); V=V/s; F=b['F']; mr,col=tri_class(b); wi,Fw,E,nw,nc,fc=components(V,F); ar=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1)/2; mat=np.zeros(len(F),int); COL=np.zeros((len(F),3)); trim=np.zeros(len(F)); y1=V[:,1].min()
    for c in range(nc):
        m=fc==c; A=ar[m].sum(); r,me=np.median(mr[m,1]),np.median(mr[m,2]); cc=np.median(col[m],0)
        if me>205:
            brass=cc[0]>cc[2]*1.35 and cc[0]>70; 
            if brass or (o['trim'] and A<.0008): mat[m]=4; COL[m]=(.70,.47,.18)
            else: COL[m]=np.array(o['steel'])*(1.0 if A>.02 else .95); trim[m]=.0075 if o['trim'] and A>.05 else 0
        elif r>212: mat[m]=6; COL[m]=(.012,.011,.011) if cc.max()<45 else s2l(cc/255)*1.1
        else: mat[m]=3; COL[m]=np.maximum(s2l(cc/255)*1.1,.02)
    region=lambda P,ot:(lambda P:np.arctan2(P[:,0],P[:,2]),np.full(len(P),.105),np.full(len(P),16),np.hypot(P[:,0],P[:,2]))
    r=bake(out,name+'_helm',N,V,F,b['N'],mat,COL,trim,wear=o['wear'],region=region,ao_max=.25,max_cost=6.); np.savez_compressed(f'{out}/{name}_helm.npz',**r)
def item(name,it,out,N=2048):
    f,node={'captain_shield':('captain_sword','shield_mesh'),'levy_shield':('levy','shield_mesh'),'enemy_shield':('enemy_leader','shield_mesh')}.get(name,(name,it)); g,b=body(Sx+f+'.glb',node); t,r,s=g.rest(g.name[node]); V=(b['V']*s)@q2m(r).T+t; Nv=nrm(b['N']/s)@q2m(r).T; F=b['F']; mr,col=tri_class(b); wi,Fw,E,nw,nc,fc=components(V,F); ar=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1)/2; mat=np.zeros(len(F),int); COL=np.zeros((len(F),3)); trim=np.zeros(len(F)); emb=None; em=None; ec=None; fine=name.startswith(('captain','knight','enemy_leader')); axis=None; wear=.8 if fine else 1.1; ex=None
    if node=='shield_mesh':
        blue='enemy' in name; cz=V[F].mean(1)[:,2]; fnz=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])[:,2]
        for c in range(nc):
            m=fc==c; A=ar[m].sum(); me=np.median(mr[m,2])
            if A>.5: front=m&(fnz>0); back=m&(fnz<=0); mat[front]=8; COL[front]=(.025,.058,.082) if blue else (.215,.012,.014); mat[back]=5; COL[back]=(.115,.068,.036); em=front
            elif me>205: mat[m]=4 if (fine and A<.002) else 0; COL[m]=(.70,.47,.18) if (fine and A<.002) else (.36,.365,.38)
            else: mat[m]=3; COL[m]=(.14,.070,.034)
        if blue: emb=(lambda P:.050-np.abs((P[:,0]-.02)*.79-(P[:,1]-.03)*.61),lambda P:P[:,0]*.61+P[:,1]*.79); ec=(.60,.40,.10)
        else: emb=(lambda P:crossd(P[:,0],P[:,1],.115,.60,-.60,.60,.034,.010),lambda P:np.where((np.abs(P[:,1]-.115)<.04)&(np.abs(P[:,0])>.036),P[:,0],P[:,1])); ec=(.66,.55,.37)
    else:
        for c in range(nc):
            m=fc==c; v=V[F[m]].reshape(-1,3); me=np.median(mr[m,2]); A=ar[m].sum(); cc=np.median(col[m],0); L=np.ptp(v[:,1])
            if me>190:
                blade=L>.18 and np.ptp(v[:,0])<.03; mat[m]=7 if blade else 0; COL[m]=(.50,.51,.53) if blade else (.40,.405,.42)
                if fine and not blade and v[:,1].max()<.12: mat[m]=4; COL[m]=(.68,.45,.17)
            elif node=='bow_mesh' or L>.6 or it=='arrow_mesh': mat[m]=5; COL[m]=(.21,.115,.055) if A>.05 or it!='bow_mesh' else (.10,.05,.025)
            else: mat[m]=3; COL[m]=(.115,.055,.028)
        def ex(P,Nn,T,B,ot,AO,ed,oc,on,orr):
            m=mat[ot]==7; q=P[m]; hi=V[:,1].max(); w=np.ptp(V[F[mat==7]].reshape(-1,3)[:,2])/2 if (mat==7).any() else .02
            # bright whetted edge, darker fuller running two thirds of the blade
            e=np.clip((np.abs(q[:,2])/w-.72)/.2,0,1)*(np.abs(q[:,2])<w*1.2); f=np.clip((.30-np.abs(q[:,2])/w)/.10,0,1)*np.clip((hi*.66-q[:,1])/.03,0,1)*(np.ptp(V[:,1])<1.6); oc[m]=oc[m]*(1-.45*f[:,None])*(1+.25*e[:,None]); orr[m,1]=np.clip(orr[m,1]*(1-.35*e)+.10*f,.12,1); s=np.where(q[:,2]>0,1.,-1.)*np.clip(1-np.abs(np.abs(q[:,2])/w-.30)/.08,0,1)*np.clip((hi*.66-q[:,1])/.03,0,1)*.45*(np.ptp(V[:,1])<1.6); n=on[m]; n[:,0]+=s*T[m][:,2]; n[:,1]+=s*B[m][:,2]; on[m]=nrm(n)
    r=bake(out,(name if node=='shield_mesh' else f'{name}_{it.replace("_mesh","")}'),N,V,F,Nv,mat,COL,trim,wear=wear,emblem=emb,emb_col=ec,emb_mask=em,ao_max=.12,max_cost=8.,extra=ex); np.savez_compressed(f'{out}/{name if node=="shield_mesh" else name+"_"+it.replace("_mesh","")}.npz',**r)
if __name__=='__main__':
    k,nm,out=sys.argv[1:4]; N=int(sys.argv[4]) if len(sys.argv)>4 else None
    if k=='body': outfit(nm,out,N or 4096)
    elif k=='helm': helmet(nm,out,N or 2048)
    else: item(nm,k,out,N or 2048)
