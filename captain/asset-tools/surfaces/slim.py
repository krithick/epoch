"""slim.py : the pictures of a finished body again from the painted originals, in another size or quality; nothing else in the file changes.
usage: slim.py <game name> <kit soldier> <in.glb> <out.glb> nrm=1536:84 col=2048:80 orm=1024:78"""
import sys,io,json,struct; from g import *; from paths import KIT; from PIL import Image
from body import webp
def image(h,tex):
    t=h.j['textures'][tex]; s=t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source')); v=h.j['bufferViews'][h.j['images'][s]['bufferView']]; o=v.get('byteOffset',0); return h.b[o:o+v['byteLength']]
def slim(kit,src,out,want):
    b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); d=b[28+n:]; h=G(kit); mat=h.j['materials'][h.mesh('body')['mat'] if 0 else [p['material'] for m in h.j['meshes'] if m.get('name','').startswith('body') for p in m['primitives']][0]]; pb=mat['pbrMetallicRoughness']; T=dict(nrm=mat['normalTexture']['index'],col=pb['baseColorTexture']['index'],orm=pb['metallicRoughnessTexture']['index']); new={}
    for i,im in enumerate(j['images']):
        k=im['name'].split('_')[-1]
        if k in want: new[im['bufferView']]=webp(image(h,T[k]),*want[k])
    B=bytearray()
    for i,v in enumerate(j['bufferViews']):
        while len(B)%4: B.append(0)
        raw=new.get(i,d[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]); v['byteOffset']=len(B); v['byteLength']=len(raw); B+=raw
    while len(B)%4: B.append(0)
    j['buffers'][0]['byteLength']=len(B); J=json.dumps(j,separators=(',',':')).encode(); J+=b' '*(-len(J)%4); open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B)); return len(b),28+len(J)+len(B)
if __name__=='__main__':
    want={a.split('=')[0]:tuple(int(x) for x in a.split('=')[1].split(':')) for a in sys.argv[5:]}; print(sys.argv[1],*slim(KIT+sys.argv[2]+'.glb',sys.argv[3],sys.argv[4],want))
