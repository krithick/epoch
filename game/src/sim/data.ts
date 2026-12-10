// Shared constants and unit data for every era: Classical Age and Musket and Line.
// Everything here is plain data so the simulation stays deterministic and testable.

export const DT = 0.1;              // simulation step, seconds (10 Hz)
// The battlefield size can change from battle to battle (the editor and the campaign make bigger
// tables), so these are live bindings: setMapSize() updates them for every module that imports them.
export const CELL = 2;              // terrain cell size, metres
export let MAP_W = 480;             // metres
export let MAP_H = 320;
export let GW = MAP_W / CELL;
export let GH = MAP_H / CELL;
export function setMapSize(w: number, h: number) { MAP_W = w; MAP_H = h; GW = w / CELL; GH = h / CELL; }
export const MAP_SIZES = [
  { key: 's', name: 'Field, 480 × 320 m', w: 480, h: 320 },
  { key: 'm', name: 'Large, 800 × 560 m', w: 800, h: 560 },
  { key: 'l', name: 'Huge, 1200 × 800 m', w: 1200, h: 800 },
];

// Ground types
export const G_GRASS = 0, G_FOREST = 1, G_ROUGH = 2, G_WATER = 3, G_FORD = 4, G_ROAD = 5, G_MARSH = 6,
  G_SAND = 7, G_TOWN = 8, G_WALL = 9, G_TRENCH = 10, G_BRIDGE = 11, G_ROCK = 12, G_FIELD = 13, G_ASH = 14;
export const GROUND_NAMES = ['Open grass', 'Forest', 'Broken ground', 'Deep water', 'Ford', 'Road', 'Marsh',
  'Sand', 'Town', 'Stone wall', 'Trench', 'Bridge', 'Cliff and rock', 'Farmland', 'Burnt ground'];
// ground that nothing on foot or horse can cross (water only while it is not frozen)
export const blocksMove = (g: number) => g === G_WATER || g === G_WALL || g === G_ROCK;
// ground that burns
export const FUEL = (g: number) => g === G_FOREST ? 1 : g === G_TOWN ? 0.9 : g === G_FIELD ? 0.45 : g === G_MARSH ? 0.1 : g === G_GRASS ? 0.12 : 0;

// Weather and light. Sight is how far a scout can make out troops; the rest scale musketry,
// archery and marching. Night comes from the battle clock, not from this table.
export interface Weather { key: string; name: string; sight: number; powder: number; misfire: number; bow: number; move: number; fatigue: number; wind: number; fire: number; snow: boolean }
export const WEATHER: Weather[] = [
  { key: 'clear', name: 'Clear', sight: 420, powder: 1, misfire: 0, bow: 1, move: 1, fatigue: 1, wind: 1, fire: 1, snow: false },
  { key: 'overcast', name: 'Overcast', sight: 380, powder: 1, misfire: 0, bow: 1, move: 1, fatigue: 0.95, wind: 1.1, fire: 0.9, snow: false },
  { key: 'rain', name: 'Rain', sight: 240, powder: 0.6, misfire: 0.28, bow: 0.8, move: 0.86, fatigue: 1.15, wind: 1.3, fire: 0.25, snow: false },
  { key: 'storm', name: 'Thunderstorm', sight: 150, powder: 0.45, misfire: 0.45, bow: 0.65, move: 0.8, fatigue: 1.3, wind: 2.2, fire: 0.1, snow: false },
  { key: 'fog', name: 'Fog', sight: 95, powder: 0.9, misfire: 0.05, bow: 0.95, move: 0.97, fatigue: 1, wind: 0.3, fire: 0.8, snow: false },
  { key: 'snow', name: 'Snow', sight: 200, powder: 0.8, misfire: 0.12, bow: 0.85, move: 0.74, fatigue: 1.45, wind: 1.2, fire: 0.35, snow: true },
  { key: 'heat', name: 'Summer heat', sight: 400, powder: 1, misfire: 0, bow: 1, move: 0.92, fatigue: 1.5, wind: 0.6, fire: 1.6, snow: false },
];
export const WEATHER_INDEX: Record<string, number> = {};
WEATHER.forEach((w, i) => { WEATHER_INDEX[w.key] = i; });
// How much a man can see at this hour of the battle clock (1 at full day)
export function daylight(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 4.5 || h > 21) return 0.16;            // night: moonlight and campfires
  if (h < 6.5) return 0.16 + 0.84 * (h - 4.5) / 2;
  if (h > 19) return 0.16 + 0.84 * (21 - h) / 2;
  return 1;
}

// Soldier actions (the utility AI picks one)
export const A_FORM = 0, A_FIGHT = 1, A_SHOOT = 2, A_BRACE = 3, A_COVER = 4, A_FLEE = 5,
  A_RALLY = 6, A_SURRENDER = 7, A_DEAD = 8, A_GONE = 9;
export const ACTION_NAMES = ['Keep formation', 'Fight', 'Shoot', 'Brace', 'Shields up', 'Flee',
  'Rally', 'Surrender', 'Dead', 'Left the field'];
export const SCORE_LABELS = ['Keep formation', 'Fight', 'Shoot', 'Brace', 'Shields up', 'Panic'];

// Poses for the renderer
export const P_IDLE = 0, P_WALK = 1, P_ATTACK = 2, P_SHOOT = 3, P_THROW = 4, P_BRACE = 5,
  P_COVER = 6, P_FLEE = 7, P_DEAD = 8, P_SURRENDER = 9, P_HIT = 10, P_CHARGE = 11, P_RELOAD = 12, P_PRONE = 13;

// Soldier ranks
export const R_SOLDIER = 0, R_OFFICER = 1, R_STANDARD = 2, R_MUSICIAN = 3, R_GENERAL = 4;

// Projectile kinds
export const K_ARROW = 0, K_JAVELIN = 1, K_PILUM = 2, K_MUSKET = 3, K_RIFLE = 4, K_BALL = 5, K_BOLT = 6;
export const isGunpowder = (k: number) => k === K_MUSKET || k === K_RIFLE;
// shot from a bow or a crossbow: flies in an arc and is drawn as a shaft
export const isShaft = (k: number) => k === K_ARROW || k === K_BOLT;

// Formations for units that can change them (musket-era infantry)
export const F_LINE = 0, F_COLUMN = 1, F_SQUARE = 2;
export const FORM_NAMES = ['Line', 'Column', 'Square'];

// Unit states
export const U_READY = 0, U_MOVING = 1, U_ENGAGED = 2, U_ROUTING = 3, U_RALLYING = 4, U_SHATTERED = 5, U_GONE = 6;
export const UNIT_STATE_NAMES = ['Ready', 'Moving', 'Fighting', 'Routing', 'Rallying', 'Shattered', 'Gone'];

// Causes of stress, tracked per unit so battle reports can explain why a unit broke
export const C_LOSSES = 0, C_FLANK = 1, C_MISSILES = 2, C_LEADER = 3, C_ROUT = 4, C_FATIGUE = 5,
  C_CHARGE = 6, C_OUTNUMBERED = 7, C_PIKES = 8, C_GUNS = 9, C_MUSKETRY = 10, C_STRANGE = 11, C_FIRE = 12, C_NIGHT = 13;
export const CAUSE_NAMES = ['heavy losses', 'attacked in the flank or rear', 'missile fire',
  'its leader was killed', 'nearby units broke', 'exhaustion', 'a charge',
  'being outnumbered', 'a wall of pikes it could not reach', 'artillery fire', 'musketry',
  'weapons from an age it had never seen', 'fire', 'fear of the dark'];
export const N_CAUSES = 14;

// heavy/pike/spear: close-order foot of the Classical Age. line: musket infantry that forms line,
// column or square. light: skirmishers with muskets or rifles. art: a battery of guns and its crew.
export type Cls = 'heavy' | 'pike' | 'spear' | 'skirm' | 'archer' | 'cav' | 'cmd' | 'line' | 'light' | 'art';
export const lightTroops = (c: string) => c === 'skirm' || c === 'archer' || c === 'light';
export const mainFoot = (c: string) => c === 'heavy' || c === 'pike' || c === 'spear' || c === 'line';

export interface Ranged {
  kind: number; range: number; minRange: number; interval: number; ammo: number;
  speed: number; dmg: number; spread: number; volley: boolean;
  // gunpowder weapons are resolved as hit-or-miss shots: chance = acc * exp(-distance / falloff)
  acc?: number; falloff?: number; fireRanks?: number;
}

// A battery: n guns, each served by a crew. Round shot out to range, canister inside canister range.
export interface GunSpec { n: number; crew: number; spacing: number; range: number; canister: number; reload: number; dmg: number; name: string }

export interface UType {
  key: string; name: string; plural: string; culture: number; cls: Cls; mounted: boolean;
  hp: number; armor: number; shield: number;
  reach: number; ranksStrike: number; meleeInterval: number; meleeHit: number; meleeDmg: number;
  chargeMult: number;
  walk: number; run: number; chargeSpd: number;
  spacing: number; rowGap: number; files: number; ranks: number; jitter: number;
  courage: number; discipline: number; skill: number; mass: number; radius: number;
  brace: boolean; ranged?: Ranged;
  long?: number;          // length of a long weapon the renderer draws (pike, spear, lance), metres
  forms?: boolean;        // can change between line, column and square
  gun?: GunSpec;
  sprite: number; desc: string;
  stakes?: boolean;       // plants sharpened stakes where it stands: horses will not ride onto them
}

export interface Culture {
  key: string; name: string; adj: string; army: string; era: number; color: string; light: string; dark: string;
  general: string; pitch: string;
}
export const CULTURES: Culture[] = [
  { key: 'rome', name: 'Rome', adj: 'Roman', army: 'Roman legion', era: 0, color: '#9c2a1c', light: '#d86a4e', dark: '#5c1209',
    general: 'The consul', pitch: 'Three flexible lines, pila and the triarii in reserve. Weak in cavalry.' },
  { key: 'macedon', name: 'Macedon', adj: 'Macedonian', army: 'Macedonian army', era: 0, color: '#23508f', light: '#6f9bd8', dark: '#102a52',
    general: 'The strategos', pitch: 'The phalanx is unbreakable from the front. Companion cavalry is the hammer.' },
  { key: 'britain', name: 'Britain', adj: 'British', army: 'British army', era: 1, color: '#a3201a', light: '#e0674e', dark: '#5e0f0a',
    general: 'The general', pitch: 'A thin red line that holds its fire, volleys at close range, then charges. Forms square against cavalry.' },
  { key: 'france', name: 'France', adj: 'French', army: 'French army', era: 1, color: '#1f3f8f', light: '#7095dd', dark: '#0e2152',
    general: 'The marshal', pitch: 'A grand battery, a cloud of skirmishers, columns with drums beating, cuirassiers and the Old Guard.' },
  { key: 'england', name: 'England', adj: 'English', army: 'English host', era: 2, color: '#b3261e', light: '#e8735c', dark: '#5a0f0b',
    general: 'The king', pitch: 'Dismounted men-at-arms in the centre, longbowmen behind sharpened stakes on the flanks. They wait, and let the enemy come.' },
  { key: 'valois', name: 'Valois France', adj: 'French', army: 'French host', era: 2, color: '#24439a', light: '#7c9be0', dark: '#101f52',
    general: 'The constable', pitch: 'The flower of French chivalry: armoured knights who charge, Genoese crossbowmen, and a great mass of men-at-arms on foot.' },
];
// eras before gunpowder: their men have never heard a musket or a cannon
export const preGunpowder = (era: number) => era === 0 || era === 2;

// Eras by index (a culture's era). ORDER is the order history put them in.
export const ERAS = [
  { key: 'classical', name: 'Classical Age', years: 'c. 200 BC' },
  { key: 'musket', name: 'Musket and Line', years: '1808 to 1815' },
  { key: 'medieval', name: 'Medieval', years: '1340 to 1420' },
];
export const ERA_ORDER = [0, 2, 1];
// eras on the roadmap, shown in the era picker as coming later
export const ERAS_LATER = [
  { name: 'Early modern', years: 'pike and shot, 1500 to 1650' },
  { name: 'First World War', years: '1914 to 1918' },
  { name: 'Second World War', years: '1939 to 1945' },
  { name: 'Modern', years: 'today' },
];

// Which armies meet. Side 0 deploys at the south edge, side 1 at the north.
export const MATCHUPS = [
  { key: 'musket', cultures: [2, 3], title: 'Line against column', era: 'Musket and Line',
    lede: 'Redcoats against Napoleon\'s army. Muskets that take 20 seconds to reload, smoke that hides the field, round shot that ploughs through ranks, and squares against cavalry.' },
  { key: 'classical', cultures: [0, 1], title: 'Legion against phalanx', era: 'Classical Age',
    lede: 'A Roman legion against a Macedonian phalanx: pila, sarissas, line relief and cavalry on the wings.' },
  { key: 'clash-rf', cultures: [0, 3], title: 'Legion against muskets', era: 'Clash of eras',
    lede: 'Rome meets the Grande Armée. The legionaries have never heard a musket: watch them learn what it means.' },
  { key: 'clash-bm', cultures: [2, 1], title: 'Redcoats against the phalanx', era: 'Clash of eras',
    lede: 'A British line against a wall of six-metre pikes, with Companion cavalry riding at squares.' },
  { key: 'medieval', cultures: [4, 5], title: 'Longbow against lance', era: 'Medieval',
    lede: 'An English host on foot behind sharpened stakes against the knights of France. Longbows that loose ten arrows a minute, crossbows that punch through plate, and armoured men fighting hand to hand in the mud.' },
  { key: 'clash-ml', cultures: [4, 1], title: 'Longbows against the phalanx', era: 'Clash of eras',
    lede: 'English archers rain arrows on a Macedonian pike block, and Companion cavalry tests the stakes.' },
  { key: 'clash-mm', cultures: [5, 2], title: 'Knights against redcoats', era: 'Clash of eras',
    lede: 'The chivalry of France charges a British line. Armour turns aside many musket balls, but not all, and no knight has ever heard a volley.' },
];

const base = {
  chargeMult: 1.2, jitter: 0.1, brace: false, mounted: false, radius: 0.38, chargeSpd: 0,
};
const musket = (o: Partial<Ranged>): Ranged => ({ kind: K_MUSKET, range: 110, minRange: 0, interval: 20, ammo: 40, speed: 0, dmg: 115, spread: 0,
  volley: true, acc: 0.3, falloff: 42, fireRanks: 2, ...o });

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
  { ...base, key: 'triarii', long: 1.9, name: 'Triarius', plural: 'Triarii', culture: 0, cls: 'spear',
    hp: 110, armor: 0.42, shield: 0.6, reach: 2.6, ranksStrike: 2, meleeInterval: 1.5, meleeHit: 0.23, meleeDmg: 36,
    walk: 1.2, run: 3.1, spacing: 1.25, rowGap: 1.4, files: 8, ranks: 3,
    courage: 0.92, discipline: 0.92, skill: 0.72, mass: 1.1, brace: true,
    sprite: 3, desc: 'Veteran spearmen, the last reserve. "It has come to the triarii" meant the battle hung by a thread.' },
  { ...base, key: 'equites', long: 2.7, name: 'Eques', plural: 'Equites', culture: 0, cls: 'cav', mounted: true,
    hp: 120, armor: 0.25, shield: 0.35, reach: 2.4, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.8, walk: 2.4, run: 5.5, chargeSpd: 8.5, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.62, discipline: 0.6, skill: 0.55, mass: 2.5, radius: 0.8,
    sprite: 4, desc: 'Roman citizen cavalry. Brave but few; they win by catching an enemy in the flank or rear.' },
  { ...base, key: 'socii', long: 2.7, name: 'Allied horseman', plural: 'Allied horse', culture: 0, cls: 'cav', mounted: true,
    hp: 120, armor: 0.22, shield: 0.35, reach: 2.4, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.7, walk: 2.4, run: 5.6, chargeSpd: 8.6, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.64, discipline: 0.58, skill: 0.56, mass: 2.5, radius: 0.8,
    sprite: 4, desc: 'Cavalry raised from Rome\'s Italian allies, the socii. Most of a consular army\'s horse came from them.' },
  { ...base, key: 'rgeneral', long: 2.7, name: 'Consul', plural: 'Consul and lictors', culture: 0, cls: 'cmd', mounted: true,
    hp: 140, armor: 0.45, shield: 0.4, reach: 2.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.3, meleeDmg: 40,
    chargeMult: 1.5, walk: 2.4, run: 5.5, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.5, radius: 0.8,
    sprite: 5, desc: 'The consul and his mounted guard. Orders leave here by courier.' },

  { ...base, key: 'phalangites', long: 4.6, name: 'Phalangite', plural: 'Phalangites', culture: 1, cls: 'pike',
    hp: 100, armor: 0.25, shield: 0.35, reach: 5.6, ranksStrike: 4, meleeInterval: 1.5, meleeHit: 0.2, meleeDmg: 34,
    walk: 1.15, run: 2.8, spacing: 1.0, rowGap: 1.1, files: 16, ranks: 5, jitter: 0.05,
    courage: 0.7, discipline: 0.72, skill: 0.5, mass: 1.0, radius: 0.36, brace: true,
    sprite: 6, desc: 'Pikemen with the six-metre sarissa. Five ranks of points make the front almost unbreakable, but the block is slow to turn and falls apart on broken ground.' },
  { ...base, key: 'hypaspists', long: 1.9, name: 'Hypaspist', plural: 'Hypaspists', culture: 1, cls: 'spear',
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
  { ...base, key: 'companions', long: 2.7, name: 'Companion', plural: 'Companion cavalry', culture: 1, cls: 'cav', mounted: true,
    hp: 130, armor: 0.38, shield: 0.0, reach: 3.0, ranksStrike: 1, meleeInterval: 1.25, meleeHit: 0.3, meleeDmg: 44,
    chargeMult: 2.0, walk: 2.4, run: 5.6, chargeSpd: 9, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.8, discipline: 0.7, skill: 0.7, mass: 2.8, radius: 0.8,
    sprite: 10, desc: 'The king\'s heavy shock cavalry with the xyston lance. The hammer of the Macedonian army.' },
  { ...base, key: 'thessalians', long: 2.7, name: 'Thessalian', plural: 'Thessalian horse', culture: 1, cls: 'cav', mounted: true,
    hp: 120, armor: 0.28, shield: 0.0, reach: 2.6, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.7, walk: 2.4, run: 5.6, chargeSpd: 8.8, spacing: 2.5, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.68, discipline: 0.62, skill: 0.6, mass: 2.6, radius: 0.8,
    sprite: 11, desc: 'Allied cavalry from the Thessalian plain, posted to hold the left wing.' },
  { ...base, key: 'mgeneral', long: 2.7, name: 'Strategos', plural: 'Strategos and guard', culture: 1, cls: 'cmd', mounted: true,
    hp: 140, armor: 0.45, shield: 0.0, reach: 2.6, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.3, meleeDmg: 42,
    chargeMult: 1.5, walk: 2.4, run: 5.6, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.6, radius: 0.8,
    sprite: 12, desc: 'The strategos and his guard. Orders leave here by courier.' },
  // ---------- Musket and Line: Britain ----------
  { ...base, key: 'redcoats', name: 'Redcoat', plural: 'Line infantry', culture: 2, cls: 'line', forms: true,
    hp: 100, armor: 0, shield: 0, reach: 1.9, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.2, meleeDmg: 40,
    walk: 1.2, run: 3.0, spacing: 0.95, rowGap: 1.15, files: 32, ranks: 2, jitter: 0.06,
    courage: 0.74, discipline: 0.86, skill: 0.58, mass: 1.0,
    ranged: musket({ acc: 0.3, interval: 20 }),
    sprite: 14, desc: 'Redcoats of a line battalion, two ranks deep so that every musket can fire. Drilled to hold their fire, deliver a volley at close range, then go in with the bayonet.' },
  { ...base, key: 'guards', name: 'Guardsman', plural: 'Foot Guards', culture: 2, cls: 'line', forms: true,
    hp: 105, armor: 0, shield: 0, reach: 1.9, ranksStrike: 1, meleeInterval: 1.5, meleeHit: 0.23, meleeDmg: 42,
    walk: 1.2, run: 3.0, spacing: 0.95, rowGap: 1.15, files: 32, ranks: 2, jitter: 0.05,
    courage: 0.88, discipline: 0.93, skill: 0.66, mass: 1.0,
    ranged: musket({ acc: 0.32, interval: 19 }),
    sprite: 15, desc: 'The Foot Guards: the steadiest battalion in the army, kept back for the moment the line is in danger.' },
  { ...base, key: 'rifles', name: 'Rifleman', plural: 'Riflemen', culture: 2, cls: 'light',
    hp: 95, armor: 0, shield: 0, reach: 1.6, ranksStrike: 1, meleeInterval: 1.7, meleeHit: 0.18, meleeDmg: 34,
    walk: 1.4, run: 3.6, spacing: 3.2, rowGap: 3.2, files: 12, ranks: 2, jitter: 0.55,
    courage: 0.66, discipline: 0.75, skill: 0.78, mass: 0.8, radius: 0.36,
    ranged: { kind: K_RIFLE, range: 200, minRange: 0, interval: 30, ammo: 50, speed: 0, dmg: 115, spread: 0, volley: false, acc: 0.3, falloff: 95, fireRanks: 2 },
    sprite: 16, desc: 'Green-jacketed riflemen in open order. The Baker rifle is slow to load but hits at nearly twice musket range. They hunt officers and gunners.' },
  { ...base, key: 'hdragoons', name: 'Dragoon', plural: 'Heavy dragoons', culture: 2, cls: 'cav', mounted: true,
    hp: 125, armor: 0.05, shield: 0, reach: 2.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.28, meleeDmg: 46,
    chargeMult: 1.9, walk: 2.2, run: 5.4, chargeSpd: 9, spacing: 1.8, rowGap: 3.4, files: 12, ranks: 2, jitter: 0.2,
    courage: 0.74, discipline: 0.5, skill: 0.6, mass: 2.9, radius: 0.8,
    sprite: 17, desc: 'Big men on big horses with heavy sabres. Their charge is terrible, but British cavalry is famous for galloping on after a victory until it is cut to pieces.' },
  { ...base, key: 'ldragoons', name: 'Light dragoon', plural: 'Light dragoons', culture: 2, cls: 'cav', mounted: true,
    hp: 115, armor: 0, shield: 0, reach: 2.2, ranksStrike: 1, meleeInterval: 1.25, meleeHit: 0.27, meleeDmg: 40,
    chargeMult: 1.6, walk: 2.4, run: 5.8, chargeSpd: 9.4, spacing: 1.8, rowGap: 3.4, files: 12, ranks: 2, jitter: 0.2,
    courage: 0.66, discipline: 0.62, skill: 0.6, mass: 2.4, radius: 0.8,
    sprite: 18, desc: 'Light cavalry for scouting, screening and chasing. Quick, but no match for cuirassiers head-on.' },
  { ...base, key: 'rartillery', name: 'Gunner', plural: 'Foot artillery', culture: 2, cls: 'art',
    hp: 95, armor: 0, shield: 0, reach: 1.2, ranksStrike: 1, meleeInterval: 1.7, meleeHit: 0.14, meleeDmg: 26,
    walk: 1.6, run: 3.4, spacing: 2, rowGap: 1.4, files: 18, ranks: 1, jitter: 0.08,
    courage: 0.68, discipline: 0.8, skill: 0.65, mass: 1.0,
    gun: { n: 3, crew: 6, spacing: 14, range: 330, canister: 95, reload: 18, dmg: 170, name: '9-pounder' },
    sprite: 19, desc: 'A battery of three 9-pounders. Round shot ploughs through formations at long range. Close in, the guns fire canister: a tin of musket balls that turns each gun into a giant shotgun.' },
  { ...base, key: 'bgeneral', name: 'General', plural: 'General and staff', culture: 2, cls: 'cmd', mounted: true,
    hp: 140, armor: 0, shield: 0, reach: 2.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.28, meleeDmg: 40,
    chargeMult: 1.4, walk: 2.4, run: 5.5, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.6, radius: 0.8,
    sprite: 20, desc: 'The general and his staff. Orders leave here with galloping aides-de-camp.' },

  // ---------- Musket and Line: France ----------
  { ...base, key: 'ligne', name: 'Fusilier', plural: 'Line infantry', culture: 3, cls: 'line', forms: true,
    hp: 100, armor: 0, shield: 0, reach: 1.9, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.21, meleeDmg: 40,
    walk: 1.3, run: 3.1, spacing: 0.95, rowGap: 1.1, files: 22, ranks: 3, jitter: 0.06,
    courage: 0.73, discipline: 0.74, skill: 0.52, mass: 1.0,
    ranged: musket({ acc: 0.27, interval: 21, falloff: 40 }),
    sprite: 21, desc: 'French line infantry, three ranks deep. They attack in column to the drums of the pas de charge, trusting speed and dash over firepower.' },
  { ...base, key: 'oldguard', name: 'Grenadier', plural: 'Old Guard', culture: 3, cls: 'line', forms: true,
    hp: 108, armor: 0, shield: 0, reach: 1.9, ranksStrike: 1, meleeInterval: 1.45, meleeHit: 0.25, meleeDmg: 44,
    walk: 1.3, run: 3.1, spacing: 0.95, rowGap: 1.1, files: 20, ranks: 3, jitter: 0.04,
    courage: 0.95, discipline: 0.95, skill: 0.72, mass: 1.05,
    ranged: musket({ acc: 0.3, interval: 19 }),
    sprite: 22, desc: 'Grenadiers of the Old Guard in tall bearskins, veterans of twenty battles. They go in only when the battle hangs in the balance.' },
  { ...base, key: 'voltigeurs', name: 'Voltigeur', plural: 'Voltigeurs', culture: 3, cls: 'light',
    hp: 95, armor: 0, shield: 0, reach: 1.8, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.19, meleeDmg: 36,
    walk: 1.45, run: 3.7, spacing: 3.0, rowGap: 3.0, files: 12, ranks: 2, jitter: 0.55,
    courage: 0.66, discipline: 0.66, skill: 0.62, mass: 0.8, radius: 0.36,
    ranged: musket({ acc: 0.28, falloff: 48, range: 120, volley: false, ammo: 50 }),
    sprite: 23, desc: 'Light infantry who swarm ahead of the columns in a loose screen, sniping at officers and gunners.' },
  { ...base, key: 'cuirassiers', name: 'Cuirassier', plural: 'Cuirassiers', culture: 3, cls: 'cav', mounted: true,
    hp: 130, armor: 0.32, shield: 0, reach: 2.3, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.29, meleeDmg: 47,
    chargeMult: 2.0, walk: 2.2, run: 5.2, chargeSpd: 8.7, spacing: 1.8, rowGap: 3.4, files: 12, ranks: 2, jitter: 0.18,
    courage: 0.84, discipline: 0.76, skill: 0.66, mass: 3.1, radius: 0.8,
    sprite: 24, desc: 'Heavy cavalry in steel breastplates and helmets. Nothing on the field hits harder, but no horse will ride into a steady square.' },
  { ...base, key: 'lancers', name: 'Lancer', plural: 'Lancers', culture: 3, cls: 'cav', mounted: true, long: 2.9,
    hp: 118, armor: 0, shield: 0, reach: 3.0, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.28, meleeDmg: 44,
    chargeMult: 2.1, walk: 2.4, run: 5.7, chargeSpd: 9.2, spacing: 1.8, rowGap: 3.4, files: 12, ranks: 2, jitter: 0.2,
    courage: 0.78, discipline: 0.7, skill: 0.65, mass: 2.6, radius: 0.8,
    sprite: 25, desc: 'Lancers with a three-metre lance: deadly against infantry caught out of square, and against men who run.' },
  { ...base, key: 'fartillery', name: 'Gunner', plural: 'Foot artillery', culture: 3, cls: 'art',
    hp: 95, armor: 0, shield: 0, reach: 1.2, ranksStrike: 1, meleeInterval: 1.7, meleeHit: 0.14, meleeDmg: 26,
    walk: 1.6, run: 3.4, spacing: 2, rowGap: 1.4, files: 24, ranks: 1, jitter: 0.08,
    courage: 0.7, discipline: 0.8, skill: 0.66, mass: 1.0,
    gun: { n: 4, crew: 6, spacing: 12, range: 340, canister: 100, reload: 19, dmg: 190, name: '12-pounder' },
    sprite: 26, desc: 'A battery of four 12-pounders, the emperor\'s "beautiful daughters". Massed into a grand battery, they are meant to smash a hole in the enemy line.' },
  { ...base, key: 'fgeneral', name: 'Marshal', plural: 'Marshal and staff', culture: 3, cls: 'cmd', mounted: true,
    hp: 140, armor: 0, shield: 0, reach: 2.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.28, meleeDmg: 40,
    chargeMult: 1.4, walk: 2.4, run: 5.5, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.95, skill: 0.75, mass: 2.6, radius: 0.8,
    sprite: 27, desc: 'The marshal and his staff. Orders leave here with galloping aides-de-camp.' },

  // ---------- Medieval: England ----------
  { ...base, key: 'longbow', name: 'Longbowman', plural: 'Longbowmen', culture: 4, cls: 'archer', stakes: true,
    hp: 85, armor: 0.12, shield: 0, reach: 1.1, ranksStrike: 1, meleeInterval: 1.5, meleeHit: 0.2, meleeDmg: 28,
    walk: 1.4, run: 3.6, spacing: 1.7, rowGap: 2.0, files: 16, ranks: 3, jitter: 0.3,
    courage: 0.62, discipline: 0.72, skill: 0.7, mass: 0.7, radius: 0.34,
    ranged: { kind: K_ARROW, range: 210, minRange: 8, interval: 6.5, ammo: 48, speed: 48, dmg: 48, spread: 0.032, volley: true },
    sprite: 28, desc: 'Yeomen with a six-foot yew bow that draws over 100 pounds. Ten aimed arrows a minute out to 200 metres, from behind a hedge of sharpened stakes no horse will ride onto. With arrows spent they fight with mallets and daggers.' },
  { ...base, key: 'emenatarms', long: 1.4, name: 'Man-at-arms', plural: 'Men-at-arms', culture: 4, cls: 'heavy',
    hp: 120, armor: 0.58, shield: 0.15, reach: 1.7, ranksStrike: 1, meleeInterval: 1.5, meleeHit: 0.25, meleeDmg: 42,
    walk: 1.1, run: 2.8, spacing: 1.3, rowGap: 1.6, files: 14, ranks: 4,
    courage: 0.86, discipline: 0.8, skill: 0.74, mass: 1.2,
    sprite: 29, desc: 'Knights and squires in full plate, fighting on foot with poleaxes and swords. Slow, heavy and very hard to kill.' },
  { ...base, key: 'billmen', long: 2.1, name: 'Billman', plural: 'Billmen', culture: 4, cls: 'spear',
    hp: 100, armor: 0.2, shield: 0, reach: 2.6, ranksStrike: 2, meleeInterval: 1.5, meleeHit: 0.22, meleeDmg: 36,
    walk: 1.25, run: 3.2, spacing: 1.2, rowGap: 1.4, files: 12, ranks: 4, brace: true,
    courage: 0.68, discipline: 0.66, skill: 0.55, mass: 1.0,
    sprite: 30, desc: 'Foot soldiers with the bill, a hooked blade on a long shaft, good for pulling a rider from his saddle.' },
  { ...base, key: 'eknights', long: 3.2, name: 'Knight', plural: 'Mounted knights', culture: 4, cls: 'cav', mounted: true,
    hp: 135, armor: 0.55, shield: 0.25, reach: 3.2, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.29, meleeDmg: 46,
    chargeMult: 2.2, walk: 2.2, run: 5.2, chargeSpd: 8.4, spacing: 2.4, rowGap: 3.4, files: 8, ranks: 2, jitter: 0.2,
    courage: 0.84, discipline: 0.62, skill: 0.72, mass: 3.1, radius: 0.8,
    sprite: 31, desc: 'A small mounted reserve of knights on barded horses, kept back to ride down an enemy who breaks.' },
  { ...base, key: 'hobilars', long: 2.6, name: 'Hobilar', plural: 'Hobilars', culture: 4, cls: 'cav', mounted: true,
    hp: 115, armor: 0.18, shield: 0.25, reach: 2.4, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.26, meleeDmg: 38,
    chargeMult: 1.6, walk: 2.4, run: 5.7, chargeSpd: 9, spacing: 2.4, rowGap: 3.4, files: 8, ranks: 3, jitter: 0.25,
    courage: 0.6, discipline: 0.58, skill: 0.55, mass: 2.4, radius: 0.8,
    sprite: 32, desc: 'Lightly armed riders on small horses: scouts, raiders and chasers of a beaten enemy.' },
  { ...base, key: 'eking', long: 3.0, name: 'King', plural: 'The king and household', culture: 4, cls: 'cmd', mounted: true,
    hp: 150, armor: 0.62, shield: 0.25, reach: 3.0, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.31, meleeDmg: 46,
    chargeMult: 1.6, walk: 2.2, run: 5.2, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.96, discipline: 0.92, skill: 0.8, mass: 3, radius: 0.8,
    sprite: 33, desc: 'The king, his banner and his household knights. Orders go out by herald.' },

  // ---------- Medieval: Valois France ----------
  { ...base, key: 'chevaliers', long: 3.3, name: 'Chevalier', plural: 'Chevaliers', culture: 5, cls: 'cav', mounted: true,
    hp: 135, armor: 0.58, shield: 0.25, reach: 3.3, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.3, meleeDmg: 47,
    chargeMult: 2.3, walk: 2.2, run: 5.2, chargeSpd: 8.6, spacing: 2.4, rowGap: 3.4, files: 10, ranks: 2, jitter: 0.2,
    courage: 0.86, discipline: 0.42, skill: 0.74, mass: 3.2, radius: 0.8,
    sprite: 34, desc: 'Armoured knights on barded warhorses with the couched lance. Nothing in Europe hits harder, and nothing is harder to hold back once it smells glory.' },
  { ...base, key: 'fmenatarms', long: 1.4, name: 'Homme d\'armes', plural: 'Men-at-arms on foot', culture: 5, cls: 'heavy',
    hp: 120, armor: 0.6, shield: 0.15, reach: 1.7, ranksStrike: 1, meleeInterval: 1.5, meleeHit: 0.25, meleeDmg: 42,
    walk: 1.05, run: 2.7, spacing: 1.2, rowGap: 1.5, files: 16, ranks: 4,
    courage: 0.88, discipline: 0.68, skill: 0.72, mass: 1.2,
    sprite: 35, desc: 'The nobility of France dismounted, in plate armour with lances cut short and poleaxes. A huge, proud, crowded mass.' },
  { ...base, key: 'crossbows', name: 'Crossbowman', plural: 'Genoese crossbowmen', culture: 5, cls: 'archer',
    hp: 85, armor: 0.2, shield: 0.55, reach: 1.1, ranksStrike: 1, meleeInterval: 1.6, meleeHit: 0.18, meleeDmg: 26,
    walk: 1.3, run: 3.4, spacing: 1.7, rowGap: 2.0, files: 14, ranks: 2, jitter: 0.25,
    courage: 0.55, discipline: 0.7, skill: 0.68, mass: 0.75, radius: 0.34,
    ranged: { kind: K_BOLT, range: 170, minRange: 6, interval: 16, ammo: 30, speed: 55, dmg: 82, spread: 0.022, volley: true },
    sprite: 36, desc: 'Hired crossbowmen from Genoa. A bolt punches through mail at short range, but winding the crossbow takes a quarter of a minute, so each man shelters behind a tall pavise shield.' },
  { ...base, key: 'sergeants', long: 2.2, name: 'Sergent', plural: 'Spearmen', culture: 5, cls: 'spear',
    hp: 100, armor: 0.22, shield: 0.4, reach: 2.6, ranksStrike: 2, meleeInterval: 1.5, meleeHit: 0.22, meleeDmg: 35,
    walk: 1.25, run: 3.2, spacing: 1.15, rowGap: 1.35, files: 12, ranks: 4, brace: true,
    courage: 0.62, discipline: 0.6, skill: 0.52, mass: 1.0,
    sprite: 37, desc: 'Town militia and common soldiers with spear and shield, raised to fill the ranks.' },
  { ...base, key: 'fconstable', long: 3.0, name: 'Constable', plural: 'The constable and household', culture: 5, cls: 'cmd', mounted: true,
    hp: 150, armor: 0.62, shield: 0.25, reach: 3.0, ranksStrike: 1, meleeInterval: 1.3, meleeHit: 0.31, meleeDmg: 46,
    chargeMult: 1.6, walk: 2.2, run: 5.2, chargeSpd: 8, spacing: 3, rowGap: 3.5, files: 3, ranks: 2, jitter: 0.3,
    courage: 0.95, discipline: 0.85, skill: 0.78, mass: 3, radius: 0.8,
    sprite: 38, desc: 'The Constable of France, commander of the king\'s armies, with the oriflamme and his household knights.' },
];

export const TYPE_INDEX: Record<string, number> = {};
TYPES.forEach((t, i) => { TYPE_INDEX[t.key] = i; });

// Roles the general assigns at deployment
export const ROLE_SCREEN = 0, ROLE_LINE1 = 1, ROLE_LINE2 = 2, ROLE_RESERVE = 3, ROLE_WING_L = 4,
  ROLE_WING_R = 5, ROLE_CMD = 6, ROLE_RESTING = 7, ROLE_GUNS = 8;
export const ROLE_NAMES = ['Screen', 'First line', 'Second line', 'Reserve', 'Left wing', 'Right wing', 'Command', 'Resting', 'Artillery'];

export const MAP_KINDS = ['random', 'plain', 'hills', 'riverflank', 'crossing', 'forest', 'pass', 'coast', 'town', 'fortress', 'trenches', 'farmland', 'desert'];
export const MAP_KIND_NAMES: Record<string, string> = {
  random: 'Random', plain: 'Open plain', hills: 'Hills', riverflank: 'River on one flank',
  crossing: 'River crossing', forest: 'Woodland', pass: 'Mountain pass', coast: 'Coastline', town: 'Town',
  fortress: 'Fortress', trenches: 'Trench lines', farmland: 'Farmland and hedges', desert: 'Desert', blank: 'Empty table', custom: 'Your own battlefield',
};
