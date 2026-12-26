"""where things are. KIT: the folder glb/ of captain-kit-2-glb.zip. PAINT: the painted sources (asset-team-painted-sources.zip, not in this repository)"""
import os
HERE=os.path.dirname(os.path.abspath(__file__)); GAME=os.path.join(HERE,'..','..','assets','')
KIT=os.path.join(os.environ.get('KIT',os.path.join(HERE,'kit')),''); PAINT=os.environ.get('PAINT',os.path.join(HERE,'paint')); TX=os.path.join(PAINT,'tx',''); BIG=os.path.join(PAINT,'big',''); PLAIN=os.path.join(PAINT,'plain',''); SKIN=os.path.join(PAINT,'skin',''); ORIG=os.path.join(PAINT,'orig','')
