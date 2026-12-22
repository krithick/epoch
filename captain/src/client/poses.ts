// The pose book. Every fighting move is a row of key poses, set by hand on the skeleton and joined by smooth curves.
// A pose is a list of numbers in the man's own space: metres, degrees, x to his left, y up, z ahead of him. The hips drive, the chest follows,
// the hand comes last and the blade last of all: that order is what makes a blow look as if it had weight.
export const HIP = 0, HR = 3, CH = 6, RH = 9, BL = 12, EL = 15, LH = 18, SN = 21, HD = 24, FL = 27, FR = 29, PM = 31, N = 34;
export type Pose = Float32Array;
interface Bits { hip?: number[]; hr?: number[]; c?: number[]; r?: number[]; b?: number[]; e?: number[]; l?: number[]; n?: number[]; h?: number[]; fl?: number[]; fr?: number[]; p?: number[] }
const AT: [keyof Bits, number][] = [['hip', HIP], ['hr', HR], ['c', CH], ['r', RH], ['b', BL], ['e', EL], ['l', LH], ['n', SN], ['h', HD], ['fl', FL], ['fr', FR], ['p', PM]];
export function make(base: Pose | null, q: Bits): Pose { const o = new Float32Array(N); if (base) o.set(base); for (const [k, i] of AT) { const v = q[k]; if (v) for (let j = 0; j < v.length; j++) o[i + j] = v[j]; } return o; }
/** hip: where the hips are, from standing straight. hr, c: turn of hips and chest (bow, turn, tilt). r: the right hand's grip. b: where the blade points. e: where the elbow points. l, n: the left hand and what the shield faces. h: the head, on top of looking at the enemy. fl, fr: feet, from where they usually stand. p: where the palm of the sword hand faces. */
const START = make(null, { hip: [0, -0.10, -0.01], hr: [2, -24, 0], c: [7, -20, 0], r: [-0.33, 1.13, 0.17], b: [0.10, 0.76, 0.64], e: [-0.55, -0.75, -0.35], l: [0.17, 1.22, 0.36], n: [0.30, 0.06, 0.95], h: [0, 0, 0], fl: [0, 0], fr: [0, 0], p: [1, 0, 0] });
export type Kind = 'one' | 'two' | 'pole' | 'spear' | 'bow';
export const kindOf = (key: string, archer: boolean): Kind => archer ? 'bow' : key === 'long' ? 'two' : key === 'axe' ? 'pole' : key === 'spear' ? 'spear' : 'one';
export const GUARD: Record<Kind, Pose> = {
  one: START,
  two: make(START, { hr: [2, -20, 0], c: [8, -12, 0], r: [-0.10, 1.05, 0.30], b: [0.04, 0.80, 0.60], e: [-0.7, -0.7, -0.1] }),
  pole: make(START, { hr: [2, -30, 0], c: [8, -28, 0], r: [-0.20, 1.10, 0.20], b: [0.34, 0.76, 0.56], e: [-0.8, -0.5, -0.2] }),
  spear: make(START, { hr: [2, -32, 0], c: [7, -30, 0], r: [-0.36, 1.12, -0.04], b: [0.10, 0.10, 0.99], e: [-0.5, -0.3, -0.8] }),
  bow: make(START, { c: [3, -14, 0], hip: [0, -0.06, 0], r: [-0.30, 1.00, 0.12], b: [0, 0.5, 0.8], l: [0.32, 1.02, 0.20], n: [0.6, 0, 0.8] }),
};
/** At ease, when no enemy is near. */
export const EASE = make(START, { hip: [0, -0.03, -0.01], hr: [0, -8, 0], c: [2, -6, 0], r: [-0.33, 0.90, 0.10], b: [0.05, -0.30, 0.95], l: [0.32, 0.98, 0.10], n: [0.85, 0.05, 0.5] });
/** Shield or weapon carried to the side it guards: 0 high, 1 his right, 2 his left, 3 low. */
const BLOCK_S: Bits[] = [
  { hip: [0, -0.15, -0.03], c: [2, -26, 0], l: [0.08, 1.52, 0.34], n: [0.04, 0.56, 0.83], h: [6, 0, 0] }, { hip: [0.02, -0.14, -0.03], c: [9, -44, 0], l: [-0.14, 1.27, 0.42], n: [-0.55, 0.06, 0.83] },
  { hip: [-0.02, -0.14, -0.03], c: [8, 0, 0], l: [0.31, 1.27, 0.30], n: [0.70, 0.05, 0.71] }, { hip: [0, -0.17, -0.05], c: [16, -22, 0], l: [0.10, 1.00, 0.40], n: [0.05, -0.30, 0.95] },
];
const BLOCK_W: Bits[] = [
  { hip: [0, -0.15, -0.02], c: [3, -8, 0], r: [-0.30, 1.62, 0.34], b: [0.95, 0.12, 0.28], e: [-0.8, -0.4, 0.2], p: [0, -0.5, 0.85] }, { hip: [0.02, -0.14, -0.02], c: [8, -30, 0], r: [-0.36, 1.06, 0.36], b: [0.06, 0.97, 0.22], e: [-0.6, -0.8, 0] },
  { hip: [-0.02, -0.14, -0.02], c: [8, 14, 0], r: [0.12, 1.06, 0.40], b: [0.04, 0.97, 0.22], e: [-0.6, -0.8, 0.1] }, { hip: [0, -0.17, -0.04], c: [14, -10, 0], r: [-0.22, 1.10, 0.38], b: [0.70, -0.64, 0.30], e: [-0.8, -0.3, 0], p: [-0.5, -0.8, -0.2] },
];
export const block = (k: Kind, side: number): Pose => make(GUARD[k], (k === 'one' || k === 'spear' ? BLOCK_S : BLOCK_W)[side]);
/** The parry: the blade meets his on that side, then sweeps it out and away. */
export const PARRY_MEET: Bits[] = [
  { hip: [0, -0.12, 0.05], hr: [2, -10, 0], c: [2, -8, 0], r: [-0.24, 1.60, 0.42], b: [0.86, 0.38, 0.34], e: [-0.8, -0.3, 0.2], p: [0, -0.5, 0.85], l: [0.30, 1.05, 0.14], n: [0.8, 0, 0.6] }, { hip: [-0.03, -0.12, 0.04], hr: [2, -26, 0], c: [6, -30, 0], r: [-0.36, 1.16, 0.44], b: [0.14, 0.93, 0.33], e: [-0.5, -0.8, 0], l: [0.30, 1.10, 0.14], n: [0.8, 0, 0.6] },
  { hip: [0.03, -0.12, 0.04], hr: [2, 4, 0], c: [6, 14, 0], r: [0.10, 1.18, 0.48], b: [-0.12, 0.93, 0.34], e: [-0.6, -0.7, 0.3], l: [0.36, 1.05, 0.04], n: [0.9, 0, 0.4] }, { hip: [0, -0.16, 0.03], hr: [4, -16, 0], c: [14, -14, 0], r: [-0.20, 1.06, 0.46], b: [0.62, -0.62, 0.48], e: [-0.8, -0.3, 0], p: [-0.5, -0.8, -0.2], l: [0.32, 1.12, 0.12], n: [0.8, 0, 0.6] },
];
export const PARRY_PAST: Bits[] = [
  { r: [-0.36, 1.66, 0.36], b: [0.72, 0.68, 0.10], c: [-2, -24, 4], p: [0.4, -0.4, 0.8] }, { r: [-0.58, 1.20, 0.30], b: [-0.34, 0.90, 0.28], c: [4, -52, 4] }, { r: [0.30, 1.22, 0.36], b: [0.40, 0.88, 0.24], c: [4, 38, -4] }, { r: [-0.42, 1.00, 0.36], b: [0.10, -0.86, 0.50], c: [12, -36, 0], p: [-1, -0.2, 0] },
];
export interface Blow { raise: Bits; coil: Bits; lead: Bits; hit: Bits; past: Bits }
const AWAY = { l: [0.38, 1.10, 0.02], n: [0.92, 0.05, 0.35] };
const CUT: Blow[] = [
  { // from above
    raise: { hip: [-0.02, -0.05, -0.07], hr: [-3, -30, 0], c: [-12, -40, 0], r: [-0.24, 1.80, -0.02], b: [0.06, 0.52, -0.85], e: [-0.6, 0, 0.8], l: [0.16, 1.32, 0.34], n: [0.3, 0.2, 0.93], h: [4, 0, 0], fr: [0, -0.04] }, coil: { hip: [-0.02, -0.04, -0.08], hr: [-4, -33, 0], c: [-15, -44, 0], r: [-0.27, 1.83, -0.08], b: [0.08, 0.36, -0.93] },
    lead: { hip: [0, -0.07, 0.02], hr: [3, -12, 0], c: [-2, -22, 0], r: [-0.26, 1.80, 0.16], b: [-0.08, 0.86, -0.50], e: [-0.9, -0.1, 0.4], l: [0.26, 1.14, 0.18], n: [0.7, 0.05, 0.7], fl: [0, 0.10] }, hit: { hip: [0, -0.16, 0.13], hr: [10, 6, 0], c: [21, 8, 0], r: [-0.10, 1.46, 0.74], b: [0.02, 0.05, 1], e: [-0.95, -0.2, 0.05], ...AWAY, fl: [0, 0.18], fr: [0, 0.04] },
    past: { hip: [0, -0.20, 0.13], hr: [12, 14, 0], c: [33, 18, 0], r: [-0.02, 0.96, 0.60], b: [0.22, -0.66, 0.72], e: [-0.95, 0.1, -0.2], ...AWAY, fl: [0, 0.18], fr: [0, 0.04] },
  }, { // from his right, the forehand
    raise: { hip: [-0.03, -0.09, -0.06], hr: [0, -42, 0], c: [-3, -60, 5], r: [-0.43, 1.56, -0.10], b: [-0.22, 0.66, -0.72], e: [-0.8, -0.1, 0.5], l: [0.10, 1.26, 0.36], n: [0.1, 0.1, 0.98], fr: [0, -0.04] }, coil: { hip: [-0.03, -0.09, -0.07], hr: [0, -46, 0], c: [-4, -66, 6], r: [-0.43, 1.58, -0.14], b: [-0.12, 0.62, -0.78] },
    lead: { hip: [0, -0.10, 0.03], hr: [4, -10, 0], c: [4, -34, 4], r: [-0.55, 1.40, 0.10], b: [-0.78, 0.34, -0.52], e: [-0.45, -0.9, 0.15], p: [0.45, 0.85, 0.2], l: [0.28, 1.14, 0.16], n: [0.7, 0.05, 0.7], fl: [0, 0.10] }, hit: { hip: [0.03, -0.15, 0.12], hr: [6, 20, 0], c: [13, 14, -4], r: [-0.16, 1.28, 0.70], b: [0.02, 0, 1], e: [-0.25, -0.95, -0.1], p: [0.25, 0.97, 0], ...AWAY, fl: [0, 0.18], fr: [0, 0.04] },
    past: { hip: [0.05, -0.15, 0.11], hr: [5, 36, 0], c: [15, 54, -5], r: [0.40, 1.06, 0.46], b: [0.90, -0.22, 0.36], e: [0.05, -0.95, 0.1], p: [0.1, 0.95, 0.3], l: [0.44, 1.06, -0.16], n: [0.95, 0, -0.2], fl: [0, 0.18], fr: [0, 0.04] },
  }, { // from his left, the backhand
    raise: { hip: [0.03, -0.09, -0.05], hr: [0, 10, 0], c: [-2, 44, -5], r: [0.19, 1.44, 0.18], b: [0.50, 0.62, -0.60], e: [-0.65, -0.05, 0.75], p: [0.1, -0.75, -0.65], l: [0.40, 1.06, 0.00], n: [0.95, 0, 0.3], h: [0, 0, 0] }, coil: { hip: [0.03, -0.09, -0.06], hr: [0, 14, 0], c: [-3, 50, -6], r: [0.21, 1.46, 0.15], b: [0.42, 0.58, -0.70] },
    lead: { hip: [0.01, -0.10, 0.03], hr: [4, 4, 0], c: [5, 30, -4], r: [0.28, 1.37, 0.28], b: [0.88, 0.28, -0.38], e: [-0.6, -0.2, 0.75], p: [0, -0.95, -0.3], l: [0.40, 1.06, 0.00], n: [0.95, 0, 0.3], fl: [0, 0.10] }, hit: { hip: [-0.02, -0.15, 0.12], hr: [6, -16, 0], c: [12, -8, 4], r: [-0.14, 1.28, 0.71], b: [0.0, 0, 1], e: [-0.85, -0.5, -0.1], p: [0.15, -0.98, 0], l: [0.40, 1.08, -0.04], n: [0.95, 0, 0.2], fl: [0, 0.18], fr: [0, 0.04] },
    past: { hip: [-0.04, -0.14, 0.10], hr: [4, -36, 0], c: [9, -52, 5], r: [-0.58, 1.20, 0.18], b: [-0.92, 0.10, 0.36], e: [-0.6, -0.75, -0.3], p: [0.2, -0.95, 0.2], l: [0.34, 1.12, 0.14], n: [0.8, 0, 0.6], fl: [0, 0.18], fr: [0, 0.04] },
  }, { // the thrust
    raise: { hip: [-0.02, -0.12, -0.09], hr: [0, -44, 0], c: [4, -54, 0], r: [-0.36, 1.14, -0.20], b: [0.14, 0.08, 0.99], e: [-0.35, -0.55, -0.75], l: [0.12, 1.24, 0.38], n: [0.15, 0.05, 0.98], fr: [0, -0.05] }, coil: { hip: [-0.02, -0.13, -0.11], hr: [0, -48, 0], c: [4, -60, 0], r: [-0.34, 1.14, -0.26], b: [0.16, 0.08, 0.98] },
    lead: { hip: [0, -0.13, 0.02], hr: [4, -26, 0], c: [9, -34, 0], r: [-0.31, 1.16, 0.04], b: [0.08, 0.05, 1], e: [-0.40, -0.80, -0.45], l: [0.26, 1.14, 0.18], n: [0.7, 0.05, 0.7], fl: [0, 0.14] }, hit: { hip: [0.02, -0.21, 0.23], hr: [9, 10, 0], c: [19, 16, 0], r: [-0.08, 1.22, 0.84], b: [0.0, 0.0, 1], e: [-0.5, -0.85, -0.1], l: [0.44, 1.04, -0.14], n: [0.95, 0, -0.2], fl: [0, 0.30], fr: [0, 0.0] },
    past: { hip: [0.02, -0.22, 0.26], hr: [10, 14, 0], c: [21, 20, 0], r: [-0.07, 1.22, 0.88], b: [0.0, 0.0, 1], e: [-0.5, -0.85, -0.1], l: [0.44, 1.04, -0.14], n: [0.95, 0, -0.2], fl: [0, 0.30], fr: [0, 0.0] },
  },
];
const over = (b: Blow, f: (r: number[], k: string) => number[]): Blow => Object.fromEntries(Object.entries(b).map(([k, q]) => [k, { ...q, ...(q.r ? { r: f(q.r, k) } : {}) }])) as unknown as Blow;
/** Two hands keep closer to the middle of the body. */
const TWO = CUT.map((b, i) => over(b, (r, k) => [r[0] * (k === 'hit' ? 0.7 : 0.55) - 0.02, r[1] - (i === 0 && k !== 'hit' && k !== 'past' ? 0.06 : 0), r[2] + (k === 'raise' || k === 'coil' ? 0.12 : -0.05)]));
const low = CUT[3], stab = (y: number, x: number): Blow => ({ raise: { ...low.raise, r: [x, y, -0.18] }, coil: { ...low.coil, r: [x + 0.02, y, -0.24] }, lead: { ...low.lead, r: [x + 0.05, y, 0.04] }, hit: { ...low.hit, r: [-0.08, y * 0.6 + 0.50, 0.74] }, past: { ...low.past, r: [-0.07, y * 0.6 + 0.50, 0.80] } });
const poke = (b: Blow): Blow => Object.fromEntries(Object.entries(b).map(([k, q]) => [k, { ...q, p: [1, 0, 0] }])) as unknown as Blow;
const hi = stab(1.62, -0.32), POKE: Blow[] = [{ raise: { ...hi.raise, c: [-6, -52, 0], r: [-0.38, 1.66, -0.06], b: [0.12, -0.06, 0.99], e: [-0.9, 0.35, -0.3] }, coil: { ...hi.coil, r: [-0.38, 1.67, -0.12], e: [-0.9, 0.35, -0.3] }, lead: { ...hi.lead, r: [-0.34, 1.66, 0.16], e: [-0.95, 0.3, 0] }, hit: { ...hi.hit, r: [-0.14, 1.50, 0.76], e: [-0.95, 0.15, 0] }, past: { ...hi.past, r: [-0.13, 1.48, 0.80], e: [-0.95, 0.15, 0] } }, stab(1.26, -0.46), { ...stab(1.24, -0.20), raise: { ...low.raise, c: [4, -30, 0], r: [-0.16, 1.24, -0.10], b: [0.10, 0.06, 0.99] } }, low].map(poke);
const PUSH: Blow = {
  raise: { hip: [0, -0.11, -0.06], hr: [0, -20, 0], c: [-4, -8, 0], l: [0.14, 1.24, 0.24], n: [0.05, 0.05, 1], r: [-0.34, 1.10, 0.06], b: [-0.1, 0.8, 0.5] }, coil: { hip: [0, -0.12, -0.08], hr: [0, -18, 0], c: [-6, -4, 0], l: [0.15, 1.24, 0.20], n: [0.05, 0.05, 1] }, lead: { hip: [0, -0.12, 0.04], hr: [4, -26, 0], c: [6, -18, 0], l: [0.12, 1.27, 0.40], n: [0, 0.05, 1], fl: [0, 0.10] },
  hit: { hip: [0, -0.15, 0.20], hr: [10, -34, 0], c: [17, -34, 0], l: [0.06, 1.30, 0.62], n: [0, 0.05, 1], r: [-0.42, 1.08, -0.02], b: [-0.2, 0.8, 0.4], fl: [0, 0.24] }, past: { hip: [0, -0.15, 0.22], hr: [10, -36, 0], c: [19, -38, 0], l: [0.05, 1.30, 0.64], n: [0, 0.05, 1], r: [-0.42, 1.08, -0.02], b: [-0.2, 0.8, 0.4], fl: [0, 0.24] },
};
const BAR = { r: [-0.18, 1.22, 0.24], b: [0.92, 0.34, 0.10], e: [-0.8, -0.6, 0], p: [0, -0.95, 0.3] }, SHAFT: Blow = { raise: { ...PUSH.raise, ...BAR }, coil: { ...PUSH.coil, ...BAR }, lead: { ...PUSH.lead, ...BAR, r: [-0.18, 1.26, 0.36] }, hit: { ...PUSH.hit, ...BAR, r: [-0.20, 1.30, 0.56], c: [17, -8, 0] }, past: { ...PUSH.past, ...BAR, r: [-0.20, 1.30, 0.58], c: [19, -8, 0] } };
export const blow = (k: Kind, zone: number, shove: boolean): Blow => shove ? (k === 'one' || k === 'spear' ? PUSH : SHAFT) : k === 'spear' ? POKE[zone] : k === 'one' || k === 'bow' ? CUT[zone] : TWO[zone];
/** Knocked off his guard: arms wide, weight on the heels. And his blade beaten aside by a parry. */
export const REEL: Bits = { hip: [0, -0.12, -0.08], hr: [-2, -10, 0], c: [-7, -8, 0], r: [-0.47, 1.00, 0.10], b: [-0.42, 0.48, 0.77], e: [-0.7, -0.5, -0.5], l: [0.46, 1.02, 0.08], n: [0.8, -0.1, 0.6], h: [6, 0, 0] };
export const FLUNG: Bits[] = [
  { hip: [0, -0.06, -0.10], hr: [-4, -30, 0], c: [-16, -44, 6], r: [-0.42, 1.70, -0.14], b: [-0.30, 0.80, -0.52], e: [-0.95, 0, 0], l: [0.44, 1.06, 0.12], n: [0.8, 0, 0.6] }, { hip: [-0.03, -0.08, -0.10], hr: [-2, -40, 0], c: [-10, -62, 8], r: [-0.60, 1.42, -0.18], b: [-0.70, 0.52, -0.48], e: [-0.9, -0.3, -0.3], p: [0.5, 0.85, 0], l: [0.42, 1.06, 0.14], n: [0.8, 0, 0.6] },
  { hip: [0.03, -0.08, -0.10], hr: [-2, 14, 0], c: [-8, 46, -8], r: [0.24, 1.40, 0.16], b: [0.80, 0.50, -0.34], e: [-0.6, -0.1, 0.8], p: [0, -0.85, -0.5], l: [0.46, 1.02, -0.08], n: [0.9, 0, 0.3] }, { hip: [0, -0.10, -0.10], hr: [-2, -34, 0], c: [-6, -50, 4], r: [-0.54, 1.02, -0.04], b: [-0.62, -0.42, 0.66], e: [-0.7, -0.5, -0.5], p: [0.6, 0.7, 0.2], l: [0.42, 1.08, 0.14], n: [0.8, 0, 0.6] },
];
/** What a blow does to the man it lands on, added to whatever he was doing: 0 on the head, 1 his right side, 2 his left, 3 the belly. */
const side = (s: number): Bits => ({ hip: [0.08 * s, -0.07, -0.06], hr: [2, -14 * s, -6 * s], c: [5, -34 * s, -16 * s], h: [8, 22 * s, -20 * s], r: [0.03 * s - 0.06, -0.17, -0.14], l: [0.05 * s + 0.07, -0.14, -0.10], n: [0.3, -0.2, -0.2], b: [-0.35, -0.3, 0], e: [0, 0, 0] });
export const JOLT: Pose[] = [make(null, { hip: [0, -0.13, -0.04], hr: [6, 0, 0], c: [20, 8, 7], h: [30, 10, 14], r: [-0.05, -0.24, -0.06], l: [0.08, -0.22, -0.08], b: [-0.2, -0.4, 0.1] }), make(null, side(1)), make(null, side(-1)), make(null, { hip: [0, -0.08, -0.16], hr: [12, 0, 0], c: [31, 4, 0], h: [-12, 0, 6], r: [0.10, -0.20, -0.16], l: [-0.06, -0.20, -0.16], b: [0.2, -0.4, -0.1] })];
export const JOLT_BACK = make(null, { hip: [0, -0.06, 0.12], hr: [-6, 0, 0], c: [-20, 6, 5], h: [-20, 0, 6], r: [-0.14, 0.05, -0.02], l: [0.14, 0.02, -0.02] });
export const DODGE: Bits = { hip: [0, -0.24, 0], c: [20, -10, 0], hr: [6, -14, 0], r: [-0.34, 1.00, 0.16], l: [0.20, 1.06, 0.32] };
export const DRAW: Bits = { hip: [0, -0.05, -0.03], hr: [0, -46, 0], c: [-2, -78, 0], l: [0.08, 1.44, 0.62], n: [0, 0, 1], r: [-0.18, 1.45, 0.10], b: [0, 0, 1], e: [-0.9, 0.35, -0.3], fr: [-0.04, -0.06] };
/** One smooth curve through key poses at given times. It never swings past a key it should stop at. */
export function curve(t: number, T: number[], K: Pose[], v0: Pose | null, out: Pose) {
  const n = T.length; if (t >= T[n - 1]) { out.set(K[n - 1]); return out; } let i = 0; while (i < n - 2 && t >= T[i + 1]) i++; const h = Math.max(1e-4, T[i + 1] - T[i]), u = Math.max(0, Math.min(1, (t - T[i]) / h)), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  const slope = (k: number, j: number) => { if (k <= 0) return v0 ? v0[j] : 0; if (k >= n - 1) return 0; const h0 = Math.max(1e-4, T[k] - T[k - 1]), h1 = Math.max(1e-4, T[k + 1] - T[k]), s0 = (K[k][j] - K[k - 1][j]) / h0, s1 = (K[k + 1][j] - K[k][j]) / h1; if (s0 * s1 <= 0) return 0; const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / s0 + w1 / s1); };
  for (let j = 0; j < N; j++) out[j] = a * K[i][j] + b * h * slope(i, j) + c * K[i + 1][j] + d * h * slope(i + 1, j); return out;
}
