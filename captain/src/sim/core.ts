// The fight itself. Every strike comes from one of four sides; a guard covers one side at a time.
// The player and every NPC send the same Intent. Sides are always as the striker sees them.
import { Rng } from './rng';
import { GameMap, WALK, floor, gap, raised } from './map';
import { span, type Doing, type Item, arrive, begin, drop, during, finishing, hurl } from './deeds';
import { type Plate, batter, burst, caught } from './shield';

export type Phase = 'free' | 'wind' | 'act' | 'rec' | 'stagger' | 'dodge' | 'down' | 'dead' | 'yield' | 'gone' | 'out' | 'exec' | 'held' | 'climb' | 'heave';
export type Move = 'strike' | 'power' | 'shove' | 'shot' | 'whirl';
/** What a blade can take off a man. L and R are his own left and right. */
export const PARTS_ALL: Part[] = ['head', 'armL', 'armR', 'legL', 'legR', 'waist'];
export type Part = 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'waist';
/** 0 from above, 1 from the right, 2 from the left, 3 a thrust from below. */
export type Zone = 0 | 1 | 2 | 3;
export const ZONES = ['high', 'right', 'left', 'thrust'] as const;
/** A blow from my right arrives on his left. */
export const MIRROR: Zone[] = [0, 2, 1, 3];
/** How it is held, which decides how it is swung: in one hand, in two, on a pole, or as a spear. */
export type Form = 'one' | 'two' | 'pole' | 'spear' | 'dual' | 'cross';
export interface Weapon {
  key: string; name: string; form: Form; shield: boolean; two: boolean; reach: number; wind: number; power: number; act: number; rec: number; dmg: number; st: number;
  /** What makes it different: the share of his armour that does not help him (less than nothing: it helps him more), what it does to a shield, how much weight there is behind it (men are pushed, thrown down, tired), how easily it takes a limb (0: it is blunt, or only stabs), how far a sweep carries on into others (0: it does not), and how much of a blow gets round a shield. */
  pierce: number; wreck: number; heft: number; cut: number; wide: number; wrap: number; say: string;
  /** A short blade is worst for a man who cannot see it or cannot get away: how much harder it hits from behind, or when he is down or thrown off his guard. */ back?: number;
}
export const WEAPONS: Record<string, Weapon> = {
  sword: { key: 'sword', name: 'Sword and shield', form: 'one', shield: true, two: false, reach: 1.95, wind: 0.27, power: 0.66, act: 0.19, rec: 0.36, dmg: 34, st: 12, pierce: 0, wreck: 1, heft: 1, cut: 1, wide: 1, wrap: 0, say: 'Quick, and good at everything.' },
  falchion: { key: 'falchion', name: 'Falchion and shield', form: 'one', shield: true, two: false, reach: 1.8, wind: 0.25, power: 0.64, act: 0.19, rec: 0.34, dmg: 38, st: 12, pierce: -0.25, wreck: 1.1, heft: 1.05, cut: 1.5, wide: 1.05, wrap: 0, say: 'A cleaver. Takes limbs off men in cloth, and glances off plate.' },
  hatchet: { key: 'hatchet', name: 'Battle axe and shield', form: 'one', shield: true, two: false, reach: 1.85, wind: 0.31, power: 0.72, act: 0.2, rec: 0.4, dmg: 38, st: 14, pierce: 0.2, wreck: 2.2, heft: 1.2, cut: 1.2, wide: 0.9, wrap: 0, say: 'Hacks a shield to pieces in a few blows.' },
  mace: { key: 'mace', name: 'Mace and shield', form: 'one', shield: true, two: false, reach: 1.8, wind: 0.31, power: 0.72, act: 0.19, rec: 0.41, dmg: 36, st: 14, pierce: 0.7, wreck: 1.3, heft: 1.4, cut: 0, wide: 0.8, wrap: 0, say: 'Armour hardly helps against it. It breaks bones, and cuts nothing off.' },
  flail: { key: 'flail', name: 'Flail and shield', form: 'one', shield: true, two: false, reach: 2, wind: 0.38, power: 0.8, act: 0.22, rec: 0.46, dmg: 40, st: 15, pierce: 0.45, wreck: 1.2, heft: 1.35, cut: 0, wide: 1, wrap: 0.55, say: 'The ball swings round his shield and hits him all the same. Slow to start.' },
  daggers: { key: 'daggers', name: 'Two daggers', form: 'dual', shield: false, two: false, reach: 1.38, wind: 0.19, power: 0.46, act: 0.15, rec: 0.24, dmg: 13, st: 10, pierce: 0.55, wreck: 0.4, heft: 0.6, cut: 0, wide: 0, wrap: 0, back: 2.3, say: 'The fastest of all, one in each hand. Get behind him, or strike when he is down. Throw a small knife from afar.' },
  long: { key: 'long', name: 'Longsword', form: 'two', shield: false, two: true, reach: 2.15, wind: 0.29, power: 0.68, act: 0.2, rec: 0.38, dmg: 42, st: 13, pierce: 0.05, wreck: 1, heft: 1.1, cut: 1.1, wide: 1.1, wrap: 0, say: 'Longer and harder than a sword, but there is no shield.' },
  great: { key: 'great', name: 'Greatsword', form: 'two', shield: false, two: true, reach: 2.5, wind: 0.41, power: 0.86, act: 0.25, rec: 0.5, dmg: 54, st: 18, pierce: 0, wreck: 1.3, heft: 1.45, cut: 1.5, wide: 1.5, wrap: 0, say: 'Very long. One sweep goes through everyone in front of you.' },
  spear: { key: 'spear', name: 'Spear and shield', form: 'spear', shield: true, two: false, reach: 2.55, wind: 0.32, power: 0.7, act: 0.19, rec: 0.43, dmg: 30, st: 12, pierce: 0.35, wreck: 0.7, heft: 0.95, cut: 0, wide: 0, wrap: 0, say: 'Keeps them away. Goes through armour, and never cuts.' },
  axe: { key: 'axe', name: 'Poleaxe', form: 'pole', shield: false, two: true, reach: 2.2, wind: 0.37, power: 0.8, act: 0.22, rec: 0.48, dmg: 50, st: 16, pierce: 0.4, wreck: 1.4, heft: 1.4, cut: 1, wide: 1, wrap: 0, say: 'Axe, hammer and point on one shaft. Good against armour.' },
  hammer: { key: 'hammer', name: 'War hammer', form: 'pole', shield: false, two: true, reach: 2.05, wind: 0.45, power: 0.92, act: 0.22, rec: 0.56, dmg: 58, st: 19, pierce: 0.75, wreck: 2.4, heft: 1.9, cut: 0, wide: 0.9, wrap: 0, say: 'The hardest blow there is. It throws men down and crushes plate, but it is slow.' },
  halberd: { key: 'halberd', name: 'Halberd', form: 'pole', shield: false, two: true, reach: 2.65, wind: 0.45, power: 0.9, act: 0.24, rec: 0.54, dmg: 54, st: 18, pierce: 0.35, wreck: 1.6, heft: 1.4, cut: 1.3, wide: 1.25, wrap: 0, say: 'The longest cut of all. Slow, so strike before he is close.' },
  bow: { key: 'bow', name: 'Longbow', form: 'one', shield: false, two: false, reach: 1.45, wind: 0.24, power: 0.55, act: 0.16, rec: 0.32, dmg: 20, st: 9, pierce: 0.3, wreck: 0.6, heft: 0.8, cut: 0, wide: 1, wrap: 0, say: 'For men who are still far away.' },
  cross: { key: 'cross', name: 'Crossbow', form: 'cross', shield: false, two: true, reach: 1.45, wind: 0.24, power: 0.55, act: 0.16, rec: 0.32, dmg: 20, st: 9, pierce: 0.65, wreck: 0.6, heft: 0.9, cut: 0, wide: 0, wrap: 0, say: 'One bolt, through shield and armour. Then you must load it again, and stand still for that.' },
  knife: { key: 'knife', name: 'Knife', form: 'one', shield: false, two: false, reach: 1.45, wind: 0.22, power: 0.52, act: 0.15, rec: 0.28, dmg: 20, st: 8, pierce: 0.3, wreck: 0.5, heft: 0.8, cut: 0, wide: 1, wrap: 0, say: 'Better than nothing.' },
};
/** What the captain can choose from, in the order of the rack. */
export const RACK = Object.keys(WEAPONS).filter(k => k !== 'knife');
/** Those that shoot. */
export const SHOOTS = (k: string) => k === 'bow' || k === 'cross';
/** Loading a crossbow: the string first, then the bolt. What is done stays done if he is disturbed. */
export const SPAN = 2.3, SPUN = 0.56, KNIVES = 5, /** So long after a ram a man braces himself against the next one. */ WARY = 10;
/** How much of a blow the armour takes, by side struck: high, his right, his left, low. */
export const ARMOUR: Record<string, number[]> = { captain: [0.12, 0.42, 0.42, 0.3], sword: [0.5, 0.22, 0.22, 0.12], spear: [0.32, 0.08, 0.08, 0.06], axe: [0.5, 0.24, 0.24, 0.12], archer: [0.28, 0.04, 0.04, 0.04], leader: [0.6, 0.46, 0.46, 0.16], hob: [0.2, 0.2, 0.2, 0.2] };
/** How long after raising his guard a man's blade can still turn a blow aside: the captain gets a little longer. */
/** The captain's fury: how long it lasts, what one more whirl costs, and how long the whirl itself takes: arm back, all the way round, recover. */
/** How long it takes to draw a longbow all the way. */
export const DRAW = 0.72;
export const FURY = 8, WHIRL_COST = 2.4, WHIRL = { wind: 0.3, act: 0.5, rec: 0.38 }, WHIRL_FROM = 1.75;
export const PERFECT = 0.2, PARRY = 0.27, GUARD_TIME = 0.12, RIPOSTE = 0.95;
/** Three blows that follow on from each other. The third is a finisher that cannot be blocked. */
export const COMBOS: { name: string; seq: [Zone, Zone, Zone] }[] = [{ name: 'Crosscut', seq: [1, 2, 0] }, { name: 'Gutter', seq: [2, 1, 3] }, { name: 'Hammerfall', seq: [3, 0, 1] }, { name: 'Reaper', seq: [0, 3, 2] },
  { name: 'Butcher', seq: [0, 1, 2] }, { name: 'Gutspill', seq: [1, 0, 3] }, { name: 'Splitter', seq: [2, 0, 1] }, { name: 'Headsman', seq: [3, 2, 0] }];
/** Other ways to strike, chosen by what he is doing when he strikes: running, stepping aside, stooping, or standing over a man on the ground. */
export type Trick = '' | 'leap' | 'spin' | 'low' | 'stab' | 'ram';
export const TRICKS: Record<Exclude<Trick, ''>, { name: string; wind: number; act: number; rec: number; dmg: number; st: number }> = { leap: { name: 'Leap', wind: 0.40, act: 0.2, rec: 0.5, dmg: 1.55, st: 20 }, spin: { name: 'Spinning cut', wind: 0.14, act: 0.36, rec: 0.36, dmg: 1.15, st: 16 }, low: { name: 'Leg cut', wind: 0.32, act: 0.2, rec: 0.42, dmg: 0.95, st: 13 }, stab: { name: 'Down stab', wind: 0.34, act: 0.16, rec: 0.55, dmg: 2.4, st: 10 }, ram: { name: 'Ram', wind: 0.16, act: 0.3, rec: 0.4, dmg: 1, st: 18 } };

export interface Intent { mx: number; mz: number; sprint: boolean; yaw: number; zone: Zone; guard: Zone; strike: boolean; hold: boolean; power: boolean; shove: boolean; block: boolean; dodge: boolean; feint: boolean; cancel: boolean; shoot: boolean; fury?: boolean; trick?: Trick; /** Where his arrow should go: a point in the world. */ at?: { x: number; y: number; z: number }; /** Throw what he holds; pick up what lies there; pull an arrow out or bind a wound; shout; finish a beaten man. */ hurl?: boolean; take?: boolean; pluck?: boolean; cry?: boolean; finish?: boolean; /** A man on his knees before you: take him in, or make an end of him. */ spare?: boolean; slay?: boolean; /** Up the ladder, or a shoulder to the ram. */ mount?: boolean }
export const idle = (): Intent => ({ mx: 0, mz: 0, sprint: false, yaw: NaN, zone: 1, guard: 1, strike: false, hold: false, power: false, shove: false, block: false, dodge: false, feint: false, cancel: false, shoot: false });

// What the enemy can learn: which side the captain strikes from, and how he answers a raised weapon or a wound.
export const CONTEXTS = ['strike', 'threat', 'hurt'] as const, ANSWERS = ['block', 'strike', 'dodge', 'shove'] as const;
export const newBook = () => CONTEXTS.map(() => [0, 0, 0, 0]);
export interface Order { do: 'follow' | 'hold' | 'charge' | 'flank' | 'guard' | 'back' | 'target'; x?: number; z?: number; side?: number; target?: number; t: number }
export const ANGLE = (a: number) => { while (a > Math.PI) a -= 6.2831853; while (a < -Math.PI) a += 6.2831853; return a; };

export class Fighter {
  x = 0; z = 0; vx = 0; vz = 0; yaw = 0; px = 0; pz = 0; kx = 0; kz = 0;
  hp: number; st = 100; phase: Phase = 'free'; move: Move = 'strike'; zone: Zone = 1; t = 0; dur = 0; t0 = 0; done = false; bounced = false;
  prevPhase: Phase = 'free'; prevMove: Move = 'strike'; prevZone: Zone = 1; prevT0 = 0;
  guard: Zone = 1; guardTo: Zone = 1; guardT = 1; blocking = false; blockT = 0; holding = false; feint = false; riposte = -9; finisher = false; chain: Zone[] = []; chainT = -9; combo = ''; lunge = 0; dodgeX = 0; dodgeZ = 0; idleSt = 0; helped = 0; streak = 0; wounds = [0, 0, 0, 0];
  lastHurt = -9; lastBlocked = -9; lastAct = -9; lastZone: Zone = 1; hurtBy = -1; bleed = 0; rescued = false; kills = 0; parries = 0; dealt = 0; landed = 0;
  // mind
  target = -1; order: Order = { do: 'follow', t: 0 }; role = 'line'; slot = 0; token = false; plan = 0; planT = 0; planDur = 0; planZone: Zone = 1; side2 = 1; rest = 0; grace = 0; tempo = 1; eye = 0.28; eyeKey = -1; parrying = false; raisedAt = -9; guess: Zone = 1; guessKey = 0;
  react = 0.28; temp = 1; bold = 0.5; morale = 0.8; fleeing = false; why = ''; book = newBook(); path: { x: number; z: number }[] = []; pathT = -9; pathX = 0; pathZ = 0; jam = -9; jamT = -9; jamX = 0; jamZ = 0; jamS = 1; help = -1; helpT = 0; shotT = 0; dragBy = -1; met = 0; scar = false;
  /** Set only in the training ground: what he may do, one order to carry out, and somebody listening to his thoughts. */
  leash: '' | 'still' | 'block' | 'attack' = ''; style: any = null; spun = -1; reeled = -9; told: { a: number; z: Zone } | null = null; tap: ((t: any) => void) | null = null;
  /** At a siege: his ladder, and how high he is when his feet are not on the ground. */ lad: unknown = null; alt: number | null = null; palt: number | null = null; drop = 0;
  intent: Intent = idle(); deathless = false; /** Until then something is coming down on him: shield over his head. */ duck = 0; rising = false; arming = false; floored = false; trick: Trick = '';       // thrown on his back: he lies a moment, then has to get up
  /** Fury fills with good blows, 0 to 100; furyT is how much of it is left once let loose. `lost` is what has been cut off him, `leak` how fast he bleeds from it, `wood` what his shield can still take. */
  fury = 0; furyT = 0; lost: Part[] = []; leak = 0; wood = 100; swept: number[] = []; eager = false;
  /** Pieces hacked off his shield: each a straight cut across it (which way, and how far out). `plate` is where the shield really is, told by the picture. */
  chips: number[][] = []; plate: Plate | null = null; plateT = -9; /** The coat he came in, if he has changed sides. */ coat = '';
  /** What he is busy with, and what he has about him: weapons he can change to, arrows in his body, a thrown weapon stuck in him, strips of linen for wounds. */
  doing: Doing = ''; deedDone = false; carry: string[] = RACK.slice(); /** The weapon he came with, if it is not the usual one of his kind. */ own = ''; darts = 0; stuck = ''; binds = 2; hurl = ''; item = -1; /** The captain has thrown a whole weapon: he picks one up before he throws the next. */ spent = false; /** When he was last rammed: for a while he looks out for it. */ rammedAt = -99; criedAt = -99; thrown = false; rolling = false; exec = ''; mate = -1; execN = 0;
  /** In the valley: which band he belongs to, and what the smith and the road have made of him. */
  group = 0; might = 1; wind = 1; heat = 1; hurry = false;
  constructor(public id: number, public side: 0 | 1, public kind: string, public name: string, public w: Weapon, public maxHp: number, public speed: number, public slowArm = 1.42) { this.hp = maxHp; }
  get up() { return this.phase !== 'down' && this.phase !== 'dead' && this.phase !== 'yield' && this.phase !== 'gone' && this.phase !== 'out'; }
  get archer() { return this.kind === 'archer' || SHOOTS(this.w.key); } /** The crossbow in his hands: is there a bolt in it, or at least a drawn string? And small knives to throw. */ loaded = true; strung = true; knives = KNIVES; /** How long an archer has been running from whoever is after him. */ backT = 0; /** How far the bow is drawn when he lets go, 0 to 1, and how high he aims. */ pull = 1; pitch = 0;
  get armour() { return ARMOUR[this.kind] || ARMOUR.sword; }
  set(ph: Phase, dur: number, now: number) { this.prevPhase = this.phase; this.prevMove = this.move; this.prevZone = this.zone; this.prevT0 = this.t0; this.phase = ph; this.rising = false; this.arming = false; this.doing = ''; this.rolling = false; this.floored = false; this.t = 0; this.dur = dur; this.t0 = now; }
  /** What another man can see of this one, given how fast he reacts. */
  seen(now: number, react: number) { return now - this.t0 >= react ? { phase: this.phase, move: this.move, zone: this.zone, t: now - this.t0 - react } : { phase: this.prevPhase, move: this.prevMove, zone: this.prevZone, t: now - this.prevT0 }; }
  /** The third side of a combo, if two blows of one have just been struck. */
  next(now: number): { zone: Zone; name: string } | null { if (this.chain.length < 2 || now - this.chainT > 1.5) return null; const [a, b] = this.chain.slice(-2), c = COMBOS.find(c => c.seq[0] === a && c.seq[1] === b); return c ? { zone: c.seq[2], name: c.name } : null; }
}
/** Not every man of a kind carries the same: a name always goes with the same weapon, so a man you know can be told by it. Levies and the soldiers of the armies keep to the plain ones. */
const ARSENAL: Record<string, string[]> = { archer: ['knife', 'cross', 'knife'], sword: ['sword', 'falchion', 'mace', 'sword', 'hatchet', 'flail', 'daggers'], axe: ['axe', 'hammer', 'great', 'halberd', 'axe'] };
export function outfit(f: Fighter) { const L = ARSENAL[f.kind]; if (!L || f.eager || f.own) return f; let h = 7; for (let i = 0; i < f.name.length; i++) h = (h * 31 + f.name.charCodeAt(i)) >>> 0; const k = L[h % L.length]; f.w = WEAPONS[k]; if (k !== 'knife') f.own = k; return f; }
export interface Arrow { /** From a crossbow. */ bolt?: boolean; x: number; z: number; y: number; vx: number; vz: number; vy: number; by: number; side: number; life: number; id: number; /** How hard it hits. */ dmg: number; /** A thrown weapon, not an arrow. */ key?: string }
export type Ev = { k: string; id: number; x: number; z: number; [key: string]: any };

export class World {
  time = 0; fighters: Fighter[] = []; arrows: Arrow[] = []; /** Where the captain's last arrow came down: whoever stands near has heard it. */ fell: { x: number; z: number; t: number } | null = null; events: Ev[] = []; private nextArrow = 1; items: Item[] = []; nextItem = 1; hurledAt = -9; captain: Fighter | null = null; quiet = false; ease = false; force: '' | 'floor' | 'stand' = ''; hard = 0; soft = 1; private capT = -9; cuts: Rng; private edge = false;
  /** The storming of the castle, if there is one. */ siege: { body(f: Fighter, dt: number, now: number): void; mount(f: Fighter, now: number): boolean; heave(f: Fighter, now: number): boolean } | null = null;
  onCaptain: ((ctx: number, c: number) => void) | null = null;
  nextId() { return this.nextArrow++; }
  constructor(public map: GameMap, public rng: Rng) { this.cuts = new Rng(4711); }
  add(f: Fighter, x: number, z: number, yaw: number) { f.x = f.px = x; f.z = f.pz = z; f.yaw = yaw; this.fighters.push(f); return f; }
  /** `of` is the man himself: whoever reads the event later still knows him, even if he has been taken off the field in the same moment. (Hidden, so that copies and logs stay small.) */
  ev(k: string, f: { id: number; x: number; z: number }, more?: object) { if (this.quiet) return; const e = { k, id: f.id, x: f.x, z: f.z, T: this.time, ...more }; Object.defineProperty(e, 'of', { value: f instanceof Fighter ? f : null }); this.events.push(e); }
  by(id: number) { return id < 0 ? null : this.fighters.find(f => f.id === id) || null; }
  dist(a: Fighter, b: Fighter) { return Math.hypot(a.x - b.x, a.z - b.z) + gap(a.x, a.z, b.x, b.z); }

  step(dt: number) {
    this.time += dt; const now = this.time;
    for (const f of this.fighters) { f.px = f.x; f.pz = f.z; if (f.phase === 'gone') continue; if (f.phase === 'dead') { this.slide(f, dt); continue; } this.body(f, dt, now); }
    const fs = this.fighters, n = fs.length;
    for (let i = 0; i < n; i++) { const a = fs[i]; if (!a.up || a.phase === 'climb' || a.phase === 'heave') continue; for (let j = i + 1; j < n; j++) { const b = fs[j]; if (!b.up || b.phase === 'climb' || b.phase === 'heave' || a.phase === 'exec' && b.id === a.mate || b.phase === 'exec' && a.id === b.mate) continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, close = a.move === 'shove' && a.phase !== 'free' || b.move === 'shove' && b.phase !== 'free', R = a.side === b.side ? 1.05 : close ? 0.9 : 1.42; if (d2 < R * R && d2 > 1e-6 && !gap(a.x, a.z, b.x, b.z)) { const d = Math.sqrt(d2), p = (R - d) * (a.side === b.side || d < 0.8 ? 0.5 : 0.12); a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } } }
    for (const f of fs) if ((f.up || f.phase === 'down') && f.phase !== 'climb' && f.phase !== 'heave' && f.alt === null) { this.map.resolve(f, 0.36); if (this.map.deep(f.x, f.z)) { if (!this.map.deep(f.px, f.z)) f.x = f.px; else if (!this.map.deep(f.x, f.pz)) f.z = f.pz; else { f.x = f.px; f.z = f.pz; } } }
    if (this.arrows.length) this.fly(dt);
  }

  /** A man who has been struck down is still carried by the blow until the ground stops him. */
  private slide(f: Fighter, dt: number) { if (f.alt !== null) { f.palt = f.alt; f.drop += 9.8 * dt; f.alt -= f.drop * dt; f.x += f.kx * dt; f.z += f.kz * dt; const g = floor(f.x, f.z); if (f.alt <= g) { f.alt = f.palt = null; f.kx *= 0.3; f.kz *= 0.3; this.ev('siege', f, { what: 'thud', who: f.id }); f.drop = 0; } return; } const v = Math.hypot(f.kx, f.kz); if (v < 0.12) { f.kx = f.kz = 0; return; } f.x += f.kx * dt; f.z += f.kz * dt; const k = Math.exp(-5.2 * dt); f.kx *= k; f.kz *= k; this.map.resolve(f, 0.36); if (this.map.deep(f.x, f.z)) { f.x = f.px; f.z = f.pz; f.kx = f.kz = 0; } }
  private body(f: Fighter, dt: number, now: number) {
    const i = f.intent; f.t += dt; f.idleSt += dt;
    if (f.phase === 'down') { this.slide(f, dt); f.bleed -= dt; if (f.bleed <= 0) { f.set('dead', 9, now); this.ev('die', f, { bled: true }); } return; }
    if (f.phase === 'climb' || f.phase === 'heave') { if (this.siege) this.siege.body(f, dt, now); else f.set('free', 0, now); return; }
    if (f.phase === 'exec') { finishing(this, f, dt, now); return; } if (f.phase === 'held') { const m = this.by(f.mate); if (!m || m.phase !== 'exec') f.set('stagger', 0.4, now); return; }
    if (f.phase === 'yield' || f.phase === 'out') { f.kx *= 0.8; f.kz *= 0.8; return; }
    if (f.furyT > 0) { f.furyT -= dt; f.st = Math.min(100, f.st + 22 * dt); if (f.furyT <= 0 && !(f.move === 'whirl' && (f.phase === 'wind' || f.phase === 'act'))) { f.furyT = 0; this.ev('furyEnd', f); } }
    if (f.leak && f.up) { f.hp -= f.leak * dt; if (f.hp <= 0) { f.hp = 0; f.blocking = false; f.set('dead', 9, now); this.ev('die', f, { by: f.hurtBy, bled: true }); return; } }
    if (i.fury && (f.phase === 'free' || f.phase === 'rec' || f.phase === 'wind' || (f.phase === 'stagger' && !f.arming))) this.rage(f, now);
    if (f === this.captain && now - f.lastHurt > 6 && f.hp < f.maxHp * 0.6) f.hp += 3 * dt;
    if (f.idleSt > 0.55) f.st = Math.min(100, f.st + (f.blocking ? 11 : 26) * f.wind * (1 - 0.12 * Math.min(4, f.darts + (f.stuck ? 2 : 0))) * dt); if (now - f.lastHurt > 1.6) f.streak = 0;
    // the guard: it takes a moment to carry a shield from one side to another
    if (f.side === 1 && !i.block && this.aimedAt(f)) { const a = this.captain!.intent.at; if (a) i.guard = a.y - floor(a.x, a.z) > 1.45 ? 0 : 1; }           // he covers what the arrow is meant for
    if (f.duck > now) { if (f !== this.captain && f.w.shield && f.phase === 'free') { i.block = true; i.strike = i.power = false; } if (i.block) i.guard = 0; }
    if (i.guard !== f.guardTo) { f.guardTo = i.guard; f.guardT = 0; } if (f.guard !== f.guardTo) { f.guardT += dt; if (f.guardT >= GUARD_TIME * (f.w.two ? 1.2 : 1)) f.guard = f.guardTo; }
    const want = (i.block || f.side === 1 && this.aimedAt(f)) && f.phase === 'free' && f.st > 1; if (want && !f.blocking) { f.blocking = true; f.blockT = now - f.raisedAt < 0.6 ? 9 : 0; if (!f.blockT) this.ev('guard', f, { zone: i.guard }); f.raisedAt = now; if (f === this.captain) this.answer(f, 0); } else if (!want) f.blocking = false; if (f.blocking) f.blockT += dt;
    if (f.phase === 'stagger' && f.doing) { during(this, f, now); if (f.doing === 'span' && f === this.captain && (i.dodge || i.shove || Math.hypot(i.mx, i.mz) > 0.3 && f.t > 0.15)) f.set('free', 0, now); }
    if (f.phase === 'free' && i.mount && this.siege && (this.siege.mount(f, now) || this.siege.heave(f, now))) return;
    if (f.phase === 'free' && (i.hurl || i.take || i.pluck || i.cry || i.finish || i.spare || i.slay) && begin(this, f, i, now)) { /* his hands are full */ }
    else if (f.phase === 'free') {
      if (i.dodge && f.st > 12) this.dodge(f, i, now); else if (i.shove && f.st > 10 && !(want && f !== this.captain && !i.block)) this.start(f, 'shove', i.zone, now, false, i.trick === 'ram' ? 'ram' : ''); else if (f.w.key === 'cross' && !f.loaded) { if (!i.block && (i.strike || i.power || i.shoot || Math.hypot(i.mx, i.mz) < 0.1 && f.idleSt > 0.12)) span(this, f, now); } else if (i.shoot || SHOOTS(f.w.key) && (i.strike || i.power) && f.st > 8) this.start(f, 'shot', 0, now); else if ((i.strike || i.power) && f.st > 6) this.start(f, i.power ? 'power' : 'strike', i.zone, now, false, i.trick);
    } else if (f.phase === 'wind') this.wind(f, i, now, dt);
    else if (f.phase === 'act') {
      if (f.move === 'whirl') this.sweep(f, now); else if (!f.done && f.t >= f.dur * 0.5) { f.done = true; if (f.move !== 'shot') this.contact(f, now); }
      if (f.phase === 'act' && f.t >= f.dur) f.set('rec', f.trick ? TRICKS[f.trick].rec * (f.furyT > 0 ? 0.72 : 1) : f.move === 'shot' ? 0.4 : f.move === 'whirl' ? WHIRL.rec : f.w.rec * (f.furyT > 0 ? 0.72 : 1) * (f.move === 'power' ? 1.25 : 1) * (f.move === 'shove' ? 0.8 : 1), now);
    } else if (f.phase === 'rec') {
      // follow one blow with another: quicker if it comes from a new side
      const early = f.bounced ? 0.8 : f === this.captain ? 0.3 : 0.42; if (f.t > f.dur * early && i.strike && f.move !== 'shot' && f.st > 6) this.start(f, 'strike', i.zone, now, true); else if (f.t > f.dur * 0.5 && i.dodge && f.st > 12) this.dodge(f, i, now); else if (f.t >= f.dur) { f.bounced = false; f.set('free', 0, now); }
    } else if (f.phase === 'dodge' && f.t > f.dur * 0.55 && i.trick === 'spin' && (i.strike || i.power) && f.st > 14) this.start(f, 'whirl', 1, now, false, 'spin');
    else if (f.t >= f.dur) { if (f.floored) { f.set('stagger', 1.0, now); f.rising = true; this.ev('rise', f); } else f.set('free', 0, now); }
    // turning
    if (!isNaN(i.yaw) && !(f.move === 'whirl' && f.phase === 'act')) { const rate = f.phase === 'free' ? (f.slowArm > 1 ? 9 : 14) : f.phase === 'wind' ? (f.move === 'shot' ? 13 : 7) : f.phase === 'rec' ? 4 : f.phase === 'act' ? (f.done ? 1 : 4) : f.phase === 'stagger' ? (f.floored ? 0 : 1.5) : 0, d = ANGLE(i.yaw - f.yaw), s = rate * dt; f.yaw = ANGLE(f.yaw + (Math.abs(d) < s ? d : Math.sign(d) * s)); }
    // moving
    let mul = this.map.slow(f.x, f.z) * (1 - 0.1 * Math.min(2, f.wounds[3])); if (f.phase === 'wind') mul *= 0.5; else if (f.phase === 'act') mul *= f.move === 'whirl' ? 0.85 : 0.12; else if (f.phase === 'rec') mul *= 0.4; else if (f.phase === 'stagger') mul = 0; else if (f.blocking) mul *= 0.62; if (f.st < 6) mul *= 0.75; if (f.darts || f.stuck) mul *= 1 - 0.07 * Math.min(4, f.darts + (f.stuck ? 2 : 0));
    const len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1; let sp = f.speed * (f.w.form === 'dual' ? 1.07 : 1) * mul * (i.sprint && f.phase === 'free' && !f.blocking ? 1.32 : 1) * (f.hurry ? 1.3 : 1); if (len > 0.05) { const c = (i.mx * Math.sin(f.yaw) + i.mz * Math.cos(f.yaw)) / len; if (c < 0) sp *= 0.68; else if (c < 0.6) sp *= 0.8; }
    let tx = i.mx * k * sp, tz = i.mz * k * sp; if (f.phase === 'dodge') { const v = f.rolling ? 7.6 * (1 - 0.62 * f.t / f.dur) : 6.8 * (1 - f.t / f.dur) + 1; tx = f.dodgeX * v; tz = f.dodgeZ * v; f.vx = tx; f.vz = tz; }
    if (f.lunge > 0 && ((f.phase === 'wind' && f.t > f.dur * 0.55) || (f.phase === 'act' && !f.done))) { const span = f.move === 'strike' && f.phase === 'wind' ? f.dur * 0.45 + f.w.act * 0.5 : f.w.act * 0.5 + 0.1, v = Math.min(f.trick === 'leap' || f.trick === 'ram' ? 11 : 6, f.lunge / (f.trick === 'leap' || f.trick === 'ram' ? f.dur * 0.45 + 0.1 : span)); f.x += Math.sin(f.yaw) * v * dt; f.z += Math.cos(f.yaw) * v * dt; f.lunge = Math.max(0, f.lunge - v * dt); }
    const a = Math.min(1, (f === this.captain ? 13 : 10) * dt); f.vx += (tx - f.vx) * a; f.vz += (tz - f.vz) * a; f.x += (f.vx + f.kx) * dt; f.z += (f.vz + f.kz) * dt; const kd = Math.exp(-7 * dt); f.kx *= kd; f.kz *= kd;
  }
  start(f: Fighter, mv: Move, z: Zone, now: number, chained = false, trick: Trick = '') {
    if (trick === 'leap' && mv !== 'shove') mv = 'power'; if (trick === 'low') { mv = 'strike'; z = 3; } if (trick === 'stab') { mv = 'power'; z = 0; } f.trick = trick && f.st > TRICKS[trick].st ? trick : ''; const T = f.trick ? TRICKS[f.trick] : null;
    f.move = mv; f.blocking = false; f.feint = false; f.done = false; f.bounced = false; f.finisher = false; f.combo = ''; if (mv !== 'shot') f.zone = z;
    const rip = now < f.riposte && mv !== 'shot', nx = f.next(now); if (nx && nx.zone === z && mv !== 'shove' && mv !== 'shot') { f.finisher = true; f.combo = nx.name; }
    let w = mv === 'whirl' ? WHIRL.wind : mv === 'shot' ? f.hurl ? (f === this.captain ? 0.42 : 0.80) * (f.hurl === 'knife' && f.w.key === 'daggers' ? 0.6 : 1) : f.w.key === 'cross' && f === this.captain ? 0.13 : 0.95 : mv === 'shove' ? 0.24 : mv === 'power' ? f.w.power : f.w.wind; w *= mv === 'shot' || mv === 'whirl' ? 1 : f.slowArm * (f.furyT > 0 ? 0.74 : 1); if (T) w = T.wind * (f === this.captain ? 1 : 1.25) * (f.w.two ? 1.1 : 1); if (rip) w *= 0.55; else if (chained) w *= z === f.lastZone ? 1.15 : 0.8;
    f.holding = mv === 'strike' && f.intent.hold && !rip && !T; f.set('wind', w, now); if (f === this.captain) { if (mv === 'shove') this.answer(f, 3); else this.answer(f, 1); } this.aim(f, mv); this.ev('wind', f, { move: mv, zone: z, chained, riposte: rip, trick: f.trick });
    if (this.ease && f !== this.captain && f.target === this.captain?.id && !rip) f.dur *= 1.12;
  }
  private wind(f: Fighter, i: Intent, now: number, dt: number) {
    if (f.move === 'shot' && f === this.captain && f.w.key === 'cross' && !f.hurl) { if (i.at) { const d = Math.hypot(i.at.x - f.x, i.at.z - f.z); f.pitch = Math.atan2(i.at.y - floor(f.x, f.z) - 1.5, Math.max(1, d)); } }
    else if (f.move === 'shot' && f === this.captain && !f.hurl) {                              // the captain's own bow: drawn for as long as he holds it, and loosed when he lets go
      if (i.cancel || (i.dodge && f.st > 12)) { if (i.dodge && !i.cancel) this.dodge(f, i, now); else f.set('free', 0, now); return; }
      f.pull = Math.min(1, Math.max(0, (f.t - 0.10) / DRAW)); if (i.at) { const d = Math.hypot(i.at.x - f.x, i.at.z - f.z); f.pitch = Math.atan2(i.at.y - floor(f.x, f.z) - 1.5, Math.max(1, d)); } if (f.t > DRAW + 1.6) { f.st -= 9 * dt; f.idleSt = 0; } if (i.hold && f.st > 4) return; if (f.pull < 0.25) { f.set('free', 0, now); return; }
      f.done = false; f.set('act', 0.14, now); f.st -= 6; f.idleSt = 0; f.lastAct = now; this.loose(f); return;
    }
    if (i.cancel && f.t < f.dur * 0.8) { f.st -= 4; f.idleSt = 0; f.set('free', 0, now); this.ev('feint', f, { zone: f.zone }); return; }
    if (i.dodge && f.st > 12 && f.t < f.dur * 0.6) { this.dodge(f, i, now); return; }
    if (f.move !== 'shot' && f.move !== 'shove' && f.move !== 'whirl' && !f.trick && i.zone !== f.zone) {
      if (f === this.captain && !f.holding) { if (f.t < 0.12) f.zone = i.zone; }                          // a late choice of side, not a trick
      else if (f.t > 0.1 && f.t < f.dur * 0.9 && (f === this.captain || i.feint)) {                       // changing side with the weapon up is a feint: he has to answer all over again, and has less time for it
        const from = f.zone; f.zone = i.zone; f.prevPhase = 'wind'; f.prevZone = from; f.prevT0 = f.t0; f.t = Math.max(Math.min(f.t, f.dur - 0.22), f.dur * 0.3); f.t0 = now; f.st -= 4; f.finisher = false; this.ev('feint', f, { zone: i.zone, from });
      }
    }
    if (f.holding && !i.hold) f.holding = false;
    if (f.holding && f.move === 'strike') { if (f.t > f.dur * 0.92) { f.move = 'power'; f.dur = f.w.power * f.slowArm; this.ev('load', f, {}); } }
    if (f.t < f.dur || (f.holding && f.move === 'power' && f.t < f.dur + 0.9)) return;
    f.done = false; f.swept.length = 0; f.set('act', f.trick ? TRICKS[f.trick].act : f.move === 'whirl' ? WHIRL.act : f.move === 'shot' ? 0.12 : f.w.act * (f.move === 'shove' ? 0.8 : 1), now); f.holding = false; f.st -= f.trick ? TRICKS[f.trick].st : f.move === 'whirl' ? 0 : f.move === 'shot' ? 5 : f.move === 'shove' ? 12 : f.w.st * (f.move === 'power' ? 1.9 : 1) * (f.furyT > 0 ? 0.3 : 1); f.idleSt = 0; f.lastAct = now;
    if (f.move === 'shot') { if (f.hurl) hurl(this, f, now); else this.loose(f); return; } if (f === this.captain && f.move !== 'shove') this.tell(0, f.zone); this.ev('swing', f, { move: f.move, zone: f.zone, w: f.w.key, finisher: f.finisher, trick: f.trick });
  }
  private dodge(f: Fighter, i: Intent, now: number) { let x = i.mx, z = i.mz; const l = Math.hypot(x, z); if (l < 0.1) { x = -Math.sin(f.yaw); z = -Math.cos(f.yaw); } else { x /= l; z /= l; } f.dodgeX = x; f.dodgeZ = z; f.blocking = false; f.st -= 15; f.idleSt = 0; const roll = i.sprint && l > 0.1 && f === this.captain; if (roll) f.st -= 6; f.set('dodge', roll ? 0.64 : 0.38, now); f.rolling = roll; if (f === this.captain) this.answer(f, 2); this.ev('dodge', f); }
  /** Step in as far as the blow needs. */
  private aim(f: Fighter, mv: Move) {
    if (f.trick === 'leap' || f.trick === 'ram') { const v = this.pick(f, 4.4, 0.6), want = f.trick === 'ram' ? 0.95 : f.w.reach * 0.8; f.lunge = v ? Math.max(0.6, Math.min(f.trick === 'ram' ? 2.6 : 2.9, this.dist(f, v) - want)) : 2; return; } if (f.trick === 'stab') { const v = this.pick(f, f.w.reach + 1.2, 1); f.lunge = v ? Math.max(0, Math.min(1.3, this.dist(f, v) - 0.75)) : 0; return; }
    const v = this.pick(f, mv === 'shove' ? 2.6 : f.w.reach + 1.1, 0.8); f.lunge = 0; if (!v || mv === 'whirl') return; const want = mv === 'shove' ? 0.95 : f.w.reach * (f.zone === 3 ? 0.88 : 0.82), d = this.dist(f, v); f.lunge = Math.max(0, Math.min(mv === 'power' ? 1.5 : 1.25, d - want)); }
  /** Whom a blow is meant for: the man he is fighting if he can reach him, otherwise whoever stands in front. */
  private pick(f: Fighter, reach: number, arc: number) { let b: Fighter | null = null, bs = 99; for (const o of this.fighters) { if (o.side === f.side || !(o.up || o.phase === 'yield') || o.phase === 'held' || o.phase === 'exec' || o.phase === 'climb') continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) + gap(f.x, f.z, o.x, o.z), a = Math.abs(ANGLE(Math.atan2(dx, dz) - f.yaw)); if (d - 0.3 > reach || a > arc + 0.3 / Math.max(0.5, d)) continue; const s = d + a * 1.4 - (o.id === f.target ? 2.5 : 0) + (o.phase === 'yield' ? 3 : 0); if (s < bs) { bs = s; b = o; } } return b; }

  // ---------- learning ----------
  private tell(ctx: number, c: number) { if (this.onCaptain) this.onCaptain(ctx, c); }
  private answer(f: Fighter, c: number) { const now = this.time; if (!this.onCaptain || now - this.capT < 0.15) return; const ctx = this.context(f); if (ctx) { this.capT = now; this.onCaptain(ctx, c); } }
  context(f: Fighter) { for (const o of this.fighters) if (o.side !== f.side && o.phase === 'wind' && o.move !== 'shot' && this.dist(o, f) < 3.6 && Math.abs(ANGLE(Math.atan2(f.x - o.x, f.z - o.z) - o.yaw)) < 0.6) return 1; return this.time - f.lastHurt < 0.9 ? 2 : 0; }

  // ---------- the moment of contact ----------
  private contact(f: Fighter, now: number) {
    const mv = f.move, side = f.zone === 1 || f.zone === 2 || f.trick === 'low', v = this.pick(f, mv === 'shove' ? 1.55 : f.w.reach + (f.zone === 3 ? 0.22 : 0), mv === 'shove' ? 0.8 : side ? 0.95 : 0.5);
    if (!v && f === this.captain && mv !== 'shove' && this.hack(f)) return;
    if (!v || (v.phase !== 'yield' && !this.map.sight(f.x, f.z, v.x, v.z))) { f.chain.length = 0; this.ev('miss', f, { zone: f.zone, move: mv }); return; }
    if (v.phase === 'dodge' && v.t > 0.02 && v.t < (v.rolling ? 0.48 : 0.32) && f.trick !== 'spin') { f.chain.length = 0; this.ev('evade', v, { by: f.id }); f.set('rec', f.w.rec * 1.9, now); return; }      // he swung at nothing and is off balance
    if (mv !== 'shove' && v.phase === 'act' && !v.done && v.move !== 'shove' && v.move !== 'shot' && MIRROR[f.zone] === v.zone && Math.abs(ANGLE(Math.atan2(f.x - v.x, f.z - v.z) - v.yaw)) < 0.7) {        // two blades on the same line: they lock and spring apart
      v.done = true; for (const [m, o] of [[f, v], [v, f]]) { m.bounced = true; m.chain.length = 0; m.st -= 6; m.lastBlocked = now; m.set('rec', m.w.rec * 1.1, now); m.bounced = true; m.kx -= Math.sin(m.yaw) * 2.6; m.kz -= Math.cos(m.yaw) * 2.6; void o; } this.ev('clash', f, { by: v.id, zone: f.zone }); return;
    }
    this.land(f, v, now);
    if (f === this.captain && mv !== 'shove' && (f.zone !== 3 || f.trick === 'low') && f.trick !== 'stab' && f.w.wide > 0 && f.phase === 'act' && (side || mv === 'power' || f.furyT > 0)) for (const o of this.fighters.slice()) {        // the blade goes on into whoever stands beside him
      if (o === v || o.side === f.side || !o.up || o.phase === 'held' || o.phase === 'exec') continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) + gap(f.x, f.z, o.x, o.z); if (d - 0.35 > f.w.reach || Math.abs(ANGLE(Math.atan2(dx, dz) - f.yaw)) > (side ? 1.35 : 0.65) * f.w.wide || !this.map.sight(f.x, f.z, o.x, o.z) || (o.phase === 'dodge' && o.t < 0.32)) continue; this.land(f, o, now, Math.min(1, (mv === 'power' || f.furyT > 0 ? 0.85 : 0.6) * f.w.wide));
    }
  }
  /** Nobody alive in reach, but one of the fallen is: the blade goes into him. */
  private hack(f: Fighter) {
    let b: Fighter | null = null, bd = f.w.reach + 0.5; for (const o of this.fighters) { if (o.side === f.side || o.phase !== 'dead' || (o as any).hacked > 9) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(ANGLE(Math.atan2(dx, dz) - f.yaw)) < 0.9) { bd = d; b = o; } } if (!b) return false;
    (b as any).hacked = ((b as any).hacked || 0) + 1; const two = b.lost.includes('waist'), left = PARTS_ALL.filter(p => two ? p[0] === 'l' : p !== 'waist' || b!.lost.length > 2), p = f.zone !== 3 && f.w.cut > 0 && left.length ? left[Math.min(left.length - 1, this.cuts.next() * left.length | 0)] : null; if (p && !b.lost.includes(p)) b.lost.push(p); this.ev('hack', b, { by: f.id, zone: f.zone, part: p, w: f.w.key, heavy: f.move === 'power' }); return true;
  }
  /** Fury: a roar, and a cut that goes all the way round. While it lasts, each further press buys another. */
  private rage(f: Fighter, now: number) {
    if (f.move === 'whirl' && (f.phase === 'wind' || f.phase === 'act')) return;
    if (f.furyT > 0) { if (f.furyT < 0.6) return; f.furyT = Math.max(0.05, f.furyT - WHIRL_COST); } else { if (f.fury < 100) return; f.fury = 0; f.furyT = FURY; f.st = 100; this.ev('fury', f); for (const o of this.fighters) if (o.side !== f.side && o.up && this.dist(o, f) < 4.2) { o.morale -= 0.12; o.blocking = false; if (o.phase !== 'stagger') { o.set('stagger', 0.45, now); const d = Math.max(0.3, this.dist(o, f)); o.kx += (o.x - f.x) / d * 1.6; o.kz += (o.z - f.z) / d * 1.6; } } }
    f.riposte = -9; this.start(f, 'whirl', 1, now); f.lunge = 0;
  }
  /** The whirl strikes each man as the blade comes round to him. */
  private sweep(f: Fighter, now: number) {
    const gone = Math.min(1, f.t / f.dur) * 6.2831853, mini = f.trick === 'spin'; for (const o of this.fighters.slice()) { if (o.side === f.side || !o.up || f.swept.includes(o.id)) continue; const dx = o.x - f.x, dz = o.z - f.z; if (Math.hypot(dx, dz) + gap(f.x, f.z, o.x, o.z) - 0.35 > f.w.reach + 0.2) continue; let r = ANGLE(Math.atan2(dx, dz) - f.yaw) + WHIRL_FROM; if (r < 0) r += 6.2831853; if (gone >= r && this.map.sight(f.x, f.z, o.x, o.z)) { f.swept.push(o.id); f.zone = 1; this.land(f, o, now, mini ? 0.95 : 1.15); } }
  }
  feed(f: Fighter, n: number) { if (f !== this.captain || f.furyT > 0) return; const was = f.fury; f.fury = Math.min(100, f.fury + n * f.heat); if (was < 100 && f.fury >= 100) this.ev('furyReady', f); }
  /** Which part of him this blow would take, if it takes one. */
  private through(a: Fighter, at: Zone, heavy: boolean): Part {
    const r = this.cuts.next(), S = at === 1 ? 'R' : at === 2 ? 'L' : this.cuts.next() < 0.5 ? 'R' : 'L'; if (a.trick === 'low') return `leg${S}` as Part; if (a.trick === 'leap') return r < 0.45 ? 'waist' : r < 0.8 ? 'head' : (`arm${S}` as Part); if (a.combo === 'Headsman') return 'head'; if (a.combo === 'Splitter') return 'waist'; if (a.move === 'whirl') return r < 0.42 ? 'head' : r < 0.74 ? 'waist' : (`arm${this.cuts.next() < 0.5 ? 'R' : 'L'}` as Part); if (at === 0) return r < 0.46 ? 'head' : r < (heavy ? 0.70 : 0.52) ? 'waist' : (`arm${S}` as Part);
    const half = heavy && (a.w.two || a.furyT > 0) ? 0.32 : heavy ? 0.22 : 0.06; return r < 0.30 ? 'head' : r < 0.30 + half ? 'waist' : r < 0.60 + half * 0.55 ? (`arm${S}` as Part) : (`leg${S}` as Part);
  }
  private sever(v: Fighter, part: Part, a: Fighter, kill: boolean) {
    v.lost.push(part); const e = { by: a.id, zone: a.zone, whirl: a.move === 'whirl', kill, w: a.w.key, trick: a.trick, combo: a.combo }; this.ev('sever', v, { part, ...e }); if (!kill) return; if (part[0] !== 'a') { const k = part[0] === 'l' ? 0.5 : 0.15; v.kx *= k; v.kz *= k; }     // the blade goes through him and does not carry him along
    // a blow with real weight behind it does not stop at one
    const strong = a.move === 'power' || a.move === 'whirl' || a.finisher || a.furyT > 0, near: Record<Part, Part[]> = { head: ['armR', 'armL'], waist: ['armL', 'armR'], armR: ['head', 'waist', 'legR'], armL: ['head', 'waist', 'legL'], legL: ['legR', 'armL'], legR: ['legL', 'armR'] }; let p = a !== this.captain ? 0.12 : a.furyT > 0 ? 0.75 : a.combo === 'Butcher' ? 1 : strong ? 0.5 : 0.22;
    for (const q of near[part]) { if (v.lost.includes(q) || this.cuts.next() > p) continue; v.lost.push(q); this.ev('sever', v, { part: q, ...e, more: true }); p *= 0.55; }
  }
  /** Change weapons: takes a moment, and leaves a man open. */
  arm(f: Fighter, key: string) { const w = WEAPONS[key]; if (!w || f.w === w || f.phase !== 'free') return false; f.w = w; f.blocking = false; f.chain.length = 0; f.move = 'strike'; f.zone = 1; f.set('stagger', 0.5, this.time); f.arming = true; this.ev('arm', f, { key }); return true; }
  land(a: Fighter, v: Fighter, now: number, through = 0) {
    const shove = a.move === 'shove', power = a.move === 'power', z = a.zone, at = MIRROR[z], dir = Math.atan2(a.x - v.x, a.z - v.z), off = Math.abs(ANGLE(dir - v.yaw)), front = off < 1.15, nx = Math.sin(a.yaw), nz = Math.cos(a.yaw), cap = v === this.captain, whirl = a.move === 'whirl', rip = now < a.riposte && !whirl; a.riposte = -9;
    if (v.phase === 'yield') { v.hp = 0; v.set('dead', 9, now); a.kills++; this.ev('murder', v, { by: a.id }); return; }
    const T = a.trick, guard = v.blocking && front && !a.finisher && !(whirl && T !== 'spin') && !(rip && !shove) && !(T === 'low' && v.guard !== 3) && T !== 'stab' && T !== 'ram';
    if (shove && (!guard || a === this.captain) && this.over(a, v, nx, nz, T === 'ram' ? 2.6 : 1.7, now)) { this.feed(a, 26); return; } if (shove && T === 'ram' && !cap && front && !this.force && now - v.rammedAt < WARY && (v.phase === 'free' || v.phase === 'rec')) { v.rammedAt = now; v.st -= 12; v.kx += nx * 2; v.kz += nz * 2; a.kx -= nx * 3; a.kz -= nz * 3; a.chain.length = 0; a.set('stagger', 0.65, now); this.ev('braced', v, { by: a.id }); return; }
    if (shove && T === 'ram') { v.rammedAt = now; v.blocking = false; v.kx += nx * 8; v.kz += nz * 8; this.hurt(a, v, 12, now); this.ev('shoved', v, { by: a.id, ram: true }); if (v.up) { const down = !cap && (this.force === 'floor' || (this.force !== 'stand' && this.cuts.next() < (v.kind === 'leader' ? 0.2 : 0.4))); v.set('stagger', down ? 1.15 : 0.6, now); if (down) { v.floored = true; v.chain.length = 0; this.ev('floored', v, { by: a.id, zone: 3 }); } } return; }
    if (guard && shove) { v.blocking = false; v.set('stagger', 0.95, now); v.kx += nx * 5; v.kz += nz * 5; v.st -= 10; this.ev('open', v, { by: a.id }); return; }
    if (guard) {
      const covers = cap || v.guard === at, perfect = !through && v.blockT < (cap ? PARRY : PERFECT) && (cap || (covers && v.parrying));
      if (perfect) { a.chain.length = 0; a.st -= 16; a.lastBlocked = now; a.set('stagger', power ? 1.2 : 0.95, now); a.kx -= nx * 2.4; a.kz -= nz * 2.4; v.riposte = now + RIPOSTE; v.st = Math.min(100, v.st + 12); v.parries++; this.feed(v, 24); this.ev('parry', v, { by: a.id, zone: z }); return; }
      if (covers) {
        const cost = (power ? 34 : cap ? 15 : 10) * (v.w.shield ? 1 : v.w.form === 'dual' ? 1.75 : 1.35) * (a.w.two ? 1.25 : 1) * (0.5 + 0.5 * a.w.heft); v.st -= cost; v.idleSt = 0; this.feed(v, 4); const fury = a.furyT > 0;
        if (v.w.shield && batter(this, v, (a === this.captain ? power ? (a.w.two ? 58 : 46) : fury ? 40 : a.w.two ? 21 : 16 : power ? 17 : a.w.two ? 7 : 4) * a.w.wreck, a.id, z) === 'broken') { v.st = Math.max(20, v.st); v.set('stagger', 1.15, now); v.kx += nx * 6; v.kz += nz * 6; this.feed(a, 18); if (a.chain.length) a.chain.pop(); return; }
        if (!through && !(fury && !power)) { a.lastBlocked = now; a.bounced = true; a.set('rec', a.w.rec * 1.15, now); a.bounced = true; } const drive = (power ? (a === this.captain ? 7.5 : 5) : a === this.captain ? 2.4 : 1.8) * Math.sqrt(a.w.heft); v.kx += nx * drive; v.kz += nz * drive; if (a.chain.length) a.chain.pop();
        if (a.w.wrap && v.w.shield) {        // the chain goes round the edge, and the ball comes down behind it
          const got = this.hurt(a, v, a.w.dmg * a.w.wrap * (power ? 1.6 : 1) * (a === this.captain ? 1.16 : 1) * a.might * (1 - v.armour[at] * (1 - a.w.pierce)) * (cap ? 0.6 : 1), now); a.landed++; this.feed(a, 9); this.ev('wrap', v, { by: a.id, zone: z, dmg: got, w: a.w.key }); if (!v.up) { v.kx = nx * 4; v.kz = nz * 4; return; } if (!cap) { v.blocking = false; v.set('stagger', 0.3, now); }
        }
        if (v.st <= 0) { v.st = 0; v.blocking = false; v.set('stagger', 1.15, now); this.ev('open', v, { by: a.id, spent: true }); return; }
        if (power) { v.blocking = false; v.set('stagger', 0.36 * a.w.heft, now); } this.ev('block', v, { by: a.id, zone: z, power, shield: v.w.shield }); return;
      }
    }
    if (shove) { v.set('stagger', 0.42, now); v.kx += nx * 7; v.kz += nz * 7; v.lastHurt = now; this.hurt(a, v, 3, now); this.ev('shoved', v, { by: a.id }); return; }
    const W = a.w, arm = Math.min(0.85, v.armour[at] * (z === 3 ? 0.55 : 1) * (power ? 0.75 : 1) * (1 - W.pierce)), rear = off > 2, mine = a === this.captain, sly = rear || v.floored || v.phase === 'stagger' && v.dur >= 0.9 && !v.rising, dmg = a.w.dmg * (T ? TRICKS[T].dmg : power ? 1.75 : whirl ? 1.6 : 1) * (mine ? 1.16 : 1) * a.might * (a.furyT > 0 && !whirl ? 1.45 : 1) * (through || 1) * (cap && v.move === 'whirl' && v.phase !== 'free' ? 0.4 : 1) * (a.finisher ? 1.7 : 1) * (rip ? 1.45 : 1) * (rear ? 1.4 : 1) * (v.floored ? 1.7 : v.phase === 'stagger' ? 1.15 : 1) * (W.back && sly ? W.back : 1) * (1 - arm) * (1 - 0.12 * Math.min(2, a.wounds[2])) * this.rng.range(0.92, 1.08);
    a.landed++; if (!through) { if (now - a.chainT > 1.5) a.chain.length = 0; a.chain.push(z); a.chainT = now; a.lastZone = z; if (a.finisher) a.chain.length = 0; }
    const heavy = power || a.finisher || rip || whirl || T === 'low' || (mine && a.furyT > 0), shrug = cap ? !heavy && now - v.reeled < 1.1 : !heavy && (v.streak >= 2 || (v.phase === 'wind' && v.move === 'power' && v.w.two && v.t > v.dur * 0.5)); v.streak++; v.wounds[at === 0 ? 0 : at === 3 ? 3 : 2] += dmg > 16 ? 1 : 0.5;
    const sharp = (z !== 3 || T === 'low') && T !== 'stab' && W.cut > 0 && !cap, clean = this.cuts.next(); this.edge = sharp && clean < (mine ? (heavy ? 1 : 0.92) : v.side === 1 ? 0.34 : heavy ? 0.35 : 0) * W.cut; const lay = v.floored, real = this.hurt(a, v, dmg, now), fell = !v.up; if (fell) { const push = (mine ? (lay ? 1.2 : heavy ? 7.2 : 4) : heavy ? 4 : 2.2) * (0.35 + 0.65 * W.heft) * (lay || rear || whirl ? 1 : at === 0 ? 0.3 : at === 3 && !heavy ? 0.4 : 1); const aside = (z === 1 || z === 2) && !lay && !rear && !whirl ? push * (z === 1 ? 0.6 : -0.6) : 0; v.kx = nx * push + nz * aside; v.kz = nz * push - nx * aside; } /* a cut from the side throws him the way the blade goes; struck on the head or run through he goes down where he stands */ if (fell && mine && v.w.shield && (heavy || this.edge) && this.cuts.next() < 0.75 * Math.min(1.3, W.wreck)) burst(this, v, a.id, z, { quiet: true }); if (fell && this.edge && v.phase === 'dead') this.sever(v, this.through(a, at, heavy), a, true); this.edge = false; this.feed(a, fell ? 30 : heavy ? 19 : 13); if (cap) this.feed(v, 7);
    this.ev('hit', v, { by: a.id, zone: z, heavy, rear, dmg: real, arm, w: a.w.key, finisher: a.finisher, combo: a.combo, riposte: rip, shrug, whirl, through: !!through, lay, trick: T, sly: !!W.back && sly });
    if ((fell || heavy) && this.over(a, v, nx, nz, fell ? 1.9 : 1.2, now)) return; if (at === 0 && v.up) v.st -= heavy ? 22 : 10; if (v.up && lay) { v.kx += nx * 1.2; v.kz += nz * 1.2; }                             // he is on the ground already
    else if (v.up && !shrug && !(v.furyT > 0 && (!heavy || v.move === 'whirl'))) {
      const down = mine && this.fells(a, v, at, heavy, rip), push = (heavy ? (mine ? (down ? 8.5 : 10.5) : 6) : mine ? 4.1 : 2.6) * (0.4 + 0.6 * W.heft), daze = cap ? 1 : 0.75 + 0.25 * W.heft; if (cap) v.reeled = now; v.blocking = false; v.set('stagger', (down ? 1.25 : heavy ? (mine ? 0.9 : 0.78) : cap ? 0.3 : mine ? 0.5 : 0.44) * daze, now); v.kx += nx * push; v.kz += nz * push;
      if (down) { v.floored = true; v.chain.length = 0; v.st = Math.max(25, v.st - 20); this.ev('floored', v, { by: a.id, zone: z }); }
    }
    // a heavy cut on a man already half dead can cost him an arm: without the shield arm he fights on, bleeding; without the sword arm he is finished
    if (mine && heavy && sharp && v.up && !v.deathless && !v.lost.length && v.hp < v.maxHp * 0.5 && this.cuts.next() < (a.furyT > 0 ? 0.8 : 0.5) * W.cut) {
      const S = !whirl && at === 1 ? 'R' : !whirl && at === 2 ? 'L' : this.cuts.next() < 0.5 ? 'R' : 'L'; if (T === 'low' || (at !== 0 && this.cuts.next() < 0.45)) { v.blocking = false; v.bleed = 12; v.hurtBy = a.id; a.kills++; v.set('down', 9, now); v.kx += nx * 3; v.kz += nz * 3; this.sever(v, `leg${S}` as Part, a, false); this.ev('down', v, { by: a.id, zone: z, maimed: true }); return; } v.leak = 5; v.morale -= 0.35; if (S === 'L' && !v.w.two) { if (v.w.shield) burst(this, v, a.id, z, { quiet: true }); v.set('stagger', 1.5, now); this.sever(v, 'armL', a, false); } else { v.blocking = false; v.set('yield', 9, now); this.sever(v, S === 'L' ? 'armL' : 'armR', a, false); this.ev('yield', v, { maimed: true }); }
    }
  }
  /** On the castle wall, with nothing but air behind him: a blow hard enough sends him over the rail. */
  private over(a: Fighter, v: Fighter, nx: number, nz: number, far: number, now: number) {
    if (raised(v.x, v.z) < 3 || v === this.captain || v.deathless) return false; const x = v.x + nx * far, z = v.z + nz * far; if (z > 96 && z < WALK.z1 || raised(x, z) > 0 || this.map.solid(x, z < 97 ? Math.min(z, 95.6) : Math.max(z, 101.2), 0.2)) return false; v.alt = v.palt = WALK.y; v.drop = -1.2; v.z = v.pz = z < 97 ? 95.7 : 101.15; v.x = v.px = v.x + nx * 0.5; v.kx = nx * 2.2; v.kz = nz * 2.6; if (v.phase !== 'dead') { v.hp = 0; v.blocking = false; v.hurtBy = a.id; a.kills++; v.set('dead', 9, now); this.ev('die', v, { by: a.id, zone: a.zone }); } this.ev('siege', v, { what: 'over', who: v.id, by: a.id }); return true;
  }
  /** Does this blow of the captain's take him off his feet? Heavy ones often do: the more hurt, tired or lightly built he is, the likelier. */
  private fells(a: Fighter, v: Fighter, at: Zone, heavy: boolean, rip: boolean) {
    if (this.force) return this.force === 'floor'; if (!heavy || v.floored || v.lost.length) return false; let p = a.trick === 'leap' ? 0.8 : a.trick === 'low' ? 0.7 : a.move === 'power' ? 0.5 : a.move === 'whirl' ? 0.35 : a.finisher ? 0.6 : rip ? 0.3 : 0.15; p += (1 - v.hp / v.maxHp) * 0.45 + (v.st < 30 ? 0.2 : 0) + (a.w.two ? 0.1 : 0) + (a.w.heft - 1) * 0.45 + (at === 0 ? 0.1 : 0) - (v.kind === 'leader' ? 0.3 : 0) - (v.w.two ? 0.08 : 0); return this.cuts.next() < p;
  }
  hurt(a: Fighter | null, v: Fighter, dmg: number, now: number) {
    if (v.phase === 'exec' || v.phase === 'held') return 0;
    if (this.ease && a && a !== this.captain) dmg *= v === this.captain ? (now < v.grace ? 0.1 : 0.54 + 0.05 * this.hard) : a.side === 0 ? 0.33 - 0.01 * this.hard : 0.29 + 0.015 * this.hard; dmg *= this.soft; if (v.deathless) dmg = Math.min(dmg, v.hp - 1);
    v.hp -= dmg; v.lastHurt = now; if (a) { v.hurtBy = a.id; a.dealt += dmg; } if (v.hp > 0) return dmg;
    v.hp = 0; v.blocking = false; v.bleed = v === this.captain ? 16 : 34; if (a) a.kills++; const grave = v.rescued || (v !== this.captain && !!a && (a.finisher || a.move === 'power' || a.move === 'whirl' || this.edge)); v.set(grave ? 'dead' : 'down', 9, now); if (v.w.key !== 'bow' && !v.archer) drop(this, v.w.key, v.x - Math.cos(v.yaw) * 0.7 + Math.sin(v.yaw) * 0.35, v.z + Math.sin(v.yaw) * 0.7 + Math.cos(v.yaw) * 0.35, 0, v.yaw, 0, v.id); this.ev(grave ? 'die' : 'down', v, { by: a ? a.id : -1, zone: a ? a.zone : 0 }); return dmg;
  }
  /** The captain has drawn on this man, and he has seen it: up with the shield, if he carries one. Aim at his head and he lifts it, which opens his belly; aim lower and his head is free. The shins are never covered. */
  private aimedAt(f: Fighter) {
    const c = this.captain; if (!c || !f.w.shield || c.phase !== 'wind' || c.move !== 'shot' || c.t < f.react + 0.12 || f.fleeing) return false; const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < 3.2 || d > 40) return false; const off = Math.abs(ANGLE(Math.atan2(f.x - c.x, f.z - c.z) - c.yaw)) * d; return off < 0.9 && Math.abs(ANGLE(Math.atan2(c.x - f.x, c.z - f.z) - f.yaw)) < 1.3 && (f.id * 7 + Math.floor(c.t0 * 3)) % 10 < 7;
  }
  private loose(f: Fighter) {
    if (f.w.key === 'cross') {                                                  // a bolt: fast and nearly straight, whoever shoots it
      f.loaded = f.strung = false; const cap = f === this.captain, v = this.by(f.target), g = cap && f.intent.at ? f.intent.at : v ? { x: v.x + v.vx * 0.35, y: floor(v.x, v.z) + 1.25, z: v.z + v.vz * 0.35 } : null; if (!g) return;
      const sp = 47, sx = f.x + Math.sin(f.yaw) * 0.6, sz = f.z + Math.cos(f.yaw) * 0.6, sy = floor(f.x, f.z) + 1.47, dx = g.x - sx, dz = g.z - sz, d = Math.max(0.5, Math.hypot(dx, dz)), t = d / sp, w = cap ? 0.0015 + (f.vx * f.vx + f.vz * f.vz > 4 ? 0.014 : 0) : (0.010 + d * 0.0009) * (1.6 - f.bold), a = Math.atan2(dx, dz) + this.rng.gauss() * w; f.yaw = a;
      this.arrows.push({ id: this.nextArrow++, bolt: true, x: sx, z: sz, y: sy, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: (g.y - sy) / t + 4.9 * t + this.rng.gauss() * w * sp * 0.5, by: f.id, side: f.side, life: 0, dmg: cap ? 96 : 62 }); this.ev('loose', f, { to: f.target, pull: 1, bolt: true }); return;
    }
    if (f === this.captain && f.intent.at) {                                    // straight to where he aims, with the fall of the arrow allowed for; a half-drawn bow sends it slowly and not so true
      const g = f.intent.at, sx = f.x + Math.sin(f.yaw) * 0.5, sz = f.z + Math.cos(f.yaw) * 0.5, sy = floor(f.x, f.z) + 1.52, dx = g.x - sx, dz = g.z - sz, d = Math.max(0.5, Math.hypot(dx, dz)), sp = 18 + 27 * f.pull, t = d / sp, w = (1 - f.pull) * 0.05 + (f.vx * f.vx + f.vz * f.vz > 4 ? 0.012 : 0) + 0.0015, a = Math.atan2(dx, dz) + this.rng.gauss() * w; f.yaw = a;
      this.arrows.push({ id: this.nextArrow++, x: sx, z: sz, y: sy, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: (g.y - sy) / t + 4.9 * t + this.rng.gauss() * w * sp * 0.6, by: f.id, side: f.side, life: 0, dmg: 20 + 34 * f.pull }); this.ev('loose', f, { to: f.target, pull: f.pull }); return;
    }
    const v = this.by(f.target); if (!v) return; const d = Math.hypot(v.x - f.x, v.z - f.z), sp = 30, tt = d / sp, miss = this.rng.gauss() * (0.012 + d * 0.0011) * (1.6 - f.bold), ax = v.x + v.vx * tt * 0.8 - f.x, az = v.z + v.vz * tt * 0.8 - f.z, a = Math.atan2(ax, az) + miss; f.yaw = a;
    this.arrows.push({ id: this.nextArrow++, x: f.x + Math.sin(a) * 0.6, z: f.z + Math.cos(a) * 0.6, y: floor(f.x, f.z) + 1.5, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 4.9 * tt + (floor(v.x, v.z) + 1.2 - floor(f.x, f.z) - 1.5) / Math.max(0.05, tt), by: f.id, side: f.side, life: 0, dmg: 38 }); this.ev('loose', f, { to: v.id });
  }
  private fly(dt: number) {
    for (const a of this.arrows) {
      const n = 3, h = dt / n; a.life += dt; for (let k = 0; k < n && a.life < 9; k++) {
        const x0 = a.x, y0 = a.y, z0 = a.z; a.x += a.vx * h; a.z += a.vz * h; a.y += a.vy * h; a.vy -= 9.8 * h; const g = floor(a.x, a.z), up = a.y - g; if (up < 0 || (a.life > 0.05 && !this.map.flat && this.map.bars(a.x, a.y, a.z))) { if (a.key) { arrive(this, a, null, 0, this.time); a.life = 99; break; } if (a.by === this.captain?.id) this.fell = { x: a.x, z: a.z, t: this.time }; this.ev('stuck', { id: a.by, x: a.x, z: a.z }, { y: Math.max(0, up), at: up < -0.5 || up > 3 ? a.y : undefined, vx: a.vx, vz: a.vz }); a.life = 99; break; }
        for (const v of this.fighters) {
          if (v.id !== a.by && v.up && v.w.shield && v.phase !== 'held' && v.phase !== 'exec' && !(v.phase === 'dodge' && v.rolling) && (v.side !== a.side || a.life > 0.12)) {
            const at = caught(v, this.time, x0, y0, z0, a.x, a.y, a.z); if (at) { if (a.key) arrive(this, a, v, up, this.time, true); else { v.st -= (v.blocking ? 5 : 3) * (a.bolt ? 4 : 1); batter(this, v, a.bolt ? 34 : 4, a.by, 3); this.ev('shieldArrow', v, { by: a.by, bolt: a.bolt, lx: at[0], ly: at[1], vx: a.vx, vy: a.vy, vz: a.vz }); if (a.bolt) { const by = this.by(a.by), at2 = this.hurt(by, v, a.dmg * (v === this.captain ? 0.25 : 0.5) * (1 - v.armour[3] * 0.4), this.time); this.ev('pierced', v, { by: a.by, dmg: at2, vx: a.vx, vz: a.vz }); if (by) this.feed(by, 10); if (v.up && v.phase !== 'act') { v.blocking = false; v.set('stagger', 0.55, this.time); } } } a.life = 99; break; }
          }
          if (v.id === a.by || !v.up || up > 1.92 || (v.x - a.x) ** 2 + (v.z - a.z) ** 2 > 0.13) continue; if (v.side === a.side && a.life < 0.12) continue; const by = this.by(a.by), now = this.time; if (v.phase === 'dodge' && v.t < (v.rolling ? 0.5 : 0.3) || v.phase === 'held' || v.phase === 'exec') continue; if (a.key) { arrive(this, a, v, up, now); a.life = 99; break; } const off = Math.abs(ANGLE(Math.atan2(-a.vx, -a.vz) - v.yaw));
          const mine = a.by === this.captain?.id, head = up > 1.52, shin = up < 0.52; { this.hurt(by, v, a.dmg * (1 - v.armour[mine && head ? 0 : 3] * (mine ? 0.8 : 1) * (a.bolt ? 0.4 : 1)) * (off > 2 ? 1.25 : 1) * (mine && head ? 1.7 : mine && shin ? 0.7 : 1), now); if (mine && by) this.feed(by, head ? 16 : 8); if (mine && head && v.phase === 'down') { v.set('dead', 9, now); this.ev('die', v, { by: a.by, zone: 0 }); } this.ev('arrowHit', v, { head: mine && head, y: up, by: a.by, friend: v.side === a.side, vx: a.vx, vy: a.vy, vz: a.vz, ax: a.x, az: a.z, bolt: a.bolt }); if (a.bolt) { const n = Math.hypot(a.vx, a.vz) || 1, p = v === this.captain ? 3 : 6.5; v.kx += a.vx / n * p; v.kz += a.vz / n * p; if (v.up && v !== this.captain && v.kind !== 'leader' && !v.deathless && this.cuts.next() < 0.5) { v.blocking = false; v.set('stagger', 1.2, now); v.floored = true; v.chain.length = 0; this.ev('floored', v, { by: a.by, zone: 3 }); } else if (v.up) { v.blocking = false; v.set('stagger', 0.7, now); } } else if (v.up && v.phase !== 'act') v.set('stagger', 0.3, now); if (v.up && v.darts < 4) v.darts++; } a.life = 99; break;
        }
      }
    } this.arrows = this.arrows.filter(a => a.life < 6);
  }
}
