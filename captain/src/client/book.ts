// How to play: everything that can be done in the game, by topic, with its key. Keys stand in [brackets]; `t` is the same thing on a phone.
// What is written here has to be true: tools/manual.ts holds its numbers and rules against the game.
import { COMBOS, RACK, WEAPONS } from '../sim/core';
import measured from '../../assets/measured.json';

export interface Entry { /** What it is called. */ n: string; /** How it is done, with keys; and on a phone, where that is different. */ k: string; t?: string; /** What it does, and when it helps; and on a phone, where that is different. */ x: string; tx?: string; /** Makes no sense on a phone. */ desk?: boolean; /** A move in the animation room that shows it, and the weapon for it. */ see?: string; arm?: string; /** A lesson with Hob that teaches it. */ try?: string; /** Other words people might look for. */ w?: string; /** A mode to begin. */ go?: string }
export interface Topic { id: string; name: string; intro: string; list: Entry[] }
const ARROW = ['↑', '→', '←', '↓'], SAY = ['above', 'right', 'left', 'thrust'];
export const TOPICS: Topic[] = [
  { id: 'start', name: 'Where to begin', intro: 'You are a captain. You fight with your own hands, and your soldiers fight beside you. If you are new, take these in order.', list: [
    { n: 'Learn to fight', k: '', x: 'Hob shows you one thing at a time and waits until you have done it. [N] skips a lesson.', tx: 'Hob shows you one thing at a time and waits until you have done it. [Next] skips a lesson.', go: 'spar', w: 'tutorial practice training lesson beginner' },
    { n: 'Duel', k: '', x: 'One enemy at a time. There are five, each better than the last.', go: 'duel', w: 'one against one 1v1' },
    { n: 'Battle at the ford', k: '', x: 'You and a small band against Ranulf’s men, for one river crossing. A short battle.', go: 'ford', w: 'small battle' },
    { n: 'Win back the valley', k: '', x: 'The main game. Free six places, let your army grow, and take the castle at the end. It saves by itself.', go: 'valley', w: 'campaign story main game' },
    { n: 'Command an army', k: '', x: 'One big battle in a meadow. You lead four companies from among them.', go: 'field', w: 'large battle troops' },
    { n: 'Storm the castle', k: '', x: 'One siege by itself: a ram, ladders, and the walls.', go: 'siege', w: 'siege' },
    { n: 'Defend the castle', k: '', x: 'You hold the castle, and Ranulf comes three times to take it. Each time you win, he brings more men the next time.', go: 'hold', w: 'siege defence protect wall' },
    { n: 'Battle ground', k: '', x: 'A place to try things out. You choose how many enemies there are and what they may do, you cannot die, and you can read their minds.', go: 'ring', w: 'test sandbox debug dummy' },
    { n: 'Animation room', k: '', x: 'Watch any move of the game slowly and from every side.', go: 'lab', w: 'animations moves' },
  ] },
  { id: 'move', name: 'Moving and looking', intro: 'The mouse looks around. When an enemy is close you turn to him by yourself.', list: [
    { n: 'Walk', k: '[W] [A] [S] [D]', t: 'Left stick', x: 'With nobody near you walk at ease.' },
    { n: 'Run', k: 'Hold [Shift]', t: 'Push the stick all the way', x: 'For long ways, and for a leap or a ram.', w: 'sprint fast' },
    { n: 'Look around', k: 'Move the mouse', t: 'Drag over the picture', x: 'Look speed is in the menu.', w: 'camera turn' },
    { n: 'Change the view', k: '[V]', t: 'The button with the view’s name', x: 'Over the shoulder, close, from the side, or through your own eyes.', w: 'camera first person' },
    { n: 'Turn to another enemy', k: '[Q], or the mouse wheel', t: 'Tap the man', x: 'Your man stays your man, with a gold ring at his feet, until he is down, far away, or you change.', w: 'switch target lock enemy' },
    { n: 'Stop the game', k: '[Esc] or [P]', t: 'The button at the top right', x: 'Everything waits until you come back.', w: 'pause menu options' },
    { n: 'This manual', k: '[F1] or [?]', t: 'The ? button', x: 'Open it at any time. The fight waits.', w: 'help keys controls' },
  ] },
  { id: 'fight', name: 'Fighting', intro: 'Every blow comes from one of four sides: right, left, above, or straight ahead. Every guard covers one side. Strike where his guard is not, and be where his blow is.', list: [
    { n: 'Choose a side', k: 'Flick the mouse [→] [←] [↑] [↓]', t: 'Swipe', x: 'The next blow comes from that side. Down means a thrust.', see: 'right', try: 'strike', w: 'direction' },
    { n: 'Strike', k: '[Left click]', t: 'Swipe towards a side, or [Strike]', x: 'The blue arc shows the side he guards. Strike another one.', see: 'left', try: 'strike', w: 'attack hit slash cut' },
    { n: 'Power blow', k: 'Hold [Left click], let go', t: 'Hold [Strike], let go', x: 'Slower and much harder. It takes limbs, breaks shields and can throw a man on his back.', see: 'high', try: 'power', w: 'heavy strong attack knock down' },
    { n: 'Block', k: 'Hold [Right click]', t: 'Hold [Block]', x: 'You turn to the side of the blow by yourself. It costs breath, and breaks your shield bit by bit.', see: 'guard', try: 'block', w: 'defend shield guard' },
    { n: 'Parry', k: 'Press [Right click] when his red arc flashes white', t: 'Press [Block] when it flashes', x: 'Your blade beats his aside and he stands open.', see: 'parry', try: 'parry', w: 'perfect block timing' },
    { n: 'Riposte', k: 'Parry, then [Left click] at once', t: 'Parry, then [Strike]', x: 'Fast, hard, and he cannot block it.', try: 'riposte', w: 'counter attack' },
    { n: 'Feint', k: 'Hold [Left click], flick to another side, let go', t: 'Hold [Strike], swipe', x: 'He guards the first side, and the blow comes from the second.', try: 'feint', w: 'fake trick' },
    { n: 'Shove', k: '[F]', t: '[Shove]', x: 'Close up. It throws his shield open. With a long weapon you kick instead.', see: 'shove', try: 'shove', w: 'push kick open shield' },
    { n: 'Step aside', k: '[Space] with a direction', t: '[Dodge]', x: 'A blow that misses you leaves him off balance. Without a direction you step back.', see: 'dodgeL', w: 'dodge evade' },
    { n: 'Three blows in a row', k: 'Two blows, then the side the gold arc shows', t: 'Two blows, then the side the gold arc shows', x: 'The third is a finisher and cannot be blocked. All eight are under Special attacks.', try: 'combo', w: 'combo finisher' },
    { n: 'Breath', k: 'The yellow bar', t: 'The yellow bar', x: 'Every blow and every block takes some. It comes back when you do nothing for a moment. Empty means slow.', w: 'stamina energy bar tired' },
    { n: 'Fury', k: '[R] when the orange bar is full', t: '[Fury]', x: 'You spin and cut everyone around you. For eight seconds you hit harder and faster. [R] again: one more spin, for some of that time.', tx: 'You spin and cut everyone around you. For eight seconds you hit harder and faster. Press it again: one more spin, for some of that time.', see: 'whirl', try: 'fury', w: 'rage special ultimate whirl spin' },
    { n: 'Without a mouse', k: '[Arrow keys] choose the side, [J] strikes, [K] blocks', x: 'For keyboards only.', desk: true, w: 'keyboard only laptop trackpad' },
  ] },
  { id: 'special', name: 'Special attacks', intro: 'These come from what you are doing when you strike.', list: [
    { n: 'Leap', k: 'Run with [Shift], then [Left click]', t: 'Run, then [Strike]', x: 'You land on him with a blow from above. Good when he backs away.', see: 'leap', try: 'leap', w: 'jump attack' },
    { n: 'Spinning cut', k: '[Space], then [Left click] at once', t: '[Dodge], then [Strike] at once', x: 'A cut all the way round. For when they stand on both sides of you.', see: 'spin', try: 'spin', w: 'spin whirl surrounded' },
    { n: 'Leg cut', k: 'Hold [S], flick the mouse down, [Left click]', t: 'Pull the stick back and swipe down', x: 'Under a high guard. It often takes him off his feet.', see: 'low', try: 'low', w: 'low attack legs sweep' },
    { n: 'Down stab', k: '[Left click] while he lies on the ground', t: '[Strike] while he lies on the ground', x: 'More than twice as hard as a normal blow.', see: 'stab', try: 'stab', w: 'ground finish floor' },
    { n: 'Ram', k: 'Run with [Shift], then [F]', t: 'Run, then [Shove]', x: 'With your whole weight: he staggers back, and often goes down. Do not repeat it at once. For ten seconds the same man braces himself, and you bounce off.', see: 'ram', w: 'charge knock over tackle' },
    { n: 'Roll', k: '[Shift] + [Space] with a direction', t: 'Run, then [Dodge]', x: 'Further than a side step, and arrows miss you.', see: 'd:roll', try: 'roll', w: 'dodge roll evade' },
    { n: 'War cry', k: '[B]', t: '[Cry]', x: 'Your men take heart, and those who run turn back. Every twelve seconds.', see: 'd:cry', try: 'cry', w: 'shout rally morale' },
    ...COMBOS.map(c => ({ n: c.name, k: c.seq.map(z => `[${ARROW[z]}]`).join(' '), x: `Strike ${c.seq.map(z => SAY[z]).join(', then ')}, without a long pause.`, see: 'combo:' + c.name, w: 'combo finisher three blows' })),
  ] },
  { id: 'arms', name: 'Weapons, bow and wounds', intro: 'What you hold, what sticks in you, and how to get rid of it.', list: [
    { n: 'Change weapon', k: 'Hold [X], point at one, let go', t: 'The button with the weapon’s name', x: 'Time almost stops while you choose. A short press of [X] goes back to the weapon you had before. Drawing it takes half a second, and you are open for as long.', tx: 'Time almost stops while you choose. Drawing it takes half a second, and you are open for as long.', w: 'switch weapon swap rack compare sword spear axe bow mace hammer' },
    { n: 'Armour and shields', k: 'Mail and plate: mace, flail, war hammer, poleaxe. Shields: battle axe, war hammer', t: 'Mail and plate: mace, flail, war hammer, poleaxe. Shields: battle axe, war hammer', x: 'Swords glance off plate. The falchion does worst against it. Under The fourteen weapons you find how many blows each one needs.', w: 'best weapon armour plate mail shield break strong hit power damage' },
    { n: 'Shoot the bow', k: 'Choose it with [X]. Hold [Left click], let go', t: 'Hold [Draw], let go', x: 'The ring in the middle closes as you draw. Closed means full strength. [Right click] lets the string down.', tx: 'The ring in the middle closes as you draw. Closed means full strength.', see: 'bow1', arm: 'bow', try: 'bow', w: 'archery arrow aim shoot' },
    { n: 'Shoot the crossbow', k: 'Choose it with [X]. Aim, and [Left click]', t: 'Aim, and [Shoot]', x: 'No drawing: it shoots at once, through shield and armour. Then stand still, and it is loaded again in 2.3 seconds. Walking or stepping aside stops the loading, but a string that is back stays back.', see: 'cross3', arm: 'cross', w: 'crossbow bolt reload load arbalest' },
    { n: 'Two daggers', k: 'Choose them with [X]. Strike left, right, left', t: 'Strike left, right, left', x: 'Very fast and very short. They hit more than twice as hard from behind, on a man who is down, and on a man who has been thrown off his guard by a parry or a shove. They block badly.', see: 'combo:flow', arm: 'daggers', w: 'dagger knife backstab behind stealth dual' },
    { n: 'Throw a small knife', k: 'Hold [G] with the daggers, let go', t: 'Hold [Throw] with the daggers, let go', x: 'You aim with the ring. You have five, and keep your daggers. Walk to a knife and press [E] to get it back.', tx: 'You have five, and keep your daggers. Walk to a knife and tap the words to get it back.', see: 'd:knife', arm: 'daggers', w: 'throwing knives' },
    { n: 'Where to aim', k: 'Head, belly or legs', t: 'Drag to aim', x: 'Shields stop arrows. Aim high and he lifts his shield, which opens his belly. The shins are never covered.', see: 'bowH', arm: 'bow', w: 'headshot shield arrow' },
    { n: 'Throw your weapon', k: 'Hold [G] to aim, let go to throw', t: 'Hold [Throw] and slide to aim, let go to throw', x: 'The ring shows where it goes. Gold means it will hit him, blue means his shield is in the way. A quick press throws at the man you face. A spear stays in him. Then you draw your next weapon. Pick a weapon up before you throw the next one: yours, or any other that lies there. Bow and crossbow cannot be thrown.', see: 'd:hurl', arm: 'spear', try: 'throw', w: 'throw spear axe sword' },
    { n: 'Pick a weapon up', k: '[E] beside it', t: 'Tap the words on the screen', x: 'Your own, or one a dead man dropped. A sword or spear from the ground comes with a fresh shield.', see: 'd:take', try: 'throw', w: 'loot take shield new' },
    { n: 'Your shield breaks', k: 'Watch the pieces', t: 'Watch the pieces', x: 'Every block costs wood. When corners are gone, blows and arrows come through there. Pick up a fresh one, or rest at a fire.', w: 'shield broken repair wood' },
    { n: 'Pull an arrow out', k: '[H]', t: 'Tap the words on the screen', x: 'Each arrow in you makes you slower. A spear that sticks in you is yours when it is out.', see: 'd:pluck', try: 'arrow', w: 'arrow stuck body remove spear' },
    { n: 'Bind a wound', k: '[H] with no arrow in you', t: 'Tap the words on the screen', x: 'Gives back some health when you are badly hurt. You have two strips of linen, and get new ones when you rest at a fire.', see: 'd:bind', try: 'arrow', w: 'heal health bandage' },
    { n: 'When you fall', k: 'Wait for your men', t: 'Wait for your men', x: 'You bleed for a while, and one of them can get you back up. If nobody comes, the fight is lost.', w: 'die dead down revive' },
  ] },
  { id: 'rack', name: 'The fourteen weapons', intro: 'Every one hits differently. These figures are measured in the game: how many of your blows, arrows or bolts bring a man down who does not defend himself.', list: RACK.map(k => { const w = WEAPONS[k], m = (measured as Record<string, { cloth: number; mail: number; plate: number; shield: number; behind?: number }>)[k]; return { n: w.name, k: '', x: `${w.say} In cloth ${m.cloth}, in mail ${m.mail}, in plate ${m.plate}.` + (k === 'bow' ? ' That is fully drawn; aim for the head and it takes fewer.' : k === 'cross' ? '' : ` A shield is gone after ${m.shield}.`) + (m.behind ? ` From behind, a man in mail falls after ${m.behind}.` : ''), see: k === 'bow' ? 'bow1' : k === 'cross' ? 'cross1' : 'right', arm: k, w: `weapon power damage hit strength ${k} ${w.form} ${w.two ? 'two hands' : 'one hand'}` }; }) },
  { id: 'beaten', name: 'Beaten men', intro: 'What you do with them is seen by all the others.', list: [
    { n: 'Finish him', k: '[E] when he is badly hurt or staggering', t: 'Tap the words on the screen', x: 'A killing move for two men. Which one depends on your weapon.', see: 'x:through', arm: 'sword', w: 'execute execution kill finishing move' },
    { n: 'Take him in', k: '[E] at a man on his knees', t: '[Take him in]', x: 'A white flag shows where he kneels. Walk right up to him. He changes sides and fights for you. Leaders always refuse, and so do men who have lost a limb.', see: 's:dub', arm: 'sword', w: 'recruit surrender surrendered prisoner join mercy white flag captive' },
    { n: 'Kill him', k: '[F] at a man on his knees', t: '[Kill him]', x: 'The others see it. Fewer will kneel after that.', see: 's:judge', arm: 'sword', w: 'surrender prisoner execute behead' },
    { n: 'After the battle', k: 'Choose on the last page', t: 'Choose on the last page', x: 'After the ford or an army battle you decide what becomes of everyone still on his knees.', w: 'prisoners captives' },
    { n: 'Blood and limbs', k: 'Menu, Blood', t: 'Menu, Blood', x: 'Everything, no lost limbs, or no blood at all.', w: 'gore dismemberment off option' },
  ] },
  { id: 'men', name: 'Your few men', intro: 'Those who ride with you have names, think for themselves and remember. This is for the ford, and for your companions in the valley.', list: [
    { n: 'Follow me', k: '[1]', t: '[Follow me]', x: 'They close up behind you.', w: 'order companions' },
    { n: 'Hold here', k: '[2]', t: '[Hold here]', x: 'They stay where you stand now.', w: 'order stay wait' },
    { n: 'Charge', k: '[3]', t: '[Charge]', x: 'Each goes for the nearest enemy.', w: 'order attack' },
    { n: 'Flank', k: '[4] at the ford', t: '[Flank]', x: 'Three of them go round and come at the enemy from behind.', w: 'order go round' },
    { n: 'Say it in your own words', k: '[T], type, [Enter]', t: '[Say something]', x: 'Time almost stops while you type. “Hob and Joan, hold the bridge.” Names, places and orders are understood at once. For the rest Claude works out what you mean, on your own Claude account.', w: 'talk speak chat type order voice' },
    { n: 'Read their minds', k: 'Hold [Tab]', t: '[Minds]', x: 'What every man near you is thinking, friend and enemy.', w: 'ai thoughts brain' },
    { n: 'Help a fallen man', k: 'Hold [E] beside him', t: 'Stand still beside him', x: 'About two seconds, and he is back in the fight. A man can be saved once.', see: 'kneel', w: 'revive heal friend down' },
    { n: 'What the enemy learns', k: 'Top right: They have noticed', t: 'Top right: They have noticed', x: 'If you always do the same thing, one of them warns the others. Change your habits.', w: 'ai learn habit adapt' },
  ] },
  { id: 'valley', name: 'The valley', intro: 'Free six places from Ranulf. Three are enough to storm his castle.', list: [
    { n: 'Map', k: '[M]', t: '[Map]', x: 'Where you are, what is yours, how many men hold a place, and where your companies stand.', w: 'where to go place' },
    { n: 'Where to go', k: 'The strip at the top', t: 'The strip at the top', x: 'It points to every place and says how far it is. Under it stands what to do now. Begin with Millbrook.', w: 'compass goal quest objective lost' },
    { n: 'Free a place', k: 'Beat everyone who holds it', t: 'Beat everyone who holds it', x: 'Then a fire is lit, men join your army, and you get silver.', w: 'capture win liberate' },
    { n: 'Rest', k: 'Hold [E] at a fire that is yours', t: 'Tap the words on the screen', x: 'Everyone is healed, your shield is whole again, and about half of the soldiers you lost come back.', w: 'heal camp save fire' },
    { n: 'Spend silver', k: 'Rest first', t: 'Rest first', x: 'The smith makes your blade, mail, harness, drum and your men’s arms better, five times each.', w: 'buy upgrade shop smith money' },
    { n: 'Hire soldiers', k: 'Hold [E] at a fire you own', t: 'Tap the words at a fire you own', x: 'Five at a time: spears, swords, axes or archers. It costs silver, which you earn by freeing places and beating enemies. The army can grow to 110.', w: 'recruit army more troops buy men shop money silver' },
    { n: 'Choose who rides with you', k: 'Rest first', t: 'Rest first', x: 'You can have eight companions. Four ride with you, the others wait at the fire.', w: 'companions swap party' },
    { n: 'Ride to another fire', k: '[M] while you stand at a fire, then Ride there', t: '[Map] at a fire, then Ride there', x: 'Your army comes along.', w: 'fast travel teleport' },
    { n: 'Guard a place', k: '[M], then choose where a company goes', t: '[Map], then choose where a company goes', x: 'Ranulf sends men to take places back. A horn warns you. A place without a company falls quickly.', w: 'defend raid protect garrison' },
    { n: 'If you fall', k: '', x: 'You wake at your last fire. You keep the places, and lose some silver and about a fifth of the soldiers who were with you.', w: 'die death lose' },
  ] },
  { id: 'army', name: 'Leading an army', intro: 'Your soldiers fight in four companies. An order goes to all of them, unless you have chosen one.', list: [
    { n: 'See the field from above', k: '[C]', t: '[See the field]', x: 'Time almost stops. [C] again brings you back. [W] [A] [S] [D] move the view, the wheel goes nearer.', tx: 'Time almost stops. Drag the ground to move the view. [Back to the fight] brings you back.', w: 'top down view strategy command' },
    { n: 'Send a company somewhere', k: '[C], click the company, click the ground', t: '[See the field], tap the company, tap the ground', x: 'Or click its card at the left. [Shift] and click chooses more than one.', tx: 'Or tap its card at the left. Tap more cards to choose more companies.', w: 'move troops select' },
    { n: 'Send it at an enemy', k: '[C], click the company, click the enemy', t: 'Tap the company, tap the enemy', x: 'It charges exactly that company.', w: 'attack target' },
    { n: 'Draw the line they stand in', k: '[C], choose, then drag over the ground', t: 'Choose, then drag', x: 'As long as the line you draw. They face the enemy.', w: 'formation width line' },
    { n: 'Choose one company', k: '[Z]', t: 'Tap its card', x: 'Press it again for the next one, and then for all of them.', tx: 'Orders go to it alone. Tap it again, and they go to everyone.', w: 'select group' },
    { n: 'Follow me', k: '[1]', t: '[Follow me]', x: 'They march behind you, and form up when enemies are near.' },
    { n: 'Hold', k: '[2]', t: '[Hold]', x: 'They stand where they are and face the enemy.' },
    { n: 'Charge', k: '[3]', t: '[Charge]', x: 'Best against men who are tired, already fighting, or turned the other way. Running far makes them tired.' },
    { n: 'Shield wall', k: '[4]', t: '[Shield wall]', x: 'Shields up, close together. Spears in a wall stop a charge.' },
    { n: 'Fall back', k: '[5]', t: '[Fall back]', x: 'A few steps back, in order.', w: 'retreat' },
    { n: 'Archers shoot or stop', k: '[6]', t: '[Archers: hold fire]', x: 'They shoot over your own men. Let them stop before your men are in the way.', w: 'arrows hold fire' },
    { n: 'Say it', k: '[T], type, [Enter]', t: '[Say something]', x: '“Swords, go round on the left.” “Archers, stay at the camp.” “Everyone, charge!”', w: 'talk order type voice' },
    { n: 'Keep up their courage', k: 'Stay near them, and [B]', t: 'Stay near them, and [Cry]', x: 'The lower bar on a card is courage. When it is gone they run. Your war cry turns them back.', w: 'morale rout running flee rally' },
    { n: 'How big a battle', k: 'Menu, Army', t: 'Menu, Army', x: 'Forty, ninety or a hundred and fifty men on each side.', w: 'size number of troops' },
  ] },
  { id: 'castle', name: 'The castle', intro: 'Three ways in: break the gate, go over the wall, or open the gate from inside.', list: [
    { n: 'Send men to the ram', k: '[7]', t: '[Take the ram]', x: 'Eight men push it to the gate under its roof and swing it until the doors break. The bar at the top shows how much the gate still takes.', see: 'g:push', w: 'battering ram gate break siege' },
    { n: 'Push the ram yourself', k: '[E] beside it', t: 'Tap the words on the screen', x: 'It goes faster. Walk away to let go.', see: 'g:push', w: 'ram help' },
    { n: 'Send men with ladders', k: '[8]', t: '[Ladders to the wall]', x: 'They carry them to the wall, set them up and climb. If nobody climbs, the enemy pushes the ladder off.', see: 'g:carry', w: 'ladder wall climb siege' },
    { n: 'Climb', k: '[E] at the foot of a ladder', t: 'Tap the words on the screen', x: 'You come over the wall and throw back whoever stands there.', see: 'g:climb', w: 'ladder up' },
    { n: 'Point at it', k: '[C], then click the ram, the gate or the wall', t: '[See the field], then tap it', x: 'On the wall you also choose where the ladder goes.', w: 'above command' },
    { n: 'Throw men off the wall', k: '[F] near the edge', t: '[Shove] near the edge', x: 'Heavy blows can do it too.', see: 'shove', w: 'push edge fall over' },
    { n: 'Protect yourself from stones', k: 'Hold [Right click], or [Space]', t: 'Hold [Block], or [Dodge]', x: 'A ring on the ground shows where one is coming down. A shield takes it, also while you climb. Without a shield it hurts half as much. If you dodge, it misses.', see: 'g:stone', w: 'rocks rock stone falling defend shield block' },
    { n: 'How your soldiers protect themselves', k: '', x: 'Swords and spears under the wall hold their shields over their heads. Axes and archers have none: the ram has a roof, so send the axes there. Archers shoot at the men who throw.', w: 'rocks rock stone team soldiers shield cover' },
    { n: 'Open the gate from inside', k: 'Hold [E] at the gate, in the yard', t: 'Tap the words on the screen', x: 'Each gallery has a stair down. Three of your soldiers at the gate open it by themselves.', w: 'inside yard bar open' },
    { n: 'If it goes wrong', k: '', x: 'In the valley the gate stays as broken as it was. Rest, hire men, and come again.', w: 'lose fail retry' },
  ] },
  { id: 'defend', name: 'Defending a castle', intro: 'Ranulf attacks three times: with ladders, with a ram, and at last himself. Keep the gate and the wall.', list: [
    { n: 'Push a ladder off', k: '[E] at the top of it', t: 'Tap the words on the screen', x: 'Push until it falls. Whoever is on it goes down with it, but the more men are on it, the heavier it is.', see: 'g:push', w: 'ladders wall climb climbing' },
    { n: 'Throw a stone', k: '[E] at a heap of stones', t: 'Tap the words on the screen', x: 'It flies at whoever you look at below: men on a ladder, a crowd, or the ram.', see: 'g:stone', w: 'rocks drop heap' },
    { n: 'Pour burning pitch', k: '[E] at the lever beside the gate', t: 'Tap the words on the screen', x: 'There is a lever at the end of the wall on both sides of the gate. Wait until the ram is there. Then the pitch needs 38 seconds to get hot again.', see: 'g:push', w: 'oil tar fire cauldron burn ram lever' },
    { n: 'Hold the gate shut', k: '[E] behind the gate', t: 'Tap the words on the screen', x: 'Every shoulder helps: each blow of the ram does less. When the ram is not there, you mend the gate the same way.', see: 'g:push', w: 'brace repair door doors' },
    { n: 'Send soldiers to the gate', k: '[7]', t: '[Hold the gate]', x: 'They lean on the doors, and form a shield wall if the gate breaks.', w: 'order brace spears' },
    { n: 'Send soldiers onto the wall', k: '[8]', t: '[Man the wall]', x: 'They throw stones, push ladders off, and run to where the enemy comes over.', w: 'order archers swords' },
    { n: 'Keep soldiers in the yard', k: '[9]', t: '[Wait in the yard]', x: 'They go where they are needed: onto the wall, or against whoever gets in.', w: 'order reserve axes' },
    { n: 'After another order', k: '[7], [8] or [9]', t: 'The red buttons', x: 'Soldiers you have told to follow, hold or charge no longer see to the wall by themselves. These orders send them back to their place.', w: 'return posts' },
    { n: 'Between two attacks', k: 'Hold [E] at the fire in the yard', t: 'Tap the words at the fire', x: 'You have 40 seconds. Half of the fallen get up again, and the gate is mended. At the fire you rest, hire men and buy better arms.', w: 'rest heal silver hire break pause' },
    { n: 'Do not wait', k: '[N]', t: '[Let them come]', x: 'The next attack comes at once.', w: 'skip countdown early next wave' },
    { n: 'Men who are shut in', k: '', x: 'When the others run and the gate is still shut, those inside give up. Take them in, and they fight for you.', w: 'surrender recruit captives' },
    { n: 'How you lose', k: '', x: 'If you die, or if they stand in the castle and hardly any of your soldiers are left.', w: 'lose defeat fail' },
  ] },
  { id: 'ring', name: 'Battle ground', intro: 'For trying things out. You find it at the top of the first screen.', list: [
    { n: 'What the enemy may do', k: '[1] stand, [2] block, [3] attack, [4] think for himself', t: 'The buttons at the left', x: 'Good for learning one thing at a time.', w: 'control opponent ai' },
    { n: 'Make him do one thing', k: '[5] to [0]', t: 'The buttons at the left', x: 'A blow from one side, a power blow, a feint.', w: 'command enemy' },
    { n: 'Stop and look', k: '[P] freezes, [.] is one step, [[] and []] change the speed', t: '[Freeze]', x: 'The panel at the right shows what he thinks and why.', w: 'pause slow motion frame' },
    { n: 'More of them', k: 'The numbers at the left', t: 'The numbers at the left', x: 'Up to eight enemies and four friends. The dead come back.', w: 'multiple enemies respawn' },
    { n: 'All your attacks', k: '[M]', t: '[Your attacks]', x: 'A list, with what happened when you tried each.', w: 'list moves' },
    { n: 'Hide the panels', k: '[H]', t: '[Hide panels]', x: 'For a clear view.' },
  ] },
  { id: 'help', name: 'If something is wrong', intro: 'The settings are on the first screen, and on the page you get when you stop the game.', list: [
    { n: 'Something went wrong: copy the log', k: 'F2', t: 'II, then Something wrong? Copy the log', x: 'Press it as soon as it happens. The game stops and the log is copied: what happened, where, when, and how fast the game ran. Write a few words if you like, copy again, and paste it into the chat with Claude.', w: 'bug error report crash stuck broken problem debug help' },
    { n: 'See how fast it runs', k: 'F3', t: 'Menu, Show FPS', x: 'Pictures per second, the slowest moments, and how long the game and the graphics card need for one picture. The little graph shows the last pictures: green is smooth, red is a stutter.', w: 'fps counter frames performance speed lag' },
    { n: 'It is slow or jerky', k: 'Menu, Picture, Fast', t: 'Menu, Picture, Fast', x: 'Then open the page again. In army battles a smaller army helps too. If it stays slow, copy the log: it tells what takes so long.', w: 'lag fps performance slow freeze stutter' },
    { n: 'The mouse does not look around', k: 'Click the picture', x: 'The browser gives the mouse back when you press Esc.', desk: true, w: 'mouse stuck cursor pointer' },
    { n: 'The fights are too fast', k: 'Menu, Fight speed', t: 'Menu, Fight speed', x: 'It makes everything slower or quicker, for them and for you.', w: 'difficulty easy hard speed' },
    { n: 'It shakes too much', k: 'Menu, Impact', t: 'Menu, Impact', x: 'How long a hit pauses, and how much the picture shakes.', w: 'motion sickness shake' },
    { n: 'It is too hard', k: '', x: 'Block more than you strike, and wait for the white flash. In the valley, rest often and buy better mail first.', w: 'difficulty die lose tips' },
    { n: 'Start the valley again', k: 'First screen, Start the valley again', t: 'First screen, Start the valley again', x: 'Everything you have won in the valley is lost.', w: 'reset delete save new game' },
    { n: 'Show the guides again', k: '', x: 'The steps you saw in your first valley, army battle and siege.', go: 'guides', w: 'tutorial hints steps reset' },
  ] },
];

export interface BookHooks { touch: boolean; play(k: string, g?: number): void; /** Stop the world while the book is open. */ hold(on: boolean): void; /** Is a fight going on that would be lost? */ fighting(): boolean; watch(id: string, arm?: string): void; practise(id: string): void; start(mode: string): void; learned(id: string): boolean; lessons: { id: string; name: string }[] }
const $ = <T extends HTMLElement = HTMLElement>(i: string) => document.getElementById(i) as T, el = (t: string, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
/** "[Shift] + [Space]" with real key caps. */
export function caps(s: string): (HTMLElement | Text)[] { return s.split(/(\[\[\]|\[\]\]|\[[^\]]+\])/).filter(Boolean).map(p => /^\[.+\]$/.test(p) ? el('kbd', '', p.slice(1, -1)) : document.createTextNode(p)); }
export class Book {
  open = false; private at = 'start';
  constructor(private h: BookHooks) {
    const nav = $('bookNav'); for (const t of TOPICS) { const b = el('button', '', t.name); b.dataset.t = t.id; b.onclick = () => { $<HTMLInputElement>('bookQ').value = ''; this.turn(t.id); h.play('tick'); }; nav.append(b); }
    $('bookQ').addEventListener('input', () => this.find($<HTMLInputElement>('bookQ').value)); $('bookX').onclick = () => this.close(); $('bookF').addEventListener('submit', e => e.preventDefault());
  }
  /** Open it, at the topic that belongs to what he is doing. */
  show(topic?: string) { if (!this.open) this.h.hold(true); this.open = true; $('book').hidden = false; $<HTMLInputElement>('bookQ').value = ''; this.turn(topic || this.at); this.h.play('tick'); $('bookX').textContent = this.h.fighting() ? 'Back to the fight' : 'Close'; if (!this.h.touch) $('bookQ').focus({ preventScroll: true }); }
  close() { { const a = document.activeElement as HTMLElement | null; if (a && $('book').contains(a)) a.blur(); }        // or the next key would still go into the search box
    if (!this.open) return; this.open = false; $('book').hidden = true; this.h.hold(false); }
  private turn(id: string) { this.at = id; const t = TOPICS.find(q => q.id === id)!, P = $('bookP'); this.mark(id); P.textContent = ''; P.append(el('h2', '', t.name), el('p', 'intro', t.intro)); this.list(P, t.list); if (id === 'start') P.append(this.lessons()); $('book').scrollTop = 0; P.scrollTop = 0; }
  private mark(id: string) { for (const b of Array.from($('bookNav').children) as HTMLElement[]) b.toggleAttribute('aria-current', b.dataset.t === id); }
  /** Every word he types has to be somewhere in the entry; what is called that comes first. */
  find(q: string) {
    const W = q.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1 || /[0-9]/.test(w)).filter(w => !/^(how|do|to|the|can|cant|cannot|what|is|are|my|me|an|with|does|dont|it|in|on|of|for|from|and|your|you|where|when|why|which|who|get|there|this|that|have|should)$/.test(w)); if (!W.length) { this.turn(this.at); return; } let hit: [Entry, number, string][] = []; const part: [Entry, number, string][] = [];
    for (const t of TOPICS) for (const e of t.list) { const name = e.n.toLowerCase(), all = `${name} ${e.x} ${e.w || ''} ${e.k} ${t.name}`.toLowerCase(); let s = 0, miss = 0; for (const w of W) { const r = w.replace(/(ing|s)$/, ''); if (name.includes(r)) s += 3; else if ((e.w || '').includes(r)) s += 2; else if (all.includes(r)) s += 1; else miss++; } if (s) (miss ? part : hit).push([e, s - miss * 4, t.name]); } if (!hit.length && part.length) { const top = Math.max(...part.map(p => p[1])); hit = part.filter(p => p[1] === top); } hit.sort((a, b) => b[1] - a[1]);
    this.mark(''); const P = $('bookP'); P.textContent = ''; P.append(el('h2', '', hit.length ? 'Found' : 'Nothing found'), el('p', 'intro', hit.length ? '' : 'Try one plain word, like throw, ladder, heal or army.')); this.list(P, hit.slice(0, 14).map(h => h[0]), hit.map(h => h[2])); P.scrollTop = 0;
  }
  get found() { return Array.from(document.querySelectorAll('#bookP h3')).map(e => e.textContent); }
  private lessons() { const d = el('div', 'less'); d.append(el('h3', '', 'Practise one thing with Hob')); const u = el('div', 'row'); for (const l of this.h.lessons) { const b = el('button', this.h.learned(l.id) ? 'done' : '', l.name); this.arm(b, () => this.h.practise(l.id)); u.append(b); } d.append(u); return d; }
  /** A button that leaves the fight asks once more. */
  private arm(b: HTMLElement, f: () => void) { const t = b.textContent!; b.onclick = () => { if (this.h.fighting() && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Leave this fight?'; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 3500); return; } this.open = false; $('book').hidden = true; f(); }; }
  private list(P: HTMLElement, L: Entry[], from?: string[]) {
    L.forEach((e, i) => { if (e.desk && this.h.touch) return; const r = el('div', 'entry'), k = this.h.touch && e.t ? e.t : e.k, left = el('div', 'how'), right = el('div'); left.append(...caps(k)); right.append(el('h3', '', e.n), el('p')); right.lastElementChild!.append(...caps(this.h.touch && e.tx ? e.tx : e.x)); if (from) right.append(el('small', '', from[i]));
      const row = el('div', 'acts'); if (e.go) { const b = el('button', 'go', e.go === 'guides' ? 'Show them again' : 'Begin'); if (e.go === 'guides') b.onclick = () => { this.h.start('guides'); b.textContent = 'You will see them again'; }; else this.arm(b, () => this.h.start(e.go!)); row.append(b); } if (e.see) { const b = el('button', '', 'Show me'); this.arm(b, () => this.h.watch(e.see!, e.arm)); row.append(b); } if (e.try) { const b = el('button', '', 'Practise it'); this.arm(b, () => this.h.practise(e.try!)); row.append(b); } if (row.children.length) right.append(row); if (k) r.append(left); else r.classList.add('plain'); r.append(right); P.append(r); });
  }
}
