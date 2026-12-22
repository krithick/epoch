#!/bin/bash
# Fits all blows (about a minute) and joins the results into src/client/blows.json.
cd "$(dirname "$0")/.." && node build.mjs --tools && for k in ${KINDS:-one two pole spear}; do SECS=${SECS:-45} node dist/blows.cjs $k > dist/blows_$k.log & done; wait; for k in ${KINDS:-one two pole spear}; do cat dist/blows_$k.log; done
node -e "const f=require('fs'),o={};for(const k of ['one','two','pole','spear'])o[k]=JSON.parse(f.readFileSync('dist/blows_'+k+'.json'));f.writeFileSync('src/client/blows.json',JSON.stringify(o).replace(/\{\"raise/g,'\n{\"raise')+'\n')"
