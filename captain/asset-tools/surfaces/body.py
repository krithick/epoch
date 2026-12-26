"""body.py : one of our upgraded soldiers -> a body in exactly the format the game loads (same skeleton, same rest pose, same colour channels), plus finger and shoulder helper joints.
usage: body.py <game name> <our soldier> <out.glb> [colour size] [normal size] [orm size]"""
import sys,io; from g import *; from scipy.spatial import cKDTree; from PIL import Image
from paths import *; A=GAME; B=KIT
def m2q(m):
    K=np.array([[m[0,0]-m[1,1]-m[2,2],0,0,0],[m[0,1]+m[1,0],m[1,1]-m[0,0]-m[2,2],0,0],[m[0,2]+m[2,0],m[1,2]+m[2,1],m[2,2]-m[0,0]-m[1,1],0],[m[2,1]-m[1,2],m[0,2]-m[2,0],m[1,0]-m[0,1],m[0,0]+m[1,1]+m[2,2]]])/3; w,v=np.linalg.eigh(K); return v[:,-1]
class Out:
    def __init__(s): s.b=bytearray(); s.v=[]; s.a=[]
    def view(s,raw,target=None,stride=None):
        while len(s.b)%4: s.b.append(0)
        o=dict(buffer=0,byteOffset=len(s.b),byteLength=len(raw)); s.b+=raw
        if target: o['target']=target
        if stride: o['byteStride']=stride
        s.v.append(o); return len(s.v)-1
    def acc(s,view,off,ct,ty,n,norm=False,mm=None):
        o=dict(bufferView=view,byteOffset=off,componentType=ct,type=ty,count=n)
        if norm: o['normalized']=True
        if mm is not None: o['min'],o['max']=[x.tolist() for x in mm]
        s.a.append(o); return len(s.a)-1
def webp(raw,size,q,lossless=False):
    im=Image.open(io.BytesIO(raw)).convert('RGB'); im=im.resize((size,size),Image.LANCZOS) if im.size[0]!=size else im; f=io.BytesIO(); im.save(f,'WEBP',quality=q,method=6); return f.getvalue()
def image(h,tex): im=h.j['images'][h.j['textures'][tex]['source']]; v=h.j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0); return h.b[o:o+v['byteLength']]
def make(a,b,out,sizes=(2048,2048,1024),q=(82,86,78),orig=None):
    g=G((orig or A)+a+'.glb'); h=G(B+b+'.glb'); x=g.mesh('body'); y=h.mesh('body'); dz=h.world(h.id['hips'])[2,3]-g.world(g.id['hips'])[2,3]; V=y['V']-[0,0,dz]
    nrm=lambda V,F:(lambda n:n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12))(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]))
    # which triangle of ours is which of the game's: by its middle and the way it faces
    tx=np.c_[x['V'][x['F']].mean(1),nrm(x['V'],x['F'])*.02]; ty=np.c_[V[y['F']].mean(1),nrm(V,y['F'])*.02]; d,t=cKDTree(tx).query(ty); col=np.zeros((len(V),4)); seen=np.zeros(len(V),bool); off=0.
    for k in range(3):
        vi=y['F'][:,k]; c=x['F'][t]; D=np.linalg.norm(x['V'][c]-V[vi][:,None],axis=2); j=D.argmin(1); off=max(off,float(D.min(1).max())); u=c[np.arange(len(c)),j]; col[vi]=x['COLOR_0'][u]; seen[vi]=True
    # joints: the game's, then ours that the body really uses
    used=[y['names'][i] for i in np.unique(y['JOINTS_0'][y['WEIGHTS_0']>0].astype(int))]; extra=[n for n in y['names'] if n in used and n not in x['names']]; names=x['names']+extra; ix={n:i for i,n in enumerate(names)}
    lut=np.array([ix.get(n,0) for n in y['names']]); J=lut[y['JOINTS_0'].astype(int)]; W=y['WEIGHTS_0']/y['WEIGHTS_0'].sum(1,keepdims=True); J[W<=0]=0
    w8=np.floor(W*255).astype(int); r=255-w8.sum(1); o=np.argsort(-(W*255-w8),1)
    for k in range(4): w8[np.arange(len(W)),o[:,k]]+=(r>k)
    assert (w8.sum(1)==255).all()
    N=[dict(n) for n in g.N]; idx={n.get('name'):i for i,n in enumerate(N)}; shift=np.eye(4); shift[2,3]=-dz; WM={n:g.world(g.id[n]) for n in x['names']}
    for n in extra:
        p=h.N[h.par[h.id[n]]]['name']; M=shift@h.world(h.id[n]); L=np.linalg.inv(WM[p])@M; R=L[:3,:3]/np.linalg.norm(L[:3,:3],axis=0); WM[n]=M; N.append(dict(name=n,translation=np.round(L[:3,3],6).tolist(),rotation=np.round(m2q(R),7).tolist())); idx[n]=len(N)-1; N[idx[p]].setdefault('children',[]); N[idx[p]]['children']=N[idx[p]]['children']+[idx[n]]
    lo,hi=V.min(0),V.max(0); mid=(lo+hi)/2; sc=float((hi-lo).max()/2); Dq=np.diag([sc,sc,sc,1.]); Dq[:3,3]=mid; Pq=np.rint((V-mid)/sc*32767).astype('<i2')
    # normals of ours are in the same rest space (the bind has no turn)
    Mn=np.stack([(shift@h.world(h.id[n]))[:3,:3]@y['ibm'][y['names'].index(n)][:3,:3] for n in y['names']]); Jw=y['JOINTS_0'].astype(int); nn=np.einsum('vk,vkij,vj->vi',W,Mn[Jw],y['NORMAL']); nn/=np.linalg.norm(nn,axis=1,keepdims=True)
    uv=y['TEXCOORD_0']; assert uv.min()>=-1e-4 and uv.max()<=1.0001,(uv.min(),uv.max())
    n=len(V); rec=np.zeros(n,dtype=[('J','u1',4),('P','<i2',4),('N','<i2',4),('U','<u2',2),('C','u1',4),('W','u1',4)]); rec['J']=J; rec['P'][:,:3]=Pq; rec['N'][:,:3]=np.rint(nn*32767); rec['U']=np.rint(np.clip(uv,0,1)*65535); rec['C']=np.rint(col*255); rec['W']=w8
    O=Out(); F=y['F'].astype('<u2' if n<65536 else '<u4'); vi=O.view(F.tobytes(),34963); ai=O.acc(vi,0,5123 if n<65536 else 5125,'SCALAR',F.size)
    vv=O.view(rec.tobytes(),34962,rec.dtype.itemsize); f=rec.dtype.fields; at=dict(JOINTS_0=O.acc(vv,f['J'][1],5121,'VEC4',n),POSITION=O.acc(vv,f['P'][1],5122,'VEC3',n,True,(Pq.min(0),Pq.max(0))),NORMAL=O.acc(vv,f['N'][1],5122,'VEC3',n,True),TEXCOORD_0=O.acc(vv,f['U'][1],5123,'VEC2',n,True),COLOR_0=O.acc(vv,f['C'][1],5121,'VEC4',n,True),WEIGHTS_0=O.acc(vv,f['W'][1],5121,'VEC4',n,True))
    ib=np.stack([(np.linalg.inv(WM[k])@Dq).T for k in names]).astype('<f4'); ab=O.acc(O.view(ib.tobytes()),0,5126,'MAT4',len(names))
    m=h.j['materials'][y['mat']]; pb=m['pbrMetallicRoughness']; T=[('nrm',m['normalTexture']['index'],sizes[1],q[1]),('col',pb['baseColorTexture']['index'],sizes[0],q[0]),('orm',pb['metallicRoughnessTexture']['index'],sizes[2],q[2])]; ims=[]
    for nm,tex,sz,qq in T: raw=webp(image(h,tex),sz,qq); ims.append(dict(name=f'{a}_{nm}',mimeType='image/webp',bufferView=O.view(raw)))
    bi=idx['body']; N[bi]=dict(name='body',mesh=0,skin=0)
    j=dict(asset=dict(version='2.0',generator='asset team: body.py'),extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization'],extensionsRequired=['EXT_texture_webp','KHR_mesh_quantization'],scene=0,scenes=g.j['scenes'],nodes=N,skins=[dict(joints=[idx[k] for k in names],inverseBindMatrices=ab,skeleton=idx['hips'])],meshes=[dict(name='body',primitives=[dict(attributes=at,indices=ai,material=0)])],
      materials=[dict(name=a,doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=1),metallicRoughnessTexture=dict(index=2)),normalTexture=dict(index=0,scale=m['normalTexture'].get('scale',1)))],textures=[dict(extensions=dict(EXT_texture_webp=dict(source=i)),sampler=0) for i in range(3)],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],images=ims,bufferViews=O.v,accessors=O.a,buffers=[dict(byteLength=len(O.b))])
    J_=json.dumps(j,separators=(',',':')).encode(); J_+=b' '*(-len(J_)%4); b_=bytes(O.b)+b'\0'*(-len(O.b)%4); open(out,'wb').write(b'glTF'+struct.pack('<II',2,28+len(J_)+len(b_))+struct.pack('<I',len(J_))+b'JSON'+J_+struct.pack('<I',len(b_))+b'BIN\0'+b_)
    print(a,'<-',b,'| verts',n,'| joints',len(names),'| points found within %.2f mm, all coloured: %s'%(off*1000,seen.all()),'|',round((28+len(J_)+len(b_))/1e6,2),'MB, pictures',[round(O.v[i['bufferView']]['byteLength']/1024) for i in ims],'KB')
if __name__=='__main__': a=sys.argv; make(a[1],a[2],a[3],tuple(int(k) for k in a[4:7]) if len(a)>6 else (2048,2048,1024))
