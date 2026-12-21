# Captain

A 3D medieval fight at a river ford, seen over the captain's shoulder. You fight; ten men fight beside you and think for themselves; a dozen enemies do the same, and learn how you fight.

- `src/sim/` is the fight, with no graphics in it. `core.ts` (swings, blocks, parries, wounds, arrows; the player and every NPC send the same controls), `brain.ts` (the duelling network), `squad.ts` (who fights whom, flanking, traps, rescue, fear, learning the captain's habits, orders), `battle.ts` (one fight from start to end), `map.ts` (the ford, walking and sight), `barks.ts` (what they shout).
- `src/client/` is the 3D game (three.js): `rig.ts` (poses worked out live, no recorded animation), `scene.ts` (the place and effects), `main.ts` (controls, camera, what the player sees), `talk.ts` (orders in plain words, and Claude when the page has it), `audio.ts` (all sound is synthesized).
- `blender/` builds every model from code: `soldiers.py` and `props.py`. The finished models are in `assets/`, so Blender is only needed to change them. `blender/build.sh path/to/python` rebuilds everything with the `bpy` module.
- `tools/` trains and measures the fighters.

```
npm install
npm run build        # writes dist/index.html, one self-contained page
npm run check        # type-check
npm run train        # one minute of self-play, continues from assets/brain.json
npm run arena        # whole battles without graphics, with a stand-in captain
node dist/measure.cjs # win rates of the trained brain
```

## How the fighters learn

The duelling brain is a small neural network trained by self-play: each round tries small random changes, plays them against earlier versions of itself, the hand-written brain it started from, and scripted captains with habits, and moves towards what won. In the game every enemy who can see you counts what you do when you open a fight, when someone raises a weapon at you, and when you have just been hit. Once one of them is sure of a habit he shouts it to the others, unless you stop him first. Enemies who get away keep what they learned and come back with it.

Measured over 800 fights each, against a scripted captain who keeps repeating himself: 64% won without memory, 75% when learning during the fight, 81% when already told.
