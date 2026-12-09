// Shared constants and unit data for the Classical-era prototype.
// Everything here is plain data so the simulation stays deterministic and testable.

export const DT = 0.1;              // simulation step, seconds (10 Hz)
export const MAP_W = 480;           // metres
export const MAP_H = 320;
export const CELL = 2;              // terrain cell size, metres
export const GW = MAP_W / CELL;
export const GH = MAP_H / CELL;

// Ground types
export const G_GRASS = 0, G_FOREST = 1, G_ROUGH = 2, G_WATER = 3, G_FORD = 4, G_ROAD = 5, G_MARSH = 6;
export const GROUND_NAMES = ['Open grass', 'Forest', 'Broken ground', 'River', 'Ford', 'Road', 'Marsh'];

// Soldier actions (the utility AI picks one)
export const A_FORM = 0, A_FIGHT = 1, A_SHOOT = 2, A_BRACE = 3, A_COVER = 4, A_FLEE = 5,
  A_RALLY = 6, A_SURRENDER = 7, A_DEAD = 8, A_GONE = 9;
export const ACTION_NAMES = ['Keep formation', 'Fight', 'Shoot', 'Brace', 'Shields up', 'Flee',
  'Rally', 'Surrender', 'Dead', 'Left the field'];
export const SCORE_LABELS = ['Keep formation', 'Fight', 'Shoot', 'Brace', 'Shields up', 'Panic'];

// Poses for the renderer
export const P_IDLE = 0, P_WALK = 1, P_ATTACK = 2, P_SHOOT = 3, P_THROW = 4, P_BRACE = 5,
  P_COVER = 6, P_FLEE = 7, P_DEAD = 8, P_SURRENDER = 9, P_HIT = 10, P_CHARGE = 11;

// Soldier ranks
export const R_SOLDIER = 0, R_OFFICER = 1, R_STANDARD = 2, R_MUSICIAN = 3, R_GENERAL = 4;

// Projectile kinds
export const K_ARROW = 0, K_JAVELIN = 1, K_PILUM = 2;

// Unit states
export const U_READY = 0, U_MOVING = 1, U_ENGAGED = 2, U_ROUTING = 3, U_RALLYING = 4, U_SHATTERED = 5, U_GONE = 6;
export const UNIT_STATE_NAMES = ['Ready', 'Moving', 'Fighting', 'Routing', 'Rallying', 'Shattered', 'Gone'];

// Causes of stress, tracked per unit so battle reports can explain why a unit broke
export const C_LOSSES = 0, C_FLANK = 1, C_MISSILES = 2, C_LEADER = 3, C_ROUT = 4, C_FATIGUE = 5,
  C_CHARGE = 6, C_OUTNUMBERED = 7, C_PIKES = 8;
export const CAUSE_NAMES = ['heavy losses', 'attacked in the flank or rear', 'missile fire',
  'its leader was killed', 'nearby units broke', 'exhaustion', 'a cavalry charge',
  'being outnumbered', 'a wall of pikes it could not reach'];
export const N_CAUSES = 9;

export type Cls = 'heavy' | 'pike' | 'spear' | 'skirm' | 'archer' | 'cav' | 'cmd';
export const lightTroops = (c: string) => c === 'skirm' || c === 'archer';

export interface Ranged {
  kind: number; range: number; minRange: number; interval: number; ammo: number;
  speed: number; dmg: number; spread: number; volley: boolean;
}

export interface UType {
  key: string; name: string; plural: string; culture: number; cls: Cls; mounted: boolean;
  hp: number; armor: number; shield: number;
  reach: number; ranksStrike: number; meleeInterval: number; meleeHit: number; meleeDmg: number;
  chargeMult: number;
  walk: number; run: number; chargeSpd: number;
  spacing: number; rowGap: number; files: number; ranks: number; jitter: number;
  courage: number; discipline: number; skill: number; mass: number; radius: number;
  brace: boolean; ranged?: Ranged;
  sprite: number; desc: string;
}

export const CULTURES = [
  { key: 'rome', name: 'Rome', army: 'Roman legion', color: '#9c2a1c', light: '#d86a4e', dark: '#5c1209' },
  { key: 'macedon', name: 'Macedon', army: 'Macedonian army', color: '#23508f', light: '#6f9bd8', dark: '#102a52' },
];

const base = {
  chargeMult: 1.2, jitter: 0.1, brace: false, mounted: false, radius: 0.38, chargeSpd: 0,
};

export const TYPES: UType[] = [
  { ...base, key: 'velites', name: 'Veles', plural: 'Velites', culture: 0, cls: 'skirm',
    hp: 80, armor: 0.05, shield: 0.35, reach: 1.2, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.2, meleeDmg: 26,
    walk: 1.5, run: 3.7, spacing: 2.2, rowGap: 2.6, files: 16, ranks: 2, jitter: 0.8,
    courage: 0.5, discipline: 0.45, skill: 0.45, mass: 0.6, radius: 0.34,
    ranged: { kind: K_JAVELIN, range: 30, minRange: 5, interval: 4.5, ammo: 5, speed: 19, dmg: 52, spread: 0.07, volley: false },
    sprite: 0, desc: 'Young skirmishers with javelins and a small round shield. They screen the legion, then fall back through its gaps.' },
  { ...base, key: 'hastati', name: 'Hastatus', plural: 'Hastati', culture: 0, cls: 'heavy',
    hp: 100, armor: 0.3, shield: 0.6, reach: 1.3, ranksStrike: 1, meleeInterval: 1.4, meleeHit: 0.24, meleeDmg: 34,
    walk: 1.3, run: 3.4, spacing: 1.7, rowGap: 1.9, files: 10, ranks: 4,
    courage: 0.72, discipline: 0.78, skill: 0.55, mass: 1.0,
    ranged: { kind: K_PILUM, range: 17, minRange: 4, interval: 3, ammo: 1, speed: 17, dmg: 70, spread: 0.045, volley: true },
    sprite: 1, desc: 'The first line: younger legionaries with the big scutum shield, two pila and the gladius. They throw pila, then close in.' },
  { ...base, key: 'principes', name: 'Princeps', plural: 'Principes', culture: 0, cls: 'heavy',
    hp: 100, armor: 0.35, shield: 0.6, reach: 1.3, ranksStrike: 1, meleeInterval: 1.35, meleeHit: 0.26, meleeDmg: 35,
    walk: 1.3, run: 3.4, spacing: 1.7, rowGap: 1.9, files: 10, ranks: 4,
    courage: 0.8, discipline: 0.84, skill: 0.65, mass: 1.0,
    ranged: { kind: K_PILUM, range: 17, minRange: 4, interval: 3, ammo: 1, speed: 17, dmg: 70, spread: 0.045, volley: true },
    sprite: 2, desc: 'The second line: experienced men in their prime. They relieve the hastati when the first line tires.' },
  { ...base, key: 'triarii', name: 'Triarius', plural: 'Triarii', culture: 0, cls: 'spear',
    hp: 110, armor: 0.42, shield: 0.6, reach: 2.6, ranksStrike: 2, meleeInterval: 1.5, meleeHit: 0.23, meleeDmg: 36,
    walk: 1.2, run: 3.1, spacing: 1.25, rowGap: 1.4, files: 8, ranks: 3,
    courage: 0.92, discipline: 0.92, skill: 0.72, mass: 1.1, brace: true,
    sprite: 3, desc: 'Veteran spearmen, the last reserve. "It has come to the triarii" meant the battle hung by a thread.' },
  { ...base, key: 'equites', name: 'Eques', plural: 'Equites', culture: 0, cls: 'cav', mounted: true,
    hp: 120, armor: 0.25, shield: 0.35, reach: 2.4, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.8, walk: 2.4, run: 5.5, chargeSpd: 8.5, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.62, discipline: 0.6, skill: 0.55, mass: 2.5, radius: 0.8,
    sprite: 4, desc: 'Roman citizen cavalry. Brave but few; they win by catching an enemy in the flank or rear.' },
  { ...base, key: 'socii', name: 'Allied horseman', plural: 'Allied horse', culture: 0, cls: 'cav', mounted: true,
    hp: 120, armor: 0.22, shield: 0.35, reach: 2.4, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.7, walk: 2.4, run: 5.6, chargeSpd: 8.6, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.64, discipline: 0.58, skill: 0.56, mass: 2.5, radius: 0.8,
    sprite: 4, desc: 'Cavalry raised from Rome\'s Italian allies, the socii. Most of a consular army\'s horse came from them.' },
  { ...base, key: 'rgeneral', name: 'Consul', plural: 'Consul and lictors', culture: 0, cls: 'cmd', mounted: true,
    hp: 140, armor: 0.45, shield: 0.4, reach: 2.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.3, meleeDmg: 40,
    chargeMult: 1.5, walk: 2.4, run: 5.5, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.5, radius: 0.8,
    sprite: 5, desc: 'The consul and his mounted guard. Orders leave here by courier.' },

  { ...base, key: 'phalangites', name: 'Phalangite', plural: 'Phalangites', culture: 1, cls: 'pike',
    hp: 100, armor: 0.25, shield: 0.35, reach: 5.6, ranksStrike: 4, meleeInterval: 1.5, meleeHit: 0.2, meleeDmg: 34,
    walk: 1.15, run: 2.8, spacing: 1.0, rowGap: 1.1, files: 16, ranks: 5, jitter: 0.05,
    courage: 0.7, discipline: 0.72, skill: 0.5, mass: 1.0, radius: 0.36, brace: true,
    sprite: 6, desc: 'Pikemen with the six-metre sarissa. Five ranks of points make the front almost unbreakable, but the block is slow to turn and falls apart on broken ground.' },
  { ...base, key: 'hypaspists', name: 'Hypaspist', plural: 'Hypaspists', culture: 1, cls: 'spear',
    hp: 105, armor: 0.35, shield: 0.62, reach: 2.6, ranksStrike: 2, meleeInterval: 1.35, meleeHit: 0.25, meleeDmg: 36,
    walk: 1.3, run: 3.3, spacing: 1.05, rowGap: 1.15, files: 10, ranks: 4,
    courage: 0.86, discipline: 0.86, skill: 0.7, mass: 1.1, brace: true,
    sprite: 7, desc: 'Elite shield-bearers who link the phalanx to the cavalry and guard its flanks.' },
  { ...base, key: 'peltasts', name: 'Peltast', plural: 'Peltasts', culture: 1, cls: 'skirm',
    hp: 80, armor: 0.05, shield: 0.4, reach: 1.3, ranksStrike: 1, meleeInterval: 1.5, meleeHit: 0.2, meleeDmg: 26,
    walk: 1.5, run: 3.7, spacing: 2.4, rowGap: 2.6, files: 12, ranks: 2, jitter: 0.8,
    courage: 0.52, discipline: 0.5, skill: 0.5, mass: 0.6, radius: 0.34,
    ranged: { kind: K_JAVELIN, range: 30, minRange: 5, interval: 4.5, ammo: 5, speed: 19, dmg: 52, spread: 0.07, volley: false },
    sprite: 8, desc: 'Thracian javelin troops with a crescent shield. Quick, light and unwilling to stand against heavy infantry.' },
  { ...base, key: 'archers', name: 'Cretan archer', plural: 'Cretan archers', culture: 1, cls: 'archer',
    hp: 75, armor: 0.05, shield: 0.15, reach: 1.0, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.17, meleeDmg: 24,
    walk: 1.5, run: 3.6, spacing: 1.9, rowGap: 2.2, files: 12, ranks: 2, jitter: 0.4,
    courage: 0.48, discipline: 0.6, skill: 0.6, mass: 0.6, radius: 0.34,
    ranged: { kind: K_ARROW, range: 150, minRange: 10, interval: 5.5, ammo: 22, speed: 44, dmg: 46, spread: 0.035, volley: true },
    sprite: 9, desc: 'Hired Cretan bowmen. They shoot in volleys on command and run from anything that reaches them.' },
  { ...base, key: 'companions', name: 'Companion', plural: 'Companion cavalry', culture: 1, cls: 'cav', mounted: true,
    hp: 130, armor: 0.38, shield: 0.0, reach: 3.0, ranksStrike: 1, meleeInterval: 1.25, meleeHit: 0.3, meleeDmg: 44,
    chargeMult: 2.0, walk: 2.4, run: 5.6, chargeSpd: 9, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.8, discipline: 0.7, skill: 0.7, mass: 2.8, radius: 0.8,
    sprite: 10, desc: 'The king\'s heavy shock cavalry with the xyston lance. The hammer of the Macedonian army.' },
  { ...base, key: 'thessalians', name: 'Thessalian', plural: 'Thessalian horse', culture: 1, cls: 'cav', mounted: true,
    hp: 120, armor: 0.28, shield: 0.0, reach: 2.6, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.7, walk: 2.4, run: 5.6, chargeSpd: 8.8, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.68, discipline: 0.62, skill: 0.6, mass: 2.6, radius: 0.8,
    sprite: 11, desc: 'Allied cavalry from the Thessalian plain, posted to hold the left wing.' },
  { ...base, key: 'mgeneral', name: 'Strategos', plural: 'Strategos and guard', culture: 1, cls: 'cmd', mounted: true,
    hp: 140, armor: 0.45, shield: 0.0, reach: 2.6, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.3, meleeDmg: 42,
    chargeMult: 1.5, walk: 2.4, run: 5.6, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.6, radius: 0.8,
    sprite: 12, desc: 'The strategos and his guard. Orders leave here by courier.' },
];

export const TYPE_INDEX: Record<string, number> = {};
TYPES.forEach((t, i) => { TYPE_INDEX[t.key] = i; });

// Roles the general assigns at deployment
export const ROLE_SCREEN = 0, ROLE_LINE1 = 1, ROLE_LINE2 = 2, ROLE_RESERVE = 3, ROLE_WING_L = 4,
  ROLE_WING_R = 5, ROLE_CMD = 6, ROLE_RESTING = 7;
export const ROLE_NAMES = ['Screen', 'First line', 'Second line', 'Reserve', 'Left wing', 'Right wing', 'Command', 'Resting'];

export const MAP_KINDS = ['random', 'plain', 'hills', 'riverflank', 'crossing', 'forest'];
export const MAP_KIND_NAMES: Record<string, string> = {
  random: 'Random', plain: 'Open plain', hills: 'Hills', riverflank: 'River on one flank',
  crossing: 'River crossing', forest: 'Woodland',
};
