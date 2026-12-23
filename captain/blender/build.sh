#!/bin/bash
# Rebuilds every model. Needs the Blender Python module:  uv venv bl && uv pip install --python bl/bin/python bpy numpy
# and the CC0 MakeHuman assets in one folder (see human.py), given as MH=...
# Usage: MH=path/to/mh blender/build.sh path/to/python [output folder]      MEN="captain knight" builds only those
set -e; cd "$(dirname "$0")/.."; PY="$1"; OUT="${2:-/tmp/captain-models}"; mkdir -p "$OUT"
if [ -z "$MEN" ]; then PART=weapons "$PY" blender/props.py "$OUT" > "$OUT/weapons.log" 2>&1 & PART=scenery "$PY" blender/props.py "$OUT" > "$OUT/scenery.log" 2>&1 & "$PY" blender/arms.py "$OUT" > "$OUT/arms.log" 2>&1 & wait; fi
ALL=(${MEN-captain knight ours_sword ours_light theirs_sword theirs_light leader levy})
if [ -z "$MEN" ] || [ -n "$HELMS" ]; then HELMS=1 "$PY" blender/army.py "$OUT" > "$OUT/helms.log" 2>&1; ALL+=(helms); fi
if [ -z "$MEN" ]; then MH=$MH python3 blender/head.py assets/face > "$OUT/head.log"; fi
for ((i = 0; i < ${#ALL[@]}; i += 3)); do for n in "${ALL[@]:i:3}"; do [ $n = helms ] || ONLY=$n "$PY" blender/army.py "$OUT" > "$OUT/$n.log" 2>&1 & done; wait; done
for f in $([ -z "$MEN" ] && echo weapons arms scenery) "${ALL[@]}"; do npx gltf-transform optimize "$OUT/$f.glb" "assets/$f.glb" --compress quantize --texture-compress false --simplify false --join false --flatten false --instance false --palette false > /dev/null; done
ls -la assets
