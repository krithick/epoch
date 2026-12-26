"""the game's own packed files -> plain GLB (floats, PNG pictures) that my painter can read. helmets: moved to the head joint"""
from g import *; from paths import *; from PIL import Image; import sys
def pic(g,tex):
    t=g.j['textures'][tex]; s=t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source')); im=g.j['images'][s]; v=g.j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0); f=io.BytesIO(); Image.open(io.BytesIO(g.b[o:o+v['byteLength']])).convert('RGB').save(f,'PNG'); return f.getvalue()
def plain(src,out,names,shift=(0,0,0),rename=lambda n:n+'_mesh'):
    g=G(src); B=bytearray(); V=[];A=[];N=[];M=[];Mt=[];T=[];I=[]
    def view(raw):
        while len(B)%4: B.append(0)
        V.append(dict(buffer=0,byteOffset=len(B),byteLength=len(raw))); B.extend(raw); return len(V)-1
    def acc(a,ty,ct): a=np.ascontiguousarray(a); A.append(dict(bufferView=view(a.tobytes()),componentType=ct,type=ty,count=len(a),**({'min':a.min(0).tolist(),'max':a.max(0).tolist()} if ty=='VEC3' else {}))); return len(A)-1
    for n in names:
        i=g.id[n]; pr=g.j['meshes'][g.N[i]['mesh']]['primitives'][0]; at={k:g.acc(a) for k,a in pr['attributes'].items()}; W=g.world(i); P=(at['POSITION']@W[:3,:3].T+W[:3,3]-np.array(shift)).astype('<f4'); nn=at['NORMAL']@np.linalg.inv(W[:3,:3]); nn=(nn/np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)).astype('<f4'); F=g.acc(pr['indices'],True).astype('<u4').reshape(-1,1)
        m=g.j['materials'][pr['material']]; pb=m['pbrMetallicRoughness']; tx=[pb['baseColorTexture']['index'],pb['metallicRoughnessTexture']['index']]; ti=[]
        for t in tx: I.append(dict(mimeType='image/png',bufferView=view(pic(g,t)))); T.append(dict(source=len(I)-1)); ti.append(len(T)-1)
        Mt.append(dict(name=n,pbrMetallicRoughness=dict(baseColorTexture=dict(index=ti[0]),metallicRoughnessTexture=dict(index=ti[1])))); M.append(dict(primitives=[dict(attributes=dict(POSITION=acc(P,'VEC3',5126),NORMAL=acc(nn,'VEC3',5126),TEXCOORD_0=acc(at['TEXCOORD_0'].astype('<f4'),'VEC2',5126)),indices=acc(F,'SCALAR',5125),material=len(Mt)-1)])); N.append(dict(name=rename(n),mesh=len(M)-1))
    j=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(N))))],nodes=N,meshes=M,materials=Mt,textures=T,images=I,bufferViews=V,accessors=A,buffers=[dict(byteLength=len(B))]); J=json.dumps(j).encode(); J+=b' '*(-len(J)%4); b=bytes(B)+b'\0'*(-len(B)%4); open(out,'wb').write(b'glTF'+struct.pack('<II',2,28+len(J)+len(b))+struct.pack('<I',len(J))+b'JSON'+J+struct.pack('<I',len(b))+b'BIN\0'+b); print(out,[n['name'] for n in N])
if __name__=='__main__':
    c=G(ORIG+'captain.glb'); head=c.world(c.id['head'])[:3,3]; print('head joint',head.round(4)); np.save('head.npy',head)
    plain(ORIG+'arms.glb',PLAIN+'arms_plain.glb',['falchion','flail','flailball','great','halberd','hammer','hatchet','link','mace']); plain(ORIG+'weapons.glb',PLAIN+'weapons_plain.glb',['knife','sword','fancy','long','spear','axe','bow','arrow','shield0','shield1']); plain(ORIG+'helms.glb',PLAIN+'helms_plain.glb',['helm_cap','helm_nasal','helm_great','helm_kettle'],head)
