from rig import *
import mujoco
D2R=np.pi/180
# mass (kg, with armour) and contact shapes measured on the mesh of the man-at-arms, in T-pose world coordinates
MASS=dict(hips=14,spine=9,spine2=9,chest=16,neck=2,head=7,scab=1.0,shoulder=1.5,upper=2.8,fore=2.0,hand=.9,thigh=10,shin=4.6,foot=1.3,toe=.4)
CAP={'hips':[((-.045,.965,.072),(.045,.965,.072),.140)],'spine':[((-.045,1.08,.068),(.045,1.08,.068),.128)],'spine2':[((-.075,1.21,.055),(.075,1.21,.055),.132)],'chest':[((-.06,1.36,.038),(.06,1.36,.038),.145),((-.11,1.46,.02),(.11,1.46,.02),.075)],'neck':[((0,1.49,.035),(0,1.56,.045),.055)]}
SIDE={'upper':((.23,1.441,-.02),(.43,1.441,-.025),.066),'fore':((.49,1.441,-.024),(.70,1.441,-.022),.058),'hand':((.765,1.43,-.02),(.835,1.43,-.02),.032),'thigh':((.080,.86,.060),(.082,.58,.055),.085),'shin':((.089,.47,.028),(.089,.16,.006),.066)}
BOX={'foot':((.092,.052,.035),(.048,.05,.115)),'toe':((.094,.034,.205),(.048,.032,.055))}
v=lambda a:' '.join('%.5f'%x for x in a)
_H=None
def hulls():
    global _H
    if _H is None:
        from meshcheck import Mesh
        M=Mesh(SRC); V=M.V[:,:3]; _H={}; r=np.random.default_rng(4); D=r.normal(size=(260,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); D=np.vstack([D,np.eye(3),-np.eye(3)])
        for n in CORE:
            k=[n]+([n+'_twist1',n+'_twist2'] if n[:-1]=='upper' else []); p=V[np.isin(M.part,k)]
            if n[:-1]=='upper': p=p[abs(p[:,0])>.20]
            if len(p)<8: continue
            lo,hi=np.percentile(p,[.4,99.6],axis=0); p=p[((p>=lo)&(p<=hi)).all(1)]; q=p[np.unique((p@D.T).argmax(0))]; c=(q.min(0)+q.max(0))/2; h=np.maximum((q.max(0)-q.min(0))/2,.012); s=dict(hips=.014,spine=.014,spine2=.014,chest=.014,head=.002).get(n,.005); _H[n]=c+(q-c)*np.maximum(1-s/h,.4)
    return _H
def xml(g):
    H=hulls()
    P={n:g.bind[n][:3,3] for n in CORE}; kids={n:[c for c in CORE if PAR[c]==n] for n in CORE}; ex=[]
    def body(n):
        base=n[:-1] if n[-1] in 'LR' else n; sg=-1 if n.endswith('R') else 1; p=P[n]-(P[PAR[n]] if PAR[n] else 0); s=f'<body name="{n}" pos="{v(p)}">'
        if n=='hips': s+='<freejoint name="root"/>'
        elif base in('spine','spine2','chest'): s+=f'<joint name="{n}" type="ball" range="0 {dict(spine=24,spine2=24,chest=31)[base]}" limited="true" damping="6"/>'
        elif base=='scab': s+=f'<joint name="{n}" type="ball" range="0 75" limited="true" damping=".25" stiffness="3"/><inertial pos="-.02 -.33 -.13" mass="1" diaginertia=".05 .02 .05"/>'
        elif base in('neck','head'): s+=f'<joint name="{n}" type="ball" range="0 31" limited="true" damping="2.2"/>'
        elif base=='shoulder': s+=f'<joint name="{n}" type="ball" range="0 24" limited="true" damping="3"/>'
        elif base=='upper': s+=f'<joint name="{n}" type="ball" damping="1.6"/>'
        elif base=='fore': s+=f'<joint name="{n}" type="hinge" axis="0 {-sg} 0" range="0 146" limited="true" damping=".8"/><joint name="{n}_t" type="hinge" axis="1 0 0" range="-75 75" limited="true" damping=".35"/>'
        elif base=='hand': s+=f'<joint name="{n}" type="ball" range="0 60" limited="true" damping=".25"/>'
        elif base=='thigh': s+=f'<joint name="{n}" type="ball" damping="4"/>'
        elif base=='shin': s+=f'<joint name="{n}" type="hinge" axis="1 0 0" range="2 140" limited="true" damping="2.5"/>'
        elif base=='foot': s+=f'<joint name="{n}" type="ball" range="0 48" limited="true" damping="1.2"/>'
        elif base=='toe': s+=f'<joint name="{n}" type="hinge" axis="1 0 0" range="-45 25" limited="true" damping=".4" stiffness="6"/>'
        G=[]
        if base in SIDE: a,b,r=SIDE[base]; G=[(np.array(a)*[sg,1,1],np.array(b)*[sg,1,1],r)]
        elif base in CAP: G=[(np.array(a),np.array(b),r) for a,b,r in CAP[base]]
        for a,b,r in G: s+=f'<geom type="capsule" fromto="{v(a-P[n])} {v(b-P[n])}" size="{r}" mass="{MASS[base]/len(G):.3f}" name="{n}_{len(ex)}"/>'; ex.append(n)
        if base in BOX: c,h=BOX[base]; s+=f'<geom type="box" pos="{v(np.array(c)*[sg,1,1]-P[n])}" size="{v(h)}" mass="{MASS[base]}" name="{n}_b"/>'
        if n=='head': s+=f'<geom type="ellipsoid" pos="{v(np.array((0,1.675,.062))-P[n])}" size=".112 .152 .132" mass="{MASS[base]}" name="head_e"/>'
        if base=='shoulder': s+=f'<inertial pos="{v([.09*sg,0,-.08])}" mass="{MASS[base]}" diaginertia=".006 .006 .006"/>'
        if n in H: s+=f'<geom type="mesh" mesh="h_{n}" class="hull" name="{n}_h"/>'
        return s+''.join(body(c) for c in kids[n])+'</body>'
    pairs=[('chest','upperL'),('chest','upperR'),('chest','head'),('spine2','upperL'),('spine2','upperR'),('hips','spine2'),('spine','chest'),('spine','thighL'),('spine','thighR'),('thighL','thighR'),('shinL','toeL'),('shinR','toeR'),('foreL','upperL'),('foreR','upperR'),('neck','upperL'),('neck','upperR')]
    return f'''<mujoco><compiler angle="degree" autolimits="true"/><option timestep="0.001" gravity="0 -9.81 0" integrator="implicitfast" cone="elliptic" impratio="5"/>
<default><geom friction="0.85 0.02 0.002" solref="0.012 1.1" solimp="0.92 0.985 0.004" condim="4"/><joint solreflimit="0.02 1" armature="0.01"/><default class="hull"><geom contype="0" conaffinity="2" mass="0"/></default></default>
<asset>{''.join(f'<mesh name="h_{n}" vertex="{v((H[n]-P[n]).ravel())}"/>' for n in H)}</asset>
<worldbody><geom name="floor" type="plane" contype="2" conaffinity="0" pos="0 0 0" zaxis="0 1 0" size="8 8 .1" friction="0.8 0.02 0.002"/>{body('hips')}</worldbody>
<contact>{''.join(f'<exclude body1="{a}" body2="{b}"/>' for a,b in pairs)}</contact></mujoco>'''
class Man:
    def __init__(s,clip='Stand_ready',t=0.):
        s.g=load(); s.m=mujoco.MjModel.from_xml_string(xml(s.g)); s.d=mujoco.MjData(s.m); m=s.m; s.jid={m.joint(i).name:i for i in range(m.njnt)}; s.bid={n:m.body(n).id for n in CORE}; s.qa={n:m.jnt_qposadr[i] for n,i in s.jid.items()}; s.va={n:m.jnt_dofadr[i] for n,i in s.jid.items()}
        s.g.pose(clip,t); s.D0,s.J0=turns(s.g); s.p0=s.g.mat(s.g.id['hips'])[:3,3].copy(); s.q0=s.qpos(s.J0,s.p0)
        s.hull=[i for i in range(m.ngeom) if m.geom_contype[i]==0]; s.floor=[i for i in range(m.ngeom) if m.geom(i).name=='floor'][0]; s.gb=np.array([m.geom_bodyid[i] for i in range(m.ngeom)]); s.bn=[m.body(i).name for i in range(m.nbody)]
    def fore(s,R,sd):      # elbow turn and forearm twist out of a free rotation
        sg=-1 if sd=='R' else 1; x=np.array([1.,0,0]); d=R@(x*sg); bend=np.arctan2(d[2],d[0]*sg); B=q2m(np.r_[np.cos(bend/2),0,-sg*np.sin(bend/2),0]); T=B.T@R; tw=np.arctan2(T[2,1],T[1,1]); return np.clip(bend,0,2.5),np.clip(tw,-1.3,1.3)
    def qpos(s,J,p):
        q=s.d.qpos.copy(); q[:]=s.m.qpos0; q[:3]=p; q[3:7]=m2q(J['hips'])
        for n in CORE[1:]:
            b=n[:-1] if n[-1] in 'LR' else n; a=s.qa[n]
            if b=='fore': q[a],q[s.qa[n+'_t']]=s.fore(J[n],n[-1])
            elif b in('shin','toe'): q[a]=np.clip(rv(J[n])[0],*(s.m.jnt_range[s.jid[n]]))
            else: q[a:a+4]=m2q(J[n])
        return q
if __name__=='__main__':
    M=Man(); d=M.d; d.qpos[:]=M.q0; mujoco.mj_forward(M.m,d); print('mass %.1f kg, %d degrees of freedom'%(M.m.body_mass.sum(),M.m.nv)); low=min((d.geom_xpos[i][1]-(M.m.geom_size[i][0] if M.m.geom_type[i]!=6 else 0),M.m.geom(i).name) for i in range(M.m.ngeom) if i!=M.floor); print('lowest shape',low,'contacts at start',[(M.bn[M.gb[c.geom1]],M.bn[M.gb[c.geom2]],round(c.dist*1000,1)) for c in d.contact[:d.ncon]])
    # do the bones of the physical man sit exactly where the model has them?
    for n in('chest','head','handR','handL','footL','footR'): print(n,'offset %.1f mm'%(1000*np.linalg.norm(d.xpos[M.bid[n]]-M.g.mat(M.g.id[n])[:3,3])))
    import time; t=time.time(); 
    for i in range(2000): mujoco.mj_step(M.m,d)
    print('2 s of fall in %.2f s, hips height %.2f'%(time.time()-t,d.xpos[M.bid['hips']][1]))
