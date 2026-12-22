// Small headless fights used for training and for measuring.
import { Fighter, MIRROR, WEAPONS, World, idle, Zone } from '../src/sim/core';
import { GameMap } from '../src/sim/map';
import { Rng } from '../src/sim/rng';
import { duel } from '../src/sim/brain';

const flat = new GameMap(true);
export type Brain = { net: Float32Array } | { human: Human };
/** A scripted player with habits: the sides he likes, and how he answers a raised weapon (block, strike back, dodge, shove). */
export interface Human { zones: number[]; answer: number[]; hurt: number[]; react: number; pause: number; skill: number; timing: number; power: number }
const norm = (a: number[]) => { const s = a.reduce((x, y) => x + y, 0); return a.map(v => v / s); }, roll = (a: number[], r: Rng) => { let q = r.next(), k = 0; for (; k < a.length - 1; k++) { q -= a[k]; if (q <= 0) break; } return k; };
export function randomHuman(r: Rng, habit = r.next()): Human { const v = (b: number[]) => { const a = b.map(x => x * r.range(0.4, 1.6)); if (r.next() < habit) a[r.int(4)] += r.range(0.8, 2.5); return norm(a); }; return { zones: v([0.8, 1, 0.8, 0.5]), answer: v([1.2, 0.4, 0.6, 0.15]), hurt: v([1, 0.5, 0.6, 0.2]), react: r.range(0.22, 0.38), pause: r.range(0.15, 0.7), skill: r.range(0.1, 0.8), timing: r.range(0.1, 0.7), power: r.range(0.05, 0.4) }; }
/** A captain who strikes from the same side nearly every time. */
export function predictable(r: Rng): Human { const h = randomHuman(r, 0), q = r.int(4), a = r.int(3); h.zones = h.zones.map((_, i) => i === q ? 0.85 : 0.05); h.answer = h.answer.map((_, i) => i === a ? 0.85 : 0.05); h.skill = 0; return h; }
function playHuman(h: Human, f: Fighter, t: Fighter, w: World, dt: number) {
  const i = f.intent, r = w.rng, now = w.time, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, m = f as any; i.yaw = Math.atan2(dx, dz); f.planT += dt; i.zone = f.planZone;
  const threat = (t.phase === 'wind' || (t.phase === 'act' && !t.done)) && now - t.t0 > h.react && d < t.w.reach + 1.3, left = t.phase === 'wind' ? t.dur - t.t + t.w.act * 0.5 : t.w.act * 0.5 - t.t, open = (): Zone => { if (!t.blocking) return roll(h.zones, r) as Zone; const g = MIRROR[t.guard]; let z = roll(h.zones, r) as Zone, n = 0; while (z === g && n++ < 6) z = r.int(4) as Zone; return z; };
  if (threat && m.sawT !== t.t0) { m.sawT = t.t0; m.ans = roll(now - f.lastHurt < 1 ? h.hurt : h.answer, r); m.at = r.chance(h.timing) ? 0.15 + r.gauss() * 0.045 : 9; }
  if (threat && f.phase === 'free') { if (m.ans === 0) { i.block = left < m.at; } else if (m.ans === 2 && left < 0.24) { i.dodge = true; i.mx = uz * f.side2; i.mz = -ux * f.side2; return; } else if (m.ans === 1 && d < f.w.reach + 0.8) { f.planZone = roll(h.zones, r) as Zone; i.zone = f.planZone; i.strike = true; } else if (m.ans === 3 && d < 1.9) i.shove = true; }
  else if ((f.phase === 'free' || f.phase === 'rec') && f.planT > f.planDur && d < f.w.reach + 0.9 && f.st > 20) { f.planT = 0; f.planDur = now < f.riposte ? 0 : r.range(0.1, 0.25 + h.pause) + (f.phase === 'free' ? 0.15 : 0); const nx = f.next(now); f.planZone = nx && r.chance(h.skill) ? nx.zone : r.chance(h.skill) ? open() : roll(h.zones, r) as Zone; i.zone = f.planZone; if (r.chance(h.power) && now > f.riposte) i.power = true; else i.strike = true; f.side2 = r.chance(0.5) ? 1 : -1; }
  if (f.st < 22) { i.mx = -ux; i.mz = -uz; } else if (d > f.w.reach * 0.86) { i.mx = ux; i.mz = uz; } else { i.mx = uz * f.side2 * 0.4; i.mz = -ux * f.side2 * 0.4; }
}
const KIT: [string, string, number, number][] = [['sword', 'sword', 100, 4], ['spear', 'spear', 92, 3.9], ['axe', 'axe', 112, 3.7], ['archer', 'knife', 72, 4.1]];
export function man(id: number, side: 0 | 1, r: Rng, captain = false) { if (captain) return new Fighter(id, side, 'captain', 'C', WEAPONS[r.pick(['sword', 'sword', 'long', 'axe', 'spear'])], 120, 4.4, 1); const k = r.next(), [kind, w, hp, sp] = KIT[k < 0.45 ? 0 : k < 0.72 ? 1 : k < 0.94 ? 2 : 3], f = new Fighter(id, side, kind, 'M', WEAPONS[w], hp, sp); f.react = 0.28; f.temp = 0.8; return f; }
export interface Result { win: number; dealt: number; taken: number; time: number; stats?: any }
/** Side 0 against side 1; the result is from side 0's point of view. */
export function match(a: Brain[], b: Brain[], seed: number, learn = true, limit = 30, known: Human | null = null, stats: any = null): Result {
  const r = new Rng(seed), w = new World(flat, r); w.quiet = !stats; const dt = 1 / 30, put = (br: Brain, side: 0 | 1, k: number, n: number) => { const f = man(w.fighters.length, side, r, 'human' in br); w.add(f, (k - (n - 1) / 2) * 1.8 + r.range(-0.4, 0.4), side ? 2.8 : -2.8, side ? Math.PI : 0); if ('human' in br) w.captain = f; (f as any).br = br; };
  a.forEach((x, k) => put(x, 0, k, a.length)); b.forEach((x, k) => put(x, 1, k, b.length)); const fs = w.fighters, total = [0, 0]; for (const f of fs) total[f.side] += f.maxHp;
  if (learn) w.onCaptain = (ctx, c) => { for (const f of fs) if (f.side !== w.captain!.side) { const row = f.book[ctx]; for (let k = 0; k < 4; k++) row[k] *= 0.95; row[c]++; } }; if (known) for (const f of fs) if (w.captain && f.side !== w.captain.side) f.book = [known.zones, known.answer, known.hurt].map(q => q.map(v => v * 8));
  while (w.time < limit) {
    let u0 = 0, u1 = 0; for (const f of fs) if (f.up) { if (f.side) u1++; else u0++; } if (!u0 || !u1) break;
    for (const f of fs) { f.intent = idle(); f.intent.guard = f.guardTo; if (!f.up) continue; let t: Fighter | null = null, bd = 99; for (const o of fs) if (o.side !== f.side && o.up) { const d = w.dist(f, o) - (o.id === f.target ? 0.8 : 0); if (d < bd) { bd = d; t = o; } } f.target = t!.id; const br = (f as any).br as Brain; if ('human' in br) playHuman(br.human, f, t!, w, dt); else duel(br.net, f, t!, w, dt); }
    w.step(dt); if (stats) { for (const e of w.events) stats[e.k] = (stats[e.k] || 0) + 1; w.events.length = 0; }
  }
  let h0 = 0, h1 = 0, u0 = 0, u1 = 0; for (const f of fs) { if (f.side) { h1 += f.hp; if (f.up) u1++; } else { h0 += f.hp; if (f.up) u0++; } } return { win: u1 === 0 && u0 > 0 ? 1 : u0 === 0 && u1 > 0 ? -1 : 0, dealt: 1 - h1 / total[1], taken: 1 - h0 / total[0], time: w.time };
}
