# Asset team report: deaths, models, wounds

25 December 2026. Branch `asset-team/falls`, based on `main` at `6ec6318`. For the developers of the 3D game in `captain/`.

**State: done and ready for your review. Nothing is merged, `main` is untouched.**

- Men fall the way they were struck. Six new falls, made for this game.
- Whoever lies on a slope lies on it, not in it. Getting up starts from the pose he really lies in.
- All 8 bodies, the helmets, shields, weapons, capes and the armies have new surfaces. Hands close round a grip and open when they are empty.
- A cut shows a real cross-section. Before, one could look into hollow clothes.
- Of the 11 items on your order, 5 are done and 6 are open (see "Open from your order").

## What we need from you

1. If you have newer work that is not on GitHub, push it first. This branch touches files you probably work in (list below).
2. Review the branch. Start with "Look at it" and "Please look closely at".
3. Answer the questions at the end, so that the next round can be planned.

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
| He is thrown, and dies | not new: the old fall onto his back |
| Off his feet, and up again | he rolls over from the way he lies; sword and shield stay where they fell until he takes them |

## What changed

### Falls

`rig.ts:212` chooses. The first line that fits wins:

| Case | Fall (`rig.ts:47` to `65`) | Clip | Seconds |
|---|---|---|---|
| he was held, kneeling or already knocked down | `ON_BACK` | `Death01`, as before | 1.7 |
| cut in two | `HALVED` | `Die_waist` | 1.95 |
| head off | `HEADLESS` | `Die_beheaded` | 2.4 |
| leg off | `LEGLESS` | `Die_leg` | 2.1 |
| last blow on his side | `ON_SIDE` | `Die_side` | 2.1 |
| last blow on the head | `ON_HEAD` | `Die_head` | 2.0 |
| thrust in the belly that does not throw him | `BELLY` | `Die_belly` | 2.1 |
| last blow from behind | `FORWARD` | second part of `Die_beheaded` | 1.95 |
| everything else, such as a heavy blow to the body | `ON_BACK` | `Death01`, as before | 1.7 |

- The side of a blow counts only if it landed less than a quarter of a second before he went down.
- With the setting Blood on "Blood, no lost limbs" or "No blood", only the side of the blow counts.
- One side was made. The other is mirrored in the game.
- The 44 old clips in `assets/moves.json` are bit for bit the same. `anim/add.py` adds clips from a `.glb`.
- A fall now starts from the pose he had when he was struck (`rig.ts:222`). Before, an arm could change sides within one picture: up to 36 cm in the execution with the mace, now 14 cm at most in 48 tries.

**How often each fall is seen.** Counted in 240 battles at the ford without pictures (60 each with sword, longsword, axe and mace, with a stand-in for the player), by the same choice as in `rig.ts`. 1,414 men went down for good, 389 were knocked off their feet and got up again.

| Fall | Share of the men who went down for good |
|---|---|
| `Die_waist` | 20 % |
| `Die_beheaded`, without his head | 16 % |
| `Die_side` | 16 % |
| `Die_leg` | 13 % |
| `Death01`, a heavy blow to the body | 13 % |
| `Die_belly` | 9 % |
| `Die_head` | 7 % |
| `Death01`, other reasons | 3 % |
| `Die_beheaded`, second part, struck from behind | 2 % |

So 84 % of the deaths have a new fall. But all 389 knock-downs use `Death01` as well: a third of everything that falls in a battle (612 of 1,803) still shows that one old clip.

### Lying and getting up

- `lieOn()` (`rig.ts:251`) turns a lying man with the slope, `lies()` (`field.ts:73`) does it for the armies, `grade()` (`map.ts:61`) says how steep it is. On our 27 degree test slope his arms were 68 cm deep in the hill. Now no part of him is deeper than 7 cm.
- `leave()` (`rig.ts:248`) keeps weapon and shield where they fell while he gets up.

### The one change to the rules

`core.ts:249` and `core.ts:280`: how far a man slides once he has gone down for good. Struck on the head he keeps 0.3 of the old push, after a light thrust 0.4. If the blade goes through head or body, only 0.15 of that is left, for a leg 0.5. A cut from the side also carries him along with the blade. Damage, timing and the AI are untouched.

### Models

- New surfaces on the same shapes: same triangle counts, same names, same 53 bones, no point moved by more than 0.51 mm. Cuts and wounds sit where they did.
- The surfaces, the wounds and the new falls are our own work and free to use, also commercially.
- 34 joints more per body: 30 for the fingers, 4 helpers in the upper arms that share out the roll. `small()` (`rig.ts:86`) moves them.
- Faces, hair and skin are still the game's own, on purpose: it has 12 faces in 5 skins, our soldiers have one fixed face each.
- On "low" (phones) the pictures are halved while loading (`men3()`, `main.ts:50`).

### Wounds

`outline()` (`gore.ts:35`) measures the shape of the man at the cut, `cap()` (`gore.ts:53`) fills exactly that with one of seven painted cross-sections (`assets/wound`): arm, forearm, thigh, shin, neck, skull, waist.

### Armies

`assets/crowd.bin` was built again from the new bodies. Men who stand near share the pictures of the real men (`woven()`, `main.ts:116`). Triangles nobody can see are left out; they used to show as black holes at the shoulders.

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

Measured on this branch and on `main` (`6ec6318`) with the same scripts, on a cloud computer **without a graphics card**. Compare the columns; do not take the times as those of a real computer.

| | main | this branch |
|---|---|---|
| the game as one file | 23.2 MB | 31.9 MB |
| pictures of men and weapons in video memory, "low" | 238 MiB | 130 MiB |
| the same, "high" | 252 MiB | 363 MiB |
| draw calls, army battle with about 180 men | 374 | 398 |
| triangles in the same picture | 1.29 million | 1.41 million |
| one step of that battle, without drawing | 1.6 to 1.7 ms | 1.6 to 1.7 ms |
| one step with the 14 full men at the ford, without drawing | 1.4 to 1.6 ms | 1.6 to 1.7 ms |
| one cut, common enemy / captain (middle value) | 1.3 / 2.3 ms | 2.8 / 5.2 ms |
| slowest of the first cuts after loading | 42 to 86 ms | 45 to 61 ms |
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
| 44 battles with sword, spear, axe and mace | 44 won, no errors | `ARM=axe node dist/arena.cjs 10 w 0.5 ford` |
| all 48 cuts, 8 bodies at 6 places | the part comes off and lies there as a loose piece, 48 of 48; the wound is there in 96 more cuts, 96 of 96 | our script |
| all 150 moves of the Animation room | no errors, no larger jumps than on `main` (limit: a third more plus 8 cm) | our script |
| getting up after five kinds of blow | nothing moves more than 18 cm in one picture | our script |
| an army battle with 180 men | no errors | our script |

"Our script" is a test that opens the built page in Chromium. These tests are not in the project; the owner has them in `asset-team-workshop.zip`, folder `tests/`.

## Please look closely at

1. **`core.ts:249` and `core.ts:280`**, the push of the dead. It is the only thing in the rules of the fight that we touched.
2. **`rig.ts:212` to `222`**, the choice of the fall and how it takes over from the running pose. Everything a dying man does goes through it.
3. **`crowd.bin` has to be rebuilt after every change to a body or helmet** (`node tools/crowd.cjs`). Helmets are found by their number of points; if they do not match, the armies lose their helmets without an error.
4. **Models and clips cannot be merged line by line.** If both sides changed the same `.glb`, take one and do the other change again. For clips, run `anim/add.py` again.
5. **`blender/build.sh` would bring the old surfaces and hands back.** The new surfaces cannot be rebuilt from what is in the project.

## Known weak spots

- The first cuts after loading take 45 to 60 ms here. That was so before us, but it is a stutter you can feel. Cutting once, unseen, while the game loads might cure it.
- "Struck from behind" borrows the second part of the headless fall. It has no clip of its own.
- Every knock-down and every heavy blow to the body still plays the same old clip, a third of all falls.
- Hands only know open and closed, the same for every weapon.
- The pictures on the weapon rack (`rack.webp`) still show the old weapons.
- Clothes and body are one single object per man, with no skin underneath. Costumes cannot be swapped yet. Only helmet, cape, weapon, shield and colour are separate.

## Not tested

- A real phone, a real graphics card, any browser but Chromium. The frame rate on real machines is unknown.
- How falls look right beside walls, on siege ladders and on top of other bodies.

## Open from your order

| Your number | Clip | What the game shows today |
|---|---|---|
| 1, 2, 4, 6, 7 | `Die_side`, `Die_belly`, `Die_head`, `Die_leg`, `Die_beheaded` | **done** |
| not on your list | `Die_waist` | **done** |
| 3 | `Die_thrown` | the old `Death01`, lifted along an arc |
| 5 | `Die_running` | the fall that fits the blow, without the run-up |
| 8 | `Die_slow` | the fall that fits the blow, then he lies and bleeds |
| 9 | `Down_back`, `Up_back` | `Death01`, then the old `LayToIdle` |
| 10 | `Down_front`, `Up_front` | nobody is knocked onto his face |
| 11 | `Limp` | the old `Zombie_Walk_Fwd_Loop`, mixed in at about half |

## What we would do next, in this order

1. **Merge this branch**, after your newer work is on GitHub.
2. **Play it on one real phone and one real computer.** Same battle on `main` and on this branch, `F3` for the frame rate, `F2` for the log. It passes if the average and the worst stutter are no worse than on `main`. Do this before anything heavier goes in.
3. **`Down_back` with `Up_back`, then `Die_thrown`.** Together they replace the old clip in 573 of the 612 falls that still use it.
4. **`Down_front` with `Up_front`, `Die_running`, `Limp`, `Die_slow`.**
5. **Pack the pictures for the graphics card (KTX2)** if memory or download size is a problem on real machines. In our test a packed set needed about an eighth of the video memory and looked the same.
6. **Costumes:** one real body under everything, clothes as separate pieces on top, all split at the same places as the body. This has to be decided before more surfaces are painted, because it changes how they are built.

## Questions for you

1. Is there newer work that is not on GitHub, and does it touch the files above?
2. How large may the game be as one file? It is 31.9 MB now.
3. Where should our scripts and painted sources live: in the project (about 65 MB), or outside?
4. Which open clip do you need first? Our suggestion: `Down_back` with `Up_back`.
5. Are costumes planned? If so, should the bodies be split first?

## Not in the project

The owner has these:

- `deaths-with-the-new-models.mp4`, `army-before-and-now.jpg`, `new-models-in-the-game.jpg`: a film and two pictures of what this branch does.
- `asset-team-workshop.zip`: our scripts for falls, surfaces, wounds and tests, with a guide.
- `captain-kit-2-*.zip`: 14 soldiers with 1,135 clips for Unity, Unreal and Blender. The browser game does not use them. They were checked in three.js, Blender and Godot, not in Unity or Unreal.
