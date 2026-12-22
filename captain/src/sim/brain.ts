// The duelling brain: a small neural network that picks a move, a side to strike from and a side to guard.
// Its weights come from self-play (tools/train.ts). It sees what a man in that spot could see, late, by his own reaction time.
import { ANGLE, Fighter, MIRROR, World, Zone, GUARD_TIME } from './core';

export const OBS = 50, HID = 22, ACT = 11, OUT = ACT + 8, PARAMS = OUT * OBS + HID * OBS + OUT * HID;
export const ACTIONS = ['wait', 'close in', 'step back', 'circle left', 'circle right', 'strike', 'power blow', 'feint', 'shove', 'deflect', 'dodge'] as const;
export const A = { wait: 0, close: 1, back: 2, left: 3, right: 4, strike: 5, power: 6, feint: 7, shove: 8, block: 9, dodge: 10 };
// observation slots
const D = 0, MINE = 1, THEIRS = 2, HP = 3, ST = 4, THP = 5, TST = 6, WQ = 7, WP = 8, WS = 9, ACTN = 10, REC = 11, STG = 12, DOD = 13, BLK = 14, AWAY = 15, FACE = 16, TIME = 17, SH = 18, TWO = 19, TSH = 20, RIP = 21, ALLY = 22, FOE = 23, HURT = 24, BLKD = 25, NEXT = 26, TG = 27, INC = 31, MYG = 35, HAB = 39, ANS = 43, RND = 47, RN2 = 48, B = 49;

export function handWritten(): Float32Array {
  const p = new Float32Array(PARAMS), w = (o: number, i: number, v: number) => { p[o * OBS + i] = v; };
  w(0, B, -0.3); w(1, D, 2.4); w(1, B, 0.5); w(1, THEIRS, -0.6); w(2, WP, 0.8); w(2, D, -0.9); w(2, ST, -0.9); w(2, B, -0.5); w(3, ALLY, 0.4); w(3, RND, -0.6); w(4, ALLY, 0.4); w(4, RND, 0.6);
  w(5, MINE, 1.4); w(5, REC, 1.4); w(5, STG, 2.4); w(5, RIP, 3); w(5, AWAY, 0.8); w(5, ST, 0.7); w(5, NEXT, 0.8); w(5, B, -1.5); w(6, STG, 1.6); w(6, MINE, 0.5); w(6, AWAY, 0.7); w(6, B, -2.3); w(7, BLK, 1); w(7, MINE, 0.6); w(7, B, -2.4); w(8, BLK, 1.3); w(8, D, -1.3); w(8, B, -2.6);
  w(9, WQ, 1.5); w(9, WP, 1.2); w(9, B, -1.8); w(10, WP, 1.4); w(10, B, -2.4);
  for (let z = 0; z < 4; z++) { w(ACT + z, TG + z, -2.5); w(ACT + z, B, 0); w(ACT + 4 + z, INC + z, 4); w(ACT + 4 + z, HAB + z, 2); w(ACT + 4 + z, MYG + z, 0.6); }
  return p;
}
export function load(a: number[]): Float32Array { if (a.length !== PARAMS) throw new Error(`brain has ${a.length} weights, expected ${PARAMS}`); if (a.some(v => !Number.isFinite(v))) throw new Error('brain has invalid weights'); return Float32Array.from(a); }
const o = new Float32Array(OBS), h = new Float32Array(HID), q = new Float32Array(OUT);
export function observe(f: Fighter, t: Fighter, w: World) {
  const now = w.time, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz), s = t.seen(now, f.eye), face = Math.abs(ANGLE(Math.atan2(-dx, -dz) - t.yaw)); o.fill(0);
  o[D] = Math.min(6, d) / 3 - 1; o[MINE] = d < f.w.reach + 0.9 ? 1 : 0; o[THEIRS] = d < t.w.reach + 1 ? 1 : 0; o[HP] = f.hp / f.maxHp; o[ST] = f.st / 100; o[THP] = t.hp / t.maxHp; o[TST] = t.st / 100;
  if (s.phase === 'wind') { o[s.move === 'power' ? WP : s.move === 'shove' ? WS : WQ] = 1; if (s.move !== 'shot' && s.move !== 'shove') o[INC + MIRROR[s.zone]] = 1; } else if (s.phase === 'act') { o[ACTN] = 1; if (s.move !== 'shot') o[INC + MIRROR[s.zone]] = 1; } else if (s.phase === 'rec') o[REC] = 1; else if (s.phase === 'stagger') o[STG] = 1; else if (s.phase === 'dodge') o[DOD] = 1;
  if (t.blocking) { o[BLK] = 1; o[TG + MIRROR[t.guard]] = 1; } o[AWAY] = (1 - Math.cos(face)) / 2; o[FACE] = face < 0.6 ? 1 : 0; o[TIME] = Math.min(1.4, s.t) / 0.7; o[SH] = f.w.shield ? 1 : 0; o[TWO] = f.w.two ? 1 : 0; o[TSH] = t.w.shield ? 1 : 0; o[RIP] = now < f.riposte ? 1 : 0;
  let al = 0, foe = 0; for (const x of w.fighters) { if (!x.up || x === f || x === t) continue; if (x.side === f.side) { if (Math.hypot(x.x - t.x, x.z - t.z) < 3.6) al++; } else if (Math.hypot(x.x - f.x, x.z - f.z) < 3.8) foe++; } o[ALLY] = Math.min(3, al) / 2; o[FOE] = Math.min(3, foe) / 2; o[HURT] = now - f.lastHurt < 1 ? 1 : 0; o[BLKD] = now - f.lastBlocked < 1 ? 1 : 0; o[NEXT] = f.next(now) ? 1 : 0; o[MYG + f.guardTo] = 1;
  if (t === w.captain) { const r = f.book[0]; let n = r[0] + r[1] + r[2] + r[3]; if (n >= 2.5) for (let z = 0; z < 4; z++) o[HAB + MIRROR[z]] = Math.max(0, r[z] / n - 0.25) * 1.4 * Math.min(1, n / 5); const a = f.book[1]; n = a[0] + a[1] + a[2] + a[3]; if (n >= 2.5) for (let k = 0; k < 4; k++) o[ANS + k] = Math.max(0, a[k] / n - 0.25) * 1.4; }
  o[RND] = w.rng.range(-1, 1); o[RN2] = w.rng.range(-1, 1); o[B] = 1;
}
function run(net: Float32Array) { let k = OUT * OBS; for (let i = 0; i < HID; i++) { let s = 0; for (let j = 0; j < OBS; j++) s += net[k++] * o[j]; h[i] = Math.tanh(s); } for (let a = 0; a < OUT; a++) { let s = 0; const b = a * OBS; for (let j = 0; j < OBS; j++) s += net[b + j] * o[j]; const c = k + a * HID; for (let i = 0; i < HID; i++) s += net[c + i] * h[i]; q[a] = s; } }
function sample(from: number, n: number, temp: number, w: World, ok?: (a: number) => boolean) { let max = -1e9; for (let a = 0; a < n; a++) if (!ok || ok(a)) max = Math.max(max, q[from + a]); let sum = 0; const e: number[] = []; for (let a = 0; a < n; a++) { const v = ok && !ok(a) ? 0 : Math.exp(Math.max(-30, (q[from + a] - max) / temp)); e.push(v); sum += v; } let r = w.rng.next() * sum; for (let a = 0; a < n; a++) { r -= e[a]; if (r <= 0) return a; } return 0; }

// ---------- looking into it ----------
/** One decision, written down as it was made. `kind`: which move, or which side to guard. Sides are his own: 1 his right, 2 his left. */
export interface Thought {
  t: number; kind: 'move' | 'guard'; saw: { phase: string; move: string; zone: Zone }; really: { phase: string; move: string; zone: Zone }; late: number;
  /** Chances of each move after everything forbidden was taken out, and why each forbidden one was. */ p: number[]; no: string[]; pick: number;
  side: number[]; zone: Zone; combo: boolean; guard: number[]; guess: Zone; hold: number;
  /** What tipped it: how much likelier the chosen move was made by each thing he noticed. */ why: { what: string; by: number }[];
}
/** What the training ground lets him do. Nothing here is set anywhere else. */
export type Leash = '' | 'still' | 'block' | 'attack';
const LEASH: Record<Leash, (a: number) => boolean> = { '': () => true, still: () => false, block: a => a === A.wait || a === A.block, attack: a => a === A.close || (a >= A.strike && a <= A.shove) };
/** Everything he can notice, in words, and which slots of the network it fills. */
const NOTICED: [string, number[]][] = [['how far away you are', [D, MINE, THEIRS]], ['how hurt he is', [HP]], ['how much breath he has', [ST]], ['how hurt you are', [THP]], ['how much breath you have', [TST]], ['your raised weapon', [WQ, WP, WS, INC, INC + 1, INC + 2, INC + 3]], ['your blow on its way', [ACTN]], ['you are recovering from a blow', [REC]], ['you are off balance', [STG]], ['you are stepping aside', [DOD]], ['your guard is up', [BLK, TG, TG + 1, TG + 2, TG + 3]], ['which way you face', [AWAY, FACE]], ['how long you have been at it', [TIME]], ['he has just turned a blow aside', [RIP]], ['he has just been hit', [HURT]], ['his last blow was blocked', [BLKD]], ['two blows of a combo have landed', [NEXT]], ['the side you strike from most', [HAB, HAB + 1, HAB + 2, HAB + 3]], ['how you usually answer him', [ANS, ANS + 1, ANS + 2, ANS + 3]], ['a whim', [RND, RN2]]];
const chances = (from: number, n: number, temp: number, ok?: (a: number) => boolean) => { let max = -1e9, sum = 0; for (let a = 0; a < n; a++) if (!ok || ok(a)) max = Math.max(max, q[from + a]); const e: number[] = []; for (let a = 0; a < n; a++) { const v = ok && !ok(a) ? 0 : Math.exp(Math.max(-30, (q[from + a] - max) / temp)); e.push(v); sum += v; } return e.map(v => sum > 0 ? v / sum : 0); };
/** Take away one thing he noticed, ask the same network again, and see how much less he would have wanted what he chose. Draws no luck and changes nothing in the fight. */
function tipped(net: Float32Array, pick: number, temp: number, ok: (a: number) => boolean, p0: number) {
  const keep = Float32Array.from(o), out: { what: string; by: number }[] = []; for (const [what, slots] of NOTICED) { let any = false; for (const j of slots) { const plain = j === HP || j === ST || j === THP || j === TST ? 1 : 0; if (Math.abs(keep[j] - plain) > 0.02) { any = true; o[j] = plain; } } if (any) { run(net); out.push({ what, by: p0 - chances(0, ACT, temp, ok)[pick] }); } o.set(keep); } run(net); return out.filter(r => r.by > 0.015).sort((a, b) => b.by - a.by).slice(0, 4);
}
const HOLD = [0.18, 0.18, 0.26, 0.36, 0.36, 0.1, 0.1, 0.1, 0.1, 0.24, 0.1];
/** One tick of duelling: think when free, then carry the plan out through the same controls the player has. */
export function duel(net: Float32Array, f: Fighter, t: Fighter, w: World, dt: number, attack = true, only0?: (a: number) => boolean) {
  const only = f.leash ? (a: number) => LEASH[f.leash](a) && (!only0 || only0(a)) : only0, turn = attack; if (f.leash === 'block') attack = false; const i = f.intent, now = w.time, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; i.yaw = Math.atan2(dx, dz); i.zone = f.phase === 'wind' ? f.zone : f.planZone; i.guard = f.guardTo; f.planT += dt; if (t.t0 !== f.eyeKey) { f.eyeKey = t.t0; f.eye = f.react * w.rng.range(0.72, 1.4); } const free = f.phase === 'free' || (f.phase === 'rec' && f.t > f.dur * 0.42);
  if (f.told && free) {                                                                             // an order from the training ground: carried out once, whatever he was thinking
    const { a, z } = f.told; f.told = null; f.plan = a; f.planT = 0; f.planDur = 0.5; f.planZone = z; f.rest = now + 1; i.zone = z; i.block = false; if (a === A.strike) i.strike = true; else if (a === A.power) i.power = true; else if (a === A.feint) { i.power = true; i.zone = ((z + 1) % 4) as Zone; } else if (a === A.shove) i.shove = true; else if (a === A.dodge) { i.dodge = true; i.mx = uz; i.mz = -ux; } return;
  }
  // where to hold the guard: chosen a few times a second, and again whenever he sees a new blow or a changed one
  const s = t.seen(now, f.eye), key = s.phase === 'wind' || s.phase === 'act' ? Math.round((t.t0 + (s.zone + 1) * 1000) * 50) : -Math.floor(now * 1.7 + f.id * 0.37); if (key !== f.guessKey && f.up) { f.guessKey = key; observe(f, t, w); run(net); const tg = f.temp * (s.phase === 'wind' ? 0.7 : 1.1), gp = f.tap ? chances(ACT + 4, 4, tg) : null; f.guess = sample(ACT + 4, 4, tg, w) as Zone; if (f.tap && gp) f.tap({ t: now, kind: 'guard', saw: { phase: s.phase, move: s.move, zone: s.zone }, really: { phase: t.phase, move: t.move, zone: t.zone }, late: f.eye, p: [], no: [], pick: -1, side: [], zone: f.planZone, combo: false, guard: gp, guess: f.guess, hold: 0, why: [] }); } i.guard = f.guess;
  if (f.phase === 'wind' && f.plan === A.feint && f.t > f.dur * 0.5) { i.feint = true; i.zone = f.planZone; }
  // he breathes between attacks; an opening is taken at once
  const chance = t.phase === 'stagger' || now < f.riposte || (t.phase === 'rec' && t.move === 'power'); attack = attack && (now >= f.rest || chance);
  if (f.leash === 'still') return;
  if (free && f.planT >= f.planDur) {
    const near = f.leash === 'attack' && attack && f.st > 10 && d < f.w.reach + 0.5, ok = (a: number) => (!only || only(a)) && !(near && a === A.close) && (a < 5 ? true : a === A.block ? f.st > 8 && now - f.raisedAt > 0.75 : a === A.dodge ? f.st > 18 : attack && f.st > (a === A.strike ? 10 : 18) && d < (a === A.shove ? 2.3 : f.w.reach + 1));
    observe(f, t, w); run(net); const pp = f.tap ? chances(0, ACT, f.temp, ok) : null, ps = f.tap ? chances(ACT, 4, f.temp) : null; f.planT = 0; f.plan = sample(0, ACT, f.temp, w, ok); f.planDur = HOLD[f.plan] * w.rng.range(0.85, 1.3); f.side2 = w.rng.chance(0.5) ? 1 : -1;
    const nx = f.next(now), follow = !!nx && w.rng.chance(0.75), z = (follow ? nx!.zone : sample(ACT, 4, f.temp, w)) as Zone; if (f.plan >= A.strike && f.plan <= A.shove) f.planZone = z; i.zone = f.planZone;
    if (f.tap && pp && ps) {
      const no = pp.map((_, a) => ok(a) ? '' : only && !only(a) ? 'switched off' : a === A.close ? 'close enough already' : a === A.block ? (f.st <= 8 ? 'too tired' : 'guard just used') : a === A.dodge ? 'too tired' : f.leash === 'block' ? 'switched off' : !turn ? 'waiting his turn' : !attack ? `catching his breath, ${Math.max(0, f.rest - now).toFixed(1)} s` : f.st <= (a === A.strike ? 10 : 18) ? 'too tired' : 'out of reach');
      f.tap({ t: now, kind: 'move', saw: { phase: s.phase, move: s.move, zone: s.zone }, really: { phase: t.phase, move: t.move, zone: t.zone }, late: f.eye, p: pp, no, pick: f.plan, side: ps, zone: f.planZone, combo: follow, guard: [], guess: f.guess, hold: f.planDur, why: tipped(net, f.plan, f.temp, ok, pp[f.plan]) });
    }
    if (f.plan >= A.strike && f.plan <= A.shove) f.rest = now + (w.rng.chance(0.42 - 0.12 * f.chain.length) ? 0.3 : w.rng.range(1, 2.3) * f.tempo);
    if (f.plan === A.strike) i.strike = true; else if (f.plan === A.power) i.power = true; else if (f.plan === A.feint) { i.power = true; const show = w.rng.int(4) as Zone; i.zone = show === z ? MIRROR[show] === show ? 1 : MIRROR[show] : show; } else if (f.plan === A.shove) i.shove = true; else if (f.plan === A.dodge) { i.dodge = true; const s2 = f.side2; i.mx = uz * s2 * 0.9 - ux * 0.5; i.mz = -ux * s2 * 0.9 - uz * 0.5; return; }
  }
  const want = f.w.reach * 1.02, p = f.plan; if (p === A.close || ((p === A.strike || p === A.power) && d > want)) { i.mx = ux * Math.min(1, Math.max(0, d - want) * 2); i.mz = uz * Math.min(1, Math.max(0, d - want) * 2); i.sprint = d > 4.5; } else if (p === A.back) { i.mx = -ux; i.mz = -uz; } else if (p === A.left || p === A.right) { const s2 = p === A.left ? 1 : -1, r = Math.max(-0.6, Math.min(0.6, d - Math.max(want, 2.3))); i.mx = uz * s2 * 0.7 + ux * r; i.mz = -ux * s2 * 0.7 + uz * r; }
  if ((p === A.wait || p === A.block || p >= A.strike) && f.phase === 'free' && d < want * 0.86) { i.mx = -ux * 0.7; i.mz = -uz * 0.7; }      // keep a sword's length
  // a man who is not striking keeps his guard up when there is someone in reach
  if (p < A.strike && d < t.w.reach + 1.4 && f.st > 6) i.block = true; f.parrying = p === A.block; if (p === A.block) i.block = f.planT > 0.03 || now - f.raisedAt < 0.75; if (f.leash === 'attack') { i.block = false; f.parrying = false; }
}
export { GUARD_TIME };
