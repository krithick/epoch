// One fight at the ford: who is there, the clock, and how it ends.
import { outfit, Fighter, WEAPONS, World, Order, idle } from './core';
import { GameMap } from './map';
import { Rng } from './rng';
import { Squad } from './squad';
import { STYLES, styleOf } from './brain';
import { OURS, THEIRS } from './barks';
import { Valley, ValleyState } from './valley';
import { FIELD, Host } from './host';

/** An enemy who got away. He comes back, and he remembers. */
export interface Veteran { name: string; kind: string; book: number[][]; met: number; scar: boolean }
export type Mode = 'ford' | 'duel' | 'spar' | 'valley' | 'ring' | 'field';
export interface Setup { seed: number; net: Float32Array; mode?: Mode; rung?: number; weapon?: string; returning?: Veteran[]; mercy?: number; level?: number; men?: string[]; valley?: ValleyState; /** How many men each side brings to the field. */ size?: number; /** Men won in earlier battles, and how much the enemy fears your justice. */ extra?: number; dread?: number }
/** The men you meet one at a time, each harder than the last. */
export const LADDER: { kind: string; arm?: string; name: string; title: string; react: number; tempo: number; temp: number; hp: number; slow: number; style: string; says: string }[] = [
  { kind: 'sword', name: 'Odo', title: 'a footman', react: 0.36, tempo: 1.35, temp: 1.2, hp: 100, slow: 1.5, style: 'brawler', says: 'Let us see what you are made of.' }, { kind: 'spear', name: 'Till', title: 'a spearman', react: 0.31, tempo: 1.1, temp: 1, hp: 118, slow: 1.4, style: 'lancer', says: 'You will not get past the point.' }, { kind: 'axe', name: 'Ulric', title: 'a poleaxe man', react: 0.29, tempo: 0.85, temp: 0.86, hp: 165, slow: 1.32, style: 'crusher', says: 'One is all I need.' }, { kind: 'sword', arm: 'mace', name: 'Conrad', title: 'an old soldier', react: 0.235, tempo: 0.7, temp: 0.7, hp: 180, slow: 1.26, style: 'trickster', says: 'I have buried better swordsmen.' }, { kind: 'leader', name: 'Ranulf', title: 'their leader', react: 0.215, tempo: 0.6, temp: 0.64, hp: 200, slow: 1.2, style: 'master', says: 'So. The captain.' }];
const KITS: Record<string, { w: string; hp: number; sp: number; react: number; temp: number; tempo: number }> = {
  sword: { w: 'sword', hp: 100, sp: 4, react: 0.3, temp: 0.9, tempo: 1.1 }, spear: { w: 'spear', hp: 92, sp: 3.9, react: 0.3, temp: 0.9, tempo: 1.15 }, axe: { w: 'axe', hp: 112, sp: 3.7, react: 0.29, temp: 0.85, tempo: 1.2 },
  archer: { w: 'knife', hp: 70, sp: 4.1, react: 0.33, temp: 1, tempo: 1.2 }, leader: { w: 'sword', hp: 150, sp: 4.1, react: 0.24, temp: 0.65, tempo: 0.8 },
};
export class Battle {
  world: World; squads: [Squad, Squad]; over: 0 | 1 | 2 = 0; overT = 0; rng: Rng; helpT = 0; helping: Fighter | null = null; map = new GameMap(); private flee = 0; valley: Valley | null = null; host: Host | null = null; idle!: Squad; net: Float32Array; make!: (side: 0 | 1, kind: string, name: string, x: number, z: number) => Fighter;
  base(kind: string) { return KITS[kind]?.hp ?? 100; }
  /** A name nobody here has yet. */
  name(used: Set<string>, side = 0) { const l = (side ? THEIRS : OURS).filter(n => !used.has(n) && n !== 'Ranulf'); return l.length ? this.rng.pick(l) : side ? 'A levy' : 'A villager'; }
  constructor(public cfg: Setup) {
    const r = (this.rng = new Rng(cfg.seed)), w = (this.world = new World(this.map, r)), lvl = cfg.level || 0; let id = 0; this.net = cfg.net;
    this.squads = [new Squad(0, w, cfg.net), new Squad(1, w, cfg.net)]; (w as any).squads = this.squads; w.ease = true; w.hard = lvl; w.soft = 0.86; this.squads[1].mercy = cfg.mercy ?? 0.5; this.squads[1].maxTokens = lvl > 1 ? 3 : 2; this.squads[0].maxTokens = 2;
    const make = this.make = (side: 0 | 1, kind: string, name: string, x: number, z: number) => { const k = KITS[kind], f = new Fighter(id++, side, kind, name, WEAPONS[k.w], k.hp, k.sp); f.tempo = k.tempo; f.react = k.react - (side ? lvl * 0.015 : 0); f.temp = k.temp; f.bold = r.range(0.25, 0.85); f.style = styleOf(kind, id); f.z = z; w.add(f, x, z, side ? Math.PI : 0); return f; };
    const cap = new Fighter(id++, 0, 'captain', 'Captain', WEAPONS[cfg.weapon || 'sword'], 130, 4.7, 1); w.add(cap, 0, -21, 0); w.captain = cap; cap.bold = 1; cap.fury = 35; w.onCaptain = (c, k) => this.squads[1].witness(c, k); const mode = cfg.mode || 'ford'; this.idle = this.squads[1]; w.onCaptain = (c, k) => { if (this.valley) for (const q of this.valley.bands) q.squad.witness(c, k); else this.squads[1].witness(c, k); };
    (w as any).room = mode === 'ford' || mode === 'valley' || mode === 'ring' || mode === 'field'; (w as any).ring = mode === 'ring' || mode === 'field' ? { atOnce: 1 } : null; if (mode === 'valley') { w.soft = 1; this.valley = new Valley(this, cfg.valley!); return; }
    if (mode === 'field') { (w as any).wide = true; w.hard = Math.min(2, lvl / 2); cap.x = cap.px = FIELD.x; cap.z = cap.pz = FIELD.z - 22.4; cap.hp = cap.maxHp = 170; cap.yaw = 0; for (const s of this.squads) { s.alarmed = true; s.tactic = 'push'; s.maxTokens = 2; } this.host = new Host(this, cfg.size || 90, Math.min(6, lvl), cfg.extra || 0, cfg.dread || 0); return; }
    if (mode !== 'ford') {                                                       // one on one, on our own bank
      w.ease = false; w.soft = 0.64; cap.fury = 0; const L = LADDER[Math.min(LADDER.length - 1, cfg.rung || 0)], f = make(1, mode === 'spar' ? 'sword' : L.kind, mode === 'spar' ? 'Hob' : L.name, 0.4, -15.2); cap.yaw = 0; f.yaw = Math.PI; if (mode === 'spar') { f.kind = 'hob'; f.deathless = true; f.react = 0.34; f.temp = 1; f.style = null; } else { if (L.arm) { f.w = WEAPONS[L.arm]; f.own = L.arm; } f.react = L.react; f.tempo = L.tempo; f.temp = L.temp; f.hp = f.maxHp = L.hp; f.slowArm = L.slow; f.style = STYLES[L.style]; f.might = [1, 1.05, 1.15, 1.35, 1.5][LADDER.indexOf(L)] || 1; } this.squads[1].alarmed = true; this.squads[1].tactic = 'push'; f.bold = 1; return;
    }
    const ours = ['sword', 'spear', 'axe', 'sword', 'archer'], names = cfg.men || shuffle(OURS, r).slice(0, ours.length);
    ours.forEach((k, i) => { const f = make(0, k, names[i], (i % 2 ? 1 : -1) * (1.9 + (i >> 1) * 1.25), -20.6 - (i >> 1) * 0.35); f.order = { do: 'follow', t: 0 }; outfit(f); });
    const theirs = ['leader', 'sword', 'spear', 'axe', 'archer', 'sword'].concat(lvl > 0 ? ['sword'] : [], lvl > 1 ? ['axe'] : [], lvl > 2 ? ['spear'] : []), pool = shuffle(THEIRS.filter(n => !(cfg.returning || []).some(v => v.name === n)), r), back = (cfg.returning || []).slice();
    const posts: [number, number][] = [[2, 12.4], [-1.4, 6], [1.6, 6.2], [-4.6, 7.4], [5.2, 7], [-3.8, 11], [0.4, 9], [-7, 11.4], [8.6, 9.4], [3.8, 11.4], [-2.6, 11.2], [4.4, 12.4], [0.6, 16], [3, 16.6], [-0.2, 7.2], [3.4, 8], [-2.4, 8.8]];
    const levies = ['sword', 'spear', 'sword', 'sword', 'spear', 'sword', 'sword'].slice(0, 2 + (lvl >> 1)); theirs.push(...levies);
    theirs.forEach((k, i) => { const levy = i >= theirs.length - levies.length, v = levy ? -1 : back.findIndex(b => b.kind === k), old = v >= 0 ? back.splice(v, 1)[0] : null, f = make(1, k, old ? old.name : pool.pop() || 'A levy', posts[i % posts.length][0], posts[i % posts.length][1]); if (levy) { f.eager = true; f.hp = f.maxHp = 52; f.react += 0.05; f.temp = 1.3; f.bold = 0.75; f.slowArm = 1.55; } outfit(f); if (old) { f.book = old.book.map(q => q.slice()); f.met = old.met; f.scar = old.scar; f.hp = f.maxHp *= 1.12; f.react -= 0.02; f.bold = Math.min(1, f.bold + 0.2); } });
  }
  get cap() { return this.world.captain!; }
  order(ids: number[] | null, o: Omit<Order, 't'>, quiet = false) { return this.squads[0].give(ids, o, quiet); }
  /** The captain kneels by a wounded friend: hold the key until he is up. */
  capHelp(dt: number, on: boolean) {
    const w = this.world, c = this.cap; let d: Fighter | null = null, bd = 1.9; if (on && c.phase === 'free') for (const f of w.fighters) if (f.side === 0 && f.phase === 'down') { const q = w.dist(f, c); if (q < bd) { bd = q; d = f; } }
    if (!d) { this.helping = null; this.helpT = 0; return; } if (this.helping !== d) this.helpT = 0; this.helping = d; this.helpT += dt; if (this.helpT > 1.8) { this.squads[0].lift(d, c); d.bold = Math.min(1, d.bold + 0.2); this.helpT = 0; this.helping = null; }
  }
  script: ((dt: number) => void) | null = null;       // the practice partner is led by hand
  tick(dt: number) {
    const w = this.world, mode = this.cfg.mode || 'ford', V = this.valley; if (V) { this.sweep(dt, V); return; } for (const s of this.squads) { s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.26 + 0.05 * s.side; s.think(); } }
    for (const f of w.fighters) if (f !== w.captain) this.squads[f.side].drive(f, dt); if (this.script) this.script(dt);
    const from = w.events.length; w.step(dt); for (let k = from; k < w.events.length; k++) { const e = w.events[k]; if (e.k !== 'bark') for (const s of this.squads) s.hear(e); if (this.host && e.k === 'cried' && e.id === this.cap.id) this.host.rally(this.cap); if (this.host && e.k === 'murder' && e.by === this.cap.id) this.host.put++; }
    if (this.host) { this.host.tick(dt); if (this.host.over && !this.over) { this.over = this.host.over; this.overT = w.time; } }
    if (mode === 'ring') for (const f of w.fighters) if (f !== w.captain) { f.morale = 1; f.fleeing = false; }                                  // the training ground: nobody wins, nobody runs
    if (mode === 'duel' && !this.over) { const f = w.fighters[1]; f.morale = 1; f.fleeing = false; if (this.cap.phase === 'down' || this.cap.phase === 'dead') { this.over = 2; this.overT = w.time; } else if (!f.up) { this.over = 1; this.overT = w.time; } }
    if (!this.over && mode === 'ford') {
      const them = w.fighters.filter(f => f.side === 1 && f.up); this.flee = them.length && them.every(f => f.fleeing) ? this.flee + dt : 0;
      if (!them.length || this.flee > 5) { this.over = 1; this.overT = w.time; this.squads[0].say(this.squads[0].near(this.cap, null, 60), 'win', {}, 0, true); } else if (this.cap.phase === 'dead') { this.over = 2; this.overT = w.time; }
    }
  }
  private sweep(dt: number, V: Valley) {
    const w = this.world, H = V.war, all = [this.squads[0], ...V.bands.map(k => k.squad), H.squad]; for (const s of all) { s.thinkT -= dt; if (s.thinkT <= 0) { s.thinkT = 0.26 + 0.05 * s.side; s.think(); } }
    const by = new Map(V.bands.map(k => [k.squad.group, k.squad])); by.set(999, H.squad); for (const f of w.fighters) if (f !== w.captain) { const s = f.side ? by.get(f.group) : this.squads[0]; if (s) s.drive(f, dt); } if (this.script) this.script(dt);
    const from = w.events.length; w.step(dt); for (let k = from; k < w.events.length; k++) { const e = w.events[k]; if (e.k !== 'bark') { for (const s of all) s.hear(e); V.hear(e); if (e.k === 'cried' && e.id === this.cap.id) H.rally(this.cap); if (e.k === 'murder' && e.by === this.cap.id && ++H.put % 3 === 0) V.s.dread = Math.min(3, (V.s.dread || 0) + 1); } } V.tick(dt); H.tick(dt);
  }
  report() {
    const w = this.world, tell = (f: Fighter) => f.phase === 'dead' ? 'dead' : f.phase === 'yield' ? 'prisoner' : f.phase === 'gone' || (f.side && f.fleeing) ? 'escaped' : f.phase === 'down' || f.phase === 'out' ? 'wounded' : f.fleeing ? 'fled' : 'standing';
    const men = w.fighters.map(f => ({ id: f.id, side: f.side, name: f.name, kind: f.kind, fate: tell(f), kills: f.kills, rescued: f.rescued, met: f.met }));
    const away: Veteran[] = w.fighters.filter(f => f.side === 1 && tell(f) === 'escaped' && f.kind !== 'archer' || (this.over === 2 && f.side === 1 && f.up)).map(f => ({ name: f.name, kind: f.kind, book: f.book, met: f.met + 1, scar: f.scar || f.hp < f.maxHp * 0.6 })).slice(0, 5);
    return { won: this.over === 1, time: w.time, men, away, lessons: this.squads[1].lessons, mercy: this.squads[1].mercy };
  }
}
const shuffle = (a: string[], r: Rng) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = r.int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
