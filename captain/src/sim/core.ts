// The fight itself: bodies, swings, blocks, parries, wounds and arrows.
// The player and every NPC send the same Intent and obey the same rules.
import { Rng } from './rng';
import { GameMap } from './map';

export type Phase = 'free' | 'wind' | 'act' | 'rec' | 'stagger' | 'dodge' | 'down' | 'dead' | 'yield' | 'gone' | 'out';
export type Move = 'light' | 'heavy' | 'shove' | 'shot';
export interface MoveSpec { wind: number; act: number; rec: number; arc: number; dmg: number; st: number; reach: number }
export interface Weapon { key: string; shield: boolean; two: boolean; light: MoveSpec; heavy: MoveSpec; shove: MoveSpec }
const m = (wind: number, act: number, rec: number, arc: number, dmg: number, st: number, reach: number): MoveSpec => ({ wind, act, rec, arc: arc * Math.PI / 180, dmg, st, reach });
const SHOVE = m(0.2, 0.1, 0.34, 80, 4, 14, 1.35);
export const WEAPONS: Record<string, Weapon> = {
  sword: { key: 'sword', shield: true, two: false, light: m(0.24, 0.14, 0.24, 115, 24, 11, 1.8), heavy: m(0.56, 0.16, 0.46, 95, 48, 24, 2.0), shove: SHOVE },
  spear: { key: 'spear', shield: true, two: false, light: m(0.3, 0.12, 0.32, 30, 22, 12, 2.7), heavy: m(0.64, 0.14, 0.5, 34, 42, 23, 3.0), shove: SHOVE },
  axe: { key: 'axe', shield: false, two: true, light: m(0.36, 0.16, 0.34, 130, 34, 15, 2.05), heavy: m(0.78, 0.18, 0.58, 110, 66, 29, 2.25), shove: SHOVE },
  knife: { key: 'knife', shield: false, two: false, light: m(0.22, 0.12, 0.26, 90, 15, 9, 1.3), heavy: m(0.5, 0.14, 0.44, 80, 28, 18, 1.4), shove: SHOVE },
};
export interface Intent { mx: number; mz: number; sprint: boolean; yaw: number; light: boolean; heavy: boolean; hold: boolean; shove: boolean; block: boolean; dodge: boolean; feint: boolean; shoot: boolean }
export const idle = (): Intent => ({ mx: 0, mz: 0, sprint: false, yaw: NaN, light: false, heavy: false, hold: false, shove: false, block: false, dodge: false, feint: false, shoot: false });

export type Choice = 0 | 1 | 2 | 3 | 4;            // what the captain did: light, heavy, shove, block, dodge
export const CHOICES = ['light', 'heavy', 'shove', 'block', 'dodge'] as const;
export const CONTEXTS = ['open', 'threat', 'hurt'] as const;   // starting a fight, facing a raised weapon, just been hit
export const newBook = () => CONTEXTS.map(() => [0, 0, 0, 0, 0]);

export interface Order { do: 'follow' | 'hold' | 'charge' | 'flank' | 'guard' | 'back' | 'target'; x?: number; z?: number; side?: number; target?: number; t: number }
export const ANGLE = (a: number) => { while (a > Math.PI) a -= 6.2831853; while (a < -Math.PI) a += 6.2831853; return a; };

export class Fighter {
  x = 0; z = 0; vx = 0; vz = 0; yaw = 0; px = 0; pz = 0; kx = 0; kz = 0;     // position, velocity, last position, knock-back
  hp: number; st = 100; phase: Phase = 'free'; move: Move = 'light'; t = 0; dur = 0; t0 = 0;
  prevPhase: Phase = 'free'; prevMove: Move = 'light'; prevT0 = 0;
  combo = 0; hits: number[] = []; blocking = false; blockT = 0; charging = false; feint = false; lunge = 0; dodgeX = 0; dodgeZ = 0; idleSt = 0; helped = 0;
  lastHurt = -9; lastBlocked = -9; lastAct = -9; hurtBy = -1; bleed = 0; rescued = false; kills = 0; parries = 0; dealt = 0;
  // mind
  target = -1; order: Order = { do: 'follow', t: 0 }; role = 'line'; slot = 0; token = false; think = 0; plan = 0; planT = 0; planDur = 0; side2 = 1;
  react = 0.26; temp = 1; bold = 0.5; morale = 0.8; fleeing = false; why = ''; book = newBook(); seenN = 0; told: string[] = [];
  path: { x: number; z: number }[] = []; pathT = -9; pathX = 0; pathZ = 0; help = -1; helpT = 0; shotT = 0; sinceSeen = 9; dragBy = -1; rest = 0; met = 0; guardKey = 0; guardOn = false; scar = false;
  intent: Intent = idle();
  constructor(public id: number, public side: 0 | 1, public kind: string, public name: string, public w: Weapon, public maxHp: number, public armor: number, public speed: number, public slowArm = 1.35) { this.hp = maxHp; }
  get up() { return this.phase !== 'down' && this.phase !== 'dead' && this.phase !== 'yield' && this.phase !== 'gone' && this.phase !== 'out'; }
  get archer() { return this.kind === 'archer'; }
  spec(mv: Move = this.move): MoveSpec { return mv === 'shot' ? this.w.light : this.w[mv]; }
  set(ph: Phase, dur: number, now: number) { this.prevPhase = this.phase; this.prevMove = this.move; this.prevT0 = this.t0; this.phase = ph; this.t = 0; this.dur = dur; this.t0 = now; }
  /** What another man can see of this one, given how fast he reacts. */
  seen(now: number, react: number) { return now - this.t0 >= react ? { phase: this.phase, move: this.move, t: now - this.t0 - react } : { phase: this.prevPhase, move: this.prevMove, t: now - this.prevT0 }; }
}
export interface Arrow { x: number; z: number; y: number; vx: number; vz: number; vy: number; by: number; side: number; life: number; id: number }
export type Ev = { k: string; id: number; x: number; z: number; [key: string]: any };

export class World {
  time = 0; fighters: Fighter[] = []; arrows: Arrow[] = []; events: Ev[] = []; private nextArrow = 1; captain: Fighter | null = null; quiet = false; capCtxT = -9; ease = false;
  onCaptain: ((ctx: number, c: Choice) => void) | null = null;
  constructor(public map: GameMap, public rng: Rng) {}
  add(f: Fighter, x: number, z: number, yaw: number) { f.x = f.px = x; f.z = f.pz = z; f.yaw = yaw; this.fighters.push(f); return f; }
  ev(k: string, f: { id: number; x: number; z: number }, more?: object) { if (!this.quiet) this.events.push({ k, id: f.id, x: f.x, z: f.z, ...more }); }
  by(id: number) { return id < 0 ? null : this.fighters.find(f => f.id === id) || null; }
  dist(a: Fighter, b: Fighter) { return Math.hypot(a.x - b.x, a.z - b.z); }

  step(dt: number) {
    this.time += dt; const now = this.time;
    for (const f of this.fighters) { f.px = f.x; f.pz = f.z; if (f.phase === 'dead' || f.phase === 'gone') continue; this.body(f, dt, now); }
    const fs = this.fighters, n = fs.length;
    // shoulders do not pass through shoulders
    for (let i = 0; i < n; i++) { const a = fs[i]; if (!a.up) continue; for (let j = i + 1; j < n; j++) { const b = fs[j]; if (!b.up) continue; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 < 0.64 && d2 > 1e-6) { const d = Math.sqrt(d2), p = (0.8 - d) * 0.5; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; } } }
    for (const f of fs) if (f.up || f.phase === 'down') { const r = f as { x: number; z: number }; this.map.resolve(r, 0.36); if (this.map.deep(f.x, f.z)) { if (!this.map.deep(f.px, f.z)) f.x = f.px; else if (!this.map.deep(f.x, f.pz)) f.z = f.pz; else { f.x = f.px; f.z = f.pz; } } }
    if (this.arrows.length) this.fly(dt);
  }

  private body(f: Fighter, dt: number, now: number) {
    const i = f.intent; f.t += dt; f.idleSt += dt;
    if (f.phase === 'down') { f.bleed -= dt; if (f.bleed <= 0) { f.set('dead', 9, now); this.ev('die', f, { bled: true }); } return; }
    if (f.phase === 'yield' || f.phase === 'out') return;
    if (f === this.captain && now - f.lastHurt > 5 && f.hp < f.maxHp * 0.6) f.hp += 4 * dt;
    if (f.idleSt > 0.5) f.st = Math.min(100, f.st + (f.blocking ? 9 : 24) * dt);
    const wantBlock = i.block && f.phase === 'free' && f.st > 2;
    if (wantBlock && !f.blocking) { f.blocking = true; f.blockT = 0; this.capDid(f, 3); } else if (!wantBlock) f.blocking = false;
    if (f.blocking) f.blockT += dt;
    // phases
    if (f.phase === 'free') {
      if (i.dodge && f.st > 12) { this.startDodge(f, i, now); }
      else if (i.shove && f.st > 10) this.start(f, 'shove', now);
      else if (i.shoot) this.start(f, 'shot', now);
      else if ((i.light || i.heavy) && f.st > 8) { this.start(f, i.heavy ? 'heavy' : 'light', now); f.charging = i.light && i.hold; f.feint = i.feint; }
    } else if (f.phase === 'wind') {
      if (f.charging) {                                             // a held button turns a cut into a heavy blow
        if (!i.hold) { f.charging = false; if (f.move === 'heavy' && f.t < f.dur) { /* released early: finish the wind-up */ } }
        else if (f.move === 'light' && f.t > 0.2) { f.move = 'heavy'; f.dur = f.w.heavy.wind * f.slowArm; this.capDid(f, 1); }
      }
      if (i.dodge && f.st > 12 && f.t < f.dur * 0.6) { this.startDodge(f, i, now); }
      else if (f.feint && f.t > f.dur * 0.5) { f.feint = false; f.st -= 6; f.idleSt = 0; f.set('free', 0, now); this.ev('feint', f); }
      else if (f.t >= f.dur && !(f.charging && f.move === 'heavy' && f.t < f.dur + 0.5)) {
        const s = f.spec(); if (f.move === 'light' && f === this.captain) this.capDid(f, 0);
        f.set('act', f.move === 'shot' ? 0.12 : s.act, now); f.hits.length = 0; f.charging = false; f.st -= f.move === 'shot' ? 6 : s.st; f.idleSt = 0; f.lastAct = now; f.lunge = this.lungeFor(f, s);
        if (f.move === 'shot') this.loose(f); else this.ev('swing', f, { move: f.move, combo: f.combo, w: f.w.key });
      }
    } else if (f.phase === 'act') {
      if (f.move !== 'shot') this.sweep(f, now);
      if (f.t >= f.dur) f.set('rec', f.move === 'shot' ? 0.4 : f.spec().rec * (f.slowArm > 1 ? 1.15 : 1), now);
    } else if (f.phase === 'rec') {
      // a quick man can chain cuts, or dodge out of the end of a swing
      if (f.t > f.dur * 0.55 && i.light && f.move !== 'shot' && f.st > 8) { this.start(f, 'light', now); f.charging = i.hold; }
      else if (f.t > f.dur * 0.6 && i.dodge && f.st > 12) this.startDodge(f, i, now);
      else if (f.t >= f.dur) { f.set('free', 0, now); }
    } else if (f.t >= f.dur) f.set('free', 0, now);
    // turning
    if (!isNaN(i.yaw)) { const rate = f.phase === 'free' ? (f.slowArm > 1 ? 8 : 14) : f.phase === 'wind' ? 5 : f.phase === 'rec' ? 3 : f.phase === 'act' ? 1 : 0; const d = ANGLE(i.yaw - f.yaw), s = rate * dt; f.yaw = ANGLE(f.yaw + (Math.abs(d) < s ? d : Math.sign(d) * s)); }
    // moving
    let mul = this.map.slow(f.x, f.z); if (f.phase === 'wind') mul *= 0.45; else if (f.phase === 'act') mul *= 0.1; else if (f.phase === 'rec') mul *= 0.4; else if (f.phase === 'stagger') mul = 0; else if (f.blocking) mul *= 0.5;
    if (f.st < 6) mul *= 0.75;
    const len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1; let sp = f.speed * mul * (i.sprint && f.phase === 'free' && !f.blocking ? 1.35 : 1);
    if (len > 0.05) { const c = (i.mx * Math.sin(f.yaw) + i.mz * Math.cos(f.yaw)) / len; if (c < 0) sp *= 0.72; else if (c < 0.6) sp *= 0.85; }
    let tx = i.mx * k * sp, tz = i.mz * k * sp;
    if (f.phase === 'dodge') { const v = 7.4 * (1 - f.t / f.dur) + 1.2; tx = f.dodgeX * v; tz = f.dodgeZ * v; f.vx = tx; f.vz = tz; }
    if (f.phase === 'act' && f.lunge > 0) { const v = f.lunge / f.dur; f.x += Math.sin(f.yaw) * v * dt; f.z += Math.cos(f.yaw) * v * dt; }
    const a = Math.min(1, 12 * dt); f.vx += (tx - f.vx) * a; f.vz += (tz - f.vz) * a;
    f.x += (f.vx + f.kx) * dt; f.z += (f.vz + f.kz) * dt; const kd = Math.exp(-7 * dt); f.kx *= kd; f.kz *= kd;
  }
  private start(f: Fighter, mv: Move, now: number) {
    f.move = mv; f.blocking = false; f.feint = false; f.charging = false; f.combo = mv === 'heavy' ? 2 : f.combo === 0 && now - f.lastAct < 1.2 ? 1 : 0;
    f.set('wind', mv === 'shot' ? 0.95 : f.spec(mv).wind * f.slowArm * (mv === 'shove' ? 1.1 : 1) * (this.ease && f.target === this.captain?.id && f !== this.captain ? 1.28 : 1), now);
    if (mv === 'heavy') this.capDid(f, 1); if (mv === 'shove') this.capDid(f, 2); this.ev('wind', f, { move: mv });
  }
  private startDodge(f: Fighter, i: Intent, now: number) {
    let x = i.mx, z = i.mz; const l = Math.hypot(x, z); if (l < 0.1) { x = -Math.sin(f.yaw); z = -Math.cos(f.yaw); } else { x /= l; z /= l; }
    f.dodgeX = x; f.dodgeZ = z; f.blocking = false; f.st -= 16; f.idleSt = 0; f.set('dodge', 0.36, now); this.capDid(f, 4); this.ev('dodge', f);
  }
  private lungeFor(f: Fighter, s: MoveSpec) {
    let best = 9; for (const o of this.fighters) { if (o.side === f.side || !o.up) continue; const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d < best && Math.abs(ANGLE(Math.atan2(dx, dz) - f.yaw)) < 0.7) best = d; }
    return best > 8 ? 0.35 : Math.max(0, Math.min(f.move === 'heavy' ? 1.3 : 0.95, best - s.reach * 0.72));
  }
  /** Any enemy the captain is fighting sees what he chooses and in what situation. */
  private capDid(f: Fighter, c: Choice) {
    if (f !== this.captain || !this.onCaptain) return; const now = this.time;
    if (now - this.capCtxT < 0.12) return; this.capCtxT = now; this.onCaptain(this.context(f), c);
  }
  context(f: Fighter) {
    if (this.time - f.lastHurt < 0.9) return 2;
    for (const o of this.fighters) if (o.side !== f.side && o.phase === 'wind' && o.move !== 'shot' && this.dist(o, f) < 3.6 && Math.abs(ANGLE(Math.atan2(f.x - o.x, f.z - o.z) - o.yaw)) < 0.6) return 1;
    return 0;
  }
  private sweep(f: Fighter, now: number) {
    const s = f.spec(), p = Math.min(1, f.t / f.dur), sgn = f.combo === 1 ? 1 : -1, thrust = s.arc < 0.7, front = thrust || f.move !== 'light' ? 9 : -sgn * s.arc / 2 + sgn * s.arc * p;
    for (const o of this.fighters) {
      if (o.side === f.side || o.phase === 'dead' || o.phase === 'gone' || o.phase === 'down' || o.phase === 'out' || f.hits.includes(o.id)) continue;
      const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz); if (d - 0.34 > s.reach) continue;
      const a = ANGLE(Math.atan2(dx, dz) - f.yaw), pad = 0.34 / Math.max(0.5, d); if (Math.abs(a) > s.arc / 2 + pad) continue;
      if (front !== 9 && sgn * a > sgn * front + pad) continue;            // the blade has not come round to him yet
      if (f.move === 'heavy' && !thrust && p < 0.35) continue;
      if (o.phase === 'dodge' && o.t > 0.03 && o.t < 0.29) { if (!f.hits.includes(-o.id - 1)) { f.hits.push(-o.id - 1); this.ev('evade', o, { by: f.id }); } continue; }
      if (!this.map.sight(f.x, f.z, o.x, o.z)) continue;
      f.hits.push(o.id); this.land(f, o, now);
    }
  }
  /** One blow arrives: blocked, parried, or it bites. */
  land(a: Fighter, v: Fighter, now: number) {
    const s = a.spec(), dir = Math.atan2(a.x - v.x, a.z - v.z), off = Math.abs(ANGLE(dir - v.yaw)), heavy = a.move === 'heavy', shove = a.move === 'shove';
    const front = off < (v.w.shield ? 1.2 : 0.85), nx = Math.sin(a.yaw), nz = Math.cos(a.yaw);
    if (v.phase === 'yield') { v.hp = 0; v.set('dead', 9, now); a.kills++; this.ev('murder', v, { by: a.id }); return; }
    if (v.blocking && front) {
      if (shove) { v.blocking = false; v.set('stagger', 0.72, now); v.kx += nx * 7; v.kz += nz * 7; v.lastHurt = now; this.ev('break', v, { by: a.id, shove: true }); return; }
      if (v.blockT < 0.17) { a.set('stagger', heavy ? 1.15 : 0.9, now); a.st -= 18; a.lastBlocked = now; v.st = Math.min(100, v.st + 14); v.parries++; this.ev('parry', v, { by: a.id }); return; }
      const cost = s.dmg * (heavy ? 0.95 : 0.6) * (v.w.shield ? 0.62 : 1.05); v.st -= cost; v.idleSt = 0; a.lastBlocked = now; v.kx += nx * (heavy ? 5 : 1.6); v.kz += nz * (heavy ? 5 : 1.6);
      if (v.st <= 0) { v.st = 0; v.blocking = false; v.set('stagger', 0.95, now); this.ev('break', v, { by: a.id }); return; }
      if (heavy) this.wound(a, v, s.dmg * 0.16, now, true);
      a.dur += heavy ? 0 : 0.12; this.ev('block', v, { by: a.id, heavy, shield: v.w.shield }); return;
    }
    if (shove) { if (v.phase === 'wind' && v.move === 'heavy' && v.w.two && v.t > v.dur * 0.6) { this.wound(a, v, s.dmg, now, false); return; } v.set('stagger', 0.45, now); v.kx += nx * 10; v.kz += nz * 10; this.wound(a, v, s.dmg, now, false); this.ev('shoved', v, { by: a.id }); return; }
    const rear = off > 2, dmg = s.dmg * (1 - v.armor) * (rear ? 1.45 : 1) * (v.phase === 'stagger' ? 1.25 : 1) * this.rng.range(0.9, 1.1);
    const armour = v.phase === 'wind' && v.move === 'heavy' && v.w.two && v.t > v.dur * 0.55 && !heavy;      // a poleaxe already coming down does not stop for a scratch
    this.wound(a, v, dmg, now, false);
    this.ev('hit', v, { by: a.id, heavy, rear, dmg, w: a.w.key });
    if (v.up && !armour) { v.set('stagger', heavy ? 0.62 : v === this.captain ? 0.24 : 0.33, now); v.kx += nx * (heavy ? 7.5 : 2.6); v.kz += nz * (heavy ? 7.5 : 2.6); }
  }
  wound(a: Fighter | null, v: Fighter, dmg: number, now: number, _chip: boolean) {
    // in a full battle blows between NPCs wear men down more slowly, so there is time for the captain to matter
    if (this.ease && a && a !== this.captain) dmg *= v === this.captain ? (now < v.rest ? 0.1 : 0.36) : a.side === 0 ? 0.5 : 0.42;
    v.hp -= dmg; v.lastHurt = now; if (a) { v.hurtBy = a.id; a.dealt += dmg; } if (v.hp > 0) return;
    v.hp = 0; v.blocking = false; v.bleed = v === this.captain ? 16 : 34; if (a) a.kills++;
    const grave = v.rescued || (v !== this.captain && dmg > 42); v.set(grave ? 'dead' : 'down', 9, now); this.ev(grave ? 'die' : 'down', v, { by: a ? a.id : -1 });
  }
  private loose(f: Fighter) {
    const v = this.by(f.target); if (!v) return; const d = Math.hypot(v.x - f.x, v.z - f.z), sp = 30, tt = d / sp, miss = this.rng.gauss() * (0.012 + d * 0.0011) * (1.6 - f.bold);
    const ax = v.x + v.vx * tt * 0.8 - f.x, az = v.z + v.vz * tt * 0.8 - f.z, a = Math.atan2(ax, az) + miss; f.yaw = a;
    this.arrows.push({ id: this.nextArrow++, x: f.x + Math.sin(a) * 0.6, z: f.z + Math.cos(a) * 0.6, y: 1.5, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 4.9 * tt, by: f.id, side: f.side, life: 0 }); this.ev('loose', f, { to: v.id });
  }
  private fly(dt: number) {
    for (const a of this.arrows) {
      const n = 3, h = dt / n; a.life += dt;
      for (let k = 0; k < n && a.life < 9; k++) {
        a.x += a.vx * h; a.z += a.vz * h; a.y += a.vy * h; a.vy -= 9.8 * h; let done = a.y < 0;
        for (const c of [0]) { void c; if (!done && a.life > 0.05 && !this.map.flat && this.map.solid(a.x, a.z, 0) && a.y < 3) { done = true; } }
        if (done) { this.ev('stuck', { id: a.by, x: a.x, z: a.z }, { y: Math.max(0, a.y), vx: a.vx, vz: a.vz }); a.life = 99; break; }
        for (const v of this.fighters) {
          if (v.id === a.by || !v.up || a.y > 1.95 || (v.x - a.x) ** 2 + (v.z - a.z) ** 2 > 0.13) continue; if (v.side === a.side && a.life < 0.12) continue;
          const by = this.by(a.by), now = this.time; if (v.phase === 'dodge' && v.t < 0.29) continue;
          const off = Math.abs(ANGLE(Math.atan2(-a.vx, -a.vz) - v.yaw));
          if (v.blocking && v.w.shield && off < 1.2) { v.st -= 7; this.ev('shieldArrow', v, { vx: a.vx, vz: a.vz }); }
          else { this.wound(by, v, 40 * (1 - v.armor) * (off > 2 ? 1.25 : 1), now, false); this.ev('arrowHit', v, { by: a.by, friend: v.side === a.side, vx: a.vx, vz: a.vz }); if (v.up && v.phase !== 'act') v.set('stagger', 0.26, now); }
          a.life = 99; break;
        }
      }
    }
    this.arrows = this.arrows.filter(a => a.life < 6);
  }
}
