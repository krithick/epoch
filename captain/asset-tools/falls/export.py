from act import *
import json,struct,os,subprocess
def tw_split(R,ax=0):      # rotation = swing * twist about the arm
    q=m2q(R); tw=2*np.arctan2(q[...,1+ax],q[...,0]); return tw
_K=None
def twist_rule(g):         # how the two helper bones of the upper arm follow it in our finished clips
    global _K
    if _K: return _K
    A={1:[],2:[]}; X=[]
    for c in('Cut_from_above','Walk','He_dies','On_his_right_side','Cut_from_the_left','Roll','Get_up'):
        for t in np.arange(0,1.4,.1):
            g.pose(c,float(t)); D,J=turns(g); R=J['upperL']; tu=tw_split(R); sw=R@q2m(np.r_[np.cos(tu/2),-np.sin(tu/2),0,0]); X.append((tu+np.pi)%(2*np.pi)-np.pi)
            for k in(1,2):
                n=f'upperL_twist{k}'; M=g.mat(g.id[n])[:3,:3]; M=M/np.linalg.norm(M,axis=0); Jt=D['shoulderL'].T@(M@g.bind[n][:3,:3].T); r=sw.T@Jt; a=tw_split(r); A[k].append((a+np.pi)%(2*np.pi)-np.pi)
    X=np.array(X); ok=abs(X)<2.4; _K={k:float((X[ok]*np.array(A[k])[ok]).sum()/(X[ok]**2).sum()) for k in A}; res={k:float(np.degrees(np.abs(np.array(A[k])[ok]-_K[k]*X[ok]).max())) for k in A}; print('helper bones take',_K,'of the roll, largest rest (deg)',res); return _K
RISE=False      # a clip that gets up: free at its start, tied to the guard at its end
def local(A,o,fps=60,T=None,ease=.18):
    """trajectory of the physical man -> local rotations of the real bones and the path of the hips"""
    M=A.M; g=M.g; T=T or o['t'][-1]; t=np.arange(0,int(round(T*fps))+1)/fps; ix={k:i for i,k in enumerate(o['names'])}; D={}
    for n in CORE:
        q=o['q'][:,ix[n]].copy()
        for i in range(1,len(q)):
            if q[i]@q[i-1]<0: q[i]=-q[i]
        Q=np.stack([np.interp(t,o['t'],q[:,k]) for k in range(4)],1); D[n]=q2m(Q)
    P=np.stack([np.interp(t,o['t'],o['p'][:,ix['hips'],k]) for k in range(3)],1); W={n:D[n]@g.bind[n][:3,:3] for n in CORE}; rest={}
    g.pose('Stand_ready',0.); L={}
    for n in CORE:
        p=PAR[n]; l=(W[p].transpose(0,2,1)@W[n]) if p else W[n]; q=m2q(l); G0=g.mat(g.id[n])[:3,:3]; G0=G0/np.linalg.norm(G0,axis=0)
        if p: Gp=g.mat(g.id[p])[:3,:3]; Gp=Gp/np.linalg.norm(Gp,axis=0); G0=Gp.T@G0
        d=m2q(l[-1 if RISE else 0].T@G0); w=S01((t-t[-1]+ease)/ease) if RISE else 1-S01(t/ease); L[n]=np.array([qmul(q[i],exp(log(d)*w[i])) for i in range(len(t))])
        for i in range(1,len(t)):
            if L[n][i]@L[n][i-1]<0: L[n][i]=-L[n][i]
    K=twist_rule(g); g.pose('Stand_ready',0.)
    for s in 'LR':
        Bs,Bu=g.bind['shoulder'+s][:3,:3],g.bind['upper'+s][:3,:3]; J=np.array([Bs@q2m(L['upper'+s][i])@Bu.T for i in range(len(t))]); tw=np.unwrap(tw_split(J)); 
        for k in(1,2):
            n=f'upper{s}_twist{k}'; Bt=g.bind[n][:3,:3]; q=np.array([m2q(Bs.T@(J[i]@q2m(exp([-(1-K[k])*tw[i],0,0])))@Bt) for i in range(len(t))]); G0=g.mat(g.id[n])[:3,:3]; G0/=np.linalg.norm(G0,axis=0); Gp=g.mat(g.id['shoulder'+s])[:3,:3]; Gp=Gp/np.linalg.norm(Gp,axis=0); d=m2q(q2m(q[-1 if RISE else 0]).T@(Gp.T@G0)); w=S01((t-t[-1]+ease)/ease) if RISE else 1-S01(t/ease); q=np.array([qmul(q[i],exp(log(d)*w[i])) for i in range(len(t))])
            for i in range(1,len(t)):
                if q[i]@q[i-1]<0: q[i]=-q[i]
            L[n]=q
    return t,L,P
def write(path,clips,src=SRC,small=None,bare=False):
    """clips: name -> dict(t, rot={bone: wxyz}, hips=xyz, root=xyz, extras). keeps mesh, skeleton and materials of the soldier, drops every other clip"""
    b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[20+n+8:]; used=set(); acc=j['accessors']; bv=j['bufferViews']
    A=set()
    for m in j['meshes']:
        for p in m['primitives']: A|=set(p['attributes'].values()); A|={p['indices']} if 'indices' in p else set(); A|={v for t in p.get('targets',[]) for v in t.values()}
    for s in j.get('skins',[]): A.add(s['inverseBindMatrices'])
    out=bytearray(); nb=[]; na=[]; amap={}; bmap={}
    def view(i,data=None,extra=None):
        if i in bmap and data is None: return bmap[i]
        v=dict(bv[i]) if i is not None else {}; d=data if data is not None else B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
        while len(out)%4: out.append(0)
        v.update(buffer=0,byteOffset=len(out),byteLength=len(d)); out.extend(d); nb.append(v)
        if i is not None: bmap[i]=len(nb)-1
        return len(nb)-1
    CS={5126:4,5123:2,5121:1,5125:4}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
    for a in sorted(A):
        x=dict(acc[a]); v=bv[x['bufferView']]; w=CS[x['componentType']]*NC[x['type']]; st=v.get('byteStride',0) or w; o=v.get('byteOffset',0)+x.get('byteOffset',0); raw=np.lib.stride_tricks.as_strided(np.frombuffer(B,np.uint8,(x['count']-1)*st+w,o),(x['count'],w),(st,1)); pad=(4-w%4)%4 if x['type']!='SCALAR' and 'min' not in x or (w%4 and x['type']!='SCALAR') else 0
        d=np.pad(raw,((0,0),(0,pad))).tobytes() if pad else raw.tobytes(); nv={'buffer':0}
        if pad or (v.get('target')==34962): nv['byteStride']=w+pad
        if 'target' in v: nv['target']=v['target']
        while len(out)%4: out.append(0)
        nv.update(byteOffset=len(out),byteLength=len(d)); out.extend(d); nb.append(nv); x['bufferView']=len(nb)-1; x.pop('byteOffset',None); na.append(x); amap[a]=len(na)-1
    for m in j['meshes']:
        for p in m['primitives']:
            p['attributes']={k:amap[v] for k,v in p['attributes'].items()}
            if 'indices' in p: p['indices']=amap[p['indices']]
            if 'targets' in p: p['targets']=[{k:amap[v] for k,v in t.items()} for t in p['targets']]
    for s in j['skins']: s['inverseBindMatrices']=amap[s['inverseBindMatrices']]
    for k,im in enumerate(j.get('images',[])):
        d=B[bv[im['bufferView']].get('byteOffset',0):][:bv[im['bufferView']]['byteLength']]
        if small:
            from PIL import Image; import io
            I=Image.open(io.BytesIO(d)); I=I.convert('RGB') if im.get('mimeType')=='image/jpeg' else I; I.thumbnail((small,small),Image.LANCZOS); f=io.BytesIO(); I.save(f,'JPEG' if im.get('mimeType')=='image/jpeg' else 'PNG',quality=86); d=f.getvalue()
        while len(out)%4: out.append(0)
        nb.append(dict(buffer=0,byteOffset=len(out),byteLength=len(d))); out.extend(d); im['bufferView']=len(nb)-1
    def add(a,typ,mm=False):
        a=np.asarray(a,np.float32); 
        while len(out)%4: out.append(0)
        nb.append(dict(buffer=0,byteOffset=len(out),byteLength=a.nbytes)); out.extend(a.tobytes()); x=dict(bufferView=len(nb)-1,componentType=5126,count=len(a),type=typ)
        if mm: x.update(min=[float(a.min())],max=[float(a.max())])
        na.append(x); return len(na)-1
    id={x.get('name'):i for i,x in enumerate(j['nodes'])}; j['animations']=[]
    if bare:
        for x in j['nodes']:
            if x.get('name') in('weapon_mesh','shield_mesh','weapon_left_mesh','cape'): x.pop('mesh',None); x.pop('skin',None)
    for name,c in clips.items():
        ti=add(c['t'],'SCALAR',True); an=dict(name=name,channels=[],samplers=[],extras=c.get('extras',{}))
        def ch(node,path,val,typ): an['samplers'].append(dict(input=ti,output=add(val,typ),interpolation='LINEAR')); an['channels'].append(dict(sampler=len(an['samplers'])-1,target=dict(node=id[node],path=path)))
        ch('soldier','translation',c['root'],'VEC3'); ch('hips','translation',c['hips'],'VEC3')
        for n,q in c['rot'].items(): ch(n,'rotation',np.asarray(q)[:,[1,2,3,0]],'VEC4')
        j['animations'].append(an)
    j['bufferViews']=nb; j['accessors']=na
    while len(out)%4: out.append(0)
    j['buffers']=[dict(byteLength=len(out))]; J=json.dumps(j,separators=(',',':')).encode(); J+=b' '*((4-len(J)%4)%4); open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(out))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out)); return os.path.getsize(path)
def sheet(glb,rows,out,tw=230,th=250,dist=4.6,target=.75):
    """rows: [(clip, times, yaw)]"""
    T=[dict(file=glb,clip=c,t=float(t),yaw=y,pitch=10,dist=dist,target=target,follow=False,label=f'{c[:14]} {t:.2f}') for c,ts,y in rows for t in ts]; json.dump([dict(out=out,cols=len(rows[0][1]),tw=tw,th=th,tiles=T)],open(JOB,'w'))
    e=dict(os.environ,NODE_PATH=subprocess.run(['npm','root','-g'],capture_output=True,text=True).stdout.strip()); r=subprocess.run(['nice','-n','5','node',VIEW,JOB],capture_output=True,text=True,env=e,cwd=HERE); print(r.stdout.strip()[-200:],r.stderr.strip()[-300:])
