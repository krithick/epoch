// The valley as a game: a place at a time to win back, bands that hold them, patrols on the roads, what each victory gives you,
// fires to rest at, silver for the smith, and a castle whose gate opens once enough of the valley is free.
import type { Siegers } from './hold';
import type { Battle } from './battle';
import { Fighter, outfit } from './core';
import { within, SITES } from './map';
import { Ground, Squad } from './squad';
import type { Kind } from './host';
import { type Count, RISING, War, fresh } from './war';

export type Up = 'edge' | 'mail' | 'wind' | 'rage' | 'men';
export interface Man { name: string; kind: string }
/** What is kept between visits. */
export interface ValleyState { free: string[]; silver: number; up: Record<Up, number>; men: Man[]; fire: string; round: number; kills: number; falls: number; seen: string[]; /** The army: how many of each, which place a company guards, who holds the places that are not ours, how many places were lost again, and whether the castle has once been opened. */ army?: Count; at?: Partial<Record<Kind, string>>; foe?: Record<string, Count>; lost?: number; opened?: boolean; dread?: number; won?: string[]; /** The castle gate: what it can still take, and whether it is down. */ gate?: number; breach?: boolean; /** We hold the castle, and he comes for it. */ hold?: Siegers; /** Only the storming of the castle: everything else is won already. */ storm?: boolean }
export const newValley = (round = 0, old?: ValleyState): ValleyState => ({ free: [], silver: old?.silver ?? 0, up: old ? { ...old.up } : { edge: 0, mail: 0, wind: 0, rage: 0, men: 0 }, men: old?.men.slice() ?? [], fire: 'camp', round, kills: old?.kills ?? 0, falls: old?.falls ?? 0, seen: ['camp'], army: old?.army ? { ...old.army } : fresh(0), at: {}, foe: {}, lost: 0, opened: false, won: [], dread: old?.dread ?? 0 });
export const TOP = 5, BAND = 8, NEED = 3, RIDE = 4;     // eight men at most, of whom four ride with him
export const GOODS: Record<Up, { name: string; what: string }> = { edge: { name: 'Sharper blade', what: 'Your blows bite 9% deeper' }, mail: { name: 'Better mail', what: 'You can take 14 more' }, wind: { name: 'Lighter harness', what: 'Your breath returns 14% faster' }, rage: { name: 'War drum', what: 'Fury fills 18% faster' }, men: { name: 'Arms for your men', what: 'They hit and last 10% better' } };
export const price = (n: number) => 40 + n * 35;
export const HIRE = 60;
/** Where a fire burns once a place is ours: rest here, and come back here when you fall. */
export const FIRES: Record<string, { x: number; z: number }> = { camp: { x: -4, z: -109.5 }, village: { x: SITES.village.x + 3.5, z: SITES.village.z + 1 }, road: { x: SITES.road.x - 3, z: SITES.road.z - 3 }, ford: { x: 4.6, z: 11 }, tower: { x: SITES.tower.x - 1, z: SITES.tower.z - 1.5 }, pens: { x: SITES.pens.x - 1, z: SITES.pens.z - 1.5 }, keep: { x: SITES.keep.x, z: SITES.keep.z - 4 } };
type Post = [string, number, number, boolean?];                    // kind, where he stands from the middle of the place, and whether he is only a levy
interface Hold { crew: Post[]; land: Omit<Ground, 'x' | 'z'>; gift: string; silver: number; task: string }
const at = (id: string, dx: number, dz: number) => ({ x: SITES[id].x + dx, z: SITES[id].z + dz });
export const HOLDS: Record<string, Hold> = {
  village: { task: 'Drive the raiders out of Millbrook', gift: 'Nine villagers take up spears and join your army', silver: 45, crew: [['axe', 1, 3], ['sword', 6, 0], ['spear', 8, -4, true], ['sword', -5, 1, true], ['archer', -8, 1]], land: { face: Math.PI / 2, posts: [[7, 0], [4, 4.6], [5, -5], [-4, 1.5], [-1.5, -5.5], [-2, 6.5], [9, -3]], arch: [[-7.5, 0.5], [-5, 8.6]], fall: at('village', -7, 1) } },
  road: { task: 'Break the ambush on the old road', gift: 'In the cart: good mail for you, and swords for eight more men', silver: 70, crew: [['archer', 6, 4], ['spear', 0, 3], ['axe', 3, -3.4], ['sword', -3, -2, true], ['sword', -2, 4.4, true]], land: { face: -Math.PI / 2, posts: [[-4, -1.8], [-3, 3.6], [2.6, 3.8], [3.6, -3.4], [-1, -4]], arch: [[6.4, 4], [6.2, -4]], fall: at('road', 5.5, 0.6) } },
  ford: { task: 'Take the ford', gift: 'The river is ours. Eleven ferrymen join your army, five of them with bows', silver: 55, crew: [['sword', -2, 1], ['spear', 1, 1], ['axe', -5, 2], ['sword', 4, 1.6], ['archer', -4, 6], ['spear', -1, 4, true], ['sword', 2, 4, true]], land: { face: Math.PI, river: true, posts: [[-2.4, 0], [0.6, 0.2], [-5.6, 1.4], [4.2, 1], [-0.6, 3], [-8, 5.4], [7.6, 3.4]], arch: [[-4, 5], [3, 5]], fall: { x: 1.8, z: 15.4 } } },
  tower: { task: 'Burn out the watchtower', gift: 'The keep sees nothing now, and twelve men, bowmen and axemen, join your army', silver: 45, crew: [['archer', 0, 4], ['spear', -1, -4], ['sword', 3, -4], ['axe', 0, 0], ['spear', -5, 0, true], ['sword', 5, -1, true]], land: { face: Math.PI, posts: [[-1.6, -4.6], [2.6, -4.8], [0.4, -1], [-5.4, -0.6], [6, -2]], arch: [[-0.6, 2.4], [5.6, 2.6]], fall: at('tower', 1, 2) } },
  pens: { task: 'Free the captives', gift: 'Seventeen captives have scores to settle, and join your army', silver: 35, crew: [['leader', 0, 0], ['sword', 4, -2], ['spear', -4, -2], ['sword', 6, 1, true], ['spear', 2, -5, true], ['archer', 0, 2]], land: { face: Math.PI * 0.75, posts: [[1, -3.4], [4.6, -3], [-3.6, -3.6], [6.4, -0.4], [-6.4, 0], [2, -7]], arch: [[-1.6, 1.4], [2.6, 1.8]], fall: at('pens', 0, 1) } },
  keep: { task: 'Bring down Ranulf', gift: 'The valley is free', silver: 200, crew: [['leader', 0, 5], ['axe', -2, 0], ['axe', 3, 0], ['sword', -5, -4], ['sword', 5, -4], ['spear', 0, -6], ['archer', -6, 6], ['sword', 8, -2, true], ['spear', 9, -8, true], ['sword', -3, -10, true]], land: { face: Math.PI, posts: [[0, 4], [-2.4, -1], [2.8, -1], [-5.4, -5], [5.2, -5], [0, -7], [-8, 0], [8, -2], [-3, -11], [4, -11]], arch: [[-6, 5.6], [6, 5.6]], fall: at('keep', 0, 5) } },
};
/** Bands that walk the roads between the places. */
const BEATS: { id: string; crew: Post[]; beat: { x: number; z: number }[] }[] = [
  { id: 'beat0', crew: [['sword', 0, 0], ['spear', 1, 0, true], ['sword', 0, 1, true]], beat: [{ x: 0, z: -52 }, { x: 4, z: -76 }, { x: 24, z: -78 }, { x: 4, z: -76 }, { x: 0, z: -52 }, { x: -18, z: -56 }] }, { id: 'beat1', crew: [['axe', 0, 0], ['sword', 1, 0, true], ['archer', 0, 1]], beat: [{ x: 14, z: 30 }, { x: 8, z: 48 }, { x: -14, z: 54 }, { x: 8, z: 48 }, { x: 6, z: 68 }, { x: 30, z: 64 }, { x: 6, z: 68 }, { x: 8, z: 48 }] }, { id: 'beat2', crew: [['spear', 0, 0], ['sword', 1, 0, true], ['sword', 0, 1, true]], beat: [{ x: 76, z: -56 }, { x: 82, z: -34 }, { x: 70, z: -16 }, { x: 82, z: -34 }] },
];
const hyp = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), WAKE = 66, SLEEP = 92, KIND: Record<string, number> = { sword: 7, spear: 6, axe: 10, archer: 7, leader: 30 };
interface Band { id: string; squad: Squad; beat: boolean; from: number; quiet: number; rout: number; had?: boolean }

/** One battle by itself: an army before the walls of the castle. */
export const stormValley = (men: number, round = 0): ValleyState => { const s = newValley(round); s.free = ['village', 'road', 'ford', 'tower', 'pens']; s.won = s.free.slice(); s.seen = Object.keys(SITES); s.fire = 'tower'; s.storm = true; s.opened = true; s.up = { edge: 2, mail: 3, wind: 1, rage: 2, men: 1 }; s.army = { spear: Math.round(men * 0.31), sword: Math.round(men * 0.31), axe: Math.round(men * 0.16), bow: Math.round(men * 0.22) }; s.men = [{ name: 'Hob', kind: 'sword' }, { name: 'Joan', kind: 'spear' }, { name: 'Edda', kind: 'archer' }, { name: 'Piers', kind: 'axe' }]; return s; };
/** One battle by itself: we are in the castle, and Ranulf is outside with a large army. */
export const holdValley = (men: number, round = 0): ValleyState => { const s = stormValley(men, round), n = Math.round(men * 0.56); s.free.push('keep'); s.won!.push('keep'); s.fire = 'keep'; s.silver = 60; s.army = { spear: Math.round(n * 0.27), sword: Math.round(n * 0.29), axe: Math.round(n * 0.14), bow: Math.round(n * 0.30) }; s.hold = { men: Object.values(s.army).reduce((a, b) => a + b, 0) + 4, foes: Math.round(men * (2.4 + 0.25 * round) + Math.max(0, 80 - men) * 0.9) }; return s; };
export class Valley {
  /** Soldiers lost with the captain's last fall. */ lost = 0;
  bands: Band[] = []; war!: War; private next = 1; private done: Record<string, number> = {}; private beaten = new Set<string>(); private tidyT = 0; rest = 0; at = 'camp'; near: string | null = null; private calls = 0; private won = 0;
  constructor(public b: Battle, public s: ValleyState) {
    const w = b.world, c = w.captain!, f = FIRES[s.fire] || FIRES.camp; (w as any).wide = true; w.ease = true; w.hard = Math.min(3, s.round + 1); b.squads[0].maxTokens = 3; this.at = s.fire;
    c.x = c.px = s.hold ? -5.2 : s.storm ? 0.4 : f.x + 0.4; c.z = c.pz = s.hold ? 98.4 : s.storm ? 66 : f.z + 2; c.yaw = s.fire === 'keep' ? Math.PI : 0; c.fury = 30; this.fit(c); if (!s.men.length) s.men = [{ name: 'Hob', kind: 'sword' }, { name: 'Joan', kind: 'spear' }, { name: 'Edda', kind: 'archer' }];
    s.men.slice(0, RIDE).forEach((m, i) => this.join(m, i)); b.map.gate(!!s.breach || !s.hold && s.free.includes('keep')); this.war = new War(b, s); b.host = this.war;
  }
  get open() { return this.s.opened ||= this.s.free.filter(k => k !== 'keep').length >= NEED; }
  /** The last of them have turned their backs on our walls. */
  win() { this.won = this.b.world.time; }
  /** What the smith has done for him. */
  fit(c: Fighter) { const u = this.s.up, old = c.maxHp; c.maxHp = 145 + 14 * u.mail; c.hp = Math.min(c.maxHp, c.hp + Math.max(0, c.maxHp - old)); c.might = 1 + 0.09 * u.edge; c.wind = 1 + 0.14 * u.wind; c.heat = 1 + 0.18 * u.rage; for (const f of this.b.world.fighters) if (f.side === 0 && f !== c && !(f as any).hosted) this.arm(f); if (this.war) this.war.arms = [1 + 0.07 * u.men, 1 + 0.08 * this.s.round]; }
  private arm(f: Fighter) { const k = 1 + 0.10 * this.s.up.men, r = f.hp / f.maxHp; f.might = k; f.maxHp = this.b.base(f.kind) * k * 1.12; f.hp = f.maxHp * r; }
  /** One more of ours, behind the captain. */
  join(m: Man, i = 0, x?: number, z?: number) { const c = this.b.cap, p = this.b.map.nearest(x ?? c.x + (i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 1.1), z ?? c.z - 1.4 - (i >> 1) * 0.5), f = outfit(this.b.make(0, m.kind, m.name, p.x, p.z)); f.order = { do: 'follow', t: 0 }; f.yaw = c.yaw; this.arm(f); f.hp = f.maxHp; return f; }
  /** Is there bread for one more? */
  get room() { return this.s.men.length < BAND; }
  recruit(kind: string, x?: number, z?: number): Man | null { if (this.s.men.length >= BAND) { this.pay(HIRE / 2, null); return null; } const used = new Set(this.b.world.fighters.map(f => f.name).concat(this.s.men.map(m => m.name))), m = { name: this.b.name(used), kind }; this.s.men.push(m); if (this.s.men.length > RIDE) { this.b.world.ev('recruit', this.b.cap, { name: m.name, waits: true }); return m; } const f = this.join(m, this.s.men.length, x, z); this.b.world.ev('spawn', f); this.b.world.ev('recruit', f, { name: m.name }); return m; }
  pay(n: number, f: Fighter | null) { this.s.silver += n; this.b.world.ev('silver', f || this.b.cap, { n }); }
  // ---------- bands ----------
  private wake(id: string, crew: Post[], land: Ground, beat: boolean) {
    const b = this.b, w = b.world, g = this.next++, q = new Squad(1, w, b.net), r = this.s.round; q.group = g; q.land = land; q.mercy = b.squads[1].mercy; q.maxTokens = r > 0 || this.s.free.length > 2 ? 3 : 2; q.lessons = b.squads[1].lessons.slice(); const n = beat ? crew : crew.filter(p => !p[3]).slice(0, id === 'keep' ? this.s.free.includes('tower') ? 4 : 5 : id === 'village' ? 2 : 3), used = new Set(w.fighters.map(f => f.name));
    n.forEach(([kind, dx, dz, levy], i) => { const spot = beat ? [land.x + (i % 2) * 1.4, land.z - i] : [land.x + dx, land.z + dz], p = b.map.nearest(spot[0], spot[1]), f = b.make(1, kind, id === 'keep' && kind === 'leader' ? 'Ranulf' : b.name(used, 1), p.x, p.z); used.add(f.name); f.group = g; f.yaw = land.face; if (levy) { f.hp = f.maxHp = 52; f.react += 0.05; f.temp = 1.3; f.bold = 0.7; f.slowArm = 1.55; } else if (kind === 'leader' && id !== 'keep') { f.maxHp = f.hp = 125; } if (id === 'keep') f.maxHp = f.hp *= kind === 'leader' ? 1.5 : 1.08; f.maxHp = f.hp *= 1 + 0.12 * r; f.react -= 0.012 * r; if (i % 3 === 2) f.eager = true; f.might = (levy ? 1.28 : 1.52) + 0.11 * this.s.free.length; outfit(f); w.ev('spawn', f); });
    this.bands.push({ id, squad: q, beat, from: w.time, quiet: 0, rout: 0 }); return q;
  }
  private sleep(k: Band) { const w = this.b.world; for (const f of w.fighters.filter(f => f.side === 1 && f.group === k.squad.group)) { f.phase = 'gone'; w.ev('despawn', f); } w.fighters = w.fighters.filter(f => !(f.side === 1 && f.group === k.squad.group)); this.bands = this.bands.filter(q => q !== k); }
  /** Everything that happens between the blows. */
  tick(dt: number) {
    const b = this.b, w = b.world, c = b.cap, s = this.s; this.calls -= dt;
    if (this.calls <= 0) {
      this.calls = 0.5; const busy = () => w.fighters.filter(f => f.side === 1 && f.up && !(f as any).hosted).length; for (const id of Object.keys(HOLDS).sort((a, b) => hyp(SITES[a], c) - hyp(SITES[b], c))) { if (s.free.includes(id) || this.bands.some(k => k.id === id)) continue; if (id === 'keep' && !this.open) continue; const S = SITES[id]; const d = hyp(c, S), W = WAKE + (id === 'keep' ? 10 : 0); if (d < W && (busy() < 9 || d < 44)) this.wake(id, HOLDS[id].crew, { ...HOLDS[id].land, x: S.x, z: S.z }, false); }
      for (const t of s.storm ? [] : BEATS) { if (busy() > 10 || this.beaten.has(t.id) || this.bands.some(k => k.id === t.id)) continue; const i = t.beat.findIndex(p => { const d = hyp(p, c); return d > 44 && d < 74; }); if (i < 0) continue; const p = t.beat[i], q = this.wake(t.id, t.crew, { x: p.x, z: p.z, face: 0, posts: [[0, 0]], arch: [[0, 0]], fall: { ...p }, beat: t.beat }, true); q.step = i + 1; }
      for (const k of this.bands.slice()) if (!k.squad.alarmed && hyp(c, k.squad.land!) > SLEEP) this.sleep(k);
      for (const id in SITES) if (!s.seen.includes(id) && hyp(c, SITES[id]) < SITES[id].r + 26) { s.seen.push(id); w.ev('found', c, { place: id }); }
    }
    if (this.open && !s.breach) { const k = this.bands.find(k => k.id === 'keep'); if (k && !within(c.x, c.z)) k.squad.alarmed = false; }      // Ranulf waits in his yard for whoever gets in
    for (const k of this.bands.slice()) {
      const men = w.fighters.filter(f => f.side === 1 && f.group === k.squad.group), up = men.filter(f => f.up), left = up.filter(f => !f.fleeing || hyp(f, c) < 9); k.quiet = left.length ? 0 : k.quiet + dt; k.rout = left.length && up.every(f => f.fleeing) ? k.rout + dt : 0; if (k.rout > 2.5) for (const f of left) { f.set('yield', 9, w.time); f.blocking = false; k.squad.say(f, 'yield', {}, 0, true); w.ev('yield', f); }     // beaten, and nowhere to run
      if (men.length) k.had = true; if (k.quiet < 2.4 || !k.had || !k.beat && this.war.held(k.id)) continue;
      for (const f of up) { f.set('gone', 9, w.time); w.ev('gone', f); } this.bands = this.bands.filter(q => q !== k); if (k.beat) { this.beaten.add(k.id); this.pay(12, null); w.ev('beaten', c, { place: k.id }); } else this.free(k.id);
    }
    if (b.squads[1] !== this.first) b.squads[1] = this.first;
    this.fire(dt); this.tidy(dt); if (this.won && w.time - this.won > 3.5 && !b.over) { b.over = 1; b.overT = w.time; } if (!b.over && this.war.hold?.ended === 'lost') { b.over = 2; b.overT = w.time; } if (!b.over && c.phase === 'dead') { this.war.book(); b.over = 2; b.overT = w.time; s.falls++; s.silver = Math.round(s.silver * 0.8); for (const k of ['spear', 'sword', 'axe', 'bow'] as Kind[]) if (!s.at![k]) { const n = s.army![k]; s.army![k] = n ? Math.min(n, Math.max(3, Math.round(n * 0.78))) : 0; this.lost += n - s.army![k]; } }
  }
  /** The band that matters most to the captain now; the rest of the game speaks to it. */
  get first(): Squad { let q = this.b.idle, d = 1e9; for (const k of this.bands) { const e = hyp(k.squad.land!, this.b.cap) - (k.squad.alarmed ? 60 : 0); if (e < d) { d = e; q = k.squad; } } return q; }
  private free(id: string) {
    const s = this.s, w = this.b.world, S = SITES[id], H = HOLDS[id]; if (s.free.includes(id)) return; const was = this.open; s.free.push(id); s.fire = id; const again = (s.won ||= []).includes(id); if (!again) s.won.push(id); delete s.foe![id]; this.pay(again ? Math.round(H.silver * 0.4) : H.silver, null); w.ev('free', { id: this.b.cap.id, x: S.x, z: S.z }, { place: id, again }); if (!again && RISING[id]) this.war.raise(RISING[id], S);
    if (!again) { if (id === 'road') s.up.mail = Math.min(TOP, s.up.mail + 1); if (id === 'tower') this.recruit('archer', S.x + 1, S.z + 1); if (id === 'pens') this.recruit('axe', S.x + 1, S.z + 2); }
    this.fit(this.b.cap); if (!was && this.open && id !== 'keep') { w.ev('gate', { id: this.b.cap.id, x: SITES.keep.x, z: SITES.keep.z - 21 }); } if (id === 'keep') { this.won = w.time; s.breach = true; this.b.map.gate(true); } for (const f of w.fighters) if (f.side === 0) f.morale = 1; for (const c of this.war.mine4()) c.morale = Math.min(1, c.morale + 0.25); this.b.squads[0].lost = 0; this.done[id] = w.time;
  }
  /** Hold still by a fire that is ours, and everyone is made whole again. */
  private fire(dt: number) {
    const b = this.b, c = b.cap, w = b.world; this.near = null; for (const id of ['camp', ...this.s.free]) if (hyp(c, FIRES[id]) < 3.2) this.near = id; const calm = !this.bands.some(k => k.squad.alarmed) && (!this.war.hold || this.war.hold.quiet); if (!this.near || !calm || !this.asking || c.phase !== 'free') { this.rest = 0; return; } (c as any).kneel = w.time; this.rest += dt; if (this.rest < 1.3) return;
    this.rest = 0; this.asking = false; this.camp(this.near);
  } asking = false;
  camp(id: string) {
    const b = this.b, w = b.world, c = b.cap, s = this.s; s.fire = id; c.hp = c.maxHp; c.st = 100; c.binds = 2; c.wounds.fill(0); const there = new Set<string>(); for (const f of w.fighters) if (f.side === 0 && f !== c && !(f as any).hosted && f.phase !== 'dead' && f.phase !== 'gone') { there.add(f.name); f.hp = f.maxHp; f.wounds.fill(0); f.fleeing = false; f.morale = 1; f.rescued = false; if (f.phase !== 'free') { f.set('stagger', 1.1, w.time); f.rising = true; } }
    const riding = new Set(s.men.slice(0, RIDE).map(m => m.name)); for (const f of w.fighters.slice()) if (f.side === 0 && f !== c && !(f as any).hosted && !riding.has(f.name)) { w.ev('despawn', f); w.fighters = w.fighters.filter(q => q !== f); }
    s.men.slice(0, RIDE).forEach((m, i) => { if (!there.has(m.name)) { const g = w.fighters.find(f => f.side === 0 && f.name === m.name && !(f as any).hosted); if (g) { w.ev('despawn', g); w.fighters = w.fighters.filter(f => f !== g); } const f = this.join(m, i); w.ev('spawn', f); } }); this.beaten.clear(); this.b.cap.spent = false; const back = this.war.rest(); w.ev('rest', c, { place: id, back });
  }
  /** After a fight the fallen who still live get up; the dead are left behind, and forgotten once out of sight. */
  private tidy(dt: number) {
    const b = this.b, w = b.world, c = b.cap; if ((this.tidyT -= dt) > 0) return; this.tidyT = 1; const calm = !this.bands.some(k => k.squad.alarmed && hyp(k.squad.land!, c) < 50);
    for (const f of w.fighters.slice()) {
      if (f === c || (f as any).hosted) continue; if (f.side === 0 && calm && (f.phase === 'out' || (f.phase === 'down' && f.bleed < 24))) { f.hp = f.maxHp * 0.6; f.rescued = false; f.set('stagger', 1.2, w.time); f.rising = true; f.morale = 0.9; w.ev('up', f, { by: -1 }); }
      if (f.side === 0 && f.phase === 'dead' && this.s.men.some(m => m.name === f.name)) this.s.men = this.s.men.filter(m => m.name !== f.name); if (!f.up && f.phase !== 'down' && (hyp(f, c) > 70 || f.phase === 'gone')) { w.ev('despawn', f); w.fighters = w.fighters.filter(q => q !== f); }
    }
  }
  /** Silver for the fallen. */
  hear(e: any) {
    if (e.k === 'turned') { const f = this.b.world.by(e.id); if (f && !(f as any).hosted) { this.arm(f); f.hp = f.maxHp * 0.7; if (!this.s.men.some(m => m.name === f.name)) this.s.men.push({ name: f.name, kind: f.kind }); } } if ((e.k === 'die' || e.k === 'down' || e.k === 'yield') && e.by !== undefined) { const v = this.b.world.by(e.id), a = this.b.world.by(e.by); if (v && v.side === 1 && a?.side === 0 && !(v as any).paid) { (v as any).paid = true; this.s.kills++; this.pay((v as any).hosted ? 3 : (KIND[v.kind] || 6) + (v.eager ? -2 : 0), v); } } }
  /** From one fire that is ours to another. */
  travel(id: string) { const w = this.b.world, c = this.b.cap, f = FIRES[id]; for (const k of this.bands.slice()) this.sleep(k); this.s.fire = id; c.x = c.px = f.x + 0.4; c.z = c.pz = f.z + 2.2; c.vx = c.vz = 0; c.set('free', 0, w.time); let i = 0; for (const m of w.fighters) if (m.side === 0 && m !== c && m.phase !== 'dead') { const p = this.b.map.nearest(c.x + (i % 2 ? 1 : -1) * (1.7 + (i >> 1) * 1.1), c.z - 1.5 - (i >> 1) * 0.5); m.x = m.px = p.x; m.z = m.pz = p.z; m.path = []; i++; } this.calls = 0; this.war.draw(); }
  buy(k: Up) { const s = this.s, n = s.up[k], p = price(n); if (n >= TOP || s.silver < p) return false; s.silver -= p; s.up[k]++; this.fit(this.b.cap); return true; }
  hire(kind: string) { if (this.s.silver < HIRE || this.s.men.length >= BAND) return null; this.s.silver -= HIRE; const p = FIRES[this.near || this.s.fire]; return this.recruit(kind, p.x + 2, p.z + 1); }
  /** By the fire: take a man along who was waiting in camp, in place of another. */
  swap(name: string) { const m = this.s.men, i = m.findIndex(q => q.name === name); if (i < RIDE) return; const [q] = m.splice(i, 1), [old] = m.splice(RIDE - 1, 1, q); if (old) m.push(old); this.camp(this.near || this.s.fire); }
  /** What to do now, in one line. */
  get goal(): { text: string; id: string | null } {
    if (this.war.hold) return { text: this.war.hold.news, id: 'keep' }; const s = this.s, k = this.bands.find(k => k.squad.alarmed && !k.beat && hyp(k.squad.land!, this.b.cap) < 50); if (k) { const n = this.b.world.fighters.filter(f => f.side === 1 && f.group === k.squad.group && f.up).length; return { text: `${HOLDS[k.id].task}: ${n + this.war.cos.filter(c => c.side && c.from === k.id && c.fit).reduce((q, c) => q + c.alive, 0)} left`, id: k.id }; }
    const R = this.war.raiding(); if (R.length) return { text: `Ranulf’s men are marching on ${SITES[R[0].raid].name.replace(/^The /, 'the ')}: ${R.reduce((q, c) => q + c.alive, 0)} of them`, id: R[0].raid };
    if (this.won) return { text: 'The valley is free', id: null }; if (this.open) return { text: this.war.siege.news, id: 'keep' }; const n = s.free.length; return { text: n ? `Free ${NEED - n} more place${NEED - n === 1 ? '' : 's'} before you can storm the castle` : `Free ${NEED} places before you can storm Ranulf’s castle. Start with Millbrook`, id: n ? null : 'village' };
  }
}
