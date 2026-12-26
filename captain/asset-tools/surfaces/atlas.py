"""Rasterise a UV atlas back to 3D: per-texel triangle + barycentrics, with numba."""
from glb import *; import numba as nb, io; from PIL import Image
@nb.njit(cache=True)
def raster(uv,F,N,pad):
    T=np.full((N,N),-1,np.int32); A=np.zeros((N,N,2),np.float32)
    for t in range(len(F)):
        x0,y0=uv[F[t,0]]; x1,y1=uv[F[t,1]]; x2,y2=uv[F[t,2]]; d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-12: continue
        a=max(0,int(np.floor(min(x0,x1,x2)-pad))); b=min(N-1,int(np.ceil(max(x0,x1,x2)+pad))); c=max(0,int(np.floor(min(y0,y1,y2)-pad))); e=min(N-1,int(np.ceil(max(y0,y1,y2)+pad))); s=abs(d); m0=pad*np.hypot(x2-x1,y2-y1)/s; m1=pad*np.hypot(x2-x0,y2-y0)/s; m2=pad*np.hypot(x1-x0,y1-y0)/s
        for y in range(c,e+1):
            for x in range(a,b+1):
                px=x+.5; py=y+.5; w1=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/d; w2=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/d; w0=1-w1-w2
                if w0>=-m0 and w1>=-m1 and w2>=-m2:
                    ins=w0>=0 and w1>=0 and w2>=0
                    if T[y,x]<0 or ins: T[y,x]=t; A[y,x,0]=w1; A[y,x,1]=w2
    return T,A
def body(f,node='body'):
    g=GLB(f); p=g.j['meshes'][g.N[g.name[node]]['mesh']]['primitives'][0]; a=p['attributes']; F=g.acc(p['indices'])[:,0].reshape(-1,3).astype(np.int64); m=g.j['materials'][p['material']]; pm=m['pbrMetallicRoughness']
    im=lambda t: None if t is None else np.asarray(Image.open(io.BytesIO(g.image(g.j['textures'][t['index']]['source']))).convert('RGB'))
    return g,dict(V=g.acc(a['POSITION']),N=g.acc(a['NORMAL']),uv=g.acc(a['TEXCOORD_0']),F=F,J=g.acc(a['JOINTS_0']).astype(int) if 'JOINTS_0' in a else None,W=g.acc(a['WEIGHTS_0']) if 'WEIGHTS_0' in a else None,base=im(pm.get('baseColorTexture')),mr=im(pm.get('metallicRoughnessTexture')),nrm=im(m.get('normalTexture')),fac=pm.get('baseColorFactor',[1,1,1,1]))
