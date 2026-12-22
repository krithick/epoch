#!/bin/bash
# Rebuilds every model. Needs the Blender Python module:  uv venv bl && uv pip install --python bl/bin/python bpy numpy
# Usage: blender/build.sh path/to/python [output folder]
set -e; cd "$(dirname "$0")/.."; PY="$1"; OUT="${2:-/tmp/captain-models}"; mkdir -p "$OUT"
PART=weapons "$PY" blender/props.py "$OUT" > "$OUT/weapons.log" 2>&1 &
PART=scenery "$PY" blender/props.py "$OUT" > "$OUT/scenery.log" 2>&1 & wait
for pair in "captain knight" "ours_sword ours_light" "theirs_sword theirs_light" "leader"; do for n in $pair; do ONLY=$n SHOT=$SHOT "$PY" blender/soldiers.py "$OUT" > "$OUT/$n.log" 2>&1 & done; wait; done
for f in weapons scenery captain knight ours_sword ours_light theirs_sword theirs_light leader; do npx gltf-transform optimize "$OUT/$f.glb" "assets/$f.glb" --compress quantize --texture-compress false --simplify false --join false --flatten false --instance false --palette false > /dev/null; done
ls -la assets
