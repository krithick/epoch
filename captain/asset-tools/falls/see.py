"""a sheet of pictures: every clip, from every side, at every time"""
import importlib,pickle; from export import *
def sheet2(glb,clips,times,out,views=(20,-80),tw=270,th=250,dist=3.7,target=.6,cols=None):
    T=[dict(file=glb,clip=c,t=float(t),yaw=y,pitch=9,dist=dist,target=target,follow=True,hide=['weapon_mesh','shield_mesh','scabbard'],label=f'{c[:12]} {t:.2f}') for c in clips for y in views for t in times]; json.dump([dict(out=out,cols=cols or len(times),tw=tw,th=th,tiles=T)],open(JOB,'w'))
    e=dict(os.environ,NODE_PATH=subprocess.run(['npm','root','-g'],capture_output=True,text=True).stdout.strip()); r=subprocess.run(['nice','-n','5','node',VIEW,JOB],capture_output=True,text=True,env=e,cwd=HERE); print(r.stdout.strip()[-200:],r.stderr.strip()[-300:])
