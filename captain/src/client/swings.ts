// How a blade is swung. A cut is a circle: the hand goes round the body, and the blade trails behind the hand, then whips past it.
// So a cut is written down here the way a fencing master would describe it: at each moment, where on the circle the hand is, how far out,
// where on the circle the blade points, and what hips and chest are doing. Everything runs on past the enemy and comes to rest on the other side.
import type { Bits } from './poses';
/** The moments of a blow, in order. `hit` is the instant of contact; what comes after it is the follow-through and the way back to guard. */
export const PARTS = ['raise', 'coil', 'lead', 'whip', 'hit', 'through', 'past', 'settle', 'home'] as const;
export type Part = typeof PARTS[number]; export type Blow = Partial<Record<Part, Bits>>;
const RAD = Math.PI / 180;
/** hand: degrees round the circle, 0 straight ahead. far: metres from its middle. blade: where the blade points on the same circle. lift: tipped up out of it. Then the turn of chest (bow, turn, roll) and hips, and where the hips are. */
type Row = [hand: number, far: number, blade: number, lift: number, bow: number, turn: number, roll: number, hips: number, x: number, y: number, z: number];
interface Arc { /** The way the circle leans: its sideways axis. */ side: [number, number]; mid: [number, number, number]; rows: Row[]; e: number[][]; p: number[][]; l: number[][]; n: number[][]; step: number[]; home: Bits }
const AWAY = [0.40, 1.10, -0.04], OUT = [0.92, 0.02, 0.35], BACK = [0.43, 1.08, -0.20], BACKN = [0.86, 0, -0.50];
const same = <T,>(a: T, n = 8): T[] => Array.from({ length: n }, () => a);

/** From his right: over the right shoulder, down across the enemy, and out past his own left hip. */
const FORE: Arc = {
  side: [0.914, -0.407], mid: [-0.06, 1.30, 0.10],
  rows: [[-100, 0.46, -165, 0.75, -4, -62, 5, -40, -0.03, -0.07, -0.07], [-122, 0.46, -204, 0.42, -7, -74, 8, -48, -0.04, -0.10, -0.11], [-92, 0.55, -182, 0.22, 0, -50, 6, -20, -0.01, -0.12, 0.00], [-46, 0.62, -100, 0.06, 8, -16, 1, 6, 0.02, -0.15, 0.08], [-4, 0.63, -2, 0, 14, 14, -3, 22, 0.03, -0.17, 0.13], [34, 0.60, 60, -0.05, 17, 40, -6, 34, 0.04, -0.18, 0.14], [70, 0.54, 120, -0.06, 18, 60, -7, 42, 0.05, -0.18, 0.12], [82, 0.49, 142, 0.02, 15, 64, -6, 42, 0.05, -0.15, 0.10]],
  e: [[-0.8, -0.1, 0.5], [-0.9, -0.25, 0.2], [-0.6, -0.8, 0.1], [-0.4, -0.9, 0], [-0.3, -0.95, -0.1], [-0.15, -0.98, 0.05], [-0.1, -0.85, 0.4], [-0.1, -0.85, 0.4]], p: [[0.8, 0.3, 0.5], [0.5, 0.8, 0.3], [0.45, 0.85, 0.2], [0.3, 0.95, 0.1], [0.25, 0.97, 0], [0.2, 0.97, 0.1], [0.05, 0.95, 0.3], [0.05, 0.9, 0.4]],
  l: [[0.10, 1.26, 0.36], [0.10, 1.27, 0.36], [0.26, 1.18, 0.20], [0.36, 1.12, 0.06], AWAY, [0.42, 1.09, -0.12], BACK, BACK], n: [[0.1, 0.1, 0.98], [0.1, 0.1, 0.98], [0.65, 0.05, 0.75], [0.85, 0.03, 0.5], OUT, [0.95, 0, -0.1], BACKN, BACKN], step: [-0.05, -0.06, 0.12, 0.24, 0.28, 0.28, 0.28, 0.26],
  home: { r: [0.02, 1.13, 0.34], b: [0.42, 0.66, 0.60], e: [-0.45, -0.8, 0.1], p: [0.8, 0.5, 0.2], c: [9, 8, 0], hr: [3, 2, 0], hip: [0.02, -0.12, 0.04], l: [0.30, 1.14, 0.18], n: [0.7, 0.05, 0.7], fl: [0, 0.10] },
};
/** From his left: the blade lies behind his own left shoulder and is drawn out to the right, arm unfolding. */
const HAND: Arc = {
  side: [0.940, 0.342], mid: [-0.04, 1.25, 0.13],
  rows: [[92, 0.36, 150, 0.65, -3, 48, -5, 14, 0.03, -0.08, -0.05], [112, 0.35, 196, 0.36, -5, 62, -8, 24, 0.04, -0.11, -0.09], [86, 0.42, 174, 0.20, 2, 42, -6, 8, 0.02, -0.12, 0.01], [44, 0.54, 96, 0.06, 8, 16, -2, -6, 0, -0.14, 0.08], [2, 0.64, 0, 0, 12, -8, 3, -18, -0.02, -0.16, 0.13], [-36, 0.64, -54, -0.02, 12, -32, 6, -28, -0.03, -0.16, 0.13], [-76, 0.60, -108, 0, 10, -56, 8, -38, -0.04, -0.15, 0.11], [-90, 0.55, -124, 0.08, 7, -62, 6, -40, -0.04, -0.13, 0.08]],
  e: [[-0.6, 0, 0.8], [-0.5, 0.1, 0.85], [-0.6, -0.1, 0.8], [-0.7, -0.3, 0.5], [-0.85, -0.5, -0.1], [-0.7, -0.7, -0.2], [-0.5, -0.8, -0.4], [-0.5, -0.8, -0.4]], p: [[0.1, -0.75, -0.65], [0.1, -0.75, -0.65], [0, -0.95, -0.3], [0.05, -0.98, -0.1], [0.15, -0.98, 0], [0.2, -0.97, 0.1], [0.25, -0.93, 0.25], [0.4, -0.85, 0.3]],
  l: [[0.40, 1.06, 0], BACK, BACK, [0.42, 1.08, -0.10], [0.40, 1.08, -0.02], [0.36, 1.10, 0.08], [0.30, 1.13, 0.18], [0.28, 1.14, 0.22]], n: [[0.95, 0, 0.3], [0.95, 0, -0.2], [0.95, 0, -0.1], [0.95, 0, 0.1], [0.95, 0, 0.3], [0.88, 0.02, 0.46], [0.78, 0.03, 0.62], [0.72, 0.04, 0.69]], step: [-0.02, -0.03, 0.12, 0.24, 0.28, 0.28, 0.28, 0.26],
  home: { r: [-0.43, 1.12, 0.20], b: [-0.42, 0.62, 0.60], e: [-0.55, -0.75, -0.35], p: [0.9, -0.35, 0.2], c: [8, -36, 0], hr: [2, -30, 0], hip: [-0.01, -0.11, 0.03], l: [0.20, 1.20, 0.32], n: [0.4, 0.05, 0.9], fl: [0, 0.10] },
};
/** From above: the sword hangs down his back, comes over the top, and ends low in front of him with his whole weight on it. */
const OVER: Arc = {
  side: [-0.21, 0.978], mid: [-0.07, 1.36, 0.08],
  rows: [[98, 0.47, 160, 0, -12, -36, 0, -28, -0.02, -0.04, -0.07], [106, 0.50, 208, 0, -19, -42, 0, -34, -0.02, -0.02, -0.11], [90, 0.53, 184, 0, -9, -28, 0, -14, 0, -0.06, 0], [54, 0.61, 102, 0, 7, -8, 0, 0, 0, -0.12, 0.09], [14, 0.66, 4, 0, 23, 6, 0, 10, 0, -0.18, 0.15], [-16, 0.65, -34, 0, 33, 13, 0, 14, 0.01, -0.22, 0.16], [-40, 0.59, -54, 0, 40, 18, 0, 16, 0.01, -0.25, 0.15], [-48, 0.54, -58, 0, 37, 18, 0, 16, 0.01, -0.22, 0.12]],
  e: [[-0.7, 0, 0.7], [-0.75, 0.05, 0.6], [-0.85, -0.1, 0.5], [-0.9, -0.2, 0.3], [-0.95, -0.2, 0], [-0.95, -0.1, -0.1], [-0.95, -0.05, -0.2], [-0.95, -0.05, -0.2]], p: same([1, 0, 0]),
  l: [[0.16, 1.32, 0.34], [0.14, 1.36, 0.34], [0.24, 1.22, 0.22], [0.34, 1.12, 0.06], AWAY, [0.42, 1.06, -0.12], BACK, BACK], n: [[0.3, 0.2, 0.93], [0.25, 0.25, 0.93], [0.65, 0.05, 0.75], [0.85, 0.03, 0.5], OUT, [0.95, 0, -0.1], BACKN, BACKN], step: [-0.05, -0.06, 0.12, 0.26, 0.30, 0.30, 0.30, 0.28],
  home: { r: [-0.20, 1.01, 0.36], b: [0.10, 0.34, 0.93], e: [-0.65, -0.7, -0.2], p: [1, 0, 0], c: [14, -4, 0], hr: [4, -8, 0], hip: [0, -0.15, 0.04], l: [0.28, 1.14, 0.18], n: [0.7, 0.05, 0.7], fl: [0, 0.10] },
};
/** Turn a described circle into poses. `near`: how much closer the hands stay (two hands on one hilt), `tight`: how much of the blade's travel a long shaft can make. */
function draw(A: Arc, o: { near?: number; tight?: number; mid?: [number, number, number]; drop?: number; home?: Bits } = {}): Blow {
  const B: Blow = {}, near = o.near ?? 1, tight = o.tight ?? 1, m = o.mid ?? A.mid, [sx, sy] = A.side; A.rows.forEach(([h, far, bl, lift, bow, turn, roll, hips, x, y, z], i) => {
    const a = h * RAD, R = far * (i === 4 ? 0.5 + near * 0.5 : near), c = Math.cos(a) * R, s = Math.sin(a) * R, t = (h + (bl - h) * tight) * RAD, bc = Math.cos(t), bs = Math.sin(t), q: Bits = { hip: [x, y - (o.drop ?? 0), z], hr: [bow * 0.32, hips, 0], c: [bow, turn, roll], r: [m[0] + s * sx, m[1] + s * sy, m[2] + c], b: [bs * sx, bs * sy + lift, bc], e: A.e[i], p: A.p[i], l: A.l[i], n: A.n[i], fl: [0, A.step[i]], fr: [0, i < 2 ? -0.05 : 0.03], h: [i < 2 ? 4 : 0, 0, 0] }; B[PARTS[i]] = q;
  }); B.home = { ...A.home, ...(o.home || {}) }; return B;
}
/** A thrust goes out on a line and comes back on the same line. */
const POINT: Blow = {
  raise: { hip: [-0.02, -0.12, -0.10], hr: [0, -44, 0], c: [4, -56, 0], r: [-0.36, 1.14, -0.20], b: [0.14, 0.08, 0.99], e: [-0.35, -0.55, -0.75], l: [0.12, 1.24, 0.38], n: [0.15, 0.05, 0.98], fr: [0, -0.05] }, coil: { hip: [-0.02, -0.14, -0.14], hr: [0, -50, 0], c: [3, -66, 2], r: [-0.34, 1.15, -0.30], b: [0.17, 0.07, 0.98] },
  lead: { hip: [0, -0.15, 0], hr: [3, -28, 0], c: [8, -40, 0], r: [-0.32, 1.17, 0.00], b: [0.08, 0.04, 1], e: [-0.40, -0.80, -0.45], l: [0.26, 1.14, 0.18], n: [0.7, 0.05, 0.7], fl: [0, 0.18] }, whip: { hip: [0.01, -0.19, 0.14], hr: [6, -8, 0], c: [14, -12, 0], r: [-0.20, 1.20, 0.44], b: [0.03, 0.02, 1], e: [-0.45, -0.85, -0.25], l: [0.36, 1.10, 0.02], n: [0.9, 0.02, 0.4], fl: [0, 0.32] },
  hit: { hip: [0.02, -0.23, 0.26], hr: [9, 12, 0], c: [20, 20, 0], r: [-0.08, 1.22, 0.85], b: [0, 0, 1], e: [-0.5, -0.85, -0.1], l: [0.44, 1.04, -0.16], n: [0.95, 0, -0.2], fl: [0, 0.36], fr: [0, 0] }, through: { hip: [0.02, -0.24, 0.29], hr: [10, 15, 0], c: [22, 24, 0], r: [-0.07, 1.22, 0.92] }, past: { hip: [0.02, -0.23, 0.27], hr: [10, 14, 0], c: [21, 22, 0], r: [-0.08, 1.22, 0.88] },
  settle: { hip: [0.01, -0.18, 0.12], hr: [5, -8, 0], c: [12, -10, 0], r: [-0.26, 1.16, 0.34], b: [0.02, 0.14, 0.99], e: [-0.5, -0.8, -0.4], l: [0.30, 1.12, 0.14], n: [0.8, 0.03, 0.6], fl: [0, 0.22] }, home: { hip: [0, -0.13, 0.03], hr: [3, -20, 0], c: [8, -18, 0], r: [-0.32, 1.12, 0.20], b: [0.05, 0.50, 0.86], l: [0.20, 1.20, 0.30], n: [0.45, 0.05, 0.9], fl: [0, 0.10] },
};
const swap = (b: Blow, f: (q: Bits, k: Part) => Bits): Blow => Object.fromEntries(Object.entries(b).map(([k, q]) => [k, f(q!, k as Part)]));
export const CUTS: Blow[] = [draw(OVER), draw(FORE), draw(HAND), POINT];
const two = (A: Arc, z: number, tight = 1): Blow => swap(draw(A, { near: 0.74, tight, mid: [A.mid[0] * 0.3, A.mid[1] - 0.03, A.mid[2] + z] }), (q, k) => ({ ...q, r: q.r && k === 'home' ? [q.r[0] * 0.5 - 0.04, q.r[1], q.r[2]] : q.r }));
const POINT2 = swap(POINT, (q, k) => (q.r ? { ...q, r: [q.r[0] * 0.55 - 0.03, q.r[1] + 0.02, q.r[2] + (k === 'raise' || k === 'coil' ? 0.14 : k === 'hit' || k === 'through' || k === 'past' ? -0.12 : -0.02)] } : q));
export const CUTS2: Blow[] = [two(OVER, 0.04), two(FORE, 0.06), two(HAND, 0.06), POINT2];
/** A poleaxe has its weight at the far end: it cannot be laid down the back, but it carries on for longer. */
export const CUTS3: Blow[] = [two(OVER, 0.08, 0.72), two(FORE, 0.10, 0.74), two(HAND, 0.10, 0.74), POINT2];
/** The leg cut: the same circle as from the right, with bent knees and laid low. */
export const lowCut = (k: 'one' | 'two' | 'pole'): Blow => swap(draw(FORE, { near: k === 'one' ? 1 : 0.76, tight: k === 'pole' ? 0.76 : 1, drop: 0.15, mid: [k === 'one' ? -0.06 : -0.02, 1.00, 0.12] }), (q, p) => p === 'home' ? q : ({ ...q, c: [q.c![0] + 17, q.c![1], q.c![2]], hr: [q.hr![0] + 7, q.hr![1], 0], ...(p === 'raise' ? { r: [q.r![0], 1.26, q.r![2]] } : {}), ...(p === 'hit' ? { r: [-0.15, 0.84, 0.68], b: [0.02, -0.36, 0.93] } : {}) }));
