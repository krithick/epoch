// The pose book. Every fighting move is a row of key poses, set by hand on the skeleton and joined by smooth curves.
// A pose is a list of numbers in the man's own space: metres, degrees, x to his left, y up, z ahead of him. The hips drive, the chest follows,
// the hand comes last and the blade last of all: that order is what makes a blow look as if it had weight.
import blows from './blows.json';
import seat from './seat.json';
import { type Blow, CUTS, CUTS2, CUTS3, PARTS, lowCut } from './swings';
export { PARTS, type Blow } from './swings';
export const HIP = 0, HR = 3, CH = 6, RH = 9, BL = 12, EL = 15, LH = 18, SN = 21, HD = 24, FL = 27, FR = 29, PM = 31, /** the right foot lifted to kick: how high, how far ahead */ KK = 34, /** down on one knee, 0 to 1 */ KN = 36, N = 37;
export type Pose = Float32Array;
export interface Bits { hip?: number[]; hr?: number[]; c?: number[]; r?: number[]; b?: number[]; e?: number[]; l?: number[]; n?: number[]; h?: number[]; fl?: number[]; fr?: number[]; p?: number[]; k?: number[]; kn?: number[] }
const AT: [keyof Bits, number][] = [['hip', HIP], ['hr', HR], ['c', CH], ['r', RH], ['b', BL], ['e', EL], ['l', LH], ['n', SN], ['h', HD], ['fl', FL], ['fr', FR], ['p', PM], ['k', KK], ['kn', KN]];
export function make(base: Pose | null, q: Bits): Pose { const o = new Float32Array(N); if (base) o.set(base); for (const [k, i] of AT) { const v = q[k]; if (v) for (let j = 0; j < v.length; j++) o[i + j] = v[j]; } return o; }
/** hip: where the hips are, from standing straight. hr, c: turn of hips and chest (bow, turn, tilt). r: the right hand's grip. b: where the blade points. e: where the elbow points. l, n: the left hand and what the shield faces. h: the head, on top of looking at the enemy. fl, fr: feet, from where they usually stand. p: where the palm of the sword hand faces. */
const START = make(null, { hip: [0, -0.10, -0.01], hr: [2, -24, 0], c: [7, -20, 0], r: [-0.33, 1.13, 0.17], b: [0.10, 0.76, 0.64], e: [-0.55, -0.75, -0.35], l: [0.17, 1.22, 0.36], n: [0.30, 0.06, 0.95], h: [0, 0, 0], fl: [0, 0], fr: [0, 0], p: [1, 0, 0] });
export type Kind = 'one' | 'two' | 'pole' | 'spear' | 'bow';
export const kindOf = (key: string, archer: boolean): Kind => archer ? 'bow' : key === 'long' ? 'two' : key === 'axe' ? 'pole' : key === 'spear' ? 'spear' : 'one';
export const GUARD: Record<Kind, Pose> = {
  one: START,
  two: make(START, { hr: [2, -20, 0], c: [8, -12, 0], r: [-0.10, 1.05, 0.30], b: [0.04, 0.80, 0.60], e: [-0.7, -0.7, -0.1] }),
  pole: make(START, { hr: [2, -26, 0], c: [8, -22, 0], r: [-0.10, 1.17, 0.45], b: [0.17, 0.94, 0.28], e: [-0.8, -0.5, -0.2] }),
  spear: make(START, { hr: [2, -30, 0], c: [7, -26, 0], r: [-0.36, 1.04, 0.12], b: [0.09, 0.14, 0.98], e: [-0.45, -0.55, -0.7] }),
  bow: make(START, { c: [3, -14, 0], hip: [0, -0.06, 0], r: [-0.30, 1.00, 0.12], b: [0, 0.5, 0.8], l: [0.32, 1.02, 0.20], n: [0.6, 0, 0.8] }),
};
/** At ease, when no enemy is near: a sword hangs, a longsword rests on the shoulder, a long shaft stands upright like a staff. One hand is enough for that. */
const REST = make(START, { hip: [0, -0.03, -0.01], hr: [0, -8, 0], c: [2, -6, 0], r: [-0.34, 0.92, 0.12], b: [0.04, -0.34, 0.94], e: [-0.45, -0.6, -0.65], l: [0.31, 1.00, 0.14], n: [0.80, 0.05, 0.6] });
const FREE = { l: [0.29, 0.90, 0.10], n: [0.8, 0, 0.6] };
export const EASE: Record<Kind, Pose> = {
  one: REST, two: make(REST, { r: [-0.38, 1.10, 0.20], b: [-0.11, 0.80, -0.59], e: [-0.45, -0.8, -0.4], ...FREE }), pole: make(REST, { r: [-0.37, 1.15, 0.20], b: [0.02, 0.99, 0.10], e: [-0.45, -0.8, -0.4], ...FREE }),
  spear: make(REST, { r: [-0.37, 1.10, 0.18], b: [0.02, 0.99, 0.10], e: [-0.45, -0.8, -0.4] }), bow: make(REST, { l: [0.30, 0.98, 0.16] }),
};
/** On the run: the weapon where it can neither trip him nor cut him. */
const RUN = make(REST, { hip: [0, -0.06, 0.02], hr: [6, 0, 0], c: [13, 0, 0], r: [-0.36, 1.05, 0.12], b: [-0.10, 0.74, 0.66], l: [0.24, 1.18, 0.28], n: [0.45, 0.05, 0.89] });
export const CARRY: Record<Kind, Pose> = {
  one: RUN, two: make(RUN, { r: [-0.37, 1.12, 0.24], b: [-0.12, 0.80, -0.58], e: [-0.45, -0.8, -0.4], l: [0.25, 1.06, 0.18], n: [0.8, 0, 0.6] }), pole: make(RUN, { r: [-0.36, 1.00, 0.10], b: [-0.12, 0.52, 0.84], l: [0.25, 1.06, 0.18], n: [0.8, 0, 0.6] }),
  spear: make(RUN, { r: [-0.37, 1.04, 0.08], b: [-0.08, 0.40, 0.91] }), bow: make(RUN, { r: [-0.27, 1.04, 0.18], b: [0, 0.4, 0.9], l: [0.29, 1.06, 0.20] }),
};
/** Shield or weapon carried to the side it guards: 0 high, 1 his right, 2 his left, 3 low. */
const BLOCK_S: Bits[] = [
  { hip: [0, -0.15, -0.03], c: [2, -26, 0], l: [0.08, 1.52, 0.34], n: [0.04, 0.56, 0.83], h: [6, 0, 0] }, { hip: [0.02, -0.14, -0.03], c: [9, -44, 0], l: [-0.14, 1.27, 0.42], n: [-0.55, 0.06, 0.83] },
  { hip: [-0.02, -0.14, -0.03], c: [8, -4, 0], l: [0.31, 1.27, 0.30], n: [0.70, 0.05, 0.71], r: [-0.37, 1.06, 0.26] }, { hip: [0, -0.17, -0.05], c: [16, -22, 0], l: [0.10, 1.00, 0.40], n: [0.05, -0.30, 0.95], r: [-0.37, 1.02, 0.20] },
];
const BLOCK_W: Bits[] = [
  { hip: [0, -0.15, -0.02], c: [3, -6, 0], r: [-0.02, 1.60, 0.45], b: [0.82, -0.26, 0.50], e: [-0.8, -0.4, 0.2], p: [0, -0.35, 0.95] }, { hip: [0.02, -0.14, -0.02], c: [8, -38, 0], r: [-0.24, 1.10, 0.36], b: [-0.02, 0.97, 0.24], e: [-0.6, -0.8, 0] },
  { hip: [-0.02, -0.14, -0.02], c: [8, 16, 0], r: [0.10, 1.08, 0.40], b: [0.08, 0.96, 0.24], e: [-0.6, -0.8, 0.1] }, { hip: [0, -0.17, -0.04], c: [14, -6, 0], r: [-0.06, 1.16, 0.46], b: [0.52, -0.70, 0.48], e: [-0.8, -0.3, 0], p: [-0.4, -0.85, -0.2] },
];
/** Where on the shaft the left hand holds, measured from the right one. */
export const SECOND: Partial<Record<Kind, number>> = { two: -0.15, pole: -0.28 };
/** The whirl: wound up low over the right hip, then the whole body turns with the weapon held out flat. */
export const WHIRL: Record<Kind, [Pose, Pose]> = Object.fromEntries((['one', 'two', 'pole', 'spear', 'bow'] as Kind[]).map(k => { const two = k === 'two' || k === 'pole', G = GUARD[k]; return [k, [
  make(G, { hip: [0, -0.17, -0.02], hr: [2, -30, 0], c: [9, -56, 0], r: two ? [-0.32, 1.12, 0.06] : [-0.46, 1.14, -0.10], b: [-0.80, 0.12, -0.58], e: [-0.7, -0.5, -0.5], l: [0.30, 1.16, 0.24], n: [0.6, 0, 0.8] }),
  make(G, { hip: [0, -0.18, 0.01], hr: [4, -8, 0], c: [11, -16, -7], r: two ? [-0.28, 1.17, 0.38] : [-0.50, 1.19, 0.34], b: [-0.90, 0.05, 0.42], e: [-0.6, -0.8, -0.1], l: [0.46, 1.14, 0.06], n: [0.9, 0, 0.4], fl: [0.05, 0.02], fr: [-0.05, -0.02] })]]; })) as unknown as Record<Kind, [Pose, Pose]>;
const plainBlock = (k: Kind, side: number): Pose => make(make(GUARD[k], (k === 'one' || k === 'spear' ? BLOCK_S : BLOCK_W)[side]), k === 'pole' && side === 2 ? { r: [0.10, 1.12, 0.47], b: [0.08, 0.98, 0.14] } : {});
/** The held poses as written above, before the arms were fitted: what tools/seat.ts starts from. */
export const PLAIN = Object.fromEntries((['one', 'two', 'pole', 'spear'] as Kind[]).map(k => [k, { guard: new Float32Array(GUARD[k]), ease: new Float32Array(EASE[k]), carry: new Float32Array(CARRY[k]), b0: plainBlock(k, 0), b1: plainBlock(k, 1), b2: plainBlock(k, 2), b3: plainBlock(k, 3), w0: new Float32Array(WHIRL[k][0]), w1: new Float32Array(WHIRL[k][1]) }])) as Record<string, Record<string, Pose>>;
// Hands and elbows fitted by tools/seat.ts, so that every weapon lies in the closed fist and no arm goes through the body.
const FIT = seat as unknown as Record<string, Record<string, Bits>>, BLOCKS: Record<string, Pose[]> = {};
for (const k of ['one', 'two', 'pole', 'spear'] as Kind[]) { BLOCKS[k] = [0, 1, 2, 3].map(i => make(PLAIN[k]['b' + i], FIT[k]?.['b' + i] ?? {})); GUARD[k].set(make(GUARD[k], FIT[k]?.guard ?? {})); EASE[k].set(make(EASE[k], FIT[k]?.ease ?? {})); CARRY[k].set(make(CARRY[k], FIT[k]?.carry ?? {})); for (const i of [0, 1]) WHIRL[k][i].set(make(WHIRL[k][i], FIT[k]?.['w' + i] ?? {})); }
export const block = (k: Kind, side: number): Pose => BLOCKS[k]?.[side] ?? plainBlock(k, side);
/** The parry: the blade meets his on that side, then sweeps it out and away. */
export const PARRY_MEET: Bits[] = [
  { hip: [0, -0.12, 0.05], hr: [2, -10, 0], c: [2, -8, 0], r: [-0.24, 1.60, 0.42], b: [0.86, 0.38, 0.34], e: [-0.8, -0.3, 0.2], p: [0, -0.5, 0.85], l: [0.30, 1.05, 0.14], n: [0.8, 0, 0.6] }, { hip: [-0.03, -0.12, 0.04], hr: [2, -26, 0], c: [6, -30, 0], r: [-0.36, 1.16, 0.44], b: [0.14, 0.93, 0.33], e: [-0.5, -0.8, 0], l: [0.30, 1.10, 0.14], n: [0.8, 0, 0.6] },
  { hip: [0.03, -0.12, 0.04], hr: [2, 4, 0], c: [6, 14, 0], r: [0.10, 1.18, 0.48], b: [-0.12, 0.93, 0.34], e: [-0.6, -0.7, 0.3], l: [0.36, 1.05, 0.04], n: [0.9, 0, 0.4] }, { hip: [0, -0.16, 0.03], hr: [4, -16, 0], c: [14, -14, 0], r: [-0.20, 1.06, 0.46], b: [0.62, -0.62, 0.48], e: [-0.8, -0.3, 0], p: [-0.5, -0.8, -0.2], l: [0.32, 1.12, 0.12], n: [0.8, 0, 0.6] },
];
export const PARRY_PAST: Bits[] = [
  { r: [-0.36, 1.66, 0.36], b: [0.72, 0.68, 0.10], c: [-2, -24, 4], p: [0.4, -0.4, 0.8] }, { r: [-0.58, 1.20, 0.30], b: [-0.34, 0.90, 0.28], c: [4, -52, 4] }, { r: [0.30, 1.22, 0.36], b: [0.40, 0.88, 0.24], c: [4, 38, -4] }, { r: [-0.42, 1.00, 0.36], b: [0.10, -0.86, 0.50], c: [12, -36, 0], p: [-1, -0.2, 0] },
];
const CUT = CUTS;
const low = CUT[3], stab = (y: number, x: number): Blow => ({ raise: { ...low.raise, r: [x, y, -0.20] }, coil: { ...low.coil, r: [x + 0.02, y, -0.30] }, lead: { ...low.lead, r: [x + 0.04, y, 0.00] }, whip: { ...low.whip, r: [x * 0.6 - 0.04, y * 0.8 + 0.25, 0.40] }, hit: { ...low.hit, r: [-0.08, y * 0.6 + 0.50, 0.76] }, through: { ...low.through, r: [-0.07, y * 0.6 + 0.50, 0.84] }, past: { ...low.past, r: [-0.08, y * 0.6 + 0.50, 0.80] }, settle: { ...low.settle, r: [x * 0.7 - 0.04, y * 0.8 + 0.25, 0.30] }, home: { ...low.home, r: [-0.35, 1.06, 0.14], b: [0.09, 0.16, 0.98] } });
const poke = (b: Blow): Blow => Object.fromEntries(Object.entries(b).map(([k, q]) => [k, { ...q, p: [1, 0, 0] }])) as unknown as Blow;
const hi = stab(1.62, -0.32), high = (q: Bits | undefined, o: Bits): Bits => ({ ...q, ...o }), POKE: Blow[] = [{ ...hi, raise: high(hi.raise, { c: [-6, -54, 0], r: [-0.38, 1.66, -0.08], b: [0.12, -0.06, 0.99], e: [-0.9, 0.35, -0.3] }), coil: high(hi.coil, { c: [-9, -62, 2], r: [-0.38, 1.68, -0.18], e: [-0.9, 0.35, -0.3] }), lead: high(hi.lead, { r: [-0.34, 1.67, 0.12], e: [-0.95, 0.3, 0] }), whip: high(hi.whip, { r: [-0.24, 1.60, 0.46], e: [-0.95, 0.2, 0] }), hit: high(hi.hit, { r: [-0.14, 1.50, 0.78], e: [-0.95, 0.15, 0] }), through: high(hi.through, { r: [-0.13, 1.47, 0.85], e: [-0.95, 0.15, 0] }), past: high(hi.past, { r: [-0.13, 1.48, 0.82], e: [-0.95, 0.15, 0] }), settle: high(hi.settle, { r: [-0.30, 1.52, 0.30], e: [-0.95, 0.1, -0.1] }) }, stab(1.26, -0.46), { ...stab(1.24, -0.20), raise: { ...low.raise, c: [4, -30, 0], r: [-0.16, 1.24, -0.10], b: [0.10, 0.06, 0.99] } }, low].map(poke);
const PUSH: Blow = {
  raise: { hip: [0, -0.11, -0.06], hr: [0, -20, 0], c: [-4, -8, 0], l: [0.14, 1.24, 0.24], n: [0.05, 0.05, 1], r: [-0.34, 1.10, 0.06], b: [-0.1, 0.8, 0.5] }, coil: { hip: [0, -0.12, -0.08], hr: [0, -18, 0], c: [-6, -4, 0], l: [0.15, 1.24, 0.20], n: [0.05, 0.05, 1] }, lead: { hip: [0, -0.12, 0.04], hr: [4, -26, 0], c: [6, -18, 0], l: [0.12, 1.27, 0.40], n: [0, 0.05, 1], fl: [0, 0.10] },
  hit: { hip: [0, -0.15, 0.20], hr: [10, -34, 0], c: [17, -34, 0], l: [0.06, 1.30, 0.62], n: [0, 0.05, 1], r: [-0.42, 1.08, -0.02], b: [-0.2, 0.8, 0.4], fl: [0, 0.24] }, past: { hip: [0, -0.15, 0.22], hr: [10, -36, 0], c: [19, -38, 0], l: [0.05, 1.30, 0.64], n: [0, 0.05, 1], r: [-0.42, 1.08, -0.02], b: [-0.2, 0.8, 0.4], fl: [0, 0.24] },
};
const BAR = { r: [-0.18, 1.22, 0.24], b: [0.92, 0.34, 0.10], e: [-0.8, -0.6, 0], p: [0, -0.95, 0.3] }, SHAFT: Blow = { raise: { ...PUSH.raise, ...BAR }, coil: { ...PUSH.coil, ...BAR }, lead: { ...PUSH.lead, ...BAR, r: [-0.18, 1.26, 0.36] }, hit: { ...PUSH.hit, ...BAR, r: [-0.20, 1.30, 0.56], c: [17, -8, 0] }, past: { ...PUSH.past, ...BAR, r: [-0.20, 1.30, 0.58], c: [19, -8, 0] } };
export const plainBlow = (k: Kind, zone: number, shove: boolean): Blow => shove ? (k === 'one' || k === 'spear' ? PUSH : SHAFT) : k === 'spear' ? POKE[zone] : k === 'one' || k === 'bow' ? CUT[zone] : k === 'pole' ? CUTS3[zone] : CUTS2[zone];
/** Knocked off his guard: arms wide, weight on the heels. And his blade beaten aside by a parry. */
export const REEL: Bits = { hip: [0, -0.12, -0.08], hr: [-2, -10, 0], c: [-7, -8, 0], r: [-0.47, 1.00, 0.10], b: [-0.42, 0.48, 0.77], e: [-0.7, -0.5, -0.5], l: [0.46, 1.02, 0.08], n: [0.8, -0.1, 0.6], h: [6, 0, 0] };
/** The same with a long weapon in the right hand only: held out to the side, upright, clear of the legs. */
export const REEL_W: Bits = { ...REEL, r: [-0.54, 1.10, 0.18], b: [-0.22, 0.90, 0.36] };
export const FLUNG: Bits[] = [
  { hip: [0, -0.06, -0.10], hr: [-4, -30, 0], c: [-16, -44, 6], r: [-0.42, 1.70, -0.14], b: [-0.30, 0.80, -0.52], e: [-0.95, 0, 0], l: [0.44, 1.06, 0.12], n: [0.8, 0, 0.6] }, { hip: [-0.03, -0.08, -0.10], hr: [-2, -40, 0], c: [-10, -62, 8], r: [-0.60, 1.42, -0.18], b: [-0.70, 0.52, -0.48], e: [-0.9, -0.3, -0.3], p: [0.5, 0.85, 0], l: [0.42, 1.06, 0.14], n: [0.8, 0, 0.6] },
  { hip: [0.03, -0.08, -0.10], hr: [-2, 14, 0], c: [-8, 46, -8], r: [0.24, 1.40, 0.16], b: [0.80, 0.50, -0.34], e: [-0.6, -0.1, 0.8], p: [0, -0.85, -0.5], l: [0.46, 1.02, -0.08], n: [0.9, 0, 0.3] }, { hip: [0, -0.10, -0.10], hr: [-2, -34, 0], c: [-6, -50, 4], r: [-0.54, 1.02, -0.04], b: [-0.62, -0.42, 0.66], e: [-0.7, -0.5, -0.5], p: [0.6, 0.7, 0.2], l: [0.42, 1.08, 0.14], n: [0.8, 0, 0.6] },
];
/** What a blow does to the man it lands on, added to whatever he was doing: 0 on the head, 1 his right side, 2 his left, 3 the belly. */
const side = (s: number): Bits => ({ hip: [0.10 * s, -0.10, -0.08], hr: [3, -17 * s, -8 * s], c: [8, -38 * s, -20 * s], h: [10, 26 * s, -24 * s], r: [0.03 * s - 0.06, -0.17, -0.14], l: [0.05 * s + 0.07, -0.14, -0.10], n: [0.3, -0.2, -0.2], b: [-0.35, -0.3, 0], e: [0, 0, 0] });
export const JOLT: Pose[] = [make(null, { hip: [0, -0.17, -0.05], hr: [9, 0, 0], c: [31, 9, 9], h: [38, 11, 16], r: [-0.05, -0.24, -0.06], l: [0.08, -0.22, -0.08], b: [-0.2, -0.4, 0.1] }), make(null, side(1)), make(null, side(-1)), make(null, { hip: [0, -0.11, -0.19], hr: [14, 0, 0], c: [36, 5, 0], h: [-12, 0, 6], r: [0.10, -0.20, -0.16], l: [-0.06, -0.20, -0.16], b: [0.2, -0.4, -0.1] })];
export const JOLT_BACK = make(null, { hip: [0, -0.06, 0.12], hr: [-6, 0, 0], c: [-20, 6, 5], h: [-20, 0, 6], r: [-0.14, 0.05, -0.02], l: [0.14, 0.02, -0.02] });
export const DODGE: Bits = { hip: [0, -0.24, 0], c: [20, -10, 0], hr: [6, -14, 0], r: [-0.34, 1.00, 0.16], l: [0.20, 1.06, 0.32] };
/** Archery. Side on to the mark, the string drawn to the corner of the mouth by the back, not the arm; then the hand flies back, drops to the arrow bag, and brings the next one to the string. */
export const BENT: Bits = { hip: [0.01, -0.07, -0.05], hr: [0, -58, 0], c: [-3, -84, 3], l: [0.07, 1.47, 0.67], n: [0, 0, 1], r: [-0.17, 1.52, 0.03], b: [0, 0, 1], e: [-0.85, 0.30, -0.45], h: [2, 0, -7], fr: [-0.06, -0.10] };
export const NOCKED: Bits = { hip: [0.01, -0.06, -0.02], hr: [0, -46, 0], c: [2, -62, 0], l: [0.10, 1.38, 0.60], n: [0, 0, 1], r: [0.01, 1.36, 0.40], b: [0, 0, 1], e: [-0.85, -0.25, -0.30], h: [3, 0, -3], fr: [-0.06, -0.08] };
export const LOOSED: Bits = { hip: [0.01, -0.07, -0.06], hr: [0, -60, 0], c: [-5, -90, 4], l: [0.08, 1.44, 0.71], n: [0, 0, 1], r: [-0.40, 1.53, -0.16], b: [0, 0.2, 1], e: [-0.75, 0.05, -0.75], h: [2, 0, -6], fr: [-0.06, -0.10] };
export const REACH: Bits = { hip: [0, -0.07, 0], hr: [0, -40, 0], c: [7, -52, -5], l: [0.20, 1.22, 0.46], n: [0.4, 0, 0.9], r: [-0.33, 0.98, -0.12], b: [0.1, -0.75, 0.6], e: [-0.6, -0.1, -0.9], h: [8, -8, 0], fr: [-0.04, -0.06] };
export const DRAW: Bits = { hip: [0, -0.05, -0.03], hr: [0, -46, 0], c: [-2, -78, 0], l: [0.08, 1.44, 0.62], n: [0, 0, 1], r: [-0.18, 1.45, 0.10], b: [0, 0, 1], e: [-0.9, 0.35, -0.3], fr: [-0.04, -0.06] };
/** One smooth curve through key poses at given times. It never swings past a key it should stop at. */
export function curve(t: number, T: number[], K: Pose[], v0: Pose | null, out: Pose, count = T.length) {
  const n = count; if (t >= T[n - 1]) { out.set(K[n - 1]); return out; } let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; const h = Math.max(1e-4, T[i + 1] - T[i]), u = Math.max(0, Math.min(1, (t - T[i]) / h)), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  const slope = (k: number, j: number) => { if (k <= 0) return v0 ? v0[j] : 0; if (k >= n - 1) return 0; const h0 = Math.max(1e-4, T[k] - T[k - 1]), h1 = Math.max(1e-4, T[k + 1] - T[k]), s0 = (K[k][j] - K[k - 1][j]) / h0, s1 = (K[k + 1][j] - K[k][j]) / h1; if (s0 * s1 <= 0) return 0; const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / s0 + w1 / s1); };
  for (let j = 0; j < N; j++) out[j] = a * K[i][j] + b * h * slope(i, j) + c * K[i + 1][j] + d * h * slope(i + 1, j); return out;
}
/** Blows with the arm fitted at every key by tools/blows.ts: where the blade goes is written above, how elbow, palm and grip get it there is not. */
export const FITTED: Record<string, Record<string, Bits>[]> = blows as any;
const MADE = new Map<string, Blow>(); export const forget = () => MADE.clear();
export const blow = (k: Kind, zone: number, shove: boolean): Blow => { const id = k + zone + shove; let B = MADE.get(id); if (!B) { B = plainBlow(k, zone, shove); const fit = shove ? null : FITTED[k]?.[zone]; if (fit) B = Object.fromEntries(PARTS.filter(p => B![p]).map(p => [p, { ...B![p], ...fit[p] }])) as unknown as Blow; MADE.set(id, B); } return B; };
/** Blows struck in another way: stooping for the legs, and straight down into a man on the ground. */
const LOW = (k: Kind): Blow => { if (k !== 'spear') return lowCut(k === 'two' ? 'two' : k === 'pole' ? 'pole' : 'one'); const b = plainBlow('spear', 3, false), d = (q: Bits | undefined, o: Bits): Bits => ({ ...q, ...o }); return { ...b, raise: d(b.raise, { hip: [0, -0.26, -0.06], c: [16, -40, 0] }), coil: d(b.coil, { hip: [0, -0.28, -0.10], c: [16, -48, 0] }), lead: d(b.lead, { hip: [0, -0.29, 0.06], c: [22, -24, 0] }), whip: d(b.whip, { hip: [0, -0.32, 0.17], c: [27, -8, 0], r: [-0.22, 1.02, 0.42], b: [0.02, -0.30, 0.95] }), hit: d(b.hit, { hip: [0, -0.34, 0.26], c: [31, 10, 0], r: [-0.10, 0.92, 0.76], b: [0, -0.42, 0.9] }), through: d(b.through, { hip: [0, -0.35, 0.28], c: [32, 12, 0], r: [-0.10, 0.90, 0.82], b: [0, -0.44, 0.9] }), past: d(b.past, { hip: [0, -0.34, 0.26], c: [31, 10, 0], r: [-0.10, 0.91, 0.78], b: [0, -0.43, 0.9] }) }; };
const STAB: Blow = {
  raise: { hip: [0, -0.04, -0.02], hr: [-2, -8, 0], c: [-8, -10, 0], r: [-0.10, 1.66, 0.30], b: [0.04, -0.93, 0.36], e: [-0.95, 0.1, 0.1], l: [0.10, 1.54, 0.34], n: [0.5, 0.3, 0.8] }, coil: { hip: [0, -0.02, -0.04], hr: [-3, -10, 0], c: [-13, -12, 0], r: [-0.10, 1.78, 0.24], b: [0.04, -0.95, 0.30], l: [0.10, 1.66, 0.28] },
  lead: { hip: [0, -0.10, 0.04], hr: [6, -4, 0], c: [12, -4, 0], r: [-0.08, 1.46, 0.44], b: [0.02, -0.97, 0.22], l: [0.10, 1.34, 0.46], fl: [0, 0.12] }, hit: { hip: [0, -0.30, 0.10], hr: [16, 0, 0], c: [40, 0, 0], r: [-0.06, 0.98, 0.56], b: [0, -0.985, 0.17], e: [-0.95, 0.1, 0], l: [0.10, 1.02, 0.56], n: [0.6, 0.4, 0.7], fl: [0.04, 0.22], fr: [-0.04, 0.02] }, past: { hip: [0, -0.35, 0.11], hr: [18, 0, 0], c: [45, 0, 0], r: [-0.05, 0.86, 0.57], b: [0, -0.985, 0.17], e: [-0.95, 0.1, 0], l: [0.11, 0.90, 0.57], n: [0.6, 0.4, 0.7], fl: [0.04, 0.22], fr: [-0.04, 0.02] },
};
export const plainTrick = (k: Kind, t: 'low' | 'stab'): Blow => t === 'stab' ? STAB : LOW(k);
export const trickBlow = (k: Kind, t: 'low' | 'stab'): Blow => { const id = k + t; let b = MADE.get(id); if (!b) { b = plainTrick(k, t); const fit = FITTED[k]?.[t === 'low' ? 4 : 5]; if (fit) b = Object.fromEntries(PARTS.filter(p => b![p]).map(p => [p, { ...b![p], ...fit[p] }])) as unknown as Blow; MADE.set(id, b); } return b; };
/** The whirl, made of the cut from the right: wound up as for that cut, then carried round at arm's length, the weapon a little behind the turn of the body. */
const TURNS = new Map<Kind, [Pose, Pose]>();
export const turning = (k: Kind): [Pose, Pose] => {
  let T = TURNS.get(k); if (T) return T; const B = blow(k, 1, false), G = GUARD[k]; let q = G, coil = G; for (const p of PARTS) { if (!B[p]) continue; q = make(q, B[p]!); if (p === 'coil') coil = make(q, {}); if (p === 'hit') break; } const out = make(q, {}), a = -0.42, c = Math.cos(a), s = Math.sin(a); for (const i of [RH, BL]) { const x = out[i], z = out[i + 2]; out[i] = x * c + z * s; out[i + 2] = z * c - x * s; } out[RH + 1] = Math.min(out[RH + 1], 1.22); out[BL + 1] = -0.04; out[CH] = 10; out[CH + 1] = -12; out[CH + 2] = -5; out[HR + 1] = -4; out[HIP + 2] = 0.02; out[HIP + 1] = -0.17; out[FL] = 0.05; out[FL + 1] = 0.02; out[FR] = -0.05; out[FR + 1] = 0; TURNS.set(k, (T = [coil, out])); return T;
};
