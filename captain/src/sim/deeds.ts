// Everything a man can do in a fight besides striking and guarding: throw what he holds, pick up what lies about, pull an arrow out of himself,
// bind a wound, roll, shout his men on, and finish a man who can no longer defend himself.
import { ANGLE, type Fighter, type Intent, KNIVES, SPAN, SPUN, WEAPONS, type World } from './core';
import { floor } from './map';
import { batter } from './shield';

/** A weapon lying about. `from`: it still belongs to the body of this man (the picture shows it there); -1: it lies by itself. `tilt`: 1 stuck upright in the ground, 0 flat. */
export interface Item { id: number; key: string; x: number; z: number; y: number; yaw: number; tilt: number; from: number }
export type Doing = 'span' | 'stone' | '' | 'take' | 'pluck' | 'bind' | 'cry' | 'dub' | 'stand';
/** How weapons fly: metres a second, and what they do when they arrive. */
export const FLY: Record<string, { v: number; dmg: number }> = { spear: { v: 22, dmg: 86 }, axe: { v: 14.5, dmg: 90 }, sword: { v: 15, dmg: 56 }, long: { v: 13.5, dmg: 66 }, knife: { v: 20, dmg: 22 }, falchion: { v: 15, dmg: 60 }, hatchet: { v: 17, dmg: 84 }, mace: { v: 16, dmg: 66 }, flail: { v: 14, dmg: 60 }, great: { v: 12, dmg: 78 }, hammer: { v: 12.5, dmg: 98 }, halberd: { v: 13, dmg: 88 } };
/** The five ways to finish a man. How long each lasts, when the blow falls, what it takes off, and how far apart the two stand. */
export interface Exec { name: string; dur: number; at: number; gap: number; part?: 'head' | 'waist'; /** What else is heard and seen on the way: when, and what. */ beats?: [number, 'cut' | 'bash' | 'kick'][] }
export const EXECS: Record<string, Exec> = {
  bolt: { name: 'From one step', dur: 1.30, at: 0.62, gap: 1.35 }, shot: { name: 'No mercy', dur: 1.75, at: 0.80, gap: 1.45 }, throat: { name: 'Throat', dur: 1.50, at: 0.62, gap: 0.82 }, gut: { name: 'Both blades', dur: 2.05, at: 0.42, gap: 0.80, beats: [[1.56, 'kick']] }, slit: { name: 'No mercy', dur: 1.75, at: 0.80, gap: 0.86 },
  /** Something heavy and blunt, straight down. */ crush: { name: 'Crushed', dur: 1.55, at: 0.84, gap: 1.28, beats: [[0.26, 'bash']] }, club: { name: 'No mercy', dur: 2.25, at: 1.22, gap: 1.30 },
  through: { name: 'Run through', dur: 2.05, at: 0.42, gap: 1.02, beats: [[1.56, 'kick']] }, knees: { name: 'To his knees', dur: 1.85, at: 1.22, gap: 1.12, part: 'head', beats: [[0.38, 'cut']] }, split: { name: 'Split', dur: 1.55, at: 0.84, gap: 1.28, part: 'waist', beats: [[0.26, 'bash']] },
  bash: { name: 'Shield and sword', dur: 2.10, at: 1.52, gap: 0.98, beats: [[0.26, 'bash'], [0.60, 'bash']] }, arrow: { name: 'With an arrow', dur: 1.50, at: 0.62, gap: 0.82 },
  // for a man who has given himself up
  judge: { name: 'No mercy', dur: 2.25, at: 1.22, gap: 1.30, part: 'head' }, pierce: { name: 'No mercy', dur: 1.95, at: 0.86, gap: 1.42 }, stab: { name: 'No mercy', dur: 1.75, at: 0.80, gap: 0.86 },
};
const WAYS: Record<string, string[]> = { sword: ['through', 'knees', 'bash'], long: ['through', 'knees', 'split'], spear: ['through', 'bash'], axe: ['split', 'knees'], bow: ['arrow'], cross: ['bolt'], daggers: ['throat', 'gut'], knife: ['arrow'], falchion: ['knees', 'bash'], hatchet: ['knees', 'bash'], mace: ['crush', 'bash'], flail: ['crush'], great: ['split', 'knees', 'through'], hammer: ['crush'], halberd: ['split', 'knees'] };
/** Which way a man on his knees dies: by the point, by the edge, or by weight. */
const mercyless = (f: Fighter) => f.w.form === 'dual' ? 'slit' : f.w.key === 'cross' ? f.loaded ? 'shot' : 'club' : f.w.key === 'bow' || f.w.key === 'knife' ? 'stab' : f.w.form === 'spear' ? 'pierce' : f.w.cut > 0 ? 'judge' : 'club', KNELT = ['judge', 'pierce', 'stab', 'club', 'slit', 'shot'];

/** Somebody in reach who can be finished: badly hurt and off his guard, or knocked flat. */
export function victim(w: World, f: Fighter): Fighter | null {
  let b: Fighter | null = null, bd = 2.25; for (const v of w.fighters) { if (v.side === f.side || v.phase === 'held' || !v.up || v.deathless) continue; const d = w.dist(f, v); if (d > bd || Math.abs(ANGLE(Math.atan2(v.x - f.x, v.z - f.z) - f.yaw)) > 1.1) continue; const weak = v.hp < v.maxHp * (v.kind === 'leader' ? 0.22 : 0.36) && !v.blocking && v.phase !== 'act' && v.phase !== 'dodge', open = v.phase === 'stagger' && !v.arming && v.hp < v.maxHp * 0.55; if (weak || open) { bd = d; b = v; } } return b;
}
/** Somebody on his knees before him who has thrown down his arms. */
export function captive(w: World, f: Fighter, r = 2.5): Fighter | null { let b: Fighter | null = null, bd = r; for (const v of w.fighters) { if (v.side === f.side || v.phase !== 'yield') continue; const d = w.dist(f, v) + 0.4 * Math.abs(ANGLE(Math.atan2(v.x - f.x, v.z - f.z) - f.yaw)); if (d < bd) { bd = d; b = v; } } return b; }
/** Would he serve? Not the lord of the place, and nobody who has lost a limb. */
export const willing = (v: Fighter) => v.kind !== 'leader' && !v.lost.length;
/** He changes sides: up from his knees, a new coat, a weapon in his hand. Whoever lets the men in (the band in the valley, the army) hears of it by the event. */
export function turn(w: World, v: Fighter, now: number) {
  v.coat ||= (v.side ? 'theirs_' : 'ours_') + (v.kind === 'spear' || v.kind === 'archer' ? 'light' : 'sword'); if (v.side && v.eager) v.coat = 'levy'; v.side = 0; v.group = -1; v.eager = false; v.fleeing = false; v.role = 'line'; v.token = false; v.target = v.help = -1; v.kx = v.kz = 0; v.path = []; v.maxHp = Math.max(v.maxHp, 80); v.hp = v.maxHp * 0.7; v.morale = 0.95; v.bold = Math.max(0.6, v.bold); v.style = null; v.w = WEAPONS[v.own || (v.kind === 'archer' ? 'knife' : v.kind)] || WEAPONS.sword; v.wood = 100; v.chips = []; v.darts = 0; v.stuck = ''; v.leak = 0; v.rescued = false; v.slowArm = Math.min(1.42, v.slowArm); v.order = { do: 'follow', t: now }; v.set('stagger', 1.25, now); v.arming = true; v.doing = 'stand'; v.deedDone = true; w.ev('turned', v, { name: v.name });
}
/** The nearest weapon he could pick up. */
export function within(w: World, f: Fighter, r = 1.75): Item | null { let b: Item | null = null, bd = r; for (const i of w.items) { const d = Math.hypot(i.x - f.x, i.z - f.z); if (d < bd && !(f.carry.includes(i.key) && f.w.key === i.key)) { bd = d; b = i; } } return b; }
export const drop = (w: World, key: string, x: number, z: number, y: number, yaw: number, tilt: number, from = -1) => { if (!WEAPONS[key] || key === 'bow') return; w.items.push({ id: w.nextItem++, key, x, z, y, yaw, tilt, from }); if (w.items.length > 60) { const k = w.items.findIndex(i => i.from < 0); w.items.splice(k < 0 ? 0 : k, 1); } };

/** What he starts to do, standing free. Returns whether he does. */
export function begin(w: World, f: Fighter, i: Intent, now: number): boolean {
  const cap = f === w.captain, busy = (d: Doing, dur: number) => { f.set('stagger', dur, now); f.arming = true; f.blocking = false; f.doing = d; f.deedDone = false; f.idleSt = 0; w.ev('doing', f, { what: d }); return true; };
  if (i.finish) { const v = victim(w, f); if (v) return execute(w, f, v, now); }
  if (i.slay) { const v = captive(w, f); if (v) return execute(w, f, v, now, mercyless(f)); }
  if (i.spare) { const v = captive(w, f); if (v && willing(v)) { f.mate = v.id; return busy('dub', 1.75); } }
  if (i.hurl && f.w.key === 'daggers' && f.knives <= 0) { w.ev('noKnife', f); i.hurl = false; }
  if (i.hurl && cap && f.w.key !== 'daggers' && f.w.key !== 'bow' && f.w.key !== 'cross' && f.spent) { w.ev('noThrow', f); i.hurl = false; }
  if (i.hurl && f.w.key !== 'bow' && f.w.key !== 'cross' && f.st > 8) { f.hurl = f.w.key === 'daggers' ? 'knife' : f.w.key; w.start(f, 'shot', 0, now); return true; }
  if (i.take) { const it = within(w, f); if (it) { f.item = it.id; return busy('take', 0.62); } }
  if (i.pluck) { if (f.darts > 0 || f.stuck) return busy('pluck', f.stuck ? 0.95 : 0.78); if (f.binds > 0 && f.hp < f.maxHp * 0.75) return busy('bind', 1.9); }
  if (i.cry && now - f.criedAt > 12) { f.criedAt = now; return busy('cry', 0.95); }
  void cap; return false;
}
/** While he is at it: the moment when the thing is done. */
export function during(w: World, f: Fighter, now: number) {
  if (!f.doing || f.deedDone) return; const p = f.t / Math.max(0.01, f.dur);
  if (f.doing === 'take' && p > 0.46) { f.deedDone = true; const k = w.items.findIndex(i => i.id === f.item), it = w.items[k]; if (!it) return; w.items.splice(k, 1); if (it.key !== 'knife') f.spent = false; if (it.key === 'knife' && f.carry.includes('daggers')) { f.knives = Math.min(KNIVES + 3, f.knives + 1); w.ev('took', f, { key: 'knife', from: it.from, pouch: f.knives }); return; } if (!f.carry.includes(it.key)) f.carry.push(it.key); f.w = WEAPONS[it.key]; f.wood = 100; f.chips = []; f.chain.length = 0; w.ev('took', f, { key: it.key, from: it.from }); }
  if (f.doing === 'pluck' && p > 0.52) { f.deedDone = true; if (f.stuck) { const k = f.stuck; f.stuck = ''; f.spent = false; if (!f.carry.includes(k)) f.carry.push(k); f.w = WEAPONS[k]; f.wood = 100; f.chips = []; w.ev('plucked', f, { key: k }); } else { f.darts--; w.ev('plucked', f, { key: '' }); } f.hp = Math.max(1, f.hp - (f === w.captain ? 3 : 2)); }
  if (f.doing === 'dub') { const v = w.by(f.mate); if (v) { f.yaw = ANGLE(f.yaw + ANGLE(Math.atan2(v.x - f.x, v.z - f.z) - f.yaw) * 0.12); if (v.phase === 'yield') v.yaw = ANGLE(v.yaw + ANGLE(Math.atan2(f.x - v.x, f.z - v.z) - v.yaw) * 0.06); } if (p > 0.66) { f.deedDone = true; if (v && v.phase === 'yield') turn(w, v, now); } }
  if (f.doing === 'span') { const all = f.strung ? 1 : 0, u = all ? SPUN + p * (1 - SPUN) : p; if (u >= SPUN && !f.strung) { f.strung = true; f.dur = Math.max(f.dur, f.t + SPAN * (1 - SPUN)); w.ev('span', f, { what: 'string' }); } if (p > 0.93) { f.deedDone = true; f.loaded = true; w.ev('span', f, { what: 'bolt' }); } }
  if (f.doing === 'bind' && p > 0.88) { f.deedDone = true; f.binds--; f.leak = 0; f.hp = Math.min(f.maxHp, f.hp + 32); w.ev('bound', f, { left: f.binds }); }
  if (f.doing === 'cry' && p > 0.30) { f.deedDone = true; let n = 0; for (const o of w.fighters) { if (o === f || !o.up) continue; const d = w.dist(o, f); if (o.side === f.side && d < 18) { o.morale = Math.min(1, o.morale + 0.3); if (o.fleeing) { o.fleeing = false; n++; } o.st = Math.min(100, o.st + 25); } else if (o.side !== f.side && d < 12) o.morale -= 0.07; } w.feed(f, 14); w.ev('cried', f, { rallied: n }); }
}
/** He puts the crossbow's nose on the ground and his foot in the stirrup, and loads it. If the string is back already, only the bolt is missing. */
export function span(w: World, f: Fighter, now: number) { f.set('stagger', SPAN * (f.strung ? 1 - SPUN : 1) * (f === w.captain ? 1 : 1.25), now); f.arming = true; f.blocking = false; f.doing = 'span'; f.deedDone = false; w.ev('doing', f, { what: 'span' }); }
/** Two men, one death. From here until the end neither has any say in it. */
export function execute(w: World, f: Fighter, v: Fighter, now: number, way = '') {
  const L = f.w.key === 'cross' && !f.loaded ? ['crush'] : WAYS[f.w.key] || WAYS.sword, k = way || L[(f.execN++) % L.length], E = EXECS[k]; f.exec = k; v.exec = k; f.mate = v.id; v.mate = f.id; f.blocking = v.blocking = false; f.set('exec', E.dur, now); v.set('held', E.dur, now); f.deedDone = false; f.chain.length = 0; const had = v.w.shield && !KNELT.includes(k); if (had) v.w = { ...v.w, shield: false }; w.ev('exec', f, { on: v.id, way: k, name: E.name, shield: had }); return true;
}
/** The two are drawn together, turned to face each other, and the blow falls when it must. */
export function finishing(w: World, f: Fighter, dt: number, now: number) {
  const v = w.by(f.mate), E = EXECS[f.exec]; if (!v || v.phase !== 'held' && v.phase !== 'dead' || !E) { f.set('free', 0, now); return; }
  const a = Math.atan2(v.x - f.x, v.z - f.z), k = 1 - Math.exp(-(KNELT.includes(f.exec) ? 7 : 14) * dt); f.yaw = ANGLE(f.yaw + ANGLE(a - f.yaw) * k); if (v.phase === 'held') { v.yaw = ANGLE(v.yaw + ANGLE(a + Math.PI - v.yaw) * k); const d = Math.hypot(v.x - f.x, v.z - f.z) || 0.01, e = (E.gap - d) * k; if (f.t < 0.5) { f.x -= Math.sin(a) * e * 0.6; f.z -= Math.cos(a) * e * 0.6; v.x += Math.sin(a) * e * 0.4; v.z += Math.cos(a) * e * 0.4; } }
  for (const [t, k] of E.beats || []) if (f.t >= t && f.t - dt < t) w.ev('execBeat', f, { on: v.id, what: k });
  if (f.exec === 'bash' && f.t > 0.7 && f.t < 1.4) { f.x += Math.sin(f.yaw) * 0.85 * dt; f.z += Math.cos(f.yaw) * 0.85 * dt; }                      // up to where he lies
  if (!f.deedDone && f.t >= E.at) { f.deedDone = true; if (f.exec === 'bolt' || f.exec === 'shot') { f.loaded = f.strung = false; w.ev('loose', f, { to: v.id, pull: 1, bolt: true, near: true }); } w.ev('execHit', f, { on: v.id, way: f.exec }); if (E.part) kill(w, f, v, E, now); }
  if (f.t >= E.dur) { if (v.phase === 'held') kill(w, f, v, E, now); f.set('free', 0, now); f.st = Math.min(100, f.st + 35); if (f === w.captain) f.hp = Math.min(f.maxHp, f.hp + 8); }
}
function kill(w: World, f: Fighter, v: Fighter, E: Exec, now: number) {
  if (!v.archer && WEAPONS[v.w.key]) drop(w, v.w.key, v.x - Math.cos(v.yaw) * 0.7, v.z + Math.sin(v.yaw) * 0.7, 0, v.yaw, 0, v.id); v.hp = 0; v.hurtBy = f.id; f.kills++; const yaw = Math.atan2(v.x - f.x, v.z - f.z); v.kx = Math.sin(yaw) * (f.exec === 'through' ? 2.6 : 1.2); v.kz = Math.cos(yaw) * (f.exec === 'through' ? 2.6 : 1.2); v.set('dead', 9, now); if (E.part) { v.lost.push(E.part); w.ev('sever', v, { part: E.part, by: f.id, zone: E.part === 'head' ? 1 : 0, kill: true, combo: E.part === 'waist' ? 'Splitter' : 'Headsman' }); } w.ev('die', v, { by: f.id, zone: 0, exec: true }); if (KNELT.includes(f.exec)) w.ev('murder', v, { by: f.id, done: true }); w.feed(f, 22);
  for (const o of w.fighters) if (o.side === v.side && o.up && w.dist(o, v) < 11) o.morale -= 0.09;                                                                     // they have all seen it
}
/** Out of his hand, turning over in the air (a spear does not turn). */
export function hurl(w: World, f: Fighter, now: number) {
  const key = f.hurl, F = FLY[key] || FLY.sword, v = w.by(f.target), g = f.intent.at || (v ? { x: v.x + v.vx * 0.2, y: floor(v.x, v.z) + 1.2, z: v.z + v.vz * 0.2 } : { x: f.x + Math.sin(f.yaw) * 12, y: floor(f.x, f.z) + 0.6, z: f.z + Math.cos(f.yaw) * 12 }), sx = f.x + Math.sin(f.yaw) * 0.55, sz = f.z + Math.cos(f.yaw) * 0.55, sy = floor(f.x, f.z) + 1.72, dx = g.x - sx, dz = g.z - sz, d = Math.max(0.8, Math.hypot(dx, dz)), t = d / F.v, spread = f === w.captain ? 0.004 : 0.02 + 0.02 * (1 - f.bold), a = Math.atan2(dx, dz) + w.rng.gauss() * spread; f.yaw = a;
  w.arrows.push({ id: w.nextId(), x: sx, z: sz, y: sy, vx: Math.sin(a) * F.v, vz: Math.cos(a) * F.v, vy: (g.y - sy) / t + 4.9 * t + w.rng.gauss() * spread * 4, by: f.id, side: f.side, life: 0, dmg: F.dmg, key }); f.hurl = '';
  if (f.w.key === 'daggers' && key === 'knife') { f.knives--; w.ev('hurled', f, { key, next: 'daggers', left: f.knives }); return; }
  if (f === w.captain) { f.spent = true; f.carry = f.carry.filter(k => k !== key); const next = f.carry.find(k => k !== 'bow' && k !== 'cross') || f.carry[0] || 'knife'; f.w = WEAPONS[next]; } else f.w = key === 'spear' ? { ...WEAPONS.sword } : WEAPONS.knife; f.wood = 100; f.chips = []; f.thrown = true; f.chain.length = 0; w.ev('hurled', f, { key, next: f.w.key }); void now;
}
/** A thrown weapon arrives. */
export function arrive(w: World, a: { x: number; z: number; y: number; vx: number; vz: number; by: number; dmg: number; key?: string }, v: Fighter | null, up: number, now: number, plate = false) {
  const key = a.key!, yaw = Math.atan2(a.vx, a.vz), by = w.by(a.by); if (!v) { drop(w, key, a.x, a.z, floor(a.x, a.z), yaw, key === 'spear' ? 1 : w.rng.chance(0.55) ? 1 : 0); w.ev('landed', { id: a.by, x: a.x, z: a.z }, { key }); return; }
  const off = Math.abs(ANGLE(Math.atan2(-a.vx, -a.vz) - v.yaw)), n = Math.hypot(a.vx, a.vz) || 1, nx = a.vx / n, nz = a.vz / n, lie = () => drop(w, key, v.x + nx * 0.7 + w.rng.range(-0.5, 0.5), v.z + nz * 0.7 + w.rng.range(-0.5, 0.5), 0, yaw + w.rng.range(-1, 1), 0);
  if (plate && v.w.shield) { v.st -= 22; v.kx += nx * 3; v.kz += nz * 3; if (batter(w, v, 46 * (WEAPONS[key]?.wreck ?? 1), a.by, 3) === 'broken') v.set('stagger', 1.1, now); else { v.set('stagger', 0.32, now); w.ev('shieldThrown', v, { key, vx: a.vx, vz: a.vz }); } lie(); return; }
  const head = up > 1.50, arm = v.armour[head ? 0 : 3] * (1 - (WEAPONS[key]?.pierce ?? 0)); w.hurt(by, v, a.dmg * (1 - arm * 0.6) * (head ? 1.5 : 1) * (off > 2 ? 1.25 : 1), now); if (by) w.feed(by, 20); v.kx += nx * 4.2; v.kz += nz * 4.2; const T = WEAPONS[key] || WEAPONS.sword, heavy = T.heft > 1.09; if (!v.up && v.phase === 'down' && by === w.captain) { v.set('dead', 9, now); w.ev('die', v, { by: a.by, zone: 0 }); }
  if (v.phase === 'dead' && head && heavy && T.cut > 0 && by === w.captain && !v.lost.includes('head')) { v.lost.push('head'); w.ev('sever', v, { part: 'head', by: a.by, zone: 0, kill: true }); }
  w.ev('thrownHit', v, { key, head, by: a.by, vx: a.vx, vz: a.vz, y: up }); if (v.up) { if (heavy) { v.set('stagger', 1.3, now); v.floored = true; v.chain.length = 0; w.ev('floored', v, { by: a.by, zone: 3 }); } else v.set('stagger', 0.6, now); if (key === 'spear' && !v.stuck) { v.stuck = key; return; } } lie();
}
