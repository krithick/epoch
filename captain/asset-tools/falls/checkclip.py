from meshcheck import *
import sys; f,c=sys.argv[1:3]; m=Mesh(f); g=m.g; o=G(SRC)
# 1. first frame against the first frame of Stand_ready, all bones the clip moves
g.pose(c,0.); a={k:g.mat(g.id[k]).copy() for k in SK+('scab','soldier')}; o.pose('Stand_ready',0.); d=[(np.linalg.norm(a[k][:3,3]-o.mat(o.id[k])[:3,3])*1000,np.degrees(np.arccos(np.clip((np.trace((a[k][:3,:3]/np.linalg.norm(a[k][:3,:3],axis=0)).T@(o.mat(o.id[k])[:3,:3]/np.linalg.norm(o.mat(o.id[k])[:3,:3],axis=0)))-1)/2,-1,1))),k) for k in a]; print('first frame: largest offset %.2f mm (%s), largest turn %.2f deg (%s)'%(max(d)[0],max(d)[2],max(x[1] for x in d),max(d,key=lambda x:x[1])[2]))
T=max(float(g.acc(s['input'])[-1,0]) for s in g.anim[c]['samplers']); fr=np.arange(0,T+1e-6,1/60); low=[];sc=[];first=None
for t in fr:
    v=m.at(c,float(t)); y=v[:,1]; s=y[m.solid]; low.append(s.min()); sc.append(y[m.part=='scab'].min()); q=m.solid&~np.isin(m.part,['footL','footR','toeL','toeR','shinL','shinR'])
    if first is None and y[q].min()<.004: first=(round(float(t),2),m.part[q][y[q].argmin()])
    if t==fr[-1]: end=v
low=np.array(low)*100; sc=np.array(sc)*100; print('lowest point of the body: worst %.1f cm at %.2f s, at the end %.1f cm | scabbard worst %.1f cm, end %.1f cm'%(low.min(),fr[low.argmin()],low[-1],sc.min(),sc[-1])); print('body (not shins, not feet) first touches at',first); y=end[:,1]; print('at the end: highest point %.0f cm (%s), lying %.2f m long'%(y[m.solid].max()*100,m.part[m.solid][y[m.solid].argmax()],np.ptp(end[m.solid][:,[0,2]],axis=0).max())); g.pose(c,T); g.pose(c,T-.08); v2=m.at(c,T-.08); print('movement in the last 0.08 s: %.2f mm'%(np.abs(v2-end).max()*1000))
