// One fight at the ford: who is there, the clock, and how it ends.
import { Fighter, WEAPONS, World, Order, newBook } from './core';
import { GameMap } from './map';
import { Rng } from './rng';
import { Squad } from './squad';
import { OURS, THEIRS } from './barks';

/** An enemy who got away. He comes back, and he remembers. */
export interface Veteran { name: string; kind: string; book: number[][]; met: number; scar: boolean }
export interface Setup { seed: number; net: Float32Array; returning?: Veteran[]; mercy?: number; level?: number; men?: string[] }
const KITS: Record<string, { w: string; hp: number; ar: number; sp: number; react: number; temp: number }> = {
  sword: { w: 'sword', hp: 100, ar: 0.3, sp: 4.2, react: 0.27, temp: 0.9 }, spear: { w: 'spear', hp: 90, ar: 0.22, sp: 4.1, react: 0.27, temp: 0.9 }, axe: { w: 'axe', hp: 115, ar: 0.36, sp: 3.9, react: 0.27, temp: 0.85 },
  archer: { w: 'knife', hp: 70, ar: 0.12, sp: 4.3, react: 0.3, temp: 1 }, leader: { w: 'sword', hp: 175, ar: 0.42, sp: 4.2, react: 0.21, temp: 0.6 },
};
export class Battle {
  world: World; squads: [Squad, Squad]; over: 0 | 1 | 2 = 0; overT = 0; rng: Rng; helpT = 0; helping: Fighter | null = null; map = new GameMap(); private flee = 0;
  constructor(public cfg: Setup) {
    const r = (this.rng = new Rng(cfg.seed)), w = (this.world = new World(this.map, r)), lvl = cfg.level || 0; let id = 0;
    this.squads = [new Squad(0, w, cfg.net), new Squad(1, w, cfg.net)]; (w as any).squads = this.squads; w.ease = true; this.squads[1].mercy = cfg.mercy ?? 0.5; this.squads[1].maxTokens = lvl > 1 ? 3 : 2; this.squads[0].maxTokens = 2;
    const make = (side: 0 | 1, kind: string, name: string, x: number, z: number) => { const k = KITS[kind], f = new Fighter(id++, side, kind, name, WEAPONS[k.w], k.hp, k.ar, k.sp); f.react = k.react - (side ? lvl * 0.015 : 0); f.temp = k.temp; f.bold = r.range(0.25, 0.85); f.z = z; w.add(f, x, z, side ? Math.PI : 0); return f; };
    const cap = new Fighter(id++, 0, 'captain', 'Captain', WEAPONS.sword, 150, 0.36, 4.7, 1); w.add(cap, 0, -21, 0); w.captain = cap; cap.bold = 1;
    const ours = ['sword', 'sword', 'spear', 'spear', 'sword', 'axe', 'spear', 'sword', 'archer', 'archer'], names = cfg.men || shuffle(OURS, r).slice(0, ours.length);
    ours.forEach((k, i) => { const f = make(0, k, names[i], (i % 2 ? 1 : -1) * (1.9 + (i >> 1) * 1.25), -20.6 - (i >> 1) * 0.35); f.order = { do: 'follow', t: 0 }; });
    const theirs = ['leader', 'sword', 'spear', 'axe', 'sword', 'archer', 'spear', 'sword', 'axe', 'archer', 'spear', 'sword'].concat(lvl > 0 ? ['sword'] : [], lvl > 1 ? ['axe'] : []), pool = shuffle(THEIRS.filter(n => !(cfg.returning || []).some(v => v.name === n)), r), back = (cfg.returning || []).slice();
    const posts: [number, number][] = [[2, 12.4], [-1.4, 6], [1.6, 6.2], [-4.6, 7.4], [5.2, 7], [-3.8, 11], [0.4, 9], [-7, 11.4], [8.6, 9.4], [3.8, 11.4], [-2.6, 11.2], [4.4, 12.4], [0.6, 16], [3, 16.6]];
    theirs.forEach((k, i) => { const v = back.findIndex(b => b.kind === k), old = v >= 0 ? back.splice(v, 1)[0] : null, f = make(1, k, old ? old.name : pool.pop()!, posts[i][0], posts[i][1]); if (old) { f.book = old.book.map(q => q.slice()); f.met = old.met; f.scar = old.scar; f.hp = f.maxHp *= 1.12; f.react -= 0.02; f.bold = Math.min(1, f.bold + 0.2); } });
    w.onCaptain = (c, k) => this.squads[1].witness(c, k);
  }
  get cap() { return this.world.captain!; }
  order(ids: number[] | null, o: Omit<Order, 't'>, quiet = false) { return this.squads[0].give(ids, o, quiet); }
  /** The captain kneels by a wounded friend: hold the key until he is up. */
  capHelp(dt: number, on: boolean) {
    const w = this.world, c = this.cap; let d: Fighter | null = null, bd = 1.9; if (on && c.phase === 'free') for (const f of w.fighters) if (f.side === 0 && f.phase === 'down') { const q = w.dist(f, c); if (q < bd) { bd = q; d = f; } }
    if (!d) { this.helping = null; this.helpT = 0; return; } if (this.helping !== d) this.helpT = 0; this.helping = d; this.helpT += dt; if (this.helpT > 1.8) { this.squads[0].lift(d, c); d.bold = Math.min(1, d.bold + 0.2); this.helpT = 0; this.helping = null; }
  }
  tick(dt: number) {
    const w = this.world; for (const s of this.squads) { s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.26 + 0.05 * s.side; s.think(); } }
    for (const f of w.fighters) if (f !== w.captain) this.squads[f.side].drive(f, dt);
    const from = w.events.length; w.step(dt); for (let k = from; k < w.events.length; k++) { const e = w.events[k]; if (e.k !== 'bark') for (const s of this.squads) s.hear(e); }
    if (!this.over) {
      const them = w.fighters.filter(f => f.side === 1 && f.up); this.flee = them.length && them.every(f => f.fleeing) ? this.flee + dt : 0;
      if (!them.length || this.flee > 5) { this.over = 1; this.overT = w.time; this.squads[0].say(this.squads[0].near(this.cap, null, 60), 'win', {}, 0, true); } else if (this.cap.phase === 'dead') { this.over = 2; this.overT = w.time; }
    }
  }
  report() {
    const w = this.world, tell = (f: Fighter) => f.phase === 'dead' ? 'dead' : f.phase === 'yield' ? 'prisoner' : f.phase === 'gone' || (f.side && f.fleeing) ? 'escaped' : f.phase === 'down' || f.phase === 'out' ? 'wounded' : f.fleeing ? 'fled' : 'standing';
    const men = w.fighters.map(f => ({ id: f.id, side: f.side, name: f.name, kind: f.kind, fate: tell(f), kills: f.kills, rescued: f.rescued, met: f.met }));
    const away: Veteran[] = w.fighters.filter(f => f.side === 1 && tell(f) === 'escaped' && f.kind !== 'archer' || (this.over === 2 && f.side === 1 && f.up)).map(f => ({ name: f.name, kind: f.kind, book: f.book, met: f.met + 1, scar: f.scar || f.hp < f.maxHp * 0.6 })).slice(0, 5);
    return { won: this.over === 1, time: w.time, men, away, lessons: this.squads[1].lessons, mercy: this.squads[1].mercy };
  }
}
const shuffle = (a: string[], r: Rng) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = r.int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export { newBook };
