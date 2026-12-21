// Small headless fights used for training and for measuring.
import { Fighter, WEAPONS, World, newBook, idle, Choice } from '../src/sim/core';
import { GameMap } from '../src/sim/map';
import { Rng } from '../src/sim/rng';
import { A, duel } from '../src/sim/brain';

const flat = new GameMap(true);
export type Brain = { net: Float32Array } | { human: Human };
/** A scripted player with habits: what he opens with, how he answers a raised weapon, how he acts when hurt. */
export interface Human { open: number[]; threat: number[]; hurt: number[]; react: number; pause: number; skill: number }
const norm = (a: number[]) => { const s = a.reduce((x, y) => x + y, 0); return a.map(v => v / s); };
export function randomHuman(r: Rng, habit = r.next()): Human {
  const v = (base: number[]) => { const a = base.map(b => b * r.range(0.3, 1.7)); if (r.next() < habit) a[r.int(5)] += r.range(1, 3); return norm(a); };
  return { open: v([1, 0.6, 0.35, 0.4, 0.15]), threat: v([0.5, 0.15, 0.25, 1, 0.8]), hurt: v([0.6, 0.3, 0.3, 0.8, 0.7]), react: r.range(0.2, 0.36), pause: r.range(0.1, 0.5), skill: r.range(0.3, 1) };
}
function playHuman(h: Human, f: Fighter, t: Fighter, w: World, dt: number) {
  const i = f.intent, dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; i.yaw = Math.atan2(dx, dz); f.planT += dt;
  const s = t.seen(w.time, h.react), threat = s.phase === 'wind' && d < t.w.light.reach + 1.2;
  if (f.phase === 'free' && (f.planT >= f.planDur || (threat && f.role !== 'seen'))) {
    f.role = threat ? 'seen' : ''; f.planT = 0; const row = threat ? h.threat : w.time - f.lastHurt < 0.9 ? h.hurt : h.open; let r = w.rng.next(), c = 0; for (; c < 4; c++) { r -= row[c]; if (r <= 0) break; }
    const near = d < f.w.light.reach + 0.9; if (s.phase === 'stagger' && near && w.rng.chance(h.skill)) c = w.rng.chance(0.5) ? 0 : 1; if (s.phase === 'rec' && near && w.rng.chance(h.skill * 0.7)) c = 0; if (f.st < 22 && w.rng.chance(h.skill)) c = 5;
    f.plan = c; f.planDur = c === 3 ? w.rng.range(0.35, 0.8) : w.rng.range(0.08, 0.1 + h.pause); f.side2 = w.rng.chance(0.5) ? 1 : -1;
    if (near) { if (c === 0) i.light = true; else if (c === 1) i.heavy = true; else if (c === 2 && d < 1.8) i.shove = true; }
    if (c === 4 && d < 3.4) { i.dodge = true; i.mx = uz * f.side2 - ux * 0.4; i.mz = -ux * f.side2 - uz * 0.4; return; }
  }
  if (f.plan === 3 && d < 3.4) i.block = true; const want = f.w.light.reach * 0.8;
  if (f.plan === 5) { i.mx = -ux; i.mz = -uz; } else if (d > want) { i.mx = ux; i.mz = uz; } else { i.mx = uz * f.side2 * 0.5; i.mz = -ux * f.side2 * 0.5; }
}
/** A captain who does the same thing nearly every time. */
export function predictable(r: Rng): Human { const h = randomHuman(r, 0); for (const row of [h.open, h.threat, h.hurt]) { const q = r.int(5); for (let i = 0; i < 5; i++) row[i] = i === q ? 0.84 : 0.04; } if (h.open[3] > 0.5 || h.open[4] > 0.5) { h.open = [0.45, 0.4, 0.05, 0.05, 0.05]; } return h; }
const KIT: [string, number, number, number][] = [['sword', 100, 0.3, 4.2], ['spear', 90, 0.22, 4.1], ['axe', 115, 0.34, 3.9], ['knife', 70, 0.12, 4.3]];
export function man(id: number, side: 0 | 1, r: Rng, captain = false) {
  if (captain) { const f = new Fighter(id, side, 'captain', 'C', WEAPONS.sword, 140, 0.34, 4.6, 1); return f; }
  const k = r.next(), [w, hp, ar, sp] = KIT[k < 0.45 ? 0 : k < 0.72 ? 1 : k < 0.93 ? 2 : 3]; const f = new Fighter(id, side, w, 'M', WEAPONS[w], hp, ar, sp, 1.35); f.react = 0.24; f.temp = 0.8; return f;
}
export interface Result { win: number; dealt: number; taken: number; time: number }
/** Side 0 against side 1; the result is from side 0's point of view. */
export function match(a: Brain[], b: Brain[], seed: number, learn = true, limit = 22, known: Human | null = null): Result {
  const r = new Rng(seed), w = new World(flat, r); w.quiet = true; const dt = 1 / 30;
  const put = (br: Brain, side: 0 | 1, k: number, n: number) => { const f = man(w.fighters.length, side, r, 'human' in br); w.add(f, (k - (n - 1) / 2) * 1.8 + r.range(-0.4, 0.4), side ? 3.2 : -3.2, side ? Math.PI : 0); if ('human' in br) w.captain = f; (f as any).br = br; return f; };
  a.forEach((x, k) => put(x, 0, k, a.length)); b.forEach((x, k) => put(x, 1, k, b.length)); const fs = w.fighters;
  const total = [0, 0]; for (const f of fs) total[f.side] += f.maxHp;
  if (learn) w.onCaptain = (ctx, c: Choice) => { for (const f of fs) if (f.side !== w.captain!.side) f.book[ctx][c]++; };
  if (known) for (const f of fs) if (w.captain && f.side !== w.captain.side) f.book = [known.open, known.threat, known.hurt].map(q => q.map(v => v * 7));      // a man who has already been told
  while (w.time < limit) {
    let up0 = 0, up1 = 0; for (const f of fs) if (f.up) { if (f.side) up1++; else up0++; } if (!up0 || !up1) break;
    for (const f of fs) {
      f.intent = idle(); if (!f.up) continue; let t: Fighter | null = null, bd = 99; for (const o of fs) if (o.side !== f.side && o.up) { const d = w.dist(f, o) - (o.id === f.target ? 0.8 : 0); if (d < bd) { bd = d; t = o; } }
      f.target = t!.id; const br = (f as any).br as Brain; if ('human' in br) playHuman(br.human, f, t!, w, dt); else duel(br.net, f, t!, w, dt);
    }
    w.step(dt);
  }
  let h0 = 0, h1 = 0, u0 = 0, u1 = 0; for (const f of fs) { if (f.side) { h1 += f.hp; if (f.up) u1++; } else { h0 += f.hp; if (f.up) u0++; } }
  return { win: u1 === 0 && u0 > 0 ? 1 : u0 === 0 && u1 > 0 ? -1 : 0, dealt: 1 - h1 / total[1], taken: 1 - h0 / total[0], time: w.time };
}
export { newBook, A };
