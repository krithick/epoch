// The storming of the castle. A ram under its roof is pushed to the gate and swung until the doors give way; ladders are carried to the wall, set up and climbed;
// those above throw stones, push the ladders off and fight for the gallery; and whoever gets down into the yard can open the gate from within.
// Either side can be the one outside: `att` says who attacks. When it is Ranulf, `hold.ts` leads both his assaults and our garrison.
import { type Fighter, type World } from './core';
import type { Company, Soldier } from './host';
import { batter } from './shield';
import { GATE, RAM, SITES, WALK, floor, gallery, gaps, ground, raised, within } from './map';
import type { War } from './war';

type P = { x: number; z: number };
export interface Ladder { id: number; side: 0 | 1; /** Where it stands or will stand against the wall. */ lx: number; x: number; z: number; yaw: number; state: 'stack' | 'carried' | 'raising' | 'up' | 'falling' | 'down' | 'broken'; t: number; co: Company | null; path: P[]; push: number; last: number }
export interface Stone { id: number; /** Thrown by the captain. */ mine?: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; /** Where it will come down, and after how long. */ tx: number; tz: number; T: number }
export const FOOT = 94.85, STACK: P = { x: 9.4, z: 71 }, RAM_AT: P = { x: 4.6, z: 73.5 }, SEATS: [number, number][] = [[-0.62, 1.5], [0.62, 1.5], [-0.62, 0.5], [0.62, 0.5], [-0.62, -0.5], [0.62, -0.5], [-0.62, -1.5], [0.62, -1.5]], GRIPS: [number, number][] = [[-0.42, 1.7], [0.42, -1.7], [0.42, 1.7], [-0.42, -1.7]];
const NEAR: P[] = [{ x: 4.6, z: 73.5 }, { x: 3.6, z: 82 }, { x: 2.1, z: 89 }, { x: 2, z: 94.05 }], FAR: P[] = [{ x: 5, z: 52 }, ...NEAR], OVER = 0.75, SWING = 2.7, LEVER: P = { x: 2, z: 99.1 };
const hyp = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Seconds on the rungs. */
export const CLIMB = 4.3;
/** Where a climber is: `t` seconds after his foot left the ground, at a pace of one. Up the rungs, and then over the battlement. */
export function rung(lx: number, t: number): { x: number; y: number; z: number; over: number } {
  const g = ground(lx, FOOT), top = WALK.y - 0.35; if (t < CLIMB) { const u = Math.max(0, t / CLIMB); return { x: lx, z: 94.62 + 1.30 * u, y: g + (top - g) * u, over: 0 }; }
  const o = clamp((t - CLIMB) / OVER), e = o * o * (3 - 2 * o); return { x: lx, z: 95.92 + 1.75 * e, y: top + (WALK.y - top) * e + Math.sin(o * Math.PI) * 0.62, over: Math.max(0.001, o) };
}
export const CLIMB_TIME = CLIMB + OVER;

export const AT_LEVER = LEVER;
export class Siege {
  ladders: Ladder[] = []; stones: Stone[] = []; private nextStone = 1; ram = { ...RAM_AT, yaw: 0, s: 0, state: 'idle' as 'idle' | 'rolling' | 'gate' | 'through' | 'done' | 'away', /** What it can still take, and how long it goes on burning. */ hp: 100, fire: 0, co: null as Company | null, crew: [] as (Soldier | null)[], n: 0, /** Where the log is in its swing: 0 to 1, struck at 1. */ sw: 0, moving: 0, hits: 0, roof: 0 };
  max: number; /** Broken or opened: 0 shut, 1 swung open, 2 in pieces. */ opened: 0 | 1 | 2 = 0; private lever = 0; private slow = 0; private manned = false; private told = new Set<string>(); private aloft = 0; private turnT = 0; private lastT = 0; begun = false; /** Who attacks. */ att: 0 | 1; private track: P[]; private long: number; /** How much of a blow gets through to the doors, when men lean against them. */ brace = 1;
  constructor(public war: War) {
    const s = war.s; this.att = s.hold ? 1 : 0; this.track = this.att ? FAR : NEAR; this.long = this.track.reduce((n, p, i) => n + (i ? hyp(p, this.track[i - 1]) : 0), 0); if (this.att) this.ram.state = 'away'; this.max = 190 + 30 * s.round; s.gate ??= this.max; for (let i = 0; i < 6; i++) this.ladders.push({ id: i, side: 0, lx: 0, x: STACK.x + (i % 3) * 0.75, z: STACK.z - Math.floor(i / 3) * 0.3, yaw: 0, state: 'stack', t: 0, co: null, path: [], push: 0, last: 9 }); this.ram.crew = SEATS.map(() => null); RAM.on = false; if (s.breach) { this.opened = 2; this.ram.state = 'done'; }
    if (this.ready && !this.att) this.park();
  }
  get w(): World { return this.war.w; }
  get hp() { return this.war.s.gate!; }
  /** Three places are free: the engines stand before the castle. */
  get ready() { return !!this.war.b.valley?.open || !!this.war.s.opened; }
  /** The gate still holds, or the fight for the castle is not over. */
  get standing() { return this.war.hold ? !this.war.hold.ended : !this.war.s.free.includes('keep'); }
  get shut() { return !this.opened; }
  private park() { RAM.x = this.ram.x; RAM.z = this.ram.z; RAM.yaw = this.ram.yaw; RAM.on = true; }
  private ev(what: string, p: P, more: object = {}) { this.w.ev('siege', { id: -1, x: p.x, z: p.z }, { what, ...more }); }
  private once(k: string, text: string) { if (this.told.has(k)) return; this.told.add(k); this.war.tell(text, null, true); }
  /** Those of the attackers who are on the wall or in the yard. */
  inside() { return this.war.men.filter(m => m.side === this.att && m.up && m.job !== 'climb' && within(m.x, m.z)); }

  // ---------- orders ----------
  /** A company is told to take the ram, or to bring ladders to the wall (near `x`, if somebody pointed). */
  order(c: Company, task: 'ram' | 'ladders', x?: number): boolean {
    if (!this.ready || !c.fit || c.side !== this.att) return false; if (task === 'ram') { if (this.opened || this.ram.state === 'done' || this.ram.state === 'away') return false; if (this.ram.co && this.ram.co !== c) this.war.release(this.ram.co); this.war.release(c); this.ram.co = c; if (this.ram.state === 'idle') this.ram.state = 'rolling'; c.task = 'ram'; c.order = 'move'; c.to = null; c.column = false; c.post = ''; this.begun = true; return true; }
    const have = this.ladders.filter(l => l.co === c && l.state !== 'broken'), free = this.ladders.filter(l => !l.co && l.state !== 'broken').sort((a, b) => (a.state === 'up' ? 0 : a.state === 'down' ? 1 : 2) - (b.state === 'up' ? 0 : b.state === 'down' ? 1 : 2)), want = c.alive >= 9 ? 2 : 1; this.war.release(c, true); c.task = 'ladders'; c.order = 'move'; c.to = null; c.column = false; c.post = ''; this.begun = true;
    const other = this.ladders.filter(l => l.co && l.co !== c), side: 0 | 1 = x !== undefined ? (x < GATE.x ? 0 : 1) : other.length ? (other[0].side ? 0 : 1) : c.middle().x < GATE.x + 1 ? 0 : 1; const G = gaps(side).filter(g => Math.abs(g - GATE.x) > 6), taken = this.ladders.filter(l => l.lx && l.co !== c && l.state !== 'stack' && l.state !== 'broken').map(l => l.lx); const aim = x ?? (side ? 11.5 : -8.5);
    while (have.length < want && free.length) have.push(free.shift()!); let nth = 0; for (const l of have.slice(0, want)) { if (l.state === 'up' && l.co === c) continue; if (this.att && l.state === 'stack') { const m = c.middle(); l.x = m.x + (nth++ ? 1.6 : -1.6); l.z = m.z + 1; l.yaw = 0; } if (l.state === 'up') { l.co = c; taken.push(l.lx); continue; } let b = G[0], bs = 1e9; for (const g of G) { let q = Math.abs(g - aim); for (const t of taken) if (Math.abs(t - g) < 3) q += 30; if (q < bs) { bs = q; b = g; } } taken.push(b); l.co = c; l.side = side; l.lx = b; if (l.state === 'stack' || l.state === 'down') { l.state = 'carried'; l.t = 0; l.path = this.war.w.map.path(l.x, l.z, b, FOOT - 3.5).concat([{ x: b, z: FOOT }]); } }
    return have.length > 0;
  }
  /** The company does something else now. Whoever is on a ladder goes on up. */
  drop(c: Company, keep = false) { if (this.ram.co === c) { this.ram.co = null; this.ram.crew.fill(null); if (this.ram.state === 'rolling' || this.ram.state === 'gate') this.ram.sw = 0; } if (!keep) for (const l of this.ladders) if (l.co === c) { l.co = null; if (l.state === 'carried') { l.state = 'down'; l.t = 0; } } for (const m of c.men) if (m.job && m.job !== 'climb') m.job = ''; }
  /** Where a man of a company with such a task belongs. */
  place(c: Company, m: Soldier): P {
    if (within(m.x, m.z)) { if (this.shut) { const k = m.id % 5; return { x: LEVER.x + (k - 2) * 0.8, z: LEVER.z + (m.id % 3) * 0.9 }; } const e = this.war.closest(m); return e ? { x: e.x, z: e.z } : { x: SITES.keep.x, z: SITES.keep.z - 8 }; }
    if (c.task === 'ram') { const r = Math.floor(m.slot / 6), k = m.slot % 6 - 2.5, s = Math.sin(this.ram.yaw), o = Math.cos(this.ram.yaw), b = -4.4 - r * 1.25; return { x: this.ram.x + k * 1.0 * o + b * s, z: this.ram.z - k * 1.0 * s + b * o }; }
    const L = this.ladders.filter(l => l.co === c && l.state !== 'broken'); if (!L.length) return { x: m.x, z: m.z }; const l = L[m.id % L.length], q = m.slot >> 1; if (l.state === 'carried') return { x: l.x + ((q % 4) - 1.5) * 1.1, z: l.z - 4 - Math.floor(q / 4) * 1.2 }; return { x: l.lx + ((q % 4) - 1.5) * 0.95, z: FOOT - 1.1 - Math.floor(q / 4) * 1.1 };
  }

  // ---------- the clock ----------
  tick(dt: number) {
    if (!this.standing || !this.ready) return; const W = this.war, cap = W.b.cap, K = W.cos.filter(c => c.from === 'keep'); if (!RAM.on && this.ram.state !== 'done' && this.ram.state !== 'away') this.park(); const far = hyp(cap, GATE) > 100; if (far) return;
    this.rolling(dt); for (const l of this.ladders) this.ladder(l, dt); this.cover(dt); this.fly(dt); this.gate(dt); if ((this.slow -= dt) <= 0) { this.slow = 0.4; if (this.att) this.war.hold!.guards(); else { if (!this.manned && K.some(c => !c.asleep)) this.man(K); this.defend(K); this.mates(); } this.fill(); this.wrap(); }
  }
  /** The ram: as fast as there are hands, and at the gate a swing every few seconds. */
  private rolling(dt: number) {
    const R = this.ram, cap = this.w.captain!; if (R.state === 'idle' || R.state === 'done' || R.state === 'away') return; const helping = !this.att && cap.phase === 'heave'; let n = 0; R.crew.forEach((m, i) => { if (!m) return; if (!m.up || m.job !== 'crew') { R.crew[i] = null; return; } if (hyp(m, this.seat(i)) < 0.5) n++; }); R.n = n; const hands = n + (helping ? 2.5 : 0); R.moving = 0;
    if (R.state === 'rolling') { const v = hands < 1.5 ? 0 : 1.0 * clamp(hands / 7, 0.2, 1); R.moving = v; if (R.fire > 0) { this.burning(dt); return; } if (v) { R.s += v * dt; this.along(R.s); if (R.s >= this.long - 0.01) { R.state = 'gate'; R.sw = 0; this.ev('atGate', R); this.once('atgate' + (this.att ? this.war.hold!.wave : ''), this.att ? 'Their ram is at the gate!' : 'The ram is at the gate!'); } } return; }
    if (R.state === 'gate') { if (R.fire > 0) { this.burning(dt); return; } if (this.opened) { R.state = 'through'; return; } if (hands < 1.5) { R.sw = Math.max(0, R.sw - dt); return; } R.sw += dt / (SWING * (1.5 - 0.5 * clamp(hands / 8))); if (R.sw >= 1) { R.sw = 0; R.hits++; const dmg = (3.5 + hands * 1.0) * this.brace, s = this.war.s, was = s.gate!; s.gate = Math.max(0, was - dmg); this.ev('ram', { x: GATE.x, z: GATE.z }, { hp: s.gate / this.max, n: R.hits }); if (was > this.max * 0.6 && s.gate <= this.max * 0.6) this.war.tell(this.att ? 'The doors are splitting! Somebody lean on them!' : 'The doors are splitting!', null, true); if (was > this.max * 0.25 && s.gate <= this.max * 0.25) this.war.tell(this.att ? 'The gate will not hold much longer!' : 'One or two more! It is giving way!', null, true); if (s.gate <= 0) this.breach(2); } return; }
    // through the broken doors and into the yard, out of the way of those behind
    R.moving = 2.4; R.z = Math.min(103.2, R.z + 2.4 * dt); R.x = 2; RAM.x = R.x; RAM.z = R.z; for (const m of this.war.men) if (m.side !== this.att && m.up && Math.abs(m.x - R.x) < 1.5 && m.z > R.z && m.z < R.z + 3.2) { m.z = R.z + 3.3; if (m.act !== 'hit') { m.act = 'hit'; m.t = 0; m.k = 0; m.done = true; } } if (cap.phase === 'heave') cap.set('free', 0, this.w.time); if (this.att && cap.up && !cap.floored && cap.alt === null && Math.abs(cap.x - R.x) < 1.6 && cap.z > R.z && cap.z < R.z + 3.4) { cap.blocking = false; cap.set('stagger', 1.1, this.w.time); cap.floored = true; cap.kz += 5; this.w.hurt(null, cap, 12, this.w.time); this.w.ev('floored', cap, { by: -1, zone: 0 }); } if (R.z >= 103.2) { R.state = 'done'; const c = R.co; this.w.map.wreck(R.x, R.z); if (c) { this.war.release(c); this.war.give(c, 'charge'); } }
  }
  private along(s: number) { const R = this.ram; const T = this.track; let i = 1, d = 0; for (; i < T.length; i++) { const l = hyp(T[i], T[i - 1]); if (s <= d + l || i === T.length - 1) { const u = clamp((s - d) / l), a = T[i - 1], b = T[i]; R.x = a.x + (b.x - a.x) * u; R.z = a.z + (b.z - a.z) * u; const want = Math.atan2(b.x - a.x, b.z - a.z); R.yaw += (want - R.yaw) * 0.04; break; } d += l; } RAM.x = R.x; RAM.z = R.z; RAM.yaw = R.yaw; }
  /** Burning pitch on the roof: whoever is under it runs, and the beams go. */
  private burning(dt: number) {
    const R = this.ram, W = this.war; R.fire -= dt; R.hp -= dt * 8.5; R.sw = Math.max(0, R.sw - dt); if (R.co) { const c = R.co; R.co = null; R.crew.fill(null); W.release(c); W.give(c, 'back'); }
    if (R.hp > 0) return; R.state = 'done'; R.fire = 0; RAM.on = false; this.ev('ramGone', R); W.tell('The ram is burning up! That one will not come back!', null, true); for (const c of W.cos) if (c.side === this.att && c.fit) c.morale -= 0.08; else if (c.side !== this.att && c.fit) c.morale = Math.min(1, c.morale + 0.12);
  }
  /** A new ram at the far end of the road, for the next assault. */
  bring() { const R = this.ram; R.s = 0; R.state = 'idle'; R.hp = 100; R.fire = 0; R.sw = 0; R.co = null; R.crew.fill(null); R.x = this.track[0].x; R.z = this.track[0].z; R.yaw = Math.atan2(this.track[1].x - R.x, this.track[1].z - R.z); this.park(); }
  sendAway() { const R = this.ram; if (R.co) this.war.release(R.co); R.state = 'away'; R.co = null; R.crew.fill(null); R.fire = 0; RAM.on = false; }
  /** The gap is closed again with beams. */
  mend(to: number) { const s = this.war.s; if (this.opened) { this.opened = 0; s.breach = false; this.lever = 0; this.w.map.gate(false); } s.gate = Math.max(s.gate!, to); }
  seat(i: number): P { const R = this.ram, [a, b] = SEATS[i], s = Math.sin(R.yaw), o = Math.cos(R.yaw), k = R.state === 'gate' ? this.heft() * 0.55 : 0; return { x: R.x + a * o + (b + k) * s, z: R.z - a * s + (b + k) * o }; }
  /** How far the log hangs back or forward: back slowly, forward with a crash. */
  heft() { const u = this.ram.sw; return u < 0.12 ? 0 : u < 0.78 ? -0.95 * Math.sin((u - 0.12) / 0.66 * Math.PI / 2) : -0.95 * Math.cos((u - 0.78) / 0.22 * Math.PI / 2); }
  breach(how: 1 | 2) { if (this.opened) return; this.opened = how; const s = this.war.s; s.breach = true; s.gate = 0; this.w.map.gate(true); this.ev(how === 2 ? 'breach' : 'gateOpen', { x: GATE.x, z: GATE.z }); this.war.tell(this.att ? how === 2 ? 'The gate is down! They are coming in!' : 'They have opened the gate from inside!' : how === 2 ? 'The gate is down! Into the castle!' : 'The gate is open! Into the castle!', null, true); for (const c of this.war.cos) if (c.side !== this.att && (c.from === 'keep' || !c.side)) c.morale -= 0.12; else if (c.side === this.att && c.fit) c.morale = Math.min(1, c.morale + 0.2); if (this.ram.state === 'rolling') { this.ram.state = 'idle'; const c = this.ram.co; if (c) { this.war.release(c); this.war.give(c, 'charge'); } } if (!this.att) this.war.rejoin(); }

  // ---------- ladders ----------
  private crewOf(l: Ladder) { return this.war.men.filter(m => m.job === 'carry' && m.lad === l && m.up); }
  private ladder(l: Ladder, dt: number) {
    const W = this.war; l.t += dt; l.last += dt; if (l.state === 'stack' || l.state === 'broken' || l.state === 'down' && !l.co) return;
    if (l.state === 'carried') { const near = this.crewOf(l).filter(m => hyp(m, this.grip(l, m.seat)) < 0.7).length; if (!near) return; const p = l.path[0]; if (!p) { this.stand(l); return; } const d = hyp(p, l), v = (near > 2 ? 2.5 : near > 1 ? 2.0 : 0.9) * dt; if (d < 0.25) { l.path.shift(); if (!l.path.length) this.stand(l); return; } l.x += (p.x - l.x) / d * Math.min(d, v); l.z += (p.z - l.z) / d * Math.min(d, v); const a = Math.atan2(p.x - l.x, p.z - l.z); let q = a - l.yaw; while (q > Math.PI) q -= 6.2832; while (q < -Math.PI) q += 6.2832; l.yaw += clamp(q, -1.6 * dt, 1.6 * dt); return; }
    if (l.state === 'raising') { l.x = l.lx; l.z = FOOT; l.yaw = 0; if (l.t > 1.7) { l.state = 'up'; l.t = 0; l.push = 0; l.last = 9; for (const m of this.crewOf(l)) { m.job = ''; m.lad = null; } this.ev('ladderUp', l, { side: l.side }); this.once('up' + (this.att ? this.war.hold!.wave : ''), this.att ? 'A ladder is against the wall! Push it off!' : 'A ladder is up! Climb!'); } return; }
    if (l.state === 'falling') { if (l.t > 1.05) { l.state = W.b.rng.next() < 0.3 ? 'broken' : 'down'; l.t = 0; l.z = FOOT; this.ev('ladderDown', l, { broken: l.state === 'broken' }); if (l.state === 'broken') { const c = l.co; l.co = null; if (c?.task === 'ladders' && !this.ladders.some(q => q.co === c)) this.order(c, 'ladders', l.lx); } } return; }
    if (l.state === 'down') { if (l.t > 4 && l.co) { const near = W.men.filter(m => m.co === l.co && m.up && !m.real && !m.job && !within(m.x, m.z) && hyp(m, l) < 7).slice(0, 2); if (near.length > 1) { near.forEach((m, i) => { m.job = 'carry'; m.lad = l; m.seat = i; }); this.stand(l); } } return; }
    // up: does anybody push it off?
    let high = false, on = false, load = 0; for (const m of W.men) if (m.up && m.job === 'climb' && m.lad === l) { load++; if (m.jobT > CLIMB * 0.3) high = true; } const cap = this.w.captain!; if (cap.phase === 'climb' && cap.lad === l) high = true; for (const f of this.w.fighters) if (f.phase === 'climb' && f.lad === l) high = true; const top = { x: l.lx, z: 97.7 }; let hands = 0; for (const m of W.men) { if (!m.up || Math.abs(m.x - top.x) > 3.6 || raised(m.x, m.z) < 3) continue; if (m.side === this.att && m.job !== 'climb') on = true; else if (m.side !== this.att && hyp(m, top) < 1.9 && !m.foe) hands++; } for (const f of this.w.fighters) if (f.up && f.side === this.att && f.phase !== 'climb' && raised(f.x, f.z) > 3 && Math.abs(f.x - top.x) < 3.6) on = true;
    const me = this.att && cap.phase === 'heave' && cap.lad === l; l.push = me ? l.push + dt * 2.5 / (1 + 0.45 * load) * (hands ? 1.2 : 1) : hands && !high && !on ? l.push + dt * Math.min(1.3, 0.35 + hands * 0.22) : Math.max(0, l.push - dt); if (l.push > 3.6) { if (me) { cap.lad = null; cap.set('free', 0, this.w.time); this.w.feed(cap, 12 + load * 9); this.war.hold!.pushed++; } l.state = 'falling'; l.t = 0; l.push = 0; this.ev('ladderPush', l, { mine: !!me, n: load }); if (!me) W.tell(this.att ? 'Our men have pushed a ladder off!' : 'They have pushed a ladder off!', null, true); for (const m of W.men) if (m.job === 'climb' && m.lad === l) { const p = rung(l.lx, m.jobT); m.job = ''; m.lad = null; if (W.b.rng.next() < 0.5) this.plunge(m, p.x, 93.2, p.y); else { m.alt = null; m.z = FOOT - 1.4; W.wound(m, 45, 0, false); } } for (const f of this.w.fighters) if (f.phase === 'climb' && f.lad === l) this.shaken(f, 18); }
  }
  private stand(l: Ladder) { l.state = 'raising'; l.t = 0; l.x = l.lx; l.z = FOOT; l.yaw = 0; }
  grip(l: Ladder, i: number): P { if (l.state === 'raising') return { x: l.lx + (i % 2 ? 0.55 : -0.55), z: FOOT - 0.55 - (i >> 1) * 0.8 }; const [a, b] = GRIPS[i % 4], s = Math.sin(l.yaw), o = Math.cos(l.yaw); return { x: l.x + a * o + b * s, z: l.z - a * s + b * o }; }
  /** Every place at the ram and at the ladders is taken by the nearest man who is free. */
  private fill() {
    const W = this.war, R = this.ram, free = (c: Company, p: P, far: number) => { let b: Soldier | null = null, bd = far; for (const m of c.men) if (m.up && !m.real && !m.job && !m.head && !within(m.x, m.z)) { const d = hyp(m, p); if (d < bd) { bd = d; b = m; } } return b; };
    if (R.co && (R.state === 'rolling' || R.state === 'gate')) { if (!R.co.fit) { this.war.release(R.co); } else for (let i = 0; i < SEATS.length; i++) if (!R.crew[i]) { const m = free(R.co, this.seat(i), 60); if (m) { R.crew[i] = m; m.job = 'crew'; m.seat = i; m.foe = null; } } }
    for (const l of this.ladders) if (l.co && l.state === 'carried') { if (!l.co.fit) { l.co = null; l.state = 'down'; l.t = 0; continue; } const C = this.crewOf(l), need = l.co.alive > 7 ? 4 : 2; for (let i = 0; i < need; i++) if (!C.some(m => m.seat === i)) { const m = free(l.co, l, 90); if (m) { m.job = 'carry'; m.lad = l; m.seat = i; m.foe = null; } } } void W;
  }

  // ---------- one man at work ----------
  /** True if he is at work here, and does nothing else. */
  work(m: Soldier, dt: number): boolean {
    const W = this.war, w = this.w; m.jobT += dt; if (m.job === 'stone') { if (m.jobT > 0.62 && !m.done) { m.done = true; this.hurl(m); } if (m.jobT > 1.3) m.job = ''; m.vx = m.vz = 0; return true; }
    if (m.job === 'climb') { const l = m.lad as Ladder; const p = rung(l.lx, m.jobT); m.x = p.x; m.z = p.z; m.palt = m.alt; m.alt = p.y; m.yaw = 0; m.vx = 0; m.vz = 0.2; if (m.jobT >= CLIMB_TIME) { m.job = ''; m.lad = null; m.alt = m.palt = null; m.thinkT = 0; m.cool = 0.2; for (const o of W.men) if (o.side !== m.side && o.up && !o.real && hyp(o, m) < 1.5 && raised(o.x, o.z) > 3) { o.act = 'hit'; o.t = 0; o.k = 0; o.done = true; o.vz += 1.6; break; } } return true; }
    let p: P, face: number; if (m.job === 'crew') { p = this.seat(m.seat); face = this.ram.yaw; if (this.ram.crew[m.seat] !== m) { m.job = ''; return false; } } else { const l = m.lad as Ladder; if (!l || (l.state !== 'carried' && l.state !== 'raising')) { m.job = ''; m.lad = null; return false; } p = this.grip(l, m.seat); face = l.state === 'raising' ? 0 : l.yaw; }
    if (m.act === 'hit') { m.vx = m.vz = 0; if (m.t > 0.55) m.act = ''; return true; } const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz), at = d < 0.55, sp = at ? Math.min(d * 9, 3.2) : 4.6; const vx = d > 0.02 ? dx / d * sp : 0, vz = d > 0.02 ? dz / d * sp : 0, a = 1 - Math.exp(-(at ? 14 : 6) * dt); m.vx += (vx - m.vx) * a; m.vz += (vz - m.vz) * a; m.x += m.vx * dt; m.z += m.vz * dt; if (!at) { if (m.job !== 'crew' || d > 9) w.map.resolve(m, 0.3); face = Math.atan2(dx, dz); } m.fast = 0; let q = face - m.yaw; while (q > Math.PI) q -= 6.2832; while (q < -Math.PI) q += 6.2832; m.yaw += clamp(q, -7 * dt, 7 * dt); return true;
  }
  /** What a man with ladders thinks: outside he waits his turn, inside he fights his way to the gate. */
  mind(m: Soldier) {
    const W = this.war, c = m.co, inn = within(m.x, m.z); let b: Soldier | null = null, bs = 1e9; m.sees = 99; for (const o of W.men) { if (o.side === m.side || !o.up || o.co.asleep || o.job === 'climb') continue; const d = W.apart(o, m); if (d < m.sees) m.sees = d; if (d > (inn ? 7 : 4.5) || within(o.x, o.z) !== inn) continue; const s = d + (o === m.foe ? -1.1 : Math.max(0, o.load - 1) * 1.3); if (s < bs) { bs = s; b = o; } } m.foe = b; W.way(m); if (inn || b || c.task !== 'ladders' || m.act) return;
    for (const l of this.ladders) if (l.co === c && l.state === 'up' && l.last > 1.45 && hyp(m, { x: l.lx, z: FOOT - 0.9 }) < 1.5) { m.job = 'climb'; m.jobT = 0; m.lad = l; m.foe = null; m.way = null; m.palt = m.alt = ground(l.lx, FOOT); l.last = 0; return; }
  }
  /** Down from the wall, and that is the end of him. */
  plunge(m: Soldier, x: number, z: number, y: number) { m.job = ''; m.alt = m.palt = y; m.drop = 0; m.x = m.px = x; m.z = m.pz = z; if (!m.dead) { m.dead = true; m.co.lost++; m.act = 'die'; m.t = 0; m.k = this.war.b.rng.int(3); m.foe = null; m.vx = m.vz = 0; this.war.noise('die', m, m.id); } }
  sink(m: Soldier, dt: number) { m.palt = m.alt; m.drop += 9.8 * dt; m.alt! -= m.drop * dt; const g = floor(m.x, m.z); if (m.alt! <= g) { m.alt = m.palt = null; if (m.drop > 4) this.ev('thud', m); m.drop = 0; } }

  // ---------- full fighters ----------
  /** The ladder a fighter could climb from where he stands. */
  at(f: P): Ladder | null { if (this.att) return null; for (const l of this.ladders) if (l.state === 'up' && hyp(f, { x: l.lx, z: FOOT - 0.6 }) < 1.6) return l; return null; }
  /** May he lend a hand at the ram? */
  handy(f: P) { const R = this.ram; if (this.att || !this.ready || this.opened || R.state === 'done' || R.state === 'through' || within(f.x, f.z)) return false; const s = Math.sin(R.yaw), o = Math.cos(R.yaw), dx = f.x - R.x, dz = f.z - R.z, u = dx * o - dz * s, v = dx * s + dz * o; return Math.abs(u) < 2.1 && v > -3.9 && v < 2.6; }
  mount(f: Fighter, now: number) { if (this.att) return f === this.w.captain && this.war.hold!.deed(f, now); const l = this.at(f); if (!l) return false; f.lad = l; f.blocking = false; f.set('climb', CLIMB_TIME, now); f.vx = f.vz = f.kx = f.kz = 0; l.last = 0; l.push = 0; this.w.ev('climb', f); return true; }
  heave(f: Fighter, now: number) { if (this.att || !this.handy(f)) return false; f.blocking = false; f.set('heave', 1e9, now); if (this.ram.state === 'idle') { this.ram.state = 'rolling'; this.begun = true; } this.w.ev('heave', f); return true; }
  /** Climbing, or with a shoulder to the ram. */
  body(f: Fighter, dt: number, now: number) {
    const i = f.intent; f.vx = f.vz = 0; if (f.phase === 'heave' && this.att) { this.war.hold!.lean(f, dt, now); return; } if (f.phase === 'heave') { const R = this.ram; if (!this.handyNow() || Math.hypot(i.mx, i.mz) > 0.5 && f.t > 0.5 || i.block || i.strike || i.dodge) { f.set('free', 0, now); return; } const s = Math.sin(R.yaw), o = Math.cos(R.yaw), k = R.state === 'gate' ? this.heft() * 0.4 : 0, x = R.x + (-2.95 + k) * s, z = R.z + (-2.95 + k) * o, a = 1 - Math.exp(-7 * dt), ox = f.x, oz = f.z; f.x += (x - f.x) * a; f.z += (z - f.z) * a; f.vx = (f.x - ox) / dt; f.vz = (f.z - oz) / dt; let q = R.yaw - f.yaw; while (q > Math.PI) q -= 6.2832; while (q < -Math.PI) q += 6.2832; f.yaw += clamp(q, -6 * dt, 6 * dt); return; }
    const l = f.lad as Ladder | null; if (!l || l.state !== 'up' && l.state !== 'falling') { f.alt = f.palt = null; f.set('free', 0, now); return; } if (f === this.w.captain) f.t += dt * 0.32; const p = rung(l.lx, f.t); f.x = p.x; f.z = p.z; f.palt = f.alt; f.alt = p.y; f.yaw = 0; l.last = Math.min(l.last, 0.6); if (f.t < CLIMB_TIME) return;
    f.alt = f.palt = null; f.lad = null; f.set('free', 0, now); f.grace = now + 1.2; f.vz = 1.5; this.w.ev('overtop', f); const cap = f === this.w.captain; for (const o of this.w.fighters) if (o.side !== f.side && o.up && this.w.dist(o, f) < 2.3) { o.blocking = false; o.set('stagger', cap ? 0.9 : 0.5, now); o.kz += 3.2; } let n = cap ? 4 : 1; for (const o of this.war.men) if (n && o.side !== f.side && o.up && !o.real && this.war.apart(o, f) < 2.3) { n--; o.act = 'hit'; o.t = 0; o.k = 1; o.done = true; o.vz += 2.4; }
  }
  private handyNow() { return !this.opened && (this.ram.state === 'rolling' || this.ram.state === 'gate'); }
  /** A stone or a falling ladder catches him while he climbs. */
  private shaken(f: Fighter, dmg: number) { const w = this.w; f.alt = f.palt = null; f.lad = null; f.z = FOOT - 1.3; f.set('stagger', 1.2, w.time); f.floored = true; w.hurt(null, f, dmg, w.time); w.ev('floored', f, { by: -1, zone: 0 }); }

  // ---------- those who hold the castle ----------
  /** Every man to his post: bows behind the battlements, swords behind them, spears before the gate, axes with Ranulf. */
  man(K: Company[]) {
    if (!K.length) return; this.manned = true; const S = SITES.keep; for (const c of K) { if (!c.alive || c.raid) continue; c.to = null; c.column = false; c.path = []; c.home = { x: S.x, z: S.z + 7.4 }; if (c.kind === 'bow' || c.kind === 'sword') { c.spots = new Map(); c.men.filter(m => m.up).forEach((m, i) => { const q = WALK.sides[i % 2], n = Math.ceil(c.alive / 2), k = i >> 1, a = q.x0 + 1.1, b = q.x1 - 1.1; if (c.kind === 'bow') { const G = gaps((i % 2) as 0 | 1); c.spots!.set(m.id, { x: G[Math.round((k + 0.5) / n * (G.length - 1))], z: 97.2 }); } else c.spots!.set(m.id, { x: a + (b - a) * (k + 0.5) / n, z: 98.6 }); }); c.order = 'hold'; } else { c.spots = null; c.x = S.x + (c.kind === 'axe' ? 0 : 0); c.z = c.kind === 'axe' ? 110.5 : 105.4; c.files = c.kind === 'axe' ? 5 : 7; c.keep = { x: c.x, z: c.z, face: Math.PI }; c.order = c.kind === 'spear' ? 'wall' : 'hold'; } c.face = Math.PI; for (const m of c.men) if (m.up && !m.real) { m.thinkT = 0; } if (hyp(this.war.b.cap, GATE) > 40 || c.men.some(m => m.up && !within(m.x, m.z))) this.war.settleIn(c); }
  }
  private defend(K: Company[]) {
    const W = this.war, cap = this.w.captain!, live = K.filter(c => c.fit && !c.asleep && !c.raid); if (!live.length) return; if (hyp(cap, GATE) < 46 || W.cos.some(c => !c.side && c.fit && !c.asleep && hyp(c.middle(), GATE) < 34)) { if (W.rouse('keep')) { W.noise('horn', GATE); this.once('seen', 'They are manning the walls!'); } }
    const ups = [0, 1].map(s => this.ladders.filter(l => l.side === s && (l.state === 'up' || l.state === 'raising'))), aloft = [0, 0]; for (const m of this.inside()) { const g = gallery(m.x, m.z); if (g >= 0) aloft[g]++; } if (raised(cap.x, cap.z) > 3) aloft[Math.max(0, gallery(cap.x, cap.z))] += 3; const yard = this.inside().filter(m => raised(m.x, m.z) < 1).length + (within(cap.x, cap.z) && raised(cap.x, cap.z) < 1 ? 2 : 0);
    for (const c of live) {
      if (c.spots) { // on the wall: swords crowd round the tops of the ladders
        if (c.kind === 'sword') { let n = [0, 0]; for (const m of c.men) { if (!m.up) continue; const p: P | undefined = c.spots.get(m.id); if (!p) continue; const s = p.x < GATE.x ? 0 : 1, L = ups[s]; if (L.length) { const l = L[n[s] % L.length], k = Math.floor(n[s] / L.length); p.x = clamp(l.lx + [0, 0.95, -0.95, 1.9, -1.9, 0.5, -0.5][k % 7], WALK.sides[s].x0 + 0.6, WALK.sides[s].x1 - 0.6); p.z = k < 3 ? 98.0 : 99.3; } n[s]++; } }
        if (this.opened && !aloft[0] && !aloft[1] && yard + 1 > 0 && (c.kind === 'sword' || c.kind === 'axe')) { c.spots = null; W.give(c, 'charge'); }
        // archers do not sit up there for ever when the rest are beaten: they come down and fight
        if (c.kind === 'bow' && this.opened && yard > 0) { if (live.some(k => k.kind !== 'bow')) this.lastT = W.t; else if (W.t - this.lastT > 6) { c.spots = null; W.give(c, 'charge'); this.once('down', 'Their archers are coming down from the wall!'); } } continue; }
      if (c.order === 'charge') { if (!c.prey || !c.prey.fit) W.give(c, 'charge'); continue; }
      if (c.kind === 'axe') { const s = aloft[0] >= aloft[1] ? 0 : 1; if (aloft[s] > 1 && this.shut) { const q = WALK.sides[s]; c.spots = new Map(); c.men.forEach((m, i) => c.spots!.set(m.id, { x: clamp((q.s0 + q.s1) / 2 + ((i % 5) - 2) * 1.0, q.x0 + 0.6, q.x1 - 0.6), z: 98.1 + (i % 2) * 1.2 })); this.once('axes', 'Their axes are running up to the wall!'); continue; } if (yard > 1 || this.opened) W.give(c, 'charge'); }
      if (c.kind === 'spear') { if (this.opened) { if (!this.turnT) this.turnT = W.t; if (W.t - this.turnT > 9 || c.engaged > 0.3) W.give(c, 'charge'); } else if (yard > 3) W.give(c, 'charge'); else if (c.order !== 'wall') W.give(c, 'wall', undefined, Math.PI); }
    }
    // stones, from those who stand above something worth hitting
    const R = this.ram; for (const c of live) for (const m of c.men) { if (!m.up || m.real || m.job || m.act || m.foe || raised(m.x, m.z) < 3 || m.z > 99.2) continue; if (W.b.rng.next() > (m.kind === 'bow' ? 0.022 : 0.050)) continue; if (this.mark(m)) { m.job = 'stone'; m.jobT = 0; m.done = false; m.foe = null; m.yaw = Math.PI; } } void R;
    this.aloft = aloft[0] + aloft[1];
  }
  /** What he would throw his stone at: the ram, a man on a ladder, the captain, or whoever crowds below. */
  mark(m: Soldier): { x: number; y: number; z: number; cap?: boolean } | null {
    const R = this.ram, cap = this.w.captain!; if ((R.state === 'gate' || R.state === 'rolling' && R.z > 88) && Math.abs(m.x - R.x) < 9.5) return { x: R.x + (this.war.b.rng.next() - 0.5) * 1.6, y: ground(R.x, R.z) + 2.3, z: Math.min(94.6, R.z + 1.2) }; for (const o of this.war.men) if (o.job === 'climb' && o.up && o.side === this.att && Math.abs(o.x - m.x) < 2.2 && o.jobT < CLIMB * 0.85) return { x: o.x, y: o.alt! + 1.4, z: o.z }; if (!this.att && cap.up && !(cap.phase === 'climb' && this.w.time < cap.grace) && !within(cap.x, cap.z) && cap.z > 87 && Math.abs(cap.x - m.x) < 6) return { x: cap.x + cap.vx * 0.5, y: floor(cap.x, cap.z) + (cap.alt !== null ? cap.alt - floor(cap.x, cap.z) : 0) + 1, z: cap.z + cap.vz * 0.5, cap: true };
    for (const o of this.war.men) if (o.side === this.att && o.up && o.z > 88 && !within(o.x, o.z) && Math.abs(o.x - m.x) < 4) return { x: o.x, y: floor(o.x, o.z) + 1, z: o.z }; return null;
  }
  private hurl(m: Soldier) { const g = this.mark(m); if (!g) return; const T = Math.max(g.cap ? 1.1 : 0, 0.62 + Math.abs(g.z - m.z) * 0.045), x = m.x, y = WALK.y + 2.15, z = 96.35, r = this.war.b.rng; this.stones.push({ id: this.nextStone++, x, y, z, vx: (g.x - x) / T + r.gauss() * 0.25, vy: (g.y - y) / T + 4.9 * T, vz: (g.z - z) / T + r.gauss() * 0.25, life: 0, tx: g.x, tz: g.z, T }); this.ev('hurl', m); }
  /** The captain has let go of a stone: it is a big one, and well thrown. */
  heavy(f: Fighter, g: { x: number; y: number; z: number }) { const T = 0.55 + Math.hypot(g.z - f.z, g.x - f.x) * 0.045, x = f.x, y = WALK.y + 2.2, z = 96.35; this.stones.push({ id: this.nextStone++, mine: true, x, y, z, vx: (g.x - x) / T, vy: (g.y - y) / T + 4.9 * T, vz: (g.z - z) / T, life: 0, tx: g.x, tz: g.z, T }); this.ev('hurl', f); }
  private coverT = 0;
  /** Whoever stands under the wall holds his shield over his head; and nobody looks at his feet when a stone is coming. */
  private cover(dt: number) {
    const W = this.war, w = this.w; if ((this.coverT -= dt) > 0) return; this.coverT = 0.1; let above = false; for (const m of W.men) if (m.up && m.side !== this.att && !m.co.asleep && raised(m.x, m.z) > 3) { above = true; break; }
    for (const m of W.men) if (m.side === this.att) m.roof = above && m.up && !m.real && !m.co.asleep && m.shield && !m.job && !m.foe && !m.co.broken && m.z > 84 && !within(m.x, m.z) && Math.abs(m.x - GATE.x) < 21 && Math.hypot(m.vx, m.vz) < 2.4;
    for (const f of w.fighters) { if (!f.up || f.side !== this.att || within(f.x, f.z)) continue; for (const s of this.stones) if (s.life < s.T && s.T - s.life < 0.75 && Math.hypot(s.tx - f.x, s.tz - f.z) < 1.4) f.duck = w.time + 0.45; }
  }
  private fly(dt: number) {
    const W = this.war, r = W.b.rng, cap = this.w.captain!; for (const s of this.stones) {
      s.life += dt; const y0 = s.y; s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; s.vy -= 9.8 * dt; if (s.life > 5) continue; const R = this.ram, hit = (p: P, y: number, rad: number) => (p.x - s.x) ** 2 + (p.z - s.z) ** 2 < rad * rad && s.y < y + 1.9 && y0 > y;
      if (this.ready && !this.opened && R.state !== 'done' && R.state !== 'away') { const si = Math.sin(R.yaw), o = Math.cos(R.yaw), dx = s.x - R.x, dz = s.z - R.z, u = dx * o - dz * si, v = dx * si + dz * o, top = ground(R.x, R.z) + 2.65 - Math.abs(u) * 0.75; if (Math.abs(u) < 1.45 && Math.abs(v) < 2.7 && s.y < top && y0 > top - 0.8) { this.ev('roof', s); R.roof = W.t; if (this.att && (R.hp -= s.mine ? 9 : 1.5) <= 0) R.fire = Math.max(R.fire, 0.05); if (r.next() < (s.mine ? 0.8 : 0.30)) { const L = R.crew.filter(m => m && m.up) as Soldier[]; if (L.length) { const m = L[r.int(L.length)]; W.wound(m, 200, 0, false); this.ev('stoneHit', m); } } s.vy = 2.2; s.vx = Math.sign(u || 1) * 2.4; s.vz *= 0.2; s.y = top + 0.1; continue; } }
      let done = false; for (const f of this.w.fighters) if (!done && f.up && f.side === this.att && f.phase !== 'dodge' && hit(f, f.alt ?? floor(f.x, f.z), 0.62)) { done = true; if (f.phase === 'climb') { if (f === cap && f.intent.block && f.w.shield) { this.w.hurt(null, f, 4, this.w.time); f.t = Math.max(0, f.t - 0.25); this.w.ev('stoned', f, { shield: true }); } else if (f === cap && f.t > CLIMB * 0.4) { f.t = Math.max(0, f.t - 0.8); f.grace = this.w.time + 5; this.w.hurt(null, f, 16, this.w.time); this.w.ev('stoned', f); } else this.shaken(f, 22); } else { const up = f.blocking && f.w.shield, arms = f.blocking && !up, big = s.mine ? 1.8 : 1; if (up) { f.st = Math.max(0, f.st - 12 * big); batter(this.w, f, 9 * big, -1, 0); } this.w.hurt(null, f, (up ? 2 : arms ? 13 : 26) * big, this.w.time); this.w.ev('stoned', f, { shield: up, arms }); if (f.up && arms) { f.blocking = false; f.set('stagger', 0.45, this.w.time); } else if (f.up && !up && this.w.time > f.grace) { f.blocking = false; f.set('stagger', 1.1, this.w.time); f.floored = true; this.w.ev('floored', f, { by: -1, zone: 0 }); } } }
      if (!done && s.mine) { let n = 0; for (const m of W.men) if (m.up && !m.real && m.side === this.att && !m.co.asleep && hit(m, m.alt ?? floor(m.x, m.z), 1.25)) { n++; if (m.job === 'climb') this.plunge(m, m.x + r.range(-0.5, 0.5), 93.9, m.alt!); else if (m.roof) { W.dent(m, 80, 0); W.wound(m, n < 2 ? r.range(60, 130) : r.range(20, 60), 0, true); } else W.wound(m, n < 2 ? 200 : r.range(50, 120), 0, true); } if (n) { done = true; this.w.feed(cap, 10 * n); this.ev('stoneHit', s, { mine: true, n }); } }
      if (!done) for (const m of W.men) if (!done && m.up && !m.real && m.side === this.att && !m.co.asleep && hit(m, m.alt ?? floor(m.x, m.z), 0.6)) { done = true; if (m.job === 'climb') this.plunge(m, m.x + r.range(-0.5, 0.5), 93.9, m.alt!); else { if (m.roof) { W.dent(m, 24, 0); this.ev('stoneShield', m); if (r.next() < 0.15) W.wound(m, r.range(15, 40), 0, false); continue; } if (m.job !== 'crew') W.wound(m, r.range(40, 115), 0, false); } this.ev('stoneHit', m); }
      if (done || s.y < ground(s.x, s.z) + 0.1 && s.z < WALK.z0) { if (!done) this.ev('stoneDown', s); s.life = 9; s.y = Math.max(s.y, ground(s.x, s.z) + 0.08); }
    } this.stones = this.stones.filter(s => s.life < 5);
  }

  // ---------- the gate, from inside ----------
  private gate(dt: number) {
    if (this.opened) return; const W = this.war; let ours = 0, theirs = 0; for (const m of W.men) if (m.up && !m.co.asleep && raised(m.x, m.z) < 1 && within(m.x, m.z)) { const d = hyp(m, LEVER); if (m.side === this.att && d < 2.6) ours++; else if (m.side !== this.att && d < 3) theirs++; } for (const f of this.w.fighters) if (f.up && !(f as any).hosted && within(f.x, f.z) && raised(f.x, f.z) < 1) { const d = hyp(f, LEVER); if (f.side === this.att && f !== this.w.captain && d < 2.6) ours += 1.5; else if (f.side !== this.att && d < 3) theirs += f === this.w.captain ? 3 : 1; }
    const cap = this.w.captain!, me = !this.att && (cap as any).lever > this.w.time - 0.25; this.lever = ours >= 3 && ours > theirs || me ? this.lever + dt * (me ? 1.7 : 1) : Math.max(0, this.lever - dt); if (this.lever > 2.8) this.breach(1);
  }
  get lifting() { return this.lever / 2.8; }
  nearLever(f: P) { return !this.att && !this.opened && this.ready && within(f.x, f.z) && raised(f.x, f.z) < 1 && hyp(f, LEVER) < 2.4; }
  /** The few who ride with the captain follow him up the ladder. */
  private mates() {
    const w = this.w, cap = w.captain!, up = within(cap.x, cap.z) && cap.phase !== 'climb'; for (const f of w.fighters) { if (f.side || f === cap || !f.up || (f as any).hosted || f.phase !== 'free') continue; const inn = within(f.x, f.z), O = f.order as any; if (up && !inn && this.shut) { let l: Ladder | null = null, bd = 1e9; for (const q of this.ladders) if (q.state === 'up') { const d = Math.abs(q.lx - cap.x) * 0.5 + Math.abs(q.lx - f.x); if (d < bd) { bd = d; l = q; } } if (!l) continue; const p = { x: l.lx, z: FOOT - 0.7 }; if (hyp(f, p) < 1.4 && l.last > 0.9) this.mount(f, w.time); else if (O.siege !== l.id) f.order = { do: 'hold', x: p.x, z: p.z, t: w.time, siege: l.id } as any; } else if (O.siege !== undefined && (inn || !this.shut || !up)) f.order = { do: 'follow', t: w.time }; }
  }
  /** A company that is over the wall fights on as any other does. */
  private wrap() {
    for (const l of this.ladders) if (l.co && !l.co.alive) { l.co = null; if (l.state === 'carried') { l.state = 'down'; l.t = 0; } } for (const c of this.war.cos) if (c.side === this.att && c.task && !c.alive) this.war.release(c);
    for (const c of this.war.cos) { if (c.side !== this.att) continue; if (c.task !== 'ladders' || !c.fit) continue; const L = c.men.filter(m => m.up), n = L.filter(m => within(m.x, m.z) && m.job !== 'climb').length, on = L.some(m => m.job === 'climb'); if (this.opened || n >= L.length * 0.85 && !on) { this.war.release(c); this.war.give(c, 'charge'); } }
    if (this.opened && this.ram.co && this.ram.state !== 'through') { const c = this.ram.co; this.war.release(c); this.war.give(c, 'charge'); }
  }
  /** One line about how it stands. */
  get news() { if (this.war.hold) return this.war.hold.news; if (!this.ready || !this.standing) return ''; if (this.opened) return 'Bring down Ranulf'; const n = this.inside().length; return n > 2 ? 'Get down to the gate and open it' : this.begun ? 'Break the gate, or get over the wall' : 'Storm the castle: the ram and the ladders are ready'; }
}
