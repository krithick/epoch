// The duelling brain: a small neural network that picks what to do next against one opponent.
// Its weights come from self-play (tools/train.ts). It sees only what a man in that spot could see,
// and it sees it late, by his own reaction time.
import { ANGLE, Fighter, World } from './core';

export const OBS = 34, HID = 20, ACT = 11, BASE = ACT * OBS + HID * OBS + ACT * HID, PARAMS = BASE + 3 * 5 * ACT;   // the last part: how to answer each habit of the captain in each situation
export const ACTIONS = ['wait', 'close in', 'step back', 'circle left', 'circle right', 'cut', 'heavy blow', 'shove', 'guard', 'dodge', 'feint'] as const;
export const A = { wait: 0, close: 1, back: 2, left: 3, right: 4, light: 5, heavy: 6, shove: 7, block: 8, dodge: 9, feint: 10 };

/** The hand-written starting point. Training begins here and is measured against it. */
export function handWritten(): Float32Array {
  const p = new Float32Array(PARAMS), w = (a: number, o: number, v: number) => { p[a * OBS + o] = v; };
  const D = 0, MINE = 1, THEIRS = 2, ST = 4, WL = 7, WH = 8, WS = 9, ACTN = 10, REC = 11, BLK = 12, STG = 13, AWAY = 15, SH = 18, ALLY = 23, RND = 32, B = 33;
  w(0, B, -0.6); w(1, D, 2.4); w(1, B, 0.5); w(1, THEIRS, -0.8); w(2, WH, 1.4); w(2, D, -0.9); w(2, ST, -0.9); w(2, B, -0.4);
  w(3, ALLY, 0.5); w(3, RND, -0.6); w(4, ALLY, 0.5); w(4, RND, 0.6);
  w(5, MINE, 1.6); w(5, REC, 1.5); w(5, STG, 2); w(5, WH, 0.6); w(5, AWAY, 0.9); w(5, ST, 0.7); w(5, B, -1.3);
  w(6, MINE, 1); w(6, STG, 2.5); w(6, BLK, 0.8); w(6, AWAY, 0.9); w(6, B, -2.1); w(7, BLK, 2.4); w(7, D, -1.4); w(7, B, -2.6);
  w(8, WL, 2.2); w(8, WH, 1.5); w(8, WS, -1); w(8, ACTN, 1); w(8, THEIRS, 0.7); w(8, SH, 0.5); w(8, B, -1.4); w(9, WH, 1.7); w(9, WL, 0.6); w(9, B, -2.1); w(10, BLK, 0.8); w(10, B, -2.6);
  const c = (ctx: number, habit: number, a: number, v: number) => { p[BASE + (ctx * 5 + habit) * ACT + a] = v; };
  c(0, 0, A.block, 1.5); c(0, 1, A.light, 1.5); c(0, 2, A.back, 1); c(0, 3, A.shove, 2); c(0, 4, A.feint, 1); c(1, 0, A.feint, 1.5); c(1, 1, A.block, 1); c(1, 2, A.back, 1); c(1, 3, A.shove, 2); c(1, 3, A.feint, 1); c(1, 4, A.feint, 1.5); c(2, 0, A.block, 1.5); c(2, 1, A.back, 1); c(2, 3, A.shove, 2); c(2, 4, A.close, 1);
  return p;
}
/** Load saved weights. A brain from before the habit part keeps what it knew; anything else of the wrong size is refused. */
export function load(a: number[]): Float32Array { if (a.length !== PARAMS && a.length !== BASE) throw new Error(`brain has ${a.length} weights, expected ${PARAMS}`); if (a.some(v => !Number.isFinite(v))) throw new Error('brain has invalid weights'); const t = handWritten(); t.set(a); return t; }
let know = -1;
const o = new Float32Array(OBS), h = new Float32Array(HID), q = new Float32Array(ACT);
export function observe(f: Fighter, t: Fighter, w: World): Float32Array {
  const now = w.time, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz), s = t.seen(now, f.react), to = Math.atan2(dx, dz), face = Math.abs(ANGLE(Math.atan2(-dx, -dz) - t.yaw));
  const mine = f.w.light.reach + 0.8, theirs = t.w.light.reach + 0.9;
  o.fill(0); o[0] = Math.min(6, d) / 3 - 1; o[1] = d < mine ? 1 : 0; o[2] = d < theirs ? 1 : 0; o[3] = f.hp / f.maxHp; o[4] = f.st / 100; o[5] = t.hp / t.maxHp; o[6] = t.st / 100;
  if (s.phase === 'wind') o[s.move === 'light' ? 7 : s.move === 'heavy' ? 8 : 9] = 1; else if (s.phase === 'act') o[10] = 1; else if (s.phase === 'rec') o[11] = 1; else if (s.phase === 'stagger') o[13] = 1; else if (s.phase === 'dodge') o[14] = 1;
  if (t.blocking && t.blockT > f.react) o[12] = 1; o[15] = (1 - Math.cos(face)) / 2; o[16] = face < 0.6 ? 1 : 0; o[17] = Math.min(1.4, s.t) / 0.7;
  o[18] = f.w.shield ? 1 : 0; o[19] = f.w.two ? 1 : 0; o[20] = f.w.light.reach / 2 - 1; o[21] = t.w.light.reach / 2 - 1; o[22] = t.w.shield ? 1 : 0;
  let al = 0, foe = 0; for (const x of w.fighters) { if (!x.up || x === f || x === t) continue; const c = Math.hypot(x.x - f.x, x.z - f.z); if (x.side === f.side) { if (Math.hypot(x.x - t.x, x.z - t.z) < 3.6) al++; } else if (c < 3.8) foe++; }
  o[23] = Math.min(3, al) / 2; o[24] = Math.min(3, foe) / 2;
  know = -1; if (t === w.captain) { const ctx = w.context(t), row = f.book[ctx]; know = ctx; let n = 0; for (const v of row) n += v; if (n >= 3) for (let k = 0; k < 5; k++) o[25 + k] = row[k] / n - 0.2; }
  o[30] = now - f.lastHurt < 1 ? 1 : 0; o[31] = now - f.lastBlocked < 1 ? 1 : 0; o[32] = w.rng.range(-1, 1); o[33] = 1; void to;
  return o;
}
/** Run the network and sample a move. `ok` masks out what the squad does not allow right now. */
export function choose(net: Float32Array, f: Fighter, t: Fighter, w: World, ok: (a: number) => boolean): number {
  observe(f, t, w); let k = ACT * OBS;
  for (let i = 0; i < HID; i++) { let s = 0; for (let j = 0; j < OBS; j++) s += net[k++] * o[j]; h[i] = Math.tanh(s); }
  let max = -1e9; for (let a = 0; a < ACT; a++) { let s = 0; const b = a * OBS; for (let j = 0; j < OBS; j++) s += net[b + j] * o[j]; const c = k + a * HID; for (let i = 0; i < HID; i++) s += net[c + i] * h[i]; if (know >= 0) for (let c2 = 0; c2 < 5; c2++) s += net[BASE + (know * 5 + c2) * ACT + a] * Math.max(0, o[25 + c2]) * 1.6; q[a] = ok(a) ? s / f.temp : -1e9; if (q[a] > max) max = q[a]; }
  let sum = 0; for (let a = 0; a < ACT; a++) { q[a] = q[a] < -1e8 ? 0 : Math.exp(Math.max(-30, q[a] - max)); sum += q[a]; }
  let r = w.rng.next() * sum; for (let a = 0; a < ACT; a++) { r -= q[a]; if (r <= 0) return a; } return 0;
}
const HOLD = [0.14, 0.16, 0.22, 0.3, 0.3, 0.1, 0.1, 0.1, 0.42, 0.1, 0.1];
/** One tick of duelling: think when free, then carry the plan out through the same controls the player has. */
export function duel(net: Float32Array, f: Fighter, t: Fighter, w: World, dt: number, attack = true, only?: (a: number) => boolean) {
  const i = f.intent, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; i.yaw = Math.atan2(dx, dz); f.planT += dt;
  const free = f.phase === 'free' || (f.phase === 'rec' && f.t > f.dur * 0.55);
  if (free && f.planT >= f.planDur) {
    f.planT = 0; f.plan = choose(net, f, t, w, a => (!only || only(a)) && (a < 5 ? true : a === A.block ? f.st > 8 : a === A.dodge ? f.st > 16 : attack && f.st > (a === A.light ? 9 : 16) && d < (a === A.shove ? 1.9 : f.w[a === A.light ? 'light' : 'heavy'].reach + 1)));
    f.planDur = HOLD[f.plan] * w.rng.range(0.85, 1.25); f.side2 = w.rng.chance(0.5) ? 1 : -1;
    if (f.plan === A.light) i.light = true; else if (f.plan === A.heavy) i.heavy = true; else if (f.plan === A.feint) { i.heavy = true; i.feint = true; } else if (f.plan === A.shove) i.shove = true;
    else if (f.plan === A.dodge) { i.dodge = true; const s = f.side2; i.mx = uz * s * 0.9 - ux * 0.5; i.mz = -ux * s * 0.9 - uz * 0.5; return; }
  }
  const want = f.w.light.reach * 0.82, p = f.plan;
  if (p === A.close || ((p === A.light || p === A.heavy) && d > want)) { i.mx = ux; i.mz = uz; i.sprint = d > 4.5; }
  else if (p === A.back) { i.mx = -ux; i.mz = -uz; }
  else if (p === A.left || p === A.right) { const s = p === A.left ? 1 : -1, r = d - Math.max(want, 1.9); i.mx = uz * s * 0.8 + ux * Math.max(-0.6, Math.min(0.6, r)); i.mz = -ux * s * 0.8 + uz * Math.max(-0.6, Math.min(0.6, r)); }
  else if (p === A.block) { i.block = true; const s = t.seen(w.time, f.react); if (s.phase === 'wind' && f.planT > f.planDur - 0.05 && f.planT < 1.1) f.planDur = f.planT + 0.12; }
}
