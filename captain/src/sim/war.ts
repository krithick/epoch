// The war for the valley. The same soldiers as on the battlefield, but with a whole valley to cross: they march in columns along the roads, go round
// houses and over the ford, hold places, run home when they have had enough. Ranulf garrisons what is his and sends armies to take back what is not.
import type { Battle } from './battle';
import { ANGLE, type Fighter } from './core';
import { Company, type Do, Host, type Kind, Soldier } from './host';
import { GATE, SITES, WALK, WORLD, floor, gap, raised, within } from './map';
import { Hold } from './hold';
import { AT_LEVER, Siege } from './siege';
import { Squad } from './squad';
import { FIRES, HOLDS, type ValleyState } from './valley';

type P = { x: number; z: number };
export type Count = Record<Kind, number>;
export const KINDS: Kind[] = ['spear', 'sword', 'axe', 'bow'], NAMES: Record<Kind, string> = { spear: 'Spears', sword: 'Swords', axe: 'Axes', bow: 'Archers' };
export const none = (): Count => ({ spear: 0, sword: 0, axe: 0, bow: 0 }), total = (c: Partial<Count>) => KINDS.reduce((n, k) => n + (c[k] || 0), 0);
/** Who holds each place at the beginning, and who joins you when it is yours. */
export const GARRISON: Record<string, Count> = { village: { spear: 6, sword: 4, axe: 0, bow: 0 }, road: { spear: 4, sword: 6, axe: 0, bow: 5 }, ford: { spear: 10, sword: 8, axe: 0, bow: 6 }, tower: { spear: 8, sword: 6, axe: 4, bow: 9 }, pens: { spear: 9, sword: 10, axe: 5, bow: 5 }, keep: { spear: 23, sword: 24, axe: 13, bow: 16 } };
export const RISING: Record<string, Partial<Count>> = { village: { spear: 9 }, road: { sword: 8 }, ford: { bow: 5, spear: 6 }, tower: { bow: 7, axe: 5 }, pens: { sword: 9, axe: 8 } };
export const MOST = 110, LOT = 5, WAGE: Record<Kind, number> = { spear: 30, sword: 38, bow: 38, axe: 48 };
export const fresh = (free = 0): Count => ({ spear: 9 + free * 3, sword: 7 + free * 2, axe: free > 2 ? 5 : 0, bow: 5 + free });
const hyp = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), COL = 4, GAP = 0.8, SLEEP = 116, WAKE = 104, AROUND = 30;

export class War extends Host {
  squad: Squad; siege: Siege; /** When it is we who hold the castle. */ hold: Hold | null = null; private later: { t: number; f: () => void }[] = []; /** Where the captain has walked, newest first: his army strings along behind. */ road: P[] = []; private slowT = 0; private budget = 0; private paid = 0; private danger = 99; private takeT: Record<string, number> = {}; private alarm: Record<string, number> = {}; raidT = 0; hurt = none(); private counted = new Set<number>(); private heard = new Set<string>();
  constructor(b: Battle, public s: ValleyState) {
    super(b, 0, 0, 0, s.dread || 0); this.wide = true; this.full = 4; this.mates = 1; this.bodies = 5; this.area = { x: 0, z: (WORLD.z0 + WORLD.z1) / 2, hx: WORLD.x, hz: (WORLD.z1 - WORLD.z0) / 2 }; this.squad = new Squad(1, b.world, b.net); this.squad.group = 999; this.squad.alarmed = true; this.squad.tactic = 'push'; this.squad.loose = true; this.squad.maxTokens = 2;
    s.army ||= fresh(s.free.length); s.at ||= {}; s.foe ||= {}; const cap = b.cap; this.raidT = s.storm ? 1e12 : s.free.length ? 100 : 1e9;
    for (const k of KINDS) { const c = this.found(0, k, cap.x, cap.z - 4, 0), at = s.at[k] || '', here = !at || (at !== 'camp' && !s.free.includes(at)); c.start = 0; for (let i = 0; i < s.army[k]; i++) this.muster(c); c.start = Math.max(1, s.army[k]); c.order = 'follow'; if (!here) this.guard(c, at); }
    if (s.hold) { this.hold = new Hold(this); this.roomy = 2.2; } this.siege = new Siege(this); this.w.siege = this.siege; this.draw(); for (const id in GARRISON) if (!s.free.includes(id)) this.garrison(id, s.foe[id] || (s.foe[id] = this.strength(id))); this.siege.man(this.cos.filter(c => c.from === 'keep')); this.hold?.begin();
  }
  /** Something that happens in a while. */
  after(t: number, f: () => void) { this.later.push({ t: this.t + t, f }); }
  /** A fresh company of his before our walls. */
  enter(kind: Kind, n: number, x: number, z: number) { const c = this.found(1, kind, x, z, 0); for (let i = 0; i < n; i++) this.muster(c); c.start = n; c.files = Math.max(3, Math.min(9, Math.ceil(Math.sqrt(n * 2.2)))); c.home = { x: 5, z: 34 }; c.order = 'hold'; this.line(c); this.wakeUp(c); return c; }
  /** Every man knows his place in it. */
  line(c: Company) { this.rank(c); }
  /** An order that comes from their own duty, not from the captain. */
  ownWay(c: Company, o: Do, prey?: Company | null) { const l = c.led; this.give(c, o, undefined, undefined, undefined, prey); c.led = l; }
  /** What Ranulf keeps at a place: more in a harder valley. */
  private strength(id: string): Count { const r = 1 + 0.2 * this.s.round, o = none(); for (const k of KINDS) o[k] = Math.round(GARRISON[id][k] * r); return o; }
  private found(side: 0 | 1, kind: Kind, x: number, z: number, face: number) { const c = new Company(this.cos.length, side, kind, NAMES[kind], x, z, face); c.files = 6; c.born = this.t; if (side) c.morale -= 0.05 * this.dread; this.cos.push(c); return c; }
  /** Ours: the four companies that carry the red coat. */
  mine4() { return this.cos.slice(0, 4); }
  /** His army behind the captain: when he starts, and after a ride from one fire to another. */
  draw() { const c = this.b.cap; this.road = []; for (let i = 0; i < 60; i++) { const q = this.w.map.nearest(c.x - Math.sin(c.yaw) * i * GAP * 0.45 + Math.sin(i * 0.5) * 0.6, c.z - Math.cos(c.yaw) * i * GAP * 0.45); this.road.push({ x: q.x, z: q.z }); } for (const k of this.mine4()) if (!k.post) { k.asleep = false; k.x = c.x; k.z = c.z; this.stand(k); } }
  /** Every man of a company to his place, at once. */
  private stand(c: Company) { this.march(c, 0.001); this.rank(c); for (const m of c.men) { if (!m.up || m.real) continue; const q = this.place(c, m), a = this.b.rng.range(-0.4, 0.4), p = this.w.map.nearest(q.x + a, q.z + a); m.x = m.px = p.x; m.z = m.pz = p.z; m.vx = m.vz = 0; m.yaw = m.pyaw = c.face; m.act = ''; m.foe = null; m.way = null; } }

  // ---------- places ----------
  /** The men who hold a place: each company where there is room for it, facing the way trouble comes. */
  private garrison(id: string, n: Count) { const S = SITES[id], face = HOLDS[id].land.face, all: Company[] = []; for (const k of KINDS) { if (!n[k]) continue; const c = this.found(1, k, S.x, S.z, face); c.from = id; for (let i = 0; i < n[k]; i++) this.muster(c); c.start = n[k]; c.files = Math.max(3, Math.min(8, Math.ceil(Math.sqrt(n[k] * 2)))); this.settle(c, S, face, all.map(o => o.keep!), k === 'bow' ? -5 : 5); c.asleep = true; all.push(c); } }
  /** The best open ground near a place for a company of this size. */
  private settle(c: Company, S: { x: number; z: number; r?: number }, face: number, taken: P[], ahead: number) {
    let best = { x: S.x, z: S.z }, bs = -1e9; const r = this.b.rng, map = this.w.map; c.face = face; c.form = c.men.length; c.men.forEach((m, i) => { m.slot = i; }); for (let t = 0; t < 70; t++) { const a = r.next() * 6.283, d = Math.sqrt(r.next()) * ((S.r || 10) + 5), x = S.x + Math.sin(a) * d + Math.sin(face) * ahead, z = S.z + Math.cos(a) * d + Math.cos(face) * ahead; if (!map.open(x, z)) continue; c.x = x; c.z = z; let ok = 0; for (const m of c.men) { const p = this.place(c, m); if (map.open(p.x, p.z)) ok++; } let q = ok / Math.max(1, c.men.length) * 12 - d * 0.16 + (Math.sin(face) * (x - S.x) + Math.cos(face) * (z - S.z)) * 0.10; for (const o of taken) { const e = hyp(o, { x, z }); if (e < 9) q -= (9 - e) * 1.4; } if (q > bs) { bs = q; best = { x, z }; } }
    c.x = best.x; c.z = best.z; c.keep = { ...best, face }; c.home = { x: SITES.keep.x, z: SITES.keep.z - 8 };
  }
  /** One of our companies stays to guard a place. */
  guard(c: Company, id: string) { const S = id === 'camp' ? { ...SITES.camp, z: SITES.camp.z + 9 } : SITES[id]; c.post = id; this.settle(c, S, this.towards(S, SITES.keep), [], 6); c.order = 'hold'; c.to = null; c.asleep = hyp(c, this.b.cap) > WAKE; this.stand(c); }
  private towards(a: P, b: P) { return Math.atan2(b.x - a.x, b.z - a.z); }
  /** Is anybody of theirs still holding out here? */
  held(id: string) { const S = SITES[id]; return this.cos.some(c => c.side === 1 && c.fit && (c.from === id || (c.raid === id && hyp(c.middle(), S) < S.r + 20)) && hyp(c.middle(), S) < S.r + 46); }
  /** Send a company somewhere by itself: along the roads, and to stay there. '' calls it back to the captain. */
  send(c: Company, id: string) { if (!id) { c.post = ''; this.give(c, 'follow'); this.tell(`${c.name}: back to the captain!`, c, true); return; } const S = id === 'camp' ? { ...SITES.camp, z: SITES.camp.z + 9 } : SITES[id]; const x = c.x, z = c.z, m = c.middle(), face = c.face; this.settle(c, S, this.towards(S, SITES.keep), this.mine4().filter(o => o !== c && o.post === id && o.keep).map(o => o.keep!), 6); const k = c.keep!; c.x = c.order === 'follow' ? m.x : x; c.z = c.order === 'follow' ? m.z : z; c.face = face; c.post = id; this.give(c, 'move', k, k.face); this.tell(`${c.name}: we march to ${id === 'camp' ? 'the camp' : S.name.replace(/^The /, 'the ')}!`, c, true); }
  /** New men: at a place that has risen, or by the fire. They run to their company. */
  raise(n: Partial<Count>, at: P) { let got = 0; for (const k of KINDS) for (let i = 0; i < (n[k] || 0); i++) { if (this.count(0) >= MOST) return got; const c = this.cos[KINDS.indexOf(k)], m = this.muster(c), p = this.w.map.nearest(at.x + this.b.rng.range(-3, 3), at.z + this.b.rng.range(-3, 3)); m.x = m.px = p.x; m.z = m.pz = p.z; if (c.alive <= 1) { c.broken = false; c.morale = 0.85; c.order = 'follow'; c.post = ''; c.asleep = false; } c.start = Math.max(c.start, c.alive); this.noise('joined', m, m.id); this.rank(c); got++; } return got; }
  hire(k: Kind) { const s = this.s; if (s.silver < WAGE[k] || this.count(0) + LOT > MOST) return false; s.silver -= WAGE[k]; const f = FIRES[s.fire] || FIRES.camp; this.raise({ [k]: LOT }, { x: f.x + 3, z: f.z + 1 }); this.book(); return true; }
  /** A night by the fire: wounds are bound, and many of the fallen come limping in. */
  rest() { let back = 0; for (const [i, k] of KINDS.entries()) { const c = this.cos[i]; for (const m of c.men) if (m.up) { m.hp = m.kind === 'bow' ? 78 : 100; m.blood *= 0.3; m.wood = 100; m.chips = []; m.pins = []; } c.morale = 0.92; c.tired = 0; c.rallied = 0; if (c.broken) { c.broken = false; c.order = 'follow'; } const n = Math.floor(this.hurt[k]); if (n) { const f = FIRES[this.s.fire] || FIRES.camp; back += this.raise({ [k]: n }, { x: f.x - 3, z: f.z + 2 }); } this.hurt[k] = 0; c.start = Math.max(1, c.alive); } this.book(); return back; }
  /** What is worth keeping between visits. */
  book() { if (this.b.over === 2) return; const s = this.s; for (const [i, k] of KINDS.entries()) { const c = this.cos[i]; s.army![k] = c.men.filter(m => !m.dead && !m.gone).length; s.at![k] = c.post; } for (const id in GARRISON) if (!s.free.includes(id)) { const o = none(); for (const c of this.cos) if (c.side && c.from === id) o[c.kind] += c.men.filter(m => m.up).length; if (this.cos.some(c => c.from === id)) s.foe![id] = o; } }

  // ---------- at the castle ----------
  /** This company has no engine to serve any more. */
  release(c: Company, keep = false) { this.siege.drop(c, keep); if (c.task) { c.task = ''; const m = c.middle(); c.x = m.x; c.z = m.z; } }
  apart(a: P, b: P) { return hyp(a, b) + gap(a.x, a.z, b.x, b.z); }
  way(m: Soldier) { this.steer(m); }
  /** The nearest of them who is on the same side of the walls. */
  closest(m: Soldier): Soldier | null { let b: Soldier | null = null, bd = 60; const inn = within(m.x, m.z); for (const o of this.men) if (o.side !== m.side && o.up && !o.co.asleep && within(o.x, o.z) === inn) { const d = this.apart(o, m); if (d < bd) { bd = d; b = o; } } return b; }
  rouse(id: string) { if (this.alarm[id] !== undefined) return false; this.alarm[id] = this.t; return true; }
  settleIn(c: Company) { this.wakeUp(c); }
  protected work(m: Soldier, dt: number) { return this.siege.work(m, dt); }
  protected sink(m: Soldier, dt: number) { this.siege.sink(m, dt); }
  protected think(m: Soldier) { if (m.co.task && !m.co.broken) this.siege.mind(m); else super.think(m); if (this.hold && m.foe && this.siege.shut && within(m.x, m.z) !== within(m.foe.x, m.foe.z)) { m.foe = null; m.way = null; } }
  /** Struck down on the wall: one in three goes over the edge. */
  protected topple(m: Soldier) { if (m.alt !== null || raised(m.x, m.z) < 3 || m.z > WALK.z1) return; const out = m.z < 97.5, back = m.z > 99; if (!(out || back) || this.b.rng.next() > (back ? 0.45 : 0.25)) return; this.siege.plunge(m, m.x, out ? 95.6 : 101.3, WALK.y); }
  /** The way into the castle is open: those who waited outside find the captain again along the road. */
  rejoin() { const c = this.b.cap, a = this.road[0]; if (!a || !within(c.x, c.z)) return; const L = [{ x: a.x, z: a.z }, ...this.w.map.path(a.x, a.z, c.x, c.z)], o: P[] = []; for (let i = 1; i < L.length; i++) { const n = Math.max(1, Math.ceil(hyp(L[i], L[i - 1]) / GAP)); for (let k = 1; k <= n; k++) o.push({ x: L[i - 1].x + (L[i].x - L[i - 1].x) * k / n, z: L[i - 1].z + (L[i].z - L[i - 1].z) * k / n }); } this.road = o.reverse().concat(this.road).slice(0, 190); }
  /** The captain is over the wall and the gate still shut: nobody can follow him that way. */
  get cutOff() { const c = this.b.cap; return !this.hold && !GATE.open && this.siege.standing && within(c.x, c.z); }

  // ---------- on the march ----------
  private along(T: P[], L: number, side: number): P { const n = T.length; if (!n) return { x: this.b.cap.x, z: this.b.cap.z }; const u = Math.max(0, L / GAP), i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, i + 1), f = Math.min(1, u - i), a = T[i], b = T[j], h = i < n - 1 ? [a, b] : n > 1 ? [T[n - 2], T[n - 1]] : [a, a], dx = h[0].x - h[1].x, dz = h[0].z - h[1].z, l = Math.hypot(dx, dz) || 1; return { x: a.x + (b.x - a.x) * f + dz / l * side, z: a.z + (b.z - a.z) * f - dx / l * side }; }
  place(c: Company, m: Soldier): P { if (c.task) return this.siege.place(c, m); if (c.spots) { const p = c.spots.get(m.id); if (p) return p; } if (!c.column) return super.place(c, m); const r = Math.floor(m.slot / COL), k = m.slot % COL - (COL - 1) / 2; return this.along(c.order === 'follow' ? this.road : c.trail, c.off + 0.6 + r * 1.45, k * 1.02 + ((m.slot * 7) % 5 - 2) * 0.05); }
  protected rank(c: Company, put = false) { if (!c.column || put) { super.rank(c, put); return; } const T = c.order === 'follow' ? this.road : c.trail, at = (m: Soldier) => { let b = 0, bd = 1e9; for (let i = 0; i < T.length; i += 2) { const d = (T[i].x - m.x) ** 2 + (T[i].z - m.z) ** 2; if (d < bd) { bd = d; b = i; } } return b; }; const L = c.men.filter(m => m.up).map(m => [m, at(m)] as const).sort((a, b) => a[1] - b[1]); L.forEach(([m], i) => { m.slot = i; }); c.form = L.length; }
  give(c: Company, o: Do, at?: P, face?: number, wide?: number, prey?: Company | null) {
    if (this.hold && !c.side) { c.led = true; c.spots = null; } const was = c.column; if (was) { const m = c.middle(); c.x = m.x; c.z = m.z; c.column = false; } if (!c.side && o !== 'move' && o !== 'hold' && o !== 'wall') c.post = ''; if (c.task) this.release(c); super.give(c, o, at, face, wide, prey); c.path = []; c.goal = null; if (o === 'back') { const m = c.middle(), e = this.nearest(c, 60), q = e ? e.middle() : { x: m.x + Math.sin(c.face), z: m.z + Math.cos(c.face) }, l = hyp(m, q) || 1, t = this.w.map.nearest(m.x + (m.x - q.x) / l * 17, m.z + (m.z - q.z) / l * 17); c.to = { x: t.x, z: t.z, face: this.towards(m, q) }; }
  }
  /** Ours do not run after every man in the valley: when those they charged are beaten and nobody else is close, they come back. */
  protected next(c: Company, p: P) { if (c.side) { super.next(c, p); return; } if (this.hold) { const q = this.nearest(c, 40, o => !o.broken && within(o.middle().x, o.middle().z)); if (q) c.prey = q; else { c.led = false; this.hold.post(c); } return; } const cap = this.b.cap, q = this.strayed(c) ? null : this.nearest(c, 34, o => !o.broken && (!!c.post || hyp(o.middle(), cap) < 60)); if (q) { c.prey = q; return; } if (this.siege.shut && this.siege.standing && within(p.x, p.z)) { this.give(c, 'move', AT_LEVER, Math.PI); this.tell(`${c.name}: open the gate!`, c); return; } if (c.post && c.keep) { const id = c.post; this.give(c, 'move', c.keep, c.keep.face); c.post = id; } else { this.give(c, 'follow'); this.tell(`${c.name}: back to the captain!`, c); } }
  protected strayed(c: Company) { return !c.side && c.engaged < 0.12 && (c.post && c.keep ? hyp(c.middle(), c.keep) > 60 : hyp(c.middle(), this.b.cap) > 72); }
  protected march(c: Company, dt: number) {
    if (c.asleep) { this.trudge(c, dt); return; } if (c.task || c.spots) return; if (c.broken || c.order === 'charge') { c.column = false; return; } const cap = this.b.cap;
    if (c.order === 'follow' && this.cutOff) { if (c.column) { c.column = false; const m = c.middle(); c.x = m.x; c.z = m.z; this.rank(c); } c.to = null; return; }
    if (c.order === 'follow') {
      if (this.danger < 40 && hyp(c.middle(), cap) < 27) { if (c.column) { c.column = false; const m = c.middle(); c.x = m.x; c.z = m.z; this.rank(c); } super.march(c, dt); if (c.to && !this.w.map.open(c.to.x, c.to.z)) { const q = this.w.map.nearest(c.to.x, c.to.z); c.to.x = q.x; c.to.z = q.z; } return; }
      let off = 4; for (const o of this.mine4()) { if (o === c) break; if (o.order === 'follow' && o.fit && !o.asleep) off += Math.ceil(o.alive / COL) * 1.45 + 2.2; } c.off = off; c.to = null; if (!c.column) { c.column = true; this.rank(c); } const p = this.along(this.road, off, 0), q = this.along(this.road, off + 1.5, 0); c.x = p.x; c.z = p.z; if (hyp(p, q) > 0.1) c.face = Math.atan2(p.x - q.x, p.z - q.z); void cap; return;
    }
    if (!c.to) { if (c.column) { c.column = false; this.rank(c); } return; }
    if (c.engaged > 0.22 && c.order === 'move') { c.column = false; super.march(c, dt); return; }
    const next = this.lead1(c); if (!next) { c.column = false; super.march(c, dt); return; }
    const far = this.left2(c), quiet = !c.men.some(m => m.up && m.sees < 30), col = quiet && far > 13 && c.order === 'move'; if (col !== c.column) { c.column = col; if (col) { const m = c.middle(); c.x = m.x; c.z = m.z; c.trail = [{ x: c.x, z: c.z }]; c.off = 0; } this.rank(c); }
    let lag = 0, n = 0; for (const m of c.men) if (m.up && m.slot < COL * 2) { lag += hyp(this.place(c, m), m); n++; } lag /= Math.max(1, n); const dx = next.x - c.x, dz = next.z - c.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, (c.hurry || c.order === 'back' ? 3.1 : 1.8) * (lag > 7 ? 0.05 : lag > 3.4 ? 0.5 : 1) * dt); c.x += dx / d * v; c.z += dz / d * v; if (c.order !== 'back') c.face = ANGLE(c.face + Math.max(-2 * dt, Math.min(2 * dt, ANGLE(Math.atan2(dx, dz) - c.face)))); this.crumb(c);
    if (c.path.length <= 1 && hyp(c, c.to) < 0.4) { c.face = c.to.face; c.to = null; c.column = false; if (c.order !== 'wall') c.order = 'hold'; this.rank(c); }
  }
  private crumb(c: Company) { const t = c.trail[0]; if (!t || hyp(t, c) > GAP) { c.trail.unshift({ x: c.x, z: c.z }); if (c.trail.length > 60) c.trail.pop(); } }
  /** The next corner of its way; the way is worked out when it is needed. */
  private lead1(c: Company): P | null { const t = c.to!; if (!c.goal || hyp(c.goal, t) > 2.5) { c.goal = { x: t.x, z: t.z }; c.path = this.w.map.path(c.x, c.z, t.x, t.z); if (!c.path.length) c.path = [{ x: t.x, z: t.z }]; } while (c.path.length > 1 && hyp(c.path[0], c) < 1.1) c.path.shift(); return c.path[0]; }
  private left2(c: Company) { let l = 0, p: P = c; for (const q of c.path) { l += hyp(p, q); p = q; } return l; }
  /** Out of sight a company is one point on the road. */
  private trudge(c: Company, dt: number) { if (!c.to) return; const n = this.lead1(c); if (!n) return; const dx = n.x - c.x, dz = n.z - c.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, 1.75 * dt); c.x += dx / d * v; c.z += dz / d * v; c.face = Math.atan2(dx, dz); this.crumb(c); if (c.path.length <= 1 && hyp(c, c.to) < 0.5) { c.face = c.to.face; c.to = null; c.order = 'hold'; } }
  /** Round the corner of a house, back onto the road, through the gate. */
  protected steer(m: Soldier) {
    m.way = null; const c = m.co, map = this.w.map; if (c.broken) return; let p: P; if (m.foe) { if (this.apart(m, m.foe) < 2.7) return; p = m.foe; } else if (c.order === 'charge') { if (!c.prey) return; p = c.prey.middle(); } else { const q = this.place(c, m); p = map.open(q.x, q.z) ? { x: q.x, z: q.z } : map.nearest(q.x, q.z); if (p.x !== q.x || p.z !== q.z) m.way = p; }
    if (this.apart(p, m) < 1.5 || map.clear(m.x, m.z, p.x, p.z)) return;
    if (c.column) { const T = c.order === 'follow' ? this.road : c.trail, i0 = Math.floor((c.off + Math.floor(m.slot / COL) * 1.45) / GAP); for (let i = i0; i < T.length; i += 3) if (map.clear(m.x, m.z, T[i].x, T[i].z)) { m.way = T[i]; return; } }
    if (this.t - c.routeT > 0.7 && this.budget > 0) { this.budget--; c.routeT = this.t; const a = c.middle(), q = map.nearest(p.x, p.z), o = map.nearest(a.x, a.z); c.route = [o, ...map.path(o.x, o.z, q.x, q.z)]; }
    for (let i = c.route.length - 1; i >= 0; i--) if (hyp(c.route[i], m) > 0.8 && map.clear(m.x, m.z, c.route[i].x, c.route[i].z)) { m.way = c.route[i]; return; } if (this.budget > 0) { this.budget--; const q = map.nearest(p.x, p.z); m.way = map.path(m.x, m.z, q.x, q.z)[0] || null; }
  }
  // ---------- running ----------
  rout(c: Company) { super.rout(c); const m = c.middle(), h = this.hold ? c.side ? { x: 5, z: 34 } : { x: SITES.keep.x, z: SITES.keep.z + 15 } : c.side ? !within(m.x, m.z) && !GATE.open ? { x: SITES.keep.x, z: SITES.keep.z - 27 } : c.home || { x: SITES.keep.x, z: SITES.keep.z - 8 } : this.haven(m), o = this.w.map.nearest(m.x, m.z); c.column = false; if (c.task) this.release(c); c.spots = null; c.path = [o, ...this.w.map.path(o.x, o.z, h.x, h.z)]; for (const s of c.men) { s.wp = 0; s.way = null; } if (!c.side) c.post = ''; }
  /** The nearest fire of ours that is not in the middle of it. */
  private haven(m: P) { let b: P = FIRES.camp, bd = 1e9; for (const id of ['camp', ...this.s.free]) { const f = FIRES[id], d = hyp(f, m); if (d > 26 && d < bd) { bd = d; b = f; } } return b; }
  protected flee(m: Soldier): P { const T = m.co.path; while (m.wp < T.length - 1 && (hyp(T[m.wp], m) < 3 || this.w.map.clear(m.x, m.z, T[m.wp + 1].x, T[m.wp + 1].z) && hyp(T[m.wp], m) < 14)) m.wp++; const p = T[m.wp]; if (!p) return super.flee(m); const d = hyp(p, m) || 1; return { x: (p.x - m.x) / d, z: (p.z - m.z) / d }; }
  protected left(m: Soldier) { if (!m.side) return false; const T = m.co.path, end = T[T.length - 1]; if (hyp(m, this.b.cap) < 78 && !(end && hyp(end, m) < 6)) return false; const s = this.s; if (!s.free.includes('keep') && !within(m.x, m.z)) { const k = this.cos.find(c => c.from === 'keep' && c.kind === m.kind && c.asleep); if (k && k.alive < GARRISON.keep[m.kind] * 1.3) { const n = this.muster(k); n.x = n.px = k.x; n.z = n.pz = k.z; } } return true; }
  protected end() { /* the valley decides when it is over */ }
  protected lead(side: 0 | 1) { if (side && !this.hold) this.generals(); }

  // ---------- the other side ----------
  tick(dt: number) {
    const c = this.b.cap, off = this.cutOff || c.phase === 'climb'; if (!off && (!this.road.length || hyp(c, this.road[0]) > 12)) this.draw(); if (!off && hyp(c, this.road[0]) > GAP) { this.road.unshift({ x: c.x, z: c.z }); if (this.road.length > 190) this.road.pop(); } this.budget = this.siege.begun && this.siege.standing ? 1 : ++this.paid % 3 ? 0 : 1; super.tick(dt); this.siege.tick(dt); if (this.hold) { this.hold.tick(dt); for (const q of this.later) if (this.t >= q.t) q.f(); this.later = this.later.filter(q => this.t < q.t); } if ((this.slowT -= dt) > 0) return; this.slowT = 0.5; this.sleepers(); this.afar(); this.raids(0.5); this.taking(0.5); this.gather(); this.book();
  }
  private sleepers() {
    const cap = this.b.cap; this.danger = 99; for (const c of this.cos) { if (!c.alive) continue; const d = hyp(c.middle(), cap); if (c.asleep ? d < WAKE : d > SLEEP && !c.engaged) { c.asleep = !c.asleep; if (!c.asleep) { c.column = !!c.to; if (c.column && !c.trail.length) c.trail = [{ x: c.x, z: c.z }]; this.wakeUp(c); } else { const m = c.men.filter(o => o.up); c.asleep = false; const p = c.middle(); c.asleep = true; if (!c.column) { c.x = p.x; c.z = p.z; } c.column = false; c.path = []; c.goal = null; void m; if (c.broken) { if (c.side) for (const o of c.men) if (o.up) o.gone = true; } } } if (c.side && c.fit && !c.asleep && (c.from ? this.alarm[c.from] !== undefined || d < 30 : true)) this.danger = Math.min(this.danger, d); }
    // the dead are left behind, and forgotten once out of sight
    for (const m of this.men) { if (m.dead && !m.real && !m.gone && hyp(m, cap) > 90) m.gone = true; if (m.dead && !m.side && !this.counted.has(m.id)) { this.counted.add(m.id); this.hurt[m.kind] += 0.5; } if (m.gave && !m.dead && !m.gone && hyp(m, cap) > 80) m.gone = true; }
    for (const q of (this.b.valley?.bands || [])) if (q.squad.alarmed && q.squad.land) this.danger = Math.min(this.danger, hyp(q.squad.land, cap) < 40 ? 38 : 99);
  }
  private wakeUp(c: Company) { this.rank(c); c.men.filter(m => m.up).forEach((m, i) => { if (!c.column) m.slot = i; const q = this.place(c, m), p = this.w.map.nearest(q.x, q.z); m.x = m.px = p.x; m.z = m.pz = p.z; m.yaw = m.pyaw = c.face; m.vx = m.vz = 0; m.act = ''; m.foe = null; m.way = null; m.sees = 99; }); }
  /** Every company of theirs that can be seen, and what it makes of us. */
  private generals() {
    const cap = this.b.cap; for (const c of this.cos) {
      if (!c.side || c.asleep || !c.fit || c.from === 'keep' && this.siege.standing) continue; const p = c.middle(), t = this.nearest(c, 70, o => !o.broken), dt = t ? hyp(t.middle(), p) : 99, dc = cap.up ? hyp(cap, p) : 99, d = Math.min(dt, dc), key = c.raid ? 'raid' + c.raid : c.from, K = c.keep;
      if (this.alarm[key] === undefined) { if (d < AROUND || c.engaged || this.stung(c)) { this.alarm[key] = this.t; const S = SITES[c.from || c.raid]; this.noise('horn', p); if (!this.heard.has(key)) { this.heard.add(key); this.tell(c.raid ? 'There they are! Ranulf’s men!' : `They have seen us${S ? ` at ${S.name.replace(/^The /, 'the ')}` : ''}! They are forming up!`, null, true); } for (const b of this.b.valley?.bands || []) if (b.id === c.from) b.squad.alarmed = true; } else { if (K && !c.to && c.order === 'hold' && hyp(p, K) > 5 && !c.raid) this.give(c, 'move', K, K.face); continue; } }
      if (d > 54 && !c.engaged) { if (c.raid) { const S = SITES[c.raid]; if (!c.to && hyp(p, S) > 14) this.give(c, 'move', this.gateOf(c.raid), 0); } else if (K && hyp(p, K) > 6) { if (!c.to) this.give(c, 'move', K, K.face); } else delete this.alarm[key]; continue; }
      if (K && !c.raid && hyp(p, K) > 58 && c.engaged < 0.2) { this.give(c, 'move', K, K.face); continue; }
      const at = t ? t.middle() : { x: cap.x, z: cap.z }, face = this.towards(p, dc < dt - 6 ? cap : at), since = this.t - this.alarm[key];
      if (c.kind === 'bow') { let near = 99; for (const m of this.men) if (!m.side && m.up && !m.co.asleep && !m.co.broken) near = Math.min(near, hyp(m, p)); near = Math.min(near, dc); if (near < 8.5 && c.order !== 'back' && c.order !== 'charge' && c.engaged < 0.3) { if (++c.backs > 2) this.give(c, 'charge'); else this.give(c, 'back'); } else if (c.order === 'move' && d < 60 && !c.raid || c.raid && c.to && d < 34) this.give(c, 'hold', undefined, face); else if (c.raid && !c.to && d > 40 && this.t - c.since > 6) this.give(c, 'move', this.gateOf(c.raid), 0); continue; }
      if (c.order === 'charge') { if (c.prey && c.prey.fit && hyp(c.prey.middle(), p) < 46) continue; if (!t || dt > 40) this.give(c, 'hold', undefined, face); }
      if (t && dt < 40) {
        if (c.kind === 'spear' && t.order === 'charge' && dt < 25 && c.engaged < 0.15 && c.order !== 'wall') { this.give(c, 'wall', undefined, face); if (!this.heard.has('brace')) { this.heard.add('brace'); this.tell('Their spears are bracing! Do not run onto the points!', null, true); } c.since = this.t; continue; } if (c.order === 'wall' && this.t - c.since < 11) continue;
        if (dt < (c.kind === 'spear' ? 14 : 18) || since > 9 + (c.id % 3) * 4 || c.raid && dt < 24) { this.give(c, 'charge', undefined, undefined, undefined, t); continue; } if (c.order !== 'hold' || Math.abs(ANGLE(c.face - face)) > 0.6) this.give(c, 'hold', undefined, face); continue;
      }
      // nobody but the captain and his few: then it is he they want
      if (dc < 34 && since > 1.5 && (!c.to || hyp(c.to, cap) > 6)) { const l = dc || 1, q = this.w.map.nearest(cap.x - (cap.x - p.x) / l * 4, cap.z - (cap.z - p.z) / l * 4); this.give(c, 'move', q, face); c.hurry = true; }
    }
  }
  /** Arrows have come in among them. */
  private stung(c: Company) { return c.alive < c.start; }
  private gateOf(id: string) { const S = SITES[id], f = FIRES[id] || S; return this.w.map.nearest(f.x + 1.5, f.z + 1.5); }
  /** Has he seen them, or they him? */
  known(c: Company) { return this.alarm[c.from] !== undefined || hyp(c.middle(), this.b.cap) < 48; }
  /** Is the place he holds under arms? */
  roused(c: Company) { return this.alarm[c.from] !== undefined; }
  raiding() { return this.cos.filter(c => c.side && c.raid && c.alive && !c.broken); }
  /** From time to time an army leaves the castle for a place that is ours. */
  private raids(dt: number) {
    const s = this.s, V = this.b.valley; if (!s.free.length || s.free.includes('keep') || !V) return; if (s.storm) return; if (this.raidT > 1e8) this.raidT = 110; const now = this.raiding(); if (now.length) { let n = 0, was = 0; for (const c of now) n += c.alive; for (const c of this.cos) if (c.side && c.raid === now[0].raid && this.t - c.born < 600) was += c.start; if (n < Math.max(5, was * 0.28) && now.every(c => !c.engaged)) { for (const c of now) if (c.asleep) { for (const m of c.men) if (m.up) m.gone = true; } else this.rout(c); this.tell('The rest of them have had enough. They are going home!', null, true); } return; } if (hyp(this.b.cap, SITES.keep) < 74) return; this.raidT -= dt; if (this.raidT > 0) return; this.raidT = 170 + this.b.rng.next() * 60;
    const L = s.free.filter(id => SITES[id]).map(id => { let g = 0; for (const c of this.mine4()) if (c.post === id && !c.to) g += c.alive; return [id, g * 3 + hyp(SITES[id], SITES.keep) * 0.12 + this.b.rng.next() * 14] as const; }).sort((a, b) => a[1] - b[1]), id = L[0][0], home = this.cos.filter(c => c.from === 'keep' && c.fit && c.asleep); if (!home.length) return; const want = 13 + s.free.length * 4 + s.round * 7; let have = home.reduce((n, c) => n + c.alive, 0), n = 0; if (have < 16) return; const share = Math.min(0.55, want / have), face = 0, G = { x: SITES.keep.x, z: SITES.keep.z - 27 }; have = 0;
    for (const h of home) { const k = Math.round(h.alive * share); if (k < 2) continue; const c = this.found(1, h.kind, G.x, G.z - n * 7, face); c.raid = id; c.files = Math.max(3, Math.ceil(Math.sqrt(k * 2.2))); let i = 0; for (const m of h.men.slice()) { if (i >= k || !m.up || m.head) continue; h.men.splice(h.men.indexOf(m), 1); m.co = c; c.men.push(m); i++; } c.start = k; c.asleep = true; c.home = { x: SITES.keep.x, z: SITES.keep.z - 8 }; const q = this.gateOf(id); c.order = 'move'; c.to = { x: q.x + (n % 2 ? 2 : -2) * (n > 1 ? 1.5 : 0.6), z: q.z - n, face: Math.PI }; c.trail = [{ x: c.x, z: c.z }]; n++; have += k; h.start = Math.max(1, h.alive); }
    if (n) { delete this.alarm['raid' + id]; this.heard.delete('raid' + id); this.takeT[id] = 0; this.w.ev('raid', this.b.cap, { place: id, n: have }); }
  }
  /** Who stands in a place long enough owns it. */
  private taking(dt: number) {
    const s = this.s, by = new Map<string, Company[]>(); for (const c of this.raiding()) { const l = by.get(c.raid); if (l) l.push(c); else by.set(c.raid, [c]); } for (const [id, L] of by) { if (!s.free.includes(id)) { for (const c of L) { c.from = id; c.raid = ''; } continue; } const S = SITES[id], here = L.filter(c => hyp(c.middle(), S) < S.r + 7 && !c.to), ours = this.mine4().some(c => c.fit && hyp(c.middle(), S) < S.r + 24) || this.b.cap.up && hyp(this.b.cap, S) < S.r + 18; if (!here.length || ours) { this.takeT[id] = 0; continue; } this.takeT[id] = (this.takeT[id] || 0) + dt; if (this.takeT[id] > 9) { s.free = s.free.filter(q => q !== id); s.lost = (s.lost || 0) + 1; for (const c of L) { c.from = id; c.raid = ''; c.to = null; c.order = 'hold'; c.asleep = hyp(c, this.b.cap) > WAKE; this.settle(c, S, HOLDS[id].land.face, [], 4); if (!c.asleep) this.give(c, 'move', c.keep!, c.keep!.face); } delete this.alarm[id]; this.heard.delete(id); if (s.fire === id) s.fire = s.free[s.free.length - 1] || 'camp'; this.w.ev('lostPlace', this.b.cap, { place: id }); } }
  }
  /** Two companies meet where nobody can see them. */
  private afar() {
    const L = this.cos.filter(c => c.asleep && c.alive && !c.broken), r = this.b.rng; for (const a of L) { if (a.side) continue; const F = L.filter(b => b.side && hyp(a, b) < 20); if (!F.length) continue; for (const b of F) { b.to = null; b.goal = null; } if (a.to) { a.to = null; a.goal = null; } const all = L.filter(c => !c.side && hyp(a, c) < 20), n0 = all.reduce((n, c) => n + c.alive, 0), n1 = F.reduce((n, c) => n + c.alive, 0), kill = (l: Company[], q: number) => { while (q > 0) { if (r.next() < q) { const c = l[r.int(l.length)], m = c.men.find(o => o.up); if (m) { m.dead = true; m.gone = true; } } q--; } }; kill(F, n0 * 0.022 * 0.5 / Math.max(1, all.length)); kill(all, n1 * 0.032 * 0.5 / Math.max(1, all.length));
      for (const c of [...F, ...all]) if (c.alive < c.start * 0.45) { if (c.side) { for (const m of c.men) if (m.up) m.gone = true; if (!this.raiding().length) this.tell(`${a.name} have beaten them off${a.post && SITES[a.post] ? ` at ${SITES[a.post].name.replace(/^The /, 'the ')}` : ''}!`, null, true); } else { const h = this.haven(c); this.tell(`Our ${c.name.toLowerCase()} have been driven off${c.post && SITES[c.post] ? ` from ${SITES[c.post].name.replace(/^The /, 'the ')}` : ''}!`, null, true); c.post = ''; c.order = 'move'; c.to = { ...h, face: 0 }; c.goal = null; c.start = Math.max(1, c.alive); c.x += (h.x - c.x) / (hyp(h, c) || 1) * 24; c.z += (h.z - c.z) / (hyp(h, c) || 1) * 24; } } }
  }
  /** Ours who ran gather again where it is quiet. */
  private gather() { for (const c of this.mine4()) { if (!c.broken || !c.alive || this.t - c.brokeAt < 9) continue; const p = c.middle(); let close = 99; for (const o of this.men) if (o.side && o.up && !o.co.broken && !o.co.asleep) close = Math.min(close, hyp(o, p)); if (close > 24 || c.asleep) { c.broken = false; c.morale = 0.55; c.order = 'follow'; c.start = Math.max(1, c.alive); for (const m of c.men) if (m.real) (m.real as Fighter).fleeing = false; this.rank(c); this.tell(`Our ${c.name.toLowerCase()} have gathered again. They are coming back.`, c, true); } } }
}
