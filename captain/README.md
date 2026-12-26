# Captain

A 3D medieval game seen over the captain's shoulder. You fight; your men fight beside you and think for themselves; the enemies do the same, and learn how you fight.

## The valley

The main game is a valley of about 210 by 290 metres, held by Sir Ranulf from a castle in the north. Six places can be freed: the burning village of Millbrook, an ambush on the old road, the river ford, a watchtower, a camp with captives, and the castle. Any three open the castle gate. Each place gives something (men, silver, mail, fewer guards at the castle). Patrols walk the roads.

At a fire that is yours you rest (hold E), heal, spend silver with the smith, hire men (eight at most; four ride with you, the others wait by the fire), and ride to your other fires. M opens the map; the strip along the top shows what lies where and how far. If you fall you wake at the last fire: freed places stay yours, a fifth of the silver is lost. Progress is saved in the browser. Taking the castle opens a harder valley, and you keep your upgrades.

Practice with Hob, the duel ladder and the single battle at the ford are still there.

### The war for the valley

You start with about twenty soldiers in companies of spears, swords and archers, and they march behind you in a column wherever you go. Every place is held by a garrison (10 to 60 men) next to Ranulf's few best fighters, and it is yours when both are beaten.

- **Your army grows.** Each place you free sends men, and at a fire you hire five at a time. Half of the fallen come back wounded after a rest. The most is 110. Falling yourself costs about a fifth of the men who were with you.
- **Commanding** is the same as on the battlefield: `1` to `6`, `Z` for one company, `C` for the view from above, `T` to say it. Companies that charge come back to you when nobody is left close by.
- **On the map (`M`)** you choose where each company goes: with you, or on guard at a place that is yours. Said aloud it works too: "archers, guard the camp".
- **Ranulf strikes back.** Once a place is yours, armies leave the castle now and then to take one back. A horn warns you, and compass and map show where they are. A place without defenders falls after about ten seconds; one with a company on guard usually holds. The men he sends out are missing at the castle.

`src/sim/war.ts` is that war: `class War extends Host`, the same soldiers as in the army battles with roads, houses, a river and a gate in the way. Companies far from the captain sleep: they are one point on the road, and fights between them are settled by numbers. `node dist/ride.cjs 3 0.4` rides through it with a stand-in captain, and `PROF=1` lists what the slowest moments are made of.

### The castle

When three places are free, a ram and six ladders stand ready before Ranulf's walls. **Storm the castle** on the menu is the same fight by itself, with 45, 80 or 110 men.

- **The ram** (`7`): a company pushes it to the gate, eight men under its roof, and swings the log until the doors give way. `E` puts your own shoulder to it.
- **Ladders** (`8`): men carry them to the wall, set them up and climb. Those above push a ladder off when nobody is on it. `E` climbs.
- **On the wall** there are galleries behind the battlements, with a stair down to the yard on each side. `F` shoves a man over the edge, and heavy blows can throw him over too.
- **From inside** three men at the gate can lift its bar, or you alone: hold `E`.
- **The garrison** throws stones, shoots, crowds round the tops of the ladders and waits behind the gate. Block, and your shield takes the stone.
- **Under the wall** a stone knocks down whoever does not look up. A ring on the ground shows where the next one lands. Block with a shield and it does nothing, without one it hurts half as much, and a dodge makes it miss. Swords and spears hold their shields over their heads by themselves (`cover()` in `siege.ts`, the clip `roof` in `crowd.ts`).
- From above (`C`) you can click the ram, the gate or a spot on the wall. Said aloud it works too: "axes, take the ram", "swords, ladders on the left". What the gate has suffered stays when you fall and come back.

`src/sim/siege.ts` has the rules. The galleries are real ground: `floor()` in `map.ts` gives their height, `gap()` keeps men on different levels from reaching each other, and `bars()` stops arrows and the camera at the right height. `src/client/storm.ts` draws the engines, doors, stones and planks; the models come from `blender/siege.py` (`python siege.py out`, then `gltf-transform optimize out/siege.glb assets/siege.glb --compress quantize ...` as in `build.sh`). `SIEGE=80 node dist/ride.cjs 3 0.4 0 v` storms it without graphics; `NORAM=1` uses only ladders, `NOLAD=1` only the ram.

### Defending the castle

**Defend the castle** on the menu turns it round: you are inside with 26, 45 or 63 soldiers, and Ranulf comes three times, first with ladders, then with a ram, at last himself. Each time you win he brings more men the next time.

- **Push ladders off**: `E` at the top of one. Whoever is on it goes down with it.
- **Stones**: `E` at a heap throws one at whoever you look at below.
- **Burning pitch**: `E` at the lever at either end of the gate tips the cauldron over it. It sets the ram on fire and needs 38 seconds to get hot again.
- **The gate**: `E` behind it. Your shoulder takes a part of each blow of the ram, and mends the doors when it is not there.
- **Your soldiers** have duties and see to them alone: `7` the gate, `8` the wall, `9` the yard. Any other order takes them away from it, and the same keys send them back.
- **Between attacks** there are 40 seconds (`N` cuts that short): half of the fallen get up, the gate is mended, and at the fire in the yard you can rest, hire and buy.

`src/sim/hold.ts` leads both sides; `att` in `src/sim/siege.ts` says who attacks, and the ram, ladders, stones and the gate work the same way for either. `node dist/hold.cjs 5 0.5 80` defends it without graphics (`LAZY=1`: the captain only fights whoever comes to him, `SLOW=4`: he makes up his mind every 4 seconds). The cauldron, its frame and the levers come from `blender/siege.py`.

## How the fighting works

Every blow comes from one of four sides: above, right, left, or a thrust from below. A guard covers one side at a time, and it takes a moment to move. So a fight is about finding the open side, making him guard the wrong one (a feint), or being faster than he can answer (combos, and the riposte after a parry). Where a blow lands matters: helmets turn cuts to the head, mail turns cuts to the side, a thrust gets through both.

A raised shield or blade blocks. Raised just before the blow lands it parries, and a quick tap is enough, because the guard stays up for 0.28 s: the sword sweeps the attack aside and the attacker is open for a moment. Two blows on the same line clash and both fighters are thrown back.

**One fight at a time.** The man you face stays your man until he is down, runs, or you press Q (or turn the wheel); the mouse only picks the side you strike from. In battles the ground round the two of you is kept clear: one enemy fights you, at most one more waits where you can see him, the others pair off with your men further out, and any beyond that hold back until a place comes free. `Squad.giveWay` and `Squad.assign` do this; `tools/crowd.ts` measures it (men within 3 m, enemies on you, how often somebody blocks your view), and both `arena` and `ride` print it. While you fight, the screen shows only what the fight needs.

**Weight.** A blow is held for a moment and then drags on through him; the camera leaps in and drops. An ordinary cut rocks a man back about half a metre. A heavy one (held blow, combo, riposte, whirl) folds him and drives him back a metre and a half, or takes him off his feet: he lands on his back, lies there, and has to climb up. Struck while he lies there, he takes much more. Men who are killed are carried by the blow until the ground stops them, and they fall the way they were struck (`Fall` in `rig.ts`). Cut in the side, a man folds over it, turns, goes down on that hip and arm and rolls onto his face. Run through, he doubles over both hands, sinks to his knees and tips forward. Struck on the head, he drops where he stood; struck from behind, he falls on his face; a heavy blow to the body takes him off both feet and he slides on his back. Whoever is only knocked down sits down hard, breaks the fall with his arms, and comes up again over one hand and one knee (`Down_back`, `Up_back`). Without his head he stands for half a second before the knees fold; without a leg he tips over on that side; when he is cut in two, the legs stand a moment longer. The rules slide him the way the blade goes, so walls stop him, and push him less where he goes down by himself. Whoever lies down lies on the ground as it is, turned with the slope (`lieOn` in `rig.ts`, `lies` in `field.ts` for the armies), and what he dropped stays where it fell until he picks it up. In the Animation room choose "Off his feet, and up again" or one of the ways "He dies" to see it. The hit sounds are mixed so that their weight sits between 100 and 450 Hz as well as below, because small speakers play nothing deeper.

**Swings.** A cut is written down as a circle (`src/client/swings.ts`): at nine moments, where on the circle the hand is, how far out, where the blade points, and what hips and chest do. The blade trails the hand, whips past it at the moment of contact, tears on through him and comes to rest on the other side; the hips run a little ahead and the shield arm a little behind. Only a shield, a parry or another blade throws it back. Thrusts are drawn out again. No two blows are quite the same, and every man has his own way: brawlers swing wide, masters waste nothing. `tools/blows.sh` fits elbows, palms and grips so that no wrist bends further than it should.

**The bow.** The fifth weapon (X). Hold to draw, let go to loose; the arrow goes where the middle of the picture points, as fast as the bow was drawn. Men who see you aim raise their shields, which leaves head and shins open.

**Faces.** Every man has his own: one of twelve sculpted faces, one of five skins, his own eyes, brows, hair, beard, dirt and build, all worked out from his name, so a man you have met looks the same next time (`src/client/heads.ts`). The skin lets a little light through, a beard is up to twenty layers of hair, and eyes look about. Faces follow the fight: anger when he faces you, gritted teeth in a blow, pain, fear when his courage goes, and a pale, slack face when he is dead. Helmets are separate; a good blow to the head can knock one off. The Animation room has a page for looking at any face up close, a plain stage, limbs in colours, and a button that plays every move for every man.

**Other ways to strike.** What you are doing decides the blow: run and strike to leap in, step aside and strike at once for a spinning cut that reaches everyone round you, hold S with the side below for a cut at the legs, strike a man on the ground to stab down, run and shove to ram him back or over (the same man braces himself against the next ram for ten seconds, `WARY`). There are eight three-blow combos, some with their own end (Headsman takes the head, Splitter cuts from shoulder to hip, Butcher takes more than one part). `TRICKS` and `COMBOS` in `core.ts`.

**Styles.** Every enemy has his own way of fighting (`STYLES` in `brain.ts`): brawler, lancer, crusher, trickster, master. The network decides when to defend and when to answer; the style decides how he attacks, how he moves, which tricks he uses, and how long he stands still before he starts something himself. The chances of the two are mixed openly, and the battle ground shows the result. Training still uses the network alone.

**What comes off, what tears.** Every limb can be cut at different heights (hand, forearm, upper arm, foot, shin, thigh), and again nearer the body; heads at the neck or through the skull; the body straight or from shoulder to hip. Heavy blows often take more than one part, and the dead can be cut further. Capes are sheets of thread that part along the blade, so strips hang and pieces fall; skirts are slit and holed; tight cloth gapes with frayed edges; scraps flutter down (`gore.ts`, `skin.ts`, `scraps.ts`). The Blood setting still turns limbs or all blood off. What shows inside is a slice of a real body for each place he can be cut through: arm, forearm, thigh, shin, neck, skull and waist (`assets/wound`). It is as wide as he is at that very spot, measured on his own body at the moment of the cut (`outline()` in `src/client/gore.ts`), so nobody is hollow.

**Switching.** X changes weapon (sword and shield, longsword, spear and shield, poleaxe), V changes view (over the shoulder, close, from the side, own eyes). Both are also buttons on the screen. The menu and the pause screen have weapon, armour, view, fight speed and impact.

- `src/sim/` is the fight, with no graphics in it. `core.ts` (sides, guards, blocks, feints, combos, wounds, arrows), `brain.ts` (the duelling network: what to do, where to strike, where to guard), `squad.ts` (who fights whom, flanking, traps, rescue, fear, learning the captain's habits, orders), `battle.ts` (practice, duels, and the battle for the ford), `valley.ts` (the places, their crews, patrols, rewards, fires, saving; bands wake when you come near and sleep when you leave), `map.ts` (the land, roads, buildings, what is solid, route finding), `barks.ts`.
- `src/client/` is the 3D game (three.js). `scene.ts` is the land: ground in tiles, grass sown round the camera, fine trees near and plain ones far off, fires, smoke and banners. `journey.ts` is the compass, the map and the camp page. `gore.ts` cuts bodies: the severed part becomes a mesh of its own, posed as it was, and flies off with whatever the hand held; stumps, spurts and pools come with it, and the Blood setting turns it down or off. `skirt.ts` hangs skirts on small chains that swing and slide off the legs. `poses.ts` is the pose book: every guard, blow, parry, rebound and hit reaction as key poses. `rig.ts` carries a man from pose to pose and solves them onto the skeleton (hips, spine, arms, blade, feet that stay planted until he steps); library clips do the walking, running, kneeling, falling and getting up. `lab.ts` is the animation room. `skin.ts` is what happens to a surface (cuts, blood, dents, breathing, swinging cloth, capes). `scene.ts` and `tex.ts` are the map. Then `main.ts` (controls, camera, the star, practice lessons), `talk.ts` (orders in plain words) and `audio.ts`.
- `blender/` builds the models from code: `human.py` (a real human body fitted onto the motion library's skeleton), `army.py` (clothes and armour cut from that body, and the helmets, which are models of their own), `head.py` (one detailed head for everybody: twelve sculpted faces, seven expressions, eyes, teeth, brows, hair; plain numpy, no Blender), `props.py` (weapons and scenery), `village.py` (houses, tents, palisades, watchtower, castle), `textures.py` (ground, stone, leaves, sky), `looks.py` (pictures of the soldiers). The finished files are in `assets/`, so none of this is needed to build the game.
- **Surfaces** are newer than the shapes. The eight bodies, the helmets, shields, weapons and capes were painted again for this game after `blender/` had built them: quilting, engraving, rivets, wear, dirt and real relief (`assets/*.glb`, `assets/cape`). The shapes are the same to half a millimetre, so every cut and wound sits where it did. The bodies also have joints that `blender/` does not know: fingers, which close round a hilt and open when the hand is empty, and two helpers in each upper arm that share out its roll, so the shoulder keeps its shape (`small()` in `src/client/rig.ts`). **Running `blender/build.sh` would bring the old surfaces and hands back.** On "low", which phones get by themselves, the pictures of men and weapons are halved while they load.
- `anim/extract.py` takes the motion clips, unchanged. `anim/add.py` puts our own clips from a `.glb` on the soldiers' skeleton beside them (`python add.py clip.glb assets/moves.json`). `sound/mix.py` layers the recorded sounds.
- `tools/` trains and measures the fighters. `motion.ts` plays every blow without graphics and measures what the eye would complain about. `states.ts` does the same for everything between blows: every weapon, standing, walking, running, guarding, getting up. `seat.ts` and `blows.sh` fit hands and elbows to the poses, so weapons lie in the fist and wrists bend like wrists; run them after changing `poses.ts`.
- `../.claude/agents/plain-words.md` is an agent that turns everyday feedback ("I can't feel the hit") into a technical brief.

**The camera near houses.** `camera()` in `main.ts` usually looks over the right shoulder. When a wall or the edge of a roof is in the way it takes the best free place round the captain (`SPOTS`), if need be lower down, so that both men stay in view and it never stands inside a house.

### Besides striking

Hold `G` to aim and let go to throw whatever is in hand (a spear stays in the man it hits). The ring turns gold when it would hit, and blue when a shield is in the way (`covered` in `main.ts`); a quick press throws at the man you face; after that you pick a weapon up before you can throw the next (`spent`). `E` picks up a weapon or finishes a man who is badly hurt or reeling, `H` pulls an arrow or a spear out and then binds the wound, `B` is a war cry, and running with `Space` is a roll. With a long weapon in both hands a shove becomes a kick. Enemies throw, pick up and pull arrows out as well. The rules are in `src/sim/deeds.ts`, the poses, with five executions for two men, in `src/client/acts.ts`.

### Shields and prisoners

A shield is a thing in the world (`src/sim/shield.ts`): a plate with an outline, a place and a direction, told to the rules from the pose on the screen. Arrows and thrown weapons that meet it stop there and stay in it, guarding or not. Blows hack pieces off (up to four straight cuts, ragged along the grain, drawn by the `WOOD` part of `src/client/skin.ts`), nothing is stopped where a piece is missing, and in the end the rest bursts into boards that take their arrows along. The simple men in an army have the same shields.

Whoever surrenders goes down on his knees. `E` takes him in: he is dubbed, his coat turns, and he fights for you (in the valley up to eight men, in an army everybody who kneels near him). `F` puts him to death, and the others will be slower to kneel. After a battle at the ford or between armies you decide about all who still kneel: take them in, let them go, or kill them. Men taken in are there at the next battle.

## Command an army

Two armies on the meadow by the old road: 40, 90 or 150 men a side, in four companies (spears, swords, archers, axes). `1` to `6` are orders for everyone, `Z` chooses one company, `T` takes an order in plain words, and `C` shows the field from above, where time nearly stands still: click a company, then the ground or an enemy, or drag to draw the line it should stand in. Each win brings a bigger enemy.

- **Every man is one man** (`src/sim/host.ts`): a place in the line, a foe, wounds, a nerve. Shields, a shield wall, spears against runners, flanks, height, breath and morale decide a blow; a company that has lost too many or is struck from behind runs, and may gather again. The captain's presence and his war cry hold them.
- **The other general** follows one of three plans (a straight attack, a hook round one side, or waiting), braces his spears when he sees a charge, keeps his axes back and sends them where you are weakest. He sees the field, not your orders.
- **Near the captain** men become full fighters with the trained brain, and go back into the crowd afterwards.
- **Drawing them** (`src/client/crowd.ts`): `node tools/crowd.cjs` reduces the real models to about 5,500 and 1,000 triangles (`assets/crowd.bin`). Run it again after any change to the bodies or helmets: helmets are found by their number of points. Those who stand near share the pictures of the real men, so they cost no memory of their own; far away every point has one colour. When the first battle starts, a real body acts out every movement once; its bones are kept in a picture and played back by the graphics card. 300 men cost about 3.5 ms a frame on one core and about sixteen draw calls.
- `node dist/army.cjs 6 90` fights army against army without a captain; `node dist/lead.cjs 6 90 0.5 led` puts a stand-in captain in command.

## The battle ground

A tab in the game: one to eight opponents, with everything they do and think laid open while you fight them. The panel follows the man you face.

- **How many:** enemies (1 to 8), how many may attack at once (1 to 4), and friends (0 to 4). The dead stay where they fell for a while, and a new man steps in for each. Tick boxes decide whether they can die and whether you can.
- **M** lists your attacks.

- **What he may do** (keys 1 to 4): stand still, only block, only attack, think for himself. Keys 5 to 0 and the buttons make him do one thing now. Sliders set how late he notices you and how long he rests between attacks.
- **His mind:** the chance he gave each of his eleven moves, which were impossible and why, what he picked, where he would strike and guard, what he believes you are doing next to what you are really doing, and what he has learned about your habits.
- **What tipped it** is worked out, not guessed: one thing he noticed is taken away, the same network is asked again, and the drop in the chance of his choice is shown.
- **The strip** at the bottom shows the last four seconds: you, what he sees of you (late), what he wants, what he does.
- **Time:** P freezes, `.` moves one step, `[` and `]` change speed. Esc frees the mouse, H hides the panels. The coloured wedge on the ground is exactly the area the rules test for a hit.

The recorder sits inside `duel()` in `brain.ts` and never draws a random number, so a fight is the same with or without it. `node dist/mind.cjs` checks that, and compares the chances shown with what he then did. The page is `src/client/ring.ts`.

## How to play

The game has its own manual: `F1`, `?`, or **How to play** on the menu and in the pause screen (the `?` button on a phone). It opens at the topic that fits what is going on, the fight waits meanwhile, and it can be searched in plain words. **Show me** plays the move in the animation room, **Practise it** starts that lesson with Hob.

- `src/client/book.ts` is the text: every topic, key and phone control. What is written there has to be true: `node dist/manual.cjs` holds its numbers and rules against the game itself.
- Practice has 18 lessons, each of which can be started alone (`LESSONS` in `main.ts`).
- `src/client/guide.ts` leads through the first valley, army battle and siege one step at a time. `N` skips a step.

## The log and the counter

**F2** stops the game, writes down this moment and copies the log; **F3** shows the FPS counter. Both are also in the menu, for phones.

- `src/client/log.ts` is always on. It measures every picture in six parts (rules, events, soldiers, world, screen, drawing), keeps the worst stutters with what was special about them (a new soldier, a limb, a new shader, a memory cleanup), and writes down errors, falls, orders, pages and settings with time and place. It lives on the player's computer until it is pasted somewhere; a session that breaks off is told in the next log.
- `src/client/report.ts` is the page, the counter, and a watch that notices what gives no error: a captain who cannot move, a view that does not turn, a camera stuck close, a broken position.
- `node tools/where.mjs log.txt` turns the positions in a log back into lines of the source. Every build has a number (fingerprint of the code, a dash, the commit it was built on), and the log carries it.

**Smooth pictures.** What used to stop the picture for a moment, and what is done about it: shaders are made while loading, for the picture they are used in (`shaders`), after one man has been cut up behind the curtain (`rehearse`); faces and beards of soldiers who may come close are shaped while they are far away (`getReady`); the size of a model is measured once, not for every man (`round`); what one blow takes off comes off one part per picture; and the loops that run for every thread of cloth and blade of grass leave nothing behind for the browser to clean up.

## Weapons

Fourteen, all in `WEAPONS` in `src/sim/core.ts`: sword, falchion, battle axe, mace, flail, two daggers, longsword, greatsword, spear, poleaxe, war hammer, halberd, longbow, crossbow. Besides damage, speed and reach each has six qualities: `pierce` (how much of the armour does not help), `wreck` (against shields), `heft` (pushes, throws down, tires), `cut` (takes limbs; 0 is blunt), `wide` (how far a sweep carries on into others) and `wrap` (how much of a blow gets round a shield: the flail).

- **The rack** (`src/client/rack.ts`): hold `X`, point at one, let go. A tap goes back to the weapon before. Its figures come from `assets/measured.json`, which `node dist/power.cjs 40 save` measures by striking men who stand still. Run it again after changing a number.
- **Who carries what:** `outfit()` gives fighters of the sword and poleaxe kind a weapon that goes with their name. Levies and the simple soldiers of the armies keep to the plain ones.
- **Two daggers** use both hands: poses have a second blade (`lb`, `le`, `lp` in `poses.ts`), and blows from the left are the right-hand ones turned over (`flip`). `back` makes them hit harder from behind, or on a man who is down or off his guard. `G` throws a small knife instead of the daggers.
- **The crossbow** needs no drawing. Its bolts go through a shield (`pierced`) and ignore most armour. Loading (`span` in `deeds.ts`) takes 2.3 seconds, standing still, in two stages: the string first, then the bolt; what is done stays done. String and bolt are moved by `src/client/bolt.ts`. Some archers carry one.
- **The flail's chain** is simulated (`src/client/chain.ts`). Models: `blender/arms.py` (`assets/arms.glb`), pictures on the rack: `blender/rack.py`.

## Surrender

A beaten man may drop to his knees. `src/client/white.ts` puts a small white flag above each of them (fighters and the simple soldiers of the armies alike); it grows with the distance, so he can be found in a crowd, from far away and from above. Beside him, `E` takes him in and `F` kills him.

## The animation room

A tab in the game. Pick two men, a weapon and a move, and choose whether it lands, is blocked, parried or misses. Slow it down, step frame by frame, drag the timeline, turn the camera, show the skeleton and the blade's path, and switch each part of the rig on or off. It drives the same fight and the same bodies as the game.

## Where things come from

Everything here is public domain (CC0): bodies, faces and skin from MakeHuman; motion clips from the Universal Animation Library 1 and 2 by Quaternius, except the falls `Die_*`, `Down_back` and `Up_back`; those falls, the surfaces of men, weapons and capes, and the wounds were made for this game; ground, stone, bark and sky from Poly Haven; oak leaves from ambientCG; sounds from OpenGameArt (credits in `sound/mix.py`).

```
npm install
npm run build        # writes dist/index.html, one self-contained page
npm run check        # type-check
npm run train        # one minute of self-play, continues from assets/brain.json
npm run arena        # whole battles without graphics, with a stand-in captain
node dist/ride.cjs 3 0.25    # rides through the whole valley without graphics: won, falls, time, anyone stuck
node dist/power.cjs 40       # what each weapon really does: blows to kill, against cloth, mail, plate and shields
node dist/manual.cjs         # is every number and rule in the manual true?
node dist/motion.cjs sword   # chest, wrist, feet and blade, in numbers, for one weapon
node dist/measure.cjs # win rates of the trained brain
```

## How the fighters learn

The duelling brain is a small neural network trained by self-play over about 2.3 million practice fights: each round tries small random changes, plays them against earlier versions of itself, the hand-written brain it started from, and scripted captains with habits, and moves towards what won. In the game every enemy who can see you remembers which side you strike from and how you answer a raised weapon. Once one of them is sure of a habit he shouts it to the others. Enemies who get away keep what they learned.

Measured over 800 duels each, against a scripted captain who favours one side: 55% won without memory, 59% when learning during the fight, 63% when already told. `npm run arena` plays the duel ladder and whole battles with a stand-in player of middling skill.
