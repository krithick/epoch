"""refine.py module from_pkl seed seconds : go on from the best takes of an earlier search, with whatever the module wants now"""
import sys,pickle,importlib,os; from factory import *
m=importlib.import_module(sys.argv[1]); old=importlib.import_module(sys.argv[2].split('_')[0]); b=pickle.load(open(sys.argv[2]+'.pkl','rb'))[0]; c=old.SPEC.unpack(b[1])
for k,lo,hi in zip(m.SPEC.K,m.SPEC.LO,m.SPEC.HI): c.setdefault(k,(lo+hi)/2)
search(m,int(sys.argv[3]),float(sys.argv[4]),sigma=.09,start=c)
