# Captain

A 3D medieval fight at a river ford, seen over the captain's shoulder. You fight; eight men fight beside you and think for themselves; a dozen enemies do the same, and learn how you fight.

## How the fighting works

Every blow comes from one of four sides: above, right, left, or a thrust from below. A guard covers one side at a time, and it takes a moment to move. So a fight is about finding the open side, making him guard the wrong one (a feint), or being faster than he can answer (combos, and the riposte after a parry). Where a blow lands matters: helmets turn cuts to the head, mail turns cuts to the side, a thrust gets through both.

A raised shield or blade blocks. Raised just before the blow lands it parries: the sword sweeps the attack aside and the attacker is open for a moment. Two blows on the same line clash and both fighters are thrown back.

**Switching.** X changes weapon (sword and shield, longsword, spear and shield, poleaxe), V changes view (over the shoulder, close, from the side, own eyes). Both are also buttons on the screen. The menu and the pause screen have weapon, armour, view, fight speed and impact.

- `src/sim/` is the fight, with no graphics in it. `core.ts` (sides, guards, blocks, feints, combos, wounds, arrows), `brain.ts` (the duelling network: what to do, where to strike, where to guard), `squad.ts` (who fights whom, flanking, traps, rescue, fear, learning the captain's habits, orders), `battle.ts` (practice, duels, and the battle for the ford), `map.ts`, `barks.ts`.
- `src/client/` is the 3D game (three.js): `rig.ts` (motion clips, plus live corrections so blades meet the spot they strike, shields go to the side they guard, and bodies take the jolt), `moves.ts` (the clips), `skin.ts` (what happens to a surface: cuts, soaking blood, dents, scratches, splintered shields, a bloody blade, plus faces, breathing, swinging cloth and capes), `scene.ts`, `main.ts` (controls, camera, the star, practice lessons), `talk.ts` (orders in plain words), `audio.ts` (all sound is synthesized).
- `anim/` fits the motion clips to our skeleton. They come from the Universal Animation Library 1 and 2 by Quaternius (https://quaternius.com), released as CC0.
- `blender/` builds every model from code. The finished models are in `assets/`, so Blender is only needed to change them.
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

The duelling brain is a small neural network trained by self-play over about 2.3 million practice fights: each round tries small random changes, plays them against earlier versions of itself, the hand-written brain it started from, and scripted captains with habits, and moves towards what won. In the game every enemy who can see you remembers which side you strike from and how you answer a raised weapon. Once one of them is sure of a habit he shouts it to the others. Enemies who get away keep what they learned.

Measured over 800 duels each, against a scripted captain who favours one side: 55% won without memory, 59% when learning during the fight, 63% when already told. `npm run arena` plays the duel ladder and whole battles with a stand-in player of middling skill.
