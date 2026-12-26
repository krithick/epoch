"""where things are. KIT: the folder glb/ of captain-kit-2-glb.zip (only enemy_man_at_arms.glb is needed here)"""
import os,json,tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); KIT=os.environ.get('KIT',os.path.join(HERE,'kit')); SRC=os.path.join(KIT,'enemy_man_at_arms.glb'); JOB=os.path.join(tempfile.gettempdir(),f'falls-{os.getpid()}.json'); VIEW=os.path.join(HERE,'view.cjs'); TAKES=json.load(open(os.path.join(HERE,'takes.json')))
