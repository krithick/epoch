# Asset tools

How the falls, surfaces, wounds and pictures of the game were made, and the tests that look at the finished page. The game does not need this folder.

## falls/

A man with 21 movable joints falls in a physics program (MuJoCo) and tries to hold a few key poses while his strength leaves him. A search (CMA-ES) varies the blow, the timing and the poses until the fall meets the rules in `land()` and `rest()` of its recipe.

Needs Python 3 with `numpy`, `mujoco` and `cma`, and `KIT=` the folder `glb/` of `captain-kit-2-glb.zip` (only `enemy_man_at_arms.glb` is used).

| What | Command, in `falls/` |
|---|---|
| make a finished fall again, exactly as it is in the game | `python3 make.py Die_leg` |
| put it into the game | `python3 ../../anim/add.py Die_leg.glb ../../assets/moves.json` |
| search for a new take: recipe, seed, seconds; run again to go on | `python3 factory.py belly 3 50` |
| pictures of the best take of seed 3 (needs Playwright and `npm install three` in this folder) | `python3 factory.py belly look 3:0` |
| go on from an earlier take after changing the rules | `python3 refine.py belly belly_3 1 60` |
| make a clip from your own take | `python3 make.py Die_belly belly 3:0 2.1` |
| check it on the real body | `python3 checkclip.py Die_belly.glb Die_belly` |

The recipes: `belly`, `skull` (head), `beheaded`, `legoff`, `waist`, `knock` (`Down_back`), `thrown`, `up` (`Up_back`). `takes.json` holds the chosen values. `Die_side` came first, from an older script that is not here; its clip is in `moves.json`. A new clip needs a line in the `Fall` table of `src/client/rig.ts`.

## surfaces/

Needs `numpy`, `scipy`, `Pillow`; for painting also `numba`, `xatlas`, `embreex`. `KIT=` as above, `PAINT=` the painted sources. **Those are not in this repository** (`asset-team-painted-sources.zip`, 173 MB). Without them the surfaces cannot be made again.

| Script | What it does |
|---|---|
| `body.py <game name> <kit soldier> <out.glb>` | a kit soldier as a body in the game's format: same shape, same bones, plus fingers and shoulder helpers |
| `slim.py <game name> <kit soldier> <in.glb> <out.glb> nrm=1536:80` | the pictures again in another size and quality, nothing else changes |
| `items.py weapons`, `arms`, `helms` | the same for weapons, shields and helmets |
| `paint.py`, `bake.py`, `mat.py` | painting |
| `wounds.py` | the seven cross-sections |

After any change to a body or a helmet: `node tools/crowd.cjs`.

## tests/

They open a built page in Chromium. Run them in `captain/` with `NODE_PATH=$(npm root -g)` if Playwright is installed globally.

| Test | What it answers |
|---|---|
| `cutmatrix.cjs dist/index.html captain,levy out.json` | every cut on every body: does the part come off, is anything stretched |
| `cutparts.cjs dist/index.html theirs_sword,captain 3` | how long a cut takes, and which part of it |
| `cutsame.cjs dist/index.html captain,levy out.json` | fingerprint of every wound and loose piece, to compare two versions |
| `discs.cjs dist/index.html levy 4` | a wound and a loose piece after every cut? |
| `buttons.cjs dist/index.html out.jpg dies,dies0` | which fall each button of the Animation room plays |
| `allmoves.cjs dist/index.html out.json 0 2` | all moves (half 0 of 2): errors, and the largest jump of every joint |
| `strip.cjs dist/index.html out.jpg floor 3.7 18` | a move as a strip of pictures, the largest jump, sliding feet |
| `endpose.cjs dist/index.html out.jpg diesL,thrown` | how he lies at the end: height of every joint, scabbard |
| `rise.cjs`, `lying.cjs`, `steep.cjs` | getting up, lying on level and steep ground |
| `trace.cjs`, `fingercheck.cjs`, `stretch.cjs`, `closeup.cjs` | jumps frame by frame, fingers, stretched surfaces, close-ups |
| `vram.cjs`, `calls.cjs`, `army3.cjs`, `band.cjs` | graphics memory, draw calls, an army battle, 14 full men |
| `falltally.ts` | how often each fall is seen, in the rules alone (the command is in the file) |
