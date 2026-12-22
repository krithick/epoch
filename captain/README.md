# Captain

A 3D medieval fight at a river ford, seen over the captain's shoulder. You fight; eight men fight beside you and think for themselves; a dozen enemies do the same, and learn how you fight.

## How the fighting works

Every blow comes from one of four sides: above, right, left, or a thrust from below. A guard covers one side at a time, and it takes a moment to move. So a fight is about finding the open side, making him guard the wrong one (a feint), or being faster than he can answer (combos, and the riposte after a parry). Where a blow lands matters: helmets turn cuts to the head, mail turns cuts to the side, a thrust gets through both.

A raised shield or blade blocks. Raised just before the blow lands it parries: the sword sweeps the attack aside and the attacker is open for a moment. Two blows on the same line clash and both fighters are thrown back.

**Switching.** X changes weapon (sword and shield, longsword, spear and shield, poleaxe), V changes view (over the shoulder, close, from the side, own eyes). Both are also buttons on the screen. The menu and the pause screen have weapon, armour, view, fight speed and impact.

- `src/sim/` is the fight, with no graphics in it. `core.ts` (sides, guards, blocks, feints, combos, wounds, arrows), `brain.ts` (the duelling network: what to do, where to strike, where to guard), `squad.ts` (who fights whom, flanking, traps, rescue, fear, learning the captain's habits, orders), `battle.ts` (practice, duels, and the battle for the ford), `map.ts`, `barks.ts`.
- `src/client/` is the 3D game (three.js). `gore.ts` cuts bodies: the severed part becomes a mesh of its own, posed as it was, and flies off with whatever the hand held; stumps, spurts and pools come with it, and the Blood setting turns it down or off. `skirt.ts` hangs skirts on small chains that swing and slide off the legs. `poses.ts` is the pose book: every guard, blow, parry, rebound and hit reaction as key poses. `rig.ts` carries a man from pose to pose and solves them onto the skeleton (hips, spine, arms, blade, feet that stay planted until he steps); library clips do the walking, running, kneeling, falling and getting up. `lab.ts` is the animation room. `skin.ts` is what happens to a surface (cuts, blood, dents, breathing, swinging cloth, capes). `scene.ts` and `tex.ts` are the map. Then `main.ts` (controls, camera, the star, practice lessons), `talk.ts` (orders in plain words) and `audio.ts`.
- `blender/` builds the models from code: `human.py` (a real human body fitted onto the motion library's skeleton), `army.py` (clothes and armour cut from that body, faces with blend shapes), `props.py` (weapons and scenery), `textures.py` (ground, stone, leaves, sky), `looks.py` (pictures of the soldiers). The finished files are in `assets/`, so none of this is needed to build the game.
- `anim/extract.py` takes the motion clips, unchanged. `sound/mix.py` layers the recorded sounds.
- `tools/` trains and measures the fighters. `motion.ts` plays every blow without graphics and measures what the eye would complain about. `states.ts` does the same for everything between blows: every weapon, standing, walking, running, guarding, getting up. `seat.ts` and `blows.sh` fit hands and elbows to the poses, so weapons lie in the fist and wrists bend like wrists; run them after changing `poses.ts`.
- `../.claude/agents/plain-words.md` is an agent that turns everyday feedback ("I can't feel the hit") into a technical brief.

## The animation room

The second tab in the game. Pick two men, a weapon and a move, and choose whether it lands, is blocked, parried or misses. Slow it down, step frame by frame, drag the timeline, turn the camera, show the skeleton and the blade's path, and switch each part of the rig on or off. It drives the same fight and the same bodies as the game.

## Where things come from

Everything here is public domain (CC0): bodies, faces and skin from MakeHuman; motion clips from the Universal Animation Library 1 and 2 by Quaternius; ground, stone, bark and sky from Poly Haven; oak leaves from ambientCG; sounds from OpenGameArt (credits in `sound/mix.py`).

```
npm install
npm run build        # writes dist/index.html, one self-contained page
npm run check        # type-check
npm run train        # one minute of self-play, continues from assets/brain.json
npm run arena        # whole battles without graphics, with a stand-in captain
node dist/motion.cjs sword   # chest, wrist, feet and blade, in numbers, for one weapon
node dist/measure.cjs # win rates of the trained brain
```

## How the fighters learn

The duelling brain is a small neural network trained by self-play over about 2.3 million practice fights: each round tries small random changes, plays them against earlier versions of itself, the hand-written brain it started from, and scripted captains with habits, and moves towards what won. In the game every enemy who can see you remembers which side you strike from and how you answer a raised weapon. Once one of them is sure of a habit he shouts it to the others. Enemies who get away keep what they learned.

Measured over 800 duels each, against a scripted captain who favours one side: 55% won without memory, 59% when learning during the fight, 63% when already told. `npm run arena` plays the duel ladder and whole battles with a stand-in player of middling skill.
