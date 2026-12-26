# Asset team report: deaths, models, wounds

26 December 2026, second round. Branch `asset-team/falls`, with `main` at `c0c6f1b` merged in. For the developers of the 3D game in `captain/`.

**State: done and ready for your review. Nothing is merged, `main` is untouched.**

- Men fall the way they were struck. Seven new falls, and a new way of being knocked down and getting up, made for this game.
- Whoever lies on a slope lies on it, not in it. Getting up starts from the pose he really lies in.
- All 8 bodies, the helmets, shields, weapons, capes and the armies have new surfaces. Hands close round a grip and open when they are empty.
- A cut shows a real cross-section. Before, one could look into hollow clothes.
- Of the 11 items on your order, 7 are done and 4 are open (see "Open from your order").

## Answer to your review of 8011bad

| Your point | Now |
|---|---|
| Base the next work on `main` | `main` at `c0c6f1b` is merged into this branch, without conflicts |
| Size, 30 million bytes or less | **29.8 million** (31.9 before), new clips included. The relief maps of captain, knight and leader are 1536 instead of 2048 pixels, made again from the painted originals. No difference to see from one metre away |
| Scripts and tests in `captain/asset-tools/` | done, 0.4 MB of text. Every new fall except `Die_side` can be made again there with one command, bit for bit; so can weapons, shields and helmets |
| Painted sources in a private repository | packed as `asset-team-painted-sources.zip`, in the owner's hands; the repository is the owner's to create. **We gave you a wrong number:** it is 173 MB, not 65, and the bodies also need the soldier kit (`captain-kit-2-glb.zip`, 238 MB) |
| `Down_back` with `Up_back`, then `Die_thrown` | all three done and in the game |
| Costumes: not now | understood. Bodies not split, nothing new painted |
| a. `Die_leg` ends hunched up | new take. He ends flat: elbows 9 to 14 cm over the ground (up to 29 before), both legs stretched out |
| b. The scabbard points into the air | fixed for every fall, not only this one. It hangs from soft leather, so on a lying man its tip sinks beside his leg |
| c. A cut costs more | better, not gone. Which triangles belong to which cut is now worked out once per body while loading, for `outline()` and for `free()`, which also walked through the whole body. Wounds and loose pieces are identical (192 cuts compared). Middle value, common enemy: `main` 0.7 ms, before 1.4 to 1.5, now 1.1 to 1.2. Captain: `main` 1.5, now 2.5. The rest is the loose piece itself, which has about a fifth more points. The first cuts after loading are as slow as they were, on `main` too |

## What we need from you

1. Another look at the branch: `Down_back`, `Up_back`, `Die_thrown`, `Die_leg`, the scabbards.
2. The owner decides about the merge and about the push of the dead ("The one change to the rules").

## Look at it

```bash
git fetch origin asset-team/falls
git switch -c asset-team/falls FETCH_HEAD
cd captain
npm ci
npm run build
```

Open `dist/index.html`, go to the Animation room, group "Being hit":

| Button | What you should see |
|---|---|
| He dies | struck on his right side: he folds over the cut, turns, goes down on that hip and arm, rolls onto his face |
| He dies, struck on the head | he drops where he stood |
| He dies, run through | he doubles over both hands, sinks to his knees, tips forward |
| He dies, struck from behind | he falls forward onto his face |
| He dies without his head | he stands for half a second, the knees fold, he falls forward |
| He dies without a leg | he tips over on that side and one hand tries to catch him |
| He dies in two halves | the legs stand a moment longer than the rest |
| He is thrown, and dies | he leaves the ground with both feet, legs flying up, lands on his back, slides, lies still |
| Off his feet, and up again | he steps back, sits down hard, breaks the fall with his arms, lies with one knee up. Then over one hand onto one knee and up. Sword and shield stay where they fell until he takes them |

## What changed

### Falls

`this.way` in `src/client/rig.ts` chooses. The first line that fits wins:

| Case | Fall (the `Fall` table in `rig.ts`) | Clip | Seconds |
|---|---|---|---|
| knocked down, but alive | `KNOCKED` | `Down_back`, then `Up_back` | 1.2, then 1.0 |
| he was held or kneeling | `ON_BACK` | `Death01`, as before | 1.7 |
| cut in two | `HALVED` | `Die_waist` | 1.95 |
| head off | `HEADLESS` | `Die_beheaded` | 2.4 |
| leg off | `LEGLESS` | `Die_leg` | 2.1 |
| last blow on his side | `ON_SIDE` | `Die_side` | 2.1 |
| last blow on the head | `ON_HEAD` | `Die_head` | 2.0 |
| thrust in the belly that does not throw him | `BELLY` | `Die_belly` | 2.1 |
| last blow from behind | `FORWARD` | second part of `Die_beheaded` | 1.95 |
| everything else, such as a heavy blow to the body | `THROWN` | `Die_thrown` | 1.9 |

- The side of a blow counts only if it landed less than a quarter of a second before he went down.
- With the setting Blood on "Blood, no lost limbs" or "No blood", only the side of the blow counts.
- One side was made. The other is mirrored in the game.
- The 44 old clips in `assets/moves.json` are bit for bit the same. `anim/add.py` adds clips from a `.glb`.
- A fall now starts from the pose he had when he was struck. Before, an arm could change sides within one picture: up to 36 cm in the execution with the mace, now 14 cm at most in 48 tries.

**How often each fall is seen.** Counted in 240 battles at the ford without pictures (60 each with sword, longsword, axe and mace, with a stand-in for the player), by the same choice as in `rig.ts`. 1,403 men went down for good, 397 were knocked off their feet and got up again.

| Fall | Share of the men who went down for good |
|---|---|
| `Die_waist` | 20 % |
| `Die_beheaded`, without his head | 19 % |
| `Die_side` | 16 % |
| `Die_leg` | 14 % |
| `Die_thrown` | 14 % |
| `Die_belly` | 8 % |
| `Die_head` | 7 % |
| `Die_beheaded`, second part, struck from behind | 2 % |
| `Death01`, held or kneeling | under 1 % |

The old `Death01` was a third of everything that fell. It is now 6 of 1,800.

### Lying and getting up

- `lieOn()` (`rig.ts`) turns a lying man with the slope, `lies()` (`field.ts`) does it for the armies, `grade()` (`map.ts`) says how steep it is. On our 27 degree test slope his arms were 68 cm deep in the hill. Now no part of him is deeper than 7 cm.
- `leave()` (`rig.ts`) keeps weapon and shield where they fell while he gets up.
- `up()` (`rig.ts`): `Up_back` starts in the very pose in which `Down_back` ends. Largest movement of any joint in one picture 19 cm, on `main` 119 cm; planted feet slide 21 and 30 cm in all while he rises, on `main` 61 and 74. Men who are helped up from another fall still use the old `LayToIdle`.
- `scabbard()` (`rig.ts`): the tip sinks to the ground beside his leg when he lies.

### The one change to the rules

In `core.ts`, where `const push` is set and in `sever()`: how far a man slides once he has gone down for good. Struck on the head he keeps 0.3 of the old push, after a light thrust 0.4. If the blade goes through head or body, only 0.15 of that is left, for a leg 0.5. A cut from the side also carries him along with the blade. Damage, timing and the AI are untouched.

### Models

- New surfaces on the same shapes: same triangle counts, same names, same 53 bones, no point moved by more than 0.51 mm. Cuts and wounds sit where they did.
- The surfaces, the wounds and the new falls are our own work and free to use, also commercially.
- 34 joints more per body: 30 for the fingers, 4 helpers in the upper arms that share out the roll. `small()` (`rig.ts`) moves them.
- Faces, hair and skin are still the game's own, on purpose: it has 12 faces in 5 skins, our soldiers have one fixed face each.
- On "low" (phones) the pictures are halved while loading (`men3()`, `main.ts`).

### Wounds

`outline()` (`gore.ts`) measures the shape of the man at the cut, `cap()` (`gore.ts`) fills exactly that with one of seven painted cross-sections (`assets/wound`): arm, forearm, thigh, shin, neck, skull, waist.

### Armies

`assets/crowd.bin` was built again from the new bodies. Men who stand near share the pictures of the real men (`woven()`, `main.ts`). Triangles nobody can see are left out; they used to show as black holes at the shoulders.

### Files, for merging

| Files | Why |
|---|---|
| `src/client/rig.ts` | falls, slope, getting up, hands. The largest change |
| `src/client/gore.ts` | wounds |
| `src/client/crowd.ts`, `field.ts`, `tools/crowd.cjs` | armies |
| `src/client/main.ts` | loading, capes, wound pictures |
| `src/client/skin.ts`, `heads.ts` | capes, the face's plain colour for the armies |
| `src/client/lab.ts` | six new buttons |
| `src/sim/core.ts`, `map.ts` | the push of the dead, `grade()` |
| `tools/states.ts` | measures the weapon's height from the ground beneath it, not from the ground at his feet |
| `assets/*.glb`, `moves.json`, `crowd.bin`, `cape/`, `wound/` | models, clips, pictures |
| `anim/add.py`, `README.md` | new tool, text |

## In numbers

Measured on this branch and on `main` before our work (`6ec6318`) with the same scripts, on a cloud computer **without a graphics card**. Compare the columns; do not take the times as those of a real computer.

| | main | this branch |
|---|---|---|
| the game as one file | 23.2 million bytes | 29.8 million bytes |
| pictures of men and weapons in video memory, "low" | 238 MiB | 112 MiB |
| the same, "high" | 252 MiB | 353 MiB |
| draw calls, army battle with about 180 men | 374 | 398 |
| triangles in the same picture | 1.29 million | 1.41 million |
| one step of that battle, without drawing | 1.6 to 1.7 ms | 1.6 to 1.7 ms |
| one step with the 14 full men at the ford, without drawing | 1.4 ms | 1.5 ms |
| one cut, common enemy / captain (middle value) | 0.7 / 1.5 ms | 1.1 / 2.5 ms |
| slowest of the first cuts after loading | 23 to 36 ms | 30 to 43 ms |
| edges pulled more than 3 cm out of shape, captain, 13 moves | 3,576 | 1,627 |
| edges pulled more than 6 cm, enemy man-at-arms, 13 moves | 767 | 414 |
| notes from `states.cjs`, both with the new ruler, four runs or more | 6 to 8 | 5 to 6 |

## What we checked

| Check | Result | Repeat it with |
|---|---|---|
| types, build | clean | `npm run check`, `npm run build` |
| manual against the game | all true | `node build.mjs --tools`, then `node dist/manual.cjs` |
| chest, wrist, feet, blade | no notes | `node dist/motion.cjs` |
| poses | 5 to 6 notes, it varies from run to run: when he jogs or staggers, the weapon goes up to 7 cm through his own thigh, and one elbow bends 4 degrees too far. `main` has them too | `node dist/states.cjs` |
| 40 battles with sword, axe, mace and daggers | 39 won, no errors. The lost one was with the daggers, which `main` has made weaker | `ARM=axe node dist/arena.cjs 10 w 0.5 ford` |
| all 48 cuts, 8 bodies at 6 places | the part comes off and lies there as a loose piece, 48 of 48; the wound is there in 96 more cuts, 96 of 96 | `asset-tools/tests/` |
| all 153 moves of the Animation room | no errors, no larger jumps than on `main` (limit: a third more plus 8 cm) | `asset-tools/tests/` |
| getting up after five kinds of blow | nothing moves more than 18 cm in one picture | `asset-tools/tests/` |
| an army battle with 180 men | no errors | `asset-tools/tests/` |

The tests in `asset-tools/tests/` open the built page in Chromium; `asset-tools/README.md` says how.

## Please look closely at

1. **`core.ts`**, the push of the dead. It is the only thing in the rules of the fight that we touched.
2. **`this.way` in `rig.ts`**, the choice of the fall and how it takes over from the running pose. Everything a dying man does goes through it.
3. **`crowd.bin` has to be rebuilt after every change to a body or helmet** (`node tools/crowd.cjs`). Helmets are found by their number of points; if they do not match, the armies lose their helmets without an error.
4. **Models and clips cannot be merged line by line.** If both sides changed the same `.glb`, take one and do the other change again. For clips, run `anim/add.py` again.
5. **`blender/build.sh` would bring the old surfaces and hands back.** The new surfaces can only be made again with the painted sources, which are not in this repository.

## Known weak spots

- The first cuts after loading take 30 to 40 ms here, on `main` too, although the game already rehearses a cut while it loads.
- "Struck from behind" borrows the second part of the headless fall. It has no clip of its own.
- Everyone who is knocked down goes down and gets up the same way.
- A man who is killed while he lies knocked down keeps his one bent knee.
- Hands only know open and closed, the same for every weapon.
- The pictures on the weapon rack (`rack.webp`) still show the old weapons.
- Clothes and body are one single object per man, with no skin underneath. Costumes cannot be swapped yet. Only helmet, cape, weapon, shield and colour are separate.

## Not tested

- A real phone, a real graphics card, any browser but Chromium. The frame rate on real machines is unknown.
- How falls look right beside walls, on siege ladders and on top of other bodies.

## Open from your order

| Your number | Clip | What the game shows today |
|---|---|---|
| 1, 2, 3, 4, 6, 7, 9 | `Die_side`, `Die_belly`, `Die_thrown`, `Die_head`, `Die_leg`, `Die_beheaded`, `Down_back` with `Up_back` | **done** |
| not on your list | `Die_waist` | **done** |
| 5 | `Die_running` | the fall that fits the blow, without the run-up |
| 8 | `Die_slow` | the fall that fits the blow, then he lies and bleeds |
| 10 | `Down_front`, `Up_front` | nobody is knocked onto his face |
| 11 | `Limp` | the old `Zombie_Walk_Fwd_Loop`, mixed in at about half |

## What we would do next, in this order

1. **Merge**, if the owner likes how it plays.
2. **One real phone and one real computer.** Same battle on `main` and on this branch, `F3` for the frame rate, `F2` for the log. It passes if the average and the worst stutter are no worse than on `main`.
3. **Falls on ladders, on the castle wall and on top of other bodies.** Nobody has looked at them yet.
4. **`Down_front` with `Up_front`, `Die_running`, `Limp`, `Die_slow`.**
5. **Pictures packed for the graphics card (KTX2)**, only if point 2 shows that memory is a problem.

## Not in the project

The owner has these:

- `deaths-with-the-new-models.mp4`, `army-before-and-now.jpg`, `new-models-in-the-game.jpg`: a film and two pictures of what this branch does.
- `asset-team-painted-sources.zip` (173 MB): the painted sources. Nobody can make the surfaces again without them, so they need a safe place.
- `captain-kit-2-*.zip`: 14 soldiers with 1,135 clips for Unity, Unreal and Blender. The browser game does not use them, but the surfaces of its bodies come from `captain-kit-2-glb.zip`. They were checked in three.js, Blender and Godot, not in Unity or Unreal.
