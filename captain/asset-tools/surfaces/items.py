"""items.py : weapons, shields and helmets with our surfaces, under the game's own names and in its own frames -> weapons.glb, arms.glb, helms.glb in this folder"""
from g import *; from scipy.spatial import cKDTree; from PIL import Image; import sys,math
from body import Out
import paths; TX=paths.BIG; NX=paths.TX; B=paths.KIT; SRC=paths.PLAIN
def final(f,mesh,space):      # out of a finished soldier
    h=G(B+f+'.glb'); y=h.mesh(mesh)
    if space=='head': V=y['V']-[0,0,h.world(h.id['hips'])[2,3]-HIPZ]; N=y['NORMAL']; M=np.stack([h.world(h.id[n])[:3,:3]@y['ibm'][i][:3,:3] for i,n in enumerate(y['names'])]); N=np.einsum('vk,vkij,vj->vi',y['WEIGHTS_0'],M[y['JOINTS_0'].astype(int)],N)
    else: k=np.bincount(y['JOINTS_0'][:,0].astype(int)).argmax(); M=y['ibm'][k]; s=np.linalg.norm(M[:3,0]); V=y['POSITION']@M[:3,:3].T+M[:3,3]; N=y['NORMAL']@M[:3,:3].T/s
    return V,N/np.linalg.norm(N,axis=1,keepdims=True),y['TEXCOORD_0'],y['F'].astype(int)
def baked(f,node,shift=0):
    z=np.load(NX+(node if f=='helms_plain' else f'{f}_{node}')+'.npz',allow_pickle=True); g=G(SRC+f+'.glb'); m=g.mesh(node+'_mesh'); s=z['src']; return m['POSITION'][s]+shift,m['NORMAL'][s],z['uv'].astype(float),z['F'].astype(int)
_g=G(paths.ORIG+'captain.glb'); HIPZ=_g.world(_g.id['hips'])[2,3]; HEAD=np.load(SRC+'head.npy')
F=lambda f,m,t,sp='hand':(lambda:final(f,m,sp),TX+t); K=lambda f,n,t:(lambda:baked(f,n,HEAD if f=='helms_plain' else 0),NX+t)
SETS=dict(
 weapons=dict(arrow=F('archer','arrow_mesh','archer_arrow'),axe=F('man_at_arms','weapon_mesh','man_at_arms_weapon'),bow=F('archer','bow_mesh','archer_bow'),fancy=F('captain_sword','weapon_mesh','captain_sword_weapon'),knife=K('weapons_plain','knife','weapons_plain_knife'),long=F('captain_longsword','weapon_mesh','captain_longsword_weapon'),shield0=F('captain_sword','shield_mesh','captain_shield'),shield1=F('enemy_leader','shield_mesh','enemy_shield'),spear=F('levy','weapon_mesh','levy_weapon'),sword=K('weapons_plain','sword','weapons_plain_sword')),
 arms={**dict(bolt=F('captain_crossbow','bolt_mesh','captain_crossbow_bolt'),cross=F('captain_crossbow','weapon_mesh','captain_crossbow_weapon'),dagger=F('captain_daggers','weapon_mesh','captain_daggers_weapon')),**{n:K('arms_plain',n,'arms_plain_'+n) for n in('falchion','flail','flailball','great','halberd','hammer','hatchet','link','mace')}},
 helms=dict(helm_cap=K('helms_plain','helm_cap','helm_cap'),helm_nasal=K('helms_plain','helm_nasal','helm_nasal'),helm_great=F('enemy_man_at_arms','helm','enemy_man_at_arms_helm','head'),helm_kettle=F('archer','helm','archer_helm','head'),helm_plume=F('enemy_leader','helm','enemy_leader_helm','head'),helm_visor=F('knight','helm','knight_helm','head')))
SIZE=dict(shield0=(1024,512,512),shield1=(1024,512,512),arrow=(256,128,128),bolt=(256,128,128),link=(64,64,64),flailball=(256,256,128),knife=(512,512,256),dagger=(512,512,256),mace=(512,512,256),flail=(512,512,256),cross=(768,512,256),hatchet=(1024,512,256),falchion=(1024,512,256),helm_cap=(512,512,256),**{'helm_'+k:(1024,512,512) for k in('nasal','great','kettle','plume','visor')}); STD=(1024,1024,512)
def build(which):
    g=G(paths.ORIG+which+'.glb'); O=Out(); N=[];M=[];Mt=[];T=[];I=[]; tot=0
    for n,(get,tx) in SETS[which].items():
        i=g.id[n]; pr=g.j['meshes'][g.N[i]['mesh']]['primitives'][0]; at={k:g.acc(a) for k,a in pr['attributes'].items()}; W=g.world(i); X=at['POSITION']@W[:3,:3].T+W[:3,3]; XF=g.acc(pr['indices'],True).astype(int).reshape(-1,3); V,Nn,uv,Fa=get(); o_=(X.min(0)+X.max(0))/2-(V.min(0)+V.max(0))/2; V=V+(o_ if np.abs(o_).max()>.0012 else 0); d,j=cKDTree(X).query(V); d2,_=cKDTree(V).query(X)
        # cut the empty part of the picture away
        sz=SIZE.get(n,STD); ims=[Image.open(f'{tx}_{q}_{k}.png').convert('RGB') for k in('color','normal','orm') for q in ['hi' if sz[0]>=2048 else 'lo']]; S=ims[0].size[0]; um,vm=uv[:,0].max(),uv[:,1].max(); cu=min(1.,math.ceil(um*16+.12)/16); cv=min(1.,math.ceil(vm*16+.12)/16); uv=np.c_[uv[:,0]/cu,uv[:,1]/cv]; raw=[]
        for im,s,q in zip(ims,sz,(84,84,78)): im=im.crop((0,0,round(S*cu),round(S*cv))); im=im.resize((max(16,round(s*cu)),max(16,round(s*cv))),Image.LANCZOS); f=io.BytesIO(); im.save(f,'WEBP',quality=q,method=6); raw.append(f.getvalue())
        lo,hi=V.min(0),V.max(0); mid=(lo+hi)/2; sc=float((hi-lo).max()/2); Pq=np.rint((V-mid)/sc*32767).astype('<i2'); m=len(V); dt=[('P','<i2',4),('N','<i2',4),('U','<u2',2)]+([('C','u1',4)] if 'COLOR_0' in at else []); r=np.zeros(m,dtype=dt); r['P'][:,:3]=Pq; r['N'][:,:3]=np.rint(Nn*32767); r['U']=np.rint(np.clip(uv,0,1)*65535)
        if 'COLOR_0' in at: r['C']=np.rint(at['COLOR_0'][j]*255)
        ii=Fa.astype('<u2'); ai=O.acc(O.view(ii.tobytes(),34963),0,5123,'SCALAR',ii.size); vv=O.view(r.tobytes(),34962,r.dtype.itemsize); fd=r.dtype.fields; A=dict(POSITION=O.acc(vv,0,5122,'VEC3',m,True,(Pq.min(0),Pq.max(0))),NORMAL=O.acc(vv,fd['N'][1],5122,'VEC3',m,True),TEXCOORD_0=O.acc(vv,fd['U'][1],5123,'VEC2',m,True))
        if 'COLOR_0' in at: A['COLOR_0']=O.acc(vv,fd['C'][1],5121,'VEC4',m,True)
        k=len(I); I+=[dict(name=f'{n}_{q}',mimeType='image/webp',bufferView=O.view(x)) for q,x in zip(('col','nrm','orm'),raw)]; T+=[dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=k+q))) for q in range(3)]; Mt.append(dict(name=n,doubleSided=bool(g.j['materials'][pr['material']].get('doubleSided',False)),pbrMetallicRoughness=dict(baseColorTexture=dict(index=k),metallicRoughnessTexture=dict(index=k+2)),normalTexture=dict(index=k+1)))
        M.append(dict(name=n,primitives=[dict(attributes=A,indices=ai,material=len(Mt)-1)])); N.append(dict(name=n,mesh=len(M)-1,translation=mid.tolist(),scale=[sc]*3)); tot+=sum(map(len,raw))
        print(f'{n:12s} tris {len(XF)} -> {len(Fa)} | off by at most {max(d.max(),d2.max())*1000:.2f} mm | pictures {Image.open(io.BytesIO(raw[0])).size} {[round(len(x)/1024) for x in raw]} KB')
    J=json.dumps(dict(asset=dict(version='2.0',generator='asset team: items.py'),extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization'],extensionsRequired=['EXT_texture_webp','KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=list(range(len(N))))],nodes=N,meshes=M,materials=Mt,textures=T,images=I,samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],bufferViews=O.v,accessors=O.a,buffers=[dict(byteLength=len(O.b))]),separators=(',',':')).encode(); J+=b' '*(-len(J)%4); b=bytes(O.b)+b'\0'*(-len(O.b)%4); open(f'{which}.glb','wb').write(b'glTF'+struct.pack('<II',2,28+len(J)+len(b))+struct.pack('<I',len(J))+b'JSON'+J+struct.pack('<I',len(b))+b'BIN\0'+b); print('==',which,round((28+len(J)+len(b))/1e6,2),'MB')
if __name__=='__main__':
    for w in sys.argv[1:] or SETS: build(w)
