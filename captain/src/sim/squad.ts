// The squad mind: who fights whom, who goes round the back, who drags the wounded out, when to bait, when to run,
// and what the enemy learns about the captain. Both sides use this same code.
import { ANGLE, CHOICES, CONTEXTS, Choice, Fighter, Order, World, idle, newBook } from './core';
import { A, duel } from './brain';
import { BRIDGE, EDGE, PLACES } from './map';
import { LINES } from './barks';

type P = { x: number; z: number };
export interface Lesson { ctx: number; choice: number; by: string; id: number }
const hyp = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const DEFENCE = (a: number) => a === A.wait || a === A.back || a === A.left || a === A.right || a === A.block || a === A.dodge;

export class Squad {
  thinkT = 0; tactic = 'guard'; tacticT = 0; heading = 0; anchor: P = { x: 0, z: 0 }; alarmed = false; syncT = 0; syncOn = 0; ambush: P | null = null; baitId = -1; lessons: Lesson[] = []; pending: (Lesson & { at: number })[] = [];
  private said: Record<string, number> = {}; private lastSay = -9; private queue: { at: number; id: number; kind: string; v: any }[] = []; lost = 0; maxTokens = 2; mercy = 0.5; lastTogether = 0; passive = 0;
  constructor(public side: 0 | 1, public w: World, public net: Float32Array) {}
  get foe(): Squad { return (this.w as any).squads[1 - this.side]; }
  men() { return this.w.fighters.filter(f => f.side === this.side && f.up); }
  foes() { return this.w.fighters.filter(f => f.side !== this.side && f.up); }
  leader() { return this.w.fighters.find(f => f.side === this.side && f.up && (f.kind === 'leader' || f.kind === 'captain')) || null; }

  // ---------- talking ----------
  say(f: Fighter | null, kind: string, v: any = {}, gap = 7, force = false) {
    const t = this.w.time; if (!f || (!f.up && kind !== 'yield') || !LINES[kind]) return false; if (t - (this.said[kind] ?? -99) < gap || (!force && t - this.lastSay < 0.8)) return false; this.said[kind] = t; this.lastSay = t;
    const text = this.w.rng.pick(LINES[kind]).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''); this.w.ev('bark', f, { text, kind, side: this.side }); return true;
  }
  later(delay: number, f: Fighter | null, kind: string, v: any = {}) { if (f) this.queue.push({ at: this.w.time + delay, id: f.id, kind, v }); }
  near(p: P, not: Fighter | null = null, max = 14) { let b: Fighter | null = null, bd = max; for (const f of this.men()) { if (f === not || f.kind === 'captain') continue; const d = hyp(f, p); if (d < bd) { bd = d; b = f; } } return b; }
  where(p: P) { let b = '', bd = 9; for (const k in PLACES) { const d = hyp(PLACES[k], p); if (d < bd && k !== 'start') { bd = d; b = 'by ' + PLACES[k].name; } } return b || (p.z > 1 ? 'across the water' : 'on our bank'); }

  // ---------- learning the captain ----------
  /** Called when the captain does something. Every enemy who can see it remembers it. */
  witness(ctx: number, c: Choice) {
    const cap = this.w.captain!, w = this.w; for (const f of this.men()) {
      if (hyp(f, cap) > 13 || !w.map.sight(f.x, f.z, cap.x, cap.z)) continue; const row = f.book[ctx]; for (let k = 0; k < 5; k++) row[k] *= 0.95; row[c]++; f.seenN++;
      const n = row.reduce((a, b) => a + b, 0), p = row[c] / n; if (n < 4.4 || p < 0.56 || this.lessons.some(l => l.ctx === ctx && l.choice === c) || this.pending.length) continue;
      this.pending.push({ ctx, choice: c, by: f.name, id: f.id, at: w.time + 0.9 });
    }
  }
  private teach() {
    const now = this.w.time; for (const l of this.pending.splice(0)) {
      if (now < l.at) { this.pending.push(l); continue; } const f = this.w.by(l.id); if (!f || !f.up) { this.w.ev('lessonLost', f || { id: l.id, x: 0, z: 0 }, { by: l.by }); continue; }
      this.lessons = this.lessons.filter(o => o.ctx !== l.ctx); this.lessons.push(l); this.say(f, `L${l.ctx}${l.choice}`, {}, 1, true); this.w.ev('lesson', f, { ctx: l.ctx, choice: l.choice, by: l.by });
      for (const o of this.men()) if (o !== f && hyp(o, f) < 24) for (let k = 0; k < 5; k++) o.book[l.ctx][k] = Math.max(o.book[l.ctx][k], f.book[l.ctx][k]);
    }
  }

  // ---------- orders ----------
  give(ids: number[] | null, o: Omit<Order, 't'>, quiet = false) { const got: Fighter[] = []; for (const f of this.men()) if (f.kind !== 'captain' && (!ids || ids.includes(f.id))) { f.order = { ...o, t: this.w.time }; f.path = []; f.role = o.do === 'flank' ? 'flank1' : 'line'; f.fleeing = false; f.morale = Math.min(1, f.morale + 0.06); got.push(f); } if (got.length && !quiet) this.say(this.w.rng.pick(got), o.do === 'hold' ? 'hold' : o.do === 'charge' ? 'charge' : o.do === 'flank' ? 'flankGo' : 'go', {}, 0.5, true); return got.length; }

  // ---------- thinking (a few times a second) ----------
  think() {
    const w = this.w, now = w.time, men = this.men(), foes = this.foes(), cap = w.captain;
    for (const q of this.queue.splice(0)) if (now >= q.at) this.say(w.by(q.id), q.kind, q.v, 2); else this.queue.push(q);
    this.teach(); if (!men.length) return;
    if (this.side === 0 && cap) { const want = Math.hypot(cap.vx, cap.vz) > 1.4 ? Math.atan2(cap.vx, cap.vz) : cap.yaw; this.heading += ANGLE(want - this.heading) * 0.12; this.heading = ANGLE(this.heading); }
    this.spot(men, foes); if (this.side === 1) this.plan(men, foes); this.spirits(men, foes); this.rescue(men, foes); this.assign(men, foes); this.warn(men, foes);
  }
  private spot(men: Fighter[], foes: Fighter[]) {
    if (this.alarmed || !foes.length) return; const w = this.w;
    for (const m of men) for (const f of foes) if (hyp(m, f) < (this.side ? 19 : 26) && w.map.sight(m.x, m.z, f.x, f.z) || w.time - m.lastHurt < 1) { this.alarmed = true; this.say(this.side ? this.leader() || m : m.kind === 'captain' ? this.near(m) : m, 'sight' + this.side, { place: this.where(f), n: foes.length }, 1, true); w.ev('alarm', m, { side: this.side }); if (this.side) { const old = men.find(q => q.met > 0); if (old) this.later(2.2, old, 'again'); } return; }
  }
  private set(t: string, f: Fighter | null, line = t, v: any = {}) { if (this.tactic === t) return; this.tactic = t; this.tacticT = this.w.time; if (line) this.say(f, line, v, 5, true); this.w.ev('tactic', f || this.men()[0], { tactic: t }); }
  /** The enemy leader picks a plan from what is happening on the field. */
  private plan(men: Fighter[], foes: Fighter[]) {
    const w = this.w, now = w.time, cap = w.captain, lead = this.leader(), voice = lead || men.reduce((a, b) => a.bold > b.bold ? a : b), age = now - this.tacticT; if (!this.alarmed || !foes.length) return;
    const fit = men.filter(f => !f.fleeing), ratio = fit.length / foes.length, near = foes.filter(f => men.some(m => hyp(m, f) < 9)).length, melee = fit.filter(f => !f.archer);
    this.passive = near ? 0 : this.passive + 0.3; const capUp = cap && cap.up, alone = capUp && !foes.some(f => f !== cap && hyp(f, cap!) < 5.5) && fit.filter(m => hyp(m, cap!) < 11).length >= 2, capFight = capUp && melee.some(m => m.target === cap!.id && hyp(m, cap!) < 5);
    if (this.tactic === 'bait') {
      const b = w.by(this.baitId); if (!b || !b.up || !this.ambush || !capUp) { this.set('push', voice, ''); return; }
      if (hyp(cap!, this.ambush) < 5.6) { this.set('surround', voice, 'spring'); this.syncOn = now + 1.6; } else if (age > 9) { this.set('push', voice, 'nobite'); } return;
    }
    if (age < 4.5 && this.tactic !== 'guard') return;
    if (ratio < 0.5 && fit.length > 1 && this.tactic !== 'regroup') { this.set('regroup', voice, 'regroup'); return; }
    if (alone && capFight) { this.set('surround', voice, 'surround'); return; }
    if (capFight && melee.length >= 4 && age > 9 && w.rng.chance(0.25)) {                        // fall back in front of the captain, with friends waiting at the sides
      const b = melee.filter(m => hyp(m, cap!) < 7 && m.hp > m.maxHp * 0.45).sort((a, c) => c.bold - a.bold)[0];
      if (b) { const dx = b.x - cap!.x, dz = Math.max(0.2, b.z - cap!.z), l = Math.hypot(dx, dz); this.ambush = w.map.nearest(b.x + dx / l * 7, Math.min(24, b.z + dz / l * 7)); this.baitId = b.id; this.set('bait', b, 'bait'); return; }
    }
    if (this.passive > 9 && melee.length >= 4) { const two = melee.filter(m => m !== lead).sort((a, b) => hyp(a, BRIDGE as any) - hyp(b, BRIDGE as any)).slice(0, melee.length > 6 ? 3 : 2); for (const f of two) { f.role = 'flank1'; f.order = { do: 'flank', side: 1, t: now }; } this.passive = 0; this.say(voice, 'bridge', {}, 5, true); w.ev('tactic', voice, { tactic: 'bridge' }); this.tactic = 'push'; this.tacticT = now; return; }
    const crossed = foes.some(f => f.z > 2.2); if (fit.some(m => m.archer) && !crossed && near === 0 && ratio > 0.6) { this.set('holdbank', voice, 'holdbank'); return; }
    if (this.tactic === 'guard' || this.tactic === 'holdbank' || age > 14) this.set('push', voice, 'push');
  }
  private spirits(men: Fighter[], foes: Fighter[]) {
    const w = this.w, now = w.time; for (const f of men) {
      if (f.kind === 'captain') continue; let near = 0, foeNear = 0; for (const m of men) if (m !== f && !m.fleeing && hyp(m, f) < 9) near++; for (const m of foes) if (hyp(m, f) < 8) foeNear++;
      const lead = this.leader(), base = 0.44 + f.bold * 0.34 + (lead ? 0.14 : 0) + Math.min(0.2, near * 0.06) - Math.max(0, foeNear - near - 1) * 0.085 - (1 - f.hp / f.maxHp) * 0.24 - Math.max(0, this.lost - 2) * (this.side ? 0.034 : 0.022) + (this.side === 0 && w.captain!.up && hyp(w.captain!, f) < 14 ? 0.1 : 0); f.morale += (base - f.morale) * 0.09;
      if (!f.fleeing && f.morale < 0.27 && now > 6) { const alone = near === 0 && foeNear >= 2 && f.hp < f.maxHp * 0.55; if (alone && w.rng.chance(0.25 + this.mercy * 0.5)) { f.set('yield', 9, now); f.blocking = false; this.say(f, 'yield', {}, 0, true); w.ev('yield', f); continue; } f.fleeing = true; f.why = 'has lost his nerve'; this.say(f, 'flee', {}, 3); w.ev('flee', f); }
      else if (f.fleeing && (f.morale > 0.4 || (foeNear === 0 && near >= 2 && f.morale > 0.31))) { f.fleeing = false; this.say(lead && hyp(lead, f) < 14 ? lead : f, 'rally', {}, 5); w.ev('rally', f); }
      else if (!f.fleeing && f.morale < 0.36) this.say(f, 'waver', {}, 14);
      if (f.fleeing && Math.abs(f.z) > EDGE - 1.6) { f.set('gone', 9, now); w.ev('gone', f); }
    }
  }
  /** Somebody goes for the wounded, somebody else covers him. */
  private rescue(men: Fighter[], foes: Fighter[]) {
    const w = this.w; for (const d of w.fighters) {
      if (d.side !== this.side || d.phase !== 'down') continue; const isCap = d === w.captain; if (men.some(m => m.help === d.id) || (!isCap && d.bleed < 5)) continue;
      const free = men.filter(m => m.kind !== 'captain' && !m.fleeing && m.help < 0 && !['flank1', 'flank2', 'bait'].includes(m.role) && (isCap || !foes.some(e => hyp(e, m) < 3)) && hyp(m, d) < (isCap ? 40 : 15) && (isCap || foes.filter(e => hyp(e, d) < 3.5).length < 2)).sort((a, b) => hyp(a, d) - hyp(b, d));
      if (!free.length) continue; const h = free[0]; h.help = d.id; h.helpT = 0; h.target = -1; h.why = `is going for ${isCap ? 'the captain' : d.name}`; if (isCap) this.say(h, 'capdown', {}, 3, true); else this.say(h, 'helpGo', { who: d.name }, 3, true);
      const c = free.find(m => m !== h && !m.archer); if (c) { c.role = 'cover'; c.slot = h.id; this.later(1, c, 'cover'); }
    }
  }
  private assign(men: Fighter[], foes: Fighter[]) {
    const w = this.w, now = w.time, cap = w.captain, load = new Map<number, number>();
    if (cap && this.side === 0 && cap.up) { let b: Fighter | null = null, bd = 3.2; for (const e of foes) { const d = hyp(e, cap); if (d < bd && Math.abs(ANGLE(Math.atan2(e.x - cap.x, e.z - cap.z) - cap.yaw)) < 0.8) { bd = d; b = e; } } cap.target = b ? b.id : -1; if (b) load.set(b.id, 1); }
    const list = men.filter(m => m.kind !== 'captain' && !m.archer && !m.fleeing && m.help < 0).sort((a, b) => nearest(a, foes) - nearest(b, foes));
    for (const m of list) {
      const o = m.order; let best: Fighter | null = null, bs = -6; if (m.role === 'bait') { m.target = -1; continue; }
      for (const e of foes) {
        const d = hyp(m, e); let s = -d * 0.28 + (e.id === m.target ? 0.8 : 0) + (e.target === m.id ? 0.9 : 0) + (e.phase === 'stagger' ? 0.5 : 0) + (1 - e.hp / e.maxHp) * 0.4 - (load.get(e.id) || 0) * 0.95; if ((load.get(e.id) || 0) >= (e.kind === 'captain' ? 4 : 3)) continue;
        if (this.side === 0) {
          const lead = cap && cap.up ? cap : m, threatensCap = cap && e.target === cap.id && hyp(e, cap) < 4.5; if (threatensCap) s += 0.7;
          if (o.do === 'follow' && !(d < 4.5 || hyp(e, lead) < 7.5)) continue; if (o.do === 'hold' && !(d < 3.6 || Math.hypot(e.x - o.x!, e.z - o.z!) < 5.5)) continue; if (o.do === 'back' && d > 3) continue;
          if (o.do === 'guard' && !(threatensCap || d < 3)) continue; if (o.do === 'target') { if (e.id === o.target) s += 6; else if (d > 3) continue; } if (m.role === 'flank1' && d > 3) continue;
        } else {
          if (!this.alarmed) continue; if (m.role === 'flank1' && d > 3) continue; if (e.kind === 'captain') s += this.tactic === 'surround' ? 2.4 : 0.5;
          if (this.tactic === 'holdbank' && d > 4.5 && e.z < 2.5) continue; if (this.tactic === 'regroup' && d > 5) continue; if (this.tactic === 'bait' && m.role === 'ambush') continue;
        }
        if (s > bs) { bs = s; best = e; }
      }
      if (best && m.target !== best.id) { m.planDur = 0; } m.target = best ? best.id : -1; if (best) load.set(best.id, (load.get(best.id) || 0) + 1);
    }
    // round each opponent: one man in front holds his attention, the others work round to his back
    this.w.fighters.forEach(e => {
      if (e.side === this.side || !e.up) return; const on = list.filter(m => m.target === e.id && hyp(m, e) < 6); if (!on.length) return;
      const off = (m: Fighter) => ANGLE(Math.atan2(m.x - e.x, m.z - e.z) - e.yaw); on.sort((a, b) => Math.abs(off(a)) - Math.abs(off(b))); const busy = e.phase === 'act' || e.phase === 'rec' || e.phase === 'stagger' || (e.phase === 'wind' && e.move === 'heavy'), max = e.kind === 'captain' ? this.maxTokens : 2; let tok = 0;
      const canAsk = e.target !== on[0].id;
      on.forEach((m, k) => { const a = off(m); if (k === 0) { m.slot = 0; m.token = true; tok++; if (m.role !== 'cover') m.role = 'front'; return; } const s = k === 1 ? Math.sign(a) || 1 : -(Math.sign(off(on[1])) || 1); m.slot = s * (k > 2 ? Math.PI : 2.1); const was = m.role; if (m.role !== 'cover') m.role = 'flanker'; if (was === 'front' || was === 'line') { if (e.kind === 'captain') this.say(m, 'flanker', {}, 11); } m.token = (Math.abs(a) > 1.25 || busy || now < this.syncOn || canAsk) && tok < max + (now < this.syncOn ? 1 : 0); if (m.token) tok++; });
      if (on.length > 1 && e.kind === 'captain' && now - this.lastTogether > 6 && w.rng.chance(0.12)) { this.lastTogether = now; this.syncOn = now + 1; this.say(on[0], 'together', {}, 8); w.ev('together', on[0]); }
    });
    if (this.tactic === 'bait') { const free = list.filter(m => m.id !== this.baitId && m.role !== 'cover' && hyp(m, this.ambush!) < 16).slice(0, 3); free.forEach((m, k) => { m.role = 'ambush'; m.slot = k; }); const b = w.by(this.baitId); if (b) b.role = 'bait'; } else for (const m of men) if (m.role === 'ambush' || m.role === 'bait') m.role = 'line';
  }
  /** Friends watch the captain's blind side and say so. */
  private warn(men: Fighter[], foes: Fighter[]) {
    const w = this.w, cap = w.captain; if (this.side || !cap || !cap.up) return;
    for (const e of foes) {
      const d = hyp(e, cap), a = ANGLE(Math.atan2(e.x - cap.x, e.z - cap.z) - cap.yaw); if (e.archer) { if (d < 24 && e.target === cap.id && w.map.sight(e.x, e.z, cap.x, cap.z)) this.say(this.near(cap), 'archer', { place: this.where(e) }, 16); continue; }
      if (d < 4 && Math.abs(a) > 1.3 && e.target === cap.id) { const by = this.near(cap, null, 10); if (this.say(by, Math.abs(a) > 2.3 ? 'behind' : a > 0 ? 'left' : 'right', {}, 5, true)) w.ev('warned', by!, { from: e.id });
        const g = men.filter(m => m.kind !== 'captain' && !m.archer && m.help < 0 && !m.fleeing && hyp(m, e) < 7 && m.role !== 'cover' && m.role !== 'flank1' && m.role !== 'flank2').sort((x, y) => hyp(x, e) - hyp(y, e))[0]; if (g && g.target !== e.id && !men.some(m => m !== g && m.target === e.id)) { g.target = e.id; g.why = 'is guarding the captain’s back'; this.later(0.9, g, 'intercept'); } }
    }
  }

  // ---------- acting (every tick) ----------
  drive(f: Fighter, dt: number) {
    const w = this.w, now = w.time, i = (f.intent = idle()); if (!f.up) return; f.shotT -= dt; const foes = this.foes(); let close: Fighter | null = null, cd = 99; for (const e of foes) { const d = hyp(e, f); if (d < cd) { cd = d; close = e; } }
    if (f.fleeing) { if (close && cd < 2.2 && f.st > 20) { duel(this.net, f, close, w, dt, false, DEFENCE); if (f.plan === A.back || f.plan === A.wait) this.go(f, f.x, this.side ? EDGE : -EDGE, true); } else this.go(f, Math.max(-20, Math.min(20, f.x)), this.side ? EDGE : -EDGE, true); return; }
    if (f.help >= 0) { this.helping(f, dt, close, cd); return; }
    if (f.archer) { this.archery(f, dt, foes, close, cd); return; }
    if (f.role === 'cover') { const h = w.by(f.slot); if (!h || h.help < 0) f.role = 'line'; else if (cd > 4.5) { const t = close || { x: h.x, z: h.z + (this.side ? -3 : 3) }, d = hyp(t, h) || 1; this.go(f, h.x + (t.x - h.x) / d * 1.8, h.z + (t.z - h.z) / d * 1.8, false); if (close) i.yaw = Math.atan2(close.x - f.x, close.z - f.z); f.why = `is covering ${h.name}`; return; } }
    const t = w.by(f.target); if (t && t.up) {
      const d = hyp(t, f); if (d < 4.6 && w.map.clear(f.x, f.z, t.x, t.z)) {
        const s = t.seen(now, f.react), atMe = s.phase === 'wind' && Math.abs(ANGLE(Math.atan2(f.x - t.x, f.z - t.z) - t.yaw)) < 0.8;
        if (f.token) { this.fight(f, t, dt); f.why = f.role === 'flanker' ? `strikes while ${who(t)} looks the other way` : `is fighting ${who(t)}`; }
        else if (atMe && d < t.w.light.reach + 1) { duel(this.net, f, t, w, dt, false, DEFENCE); f.why = `sees the blow coming and defends`; }
        else { this.orbit(f, t, d); this.reflex(f); f.why = `is circling to get behind ${who(t)}`; }
        return;
      }
      this.go(f, t.x, t.z, d > 6); f.why = `is going for ${who(t)}`; if (d < 9) i.yaw = Math.atan2(t.x - f.x, t.z - f.z); return;
    }
    if (close && cd < 2.8) { f.target = close.id; this.fight(f, close, dt); return; }
    const p = this.post(f, foes); if (p) { this.go(f, p.x, p.z, p.run); if (hyp(f, p) < 0.8) { i.mx = i.mz = 0; i.yaw = p.yaw; } if (close && cd < 14 && hyp(f, p) < 3) i.yaw = Math.atan2(close.x - f.x, close.z - f.z); if (p.guard && close && cd < 20) i.block = f.w.shield && foes.some(e => e.archer) && hyp(f, p) < 1.2; }
  }
  /** Trade blows, but breathe between them: a man does not swing every instant he could, and that is what makes a fight readable. */
  private fight(f: Fighter, t: Fighter, dt: number) {
    const w = this.w, now = w.time, open = t.phase === 'stagger' || (t.phase === 'rec' && t.move === 'heavy'), cap = t === w.captain, wait = cap && now < this.gap && !open; duel(this.net, f, t, w, dt, (now >= f.rest || open) && !wait);
    this.reflex(f);
    if (f.intent.light || f.intent.heavy || f.intent.shove) { const again = w.rng.chance(f.kind === "leader" ? 0.45 : 0.22); f.rest = now + (again ? 0.4 : w.rng.range(1.9, 3.7) * (f.kind === 'leader' || f.met ? 0.7 : 1) * (now < this.syncOn ? 0.5 : 1)); if (cap) this.gap = now + (now < this.syncOn ? 0.12 : this.maxTokens > 2 ? 0.45 : 0.7); }
  }
  private gap = 0;
  /** See a blow coming from the front and get the shield up, or not: decided once per blow. Knowing the captain's habits makes it more likely. */
  private reflex(f: Fighter) {
    const w = this.w, now = w.time, i = f.intent; if (f.phase !== 'free' || i.dodge) return;
    for (const e of w.fighters) {
      if (e.side === f.side || (e.phase !== 'wind' && e.phase !== 'act') || e.move === 'shot' || e.move === 'shove' || hyp(e, f) > e.spec().reach + 0.9) continue; const s = e.seen(now, f.react); if (s.phase !== 'wind' && s.phase !== 'act') continue;
      const dir = Math.atan2(e.x - f.x, e.z - f.z); if (Math.abs(ANGLE(Math.atan2(f.x - e.x, f.z - e.z) - e.yaw)) > 0.9 || Math.abs(ANGLE(dir - f.yaw)) > 1.5) continue; const key = e.id * 1e4 + Math.round(e.t0 * 100) % 1e4;
      if (f.guardKey !== key) { f.guardKey = key; let p = (f.w.shield ? 0.74 : f.w.two ? 0.5 : 0.3) + (f.kind === 'leader' ? 0.1 : 0) - (1 - f.st / 100) * 0.35; if (e === w.captain) { const row = f.book[w.context(e)], n = row.reduce((a, b) => a + b, 0), k = e.move === 'heavy' ? 1 : 0; p = p * 0.62 + (n > 4 ? Math.max(0, row[k] / n - 0.3) * 0.7 : 0); } f.guardOn = w.rng.chance(p); }
      if (f.guardOn) { i.block = true; i.light = i.heavy = i.shove = false; i.yaw = dir; return; }
    }
  }
  private orbit(f: Fighter, t: Fighter, d: number) {
    const i = f.intent, now = Math.atan2(f.x - t.x, f.z - t.z), want = t.yaw + f.slot, da = ANGLE(want - now), R = 2.9, s = Math.sign(da), k = Math.min(1, Math.abs(da) * 1.6), ux = (f.x - t.x) / d, uz = (f.z - t.z) / d; i.mx = uz * s * k + ux * (R - d) * 0.8; i.mz = -ux * s * k + uz * (R - d) * 0.8; i.yaw = Math.atan2(-ux, -uz); i.block = f.w.shield && d < 3 && Math.abs(da) < 0.3; if (Math.abs(da) > 1) i.sprint = true;
  }
  /** Where a man with nobody to fight should stand. */
  private post(f: Fighter, foes: Fighter[]): (P & { yaw: number; run: boolean; guard?: boolean }) | null {
    const w = this.w, cap = w.captain, k = this.men().filter(m => m.kind !== 'captain').indexOf(f), o = f.order;
    if (o.do === 'flank' && (f.role === 'flank1' || f.role === 'flank2')) {
      const s = o.side || 1, via = s > 0 ? { x: BRIDGE.x, z: this.side ? -5.4 : 4.6 } : { x: -23.5, z: this.side ? -5.5 : 4 }, c = foes.length ? { x: foes.reduce((a, e) => a + e.x, 0) / foes.length, z: foes.reduce((a, e) => a + e.z, 0) / foes.length } : via;
      if (f.role === 'flank1') { f.why = s > 0 ? 'is crossing the plank bridge to get behind them' : 'is crossing the west shallows to get behind them'; if (hyp(f, via) < 2.2) f.role = 'flank2'; return { ...via, x: via.x + (k % 3 - 1) * 0.7, yaw: f.yaw, run: true }; }
      if (hyp(f, c) < 8 || !foes.length) { f.order = { do: 'charge', t: w.time }; f.role = 'line'; this.say(f, 'flankHit', {}, 6, true); w.ev('flankHit', f); } f.why = 'is coming in from the side'; return { x: c.x, z: c.z, yaw: f.yaw, run: true };
    }
    if (this.side === 1) {
      if (f.role === 'bait' && this.ambush) { f.why = 'is luring the captain into a trap'; const c = w.captain!; return { ...this.ambush, yaw: Math.atan2(c.x - f.x, c.z - f.z), run: hyp(f, c) < 4 }; }
      if (f.role === 'ambush' && this.ambush) { f.why = 'is waiting in ambush'; const s = f.slot % 2 ? 1 : -1; const p = w.map.nearest(this.ambush.x + s * (4 + f.slot), this.ambush.z + 1); return { ...p, yaw: Math.atan2(this.ambush.x - p.x, this.ambush.z - p.z), run: true }; }
      if (this.tactic === 'guard' || !this.alarmed) { f.why = 'is on watch'; const g = GUARD[k % GUARD.length]; return { x: g[0], z: g[1], yaw: Math.PI + (k % 3 - 1) * 0.4, run: false }; }
      if (this.tactic === 'holdbank') { f.why = 'is holding the bank'; const n = this.men().filter(m => !m.archer).length; return { x: (k - (n - 1) / 2) * 1.35, z: 4.6 + Math.abs(k - (n - 1) / 2) * 0.25, yaw: Math.PI, run: true, guard: true }; }
      if (this.tactic === 'regroup') { f.why = 'is falling back to the chapel door'; return { x: 1.8 + (k % 3 - 1) * 1.3, z: 15.4 + (k / 3 | 0) * 1.3, yaw: Math.PI, run: true, guard: true }; }
      const e = foes.slice().sort((a, b) => hyp(a, f) - hyp(b, f))[0]; f.why = 'is moving up'; return e ? { x: e.x, z: e.z, yaw: Math.atan2(e.x - f.x, e.z - f.z), run: true } : null;
    }
    if (o.do === 'hold') { f.why = 'is holding where you said'; const n = this.men().filter(m => m.order.do === 'hold').length, j = this.men().filter(m => m.order.do === 'hold').indexOf(f), h = o.side ?? 0, u = (j - (n - 1) / 2) * 1.3; return { ...w.map.nearest(o.x! + Math.cos(h) * u, o.z! - Math.sin(h) * u), yaw: h, run: true, guard: true }; }
    if (o.do === 'back') { f.why = 'is falling back'; return { x: PLACES.start.x + (k - 4) * 1.4, z: -19, yaw: 0, run: true }; }
    if (o.do === 'charge' || o.do === 'target') { const e = o.do === 'target' && w.by(o.target!)?.up ? w.by(o.target!)! : foes.slice().sort((a, b) => hyp(a, f) - hyp(b, f))[0]; f.why = 'is charging'; return e ? { x: e.x, z: e.z, yaw: f.yaw, run: true } : null; }
    if (!cap || cap.phase === 'dead') return null; const [sx, sz] = (o.do === 'guard' ? CLOSE : WEDGE)[k % WEDGE.length], h = this.heading; f.why = o.do === 'guard' ? 'is guarding you' : 'is following you'; const p = w.map.nearest(cap.x + Math.cos(h) * sx + Math.sin(h) * sz, cap.z - Math.sin(h) * sx + Math.cos(h) * sz); return { ...p, yaw: h, run: hyp(f, p) > 2.2 };
  }
  private archery(f: Fighter, dt: number, foes: Fighter[], close: Fighter | null, cd: number) {
    const w = this.w, i = f.intent; if (f.phase === 'wind' && f.move === 'shot') { const t = w.by(f.target); if (!t || !t.up) { f.set('free', 0, w.time); return; } i.yaw = Math.atan2(t.x - f.x, t.z - f.z); if (f.t > f.dur * 0.8 && this.friendInWay(f, t)) { f.set('free', 0, w.time); f.shotT = 0.5; this.say(f, 'blocked', {}, 8); f.why = 'cannot shoot, a friend is in the way'; } return; }
    if (close && cd < 2.6) { f.target = close.id; duel(this.net, f, close, w, dt, f.st > 30, f.st > 30 ? undefined : DEFENCE); f.why = 'has been caught and is fighting with a knife'; return; }
    if (close && cd < 6.5) { const ux = (f.x - close.x) / cd, uz = (f.z - close.z) / cd; const a0 = Math.atan2(ux, uz), way = [0, 0.7, -0.7, 1.4, -1.4, 2, -2].find(q => { const x = f.x + Math.sin(a0 + q) * 4, z = f.z + Math.cos(a0 + q) * 4; return w.map.open(x, z) && w.map.clear(f.x, f.z, x, z); }) ?? 2.4; f.path = []; this.go(f, f.x + Math.sin(a0 + way) * 4, f.z + Math.cos(a0 + way) * 4, true); f.why = 'is backing away to keep his distance'; this.say(f, 'back', {}, 14); return; }
    let best: Fighter | null = null, bs = -99; for (const e of foes) { const d = hyp(e, f); if (d > 27 || !this.alarmed || !w.map.sight(f.x, f.z, e.x, e.z)) continue; const s = -d * 0.05 + (e.archer ? 0.8 : 0) + (e.kind === 'captain' || e.kind === 'leader' ? 0.5 : 0) + (e.w.shield && e.blocking ? -0.8 : 0) + (e.phase === 'stagger' ? 0.4 : 0) - (this.friendInWay(f, e) ? 2 : 0) + (f.order.do === 'target' && f.order.target === e.id ? 3 : 0); if (s > bs) { bs = s; best = e; } }
    if (best && bs > -1.6) { f.target = best.id; i.yaw = Math.atan2(best.x - f.x, best.z - f.z); f.why = `is lining up a shot at ${who(best)}`; const held = f.order.do === 'hold' || this.side === 1 || hyp(f, w.captain || f) < 13; if (held && f.shotT <= 0 && Math.abs(ANGLE(i.yaw - f.yaw)) < 0.2) { i.shoot = true; f.shotT = w.rng.range(2.8, 4.4); return; } if (held) return; }
    const c = this.side ? { x: [-3.8, 3.8, 0][this.men().filter(m => m.archer).indexOf(f) % 3], z: this.tactic === 'regroup' ? 17 : this.tactic === 'guard' ? 11 : 9 } : null; const p = c ? { ...c, yaw: Math.PI, run: true } : this.post(f, foes); if (p) { this.go(f, p.x, p.z, p.run); if (hyp(f, p) < 0.9) { i.mx = i.mz = 0; i.yaw = p.yaw; } }
  }
  private friendInWay(f: Fighter, t: Fighter) { const dx = t.x - f.x, dz = t.z - f.z, L = Math.hypot(dx, dz); for (const m of this.w.fighters) { if (m === f || m.side !== f.side || !m.up) continue; const u = ((m.x - f.x) * dx + (m.z - f.z) * dz) / L; if (u < 0.8 || u > L + 0.6) continue; if (Math.abs((m.x - f.x) * dz - (m.z - f.z) * dx) / L < 0.55 + u * 0.012) return true; } return false; }
  private helping(f: Fighter, dt: number, close: Fighter | null, cd: number) {
    const w = this.w, d = w.by(f.help)!, i = f.intent, done = () => { f.help = -1; if (d.dragBy === f.id) d.dragBy = -1; }; if (!d || d.phase !== 'down') { done(); return; } const isCap = d === w.captain;
    if (close && cd < 2.4 && !isCap && w.time - f.lastHurt < 0.5) { this.say(f, 'drop', { who: d.name }, 6); done(); f.target = close.id; return; }
    const dd = hyp(f, d); if (dd > 1.15) { this.go(f, d.x, d.z, true); return; }
    let danger = 0; for (const e of this.foes()) if (hyp(e, d) < 5.5) danger++;
    if (danger && f.helpT < 0.3 && d.helped < 6 && !isCap) {                       // too hot here: pull him clear first
      d.dragBy = f.id; d.helped += dt; this.say(f, 'drag', {}, 12); f.why = `is dragging ${d.name} clear`; let ax = 0, az = 0; for (const e of this.foes()) { const q = hyp(e, d); if (q < 9) { ax += (d.x - e.x) / q; az += (d.z - e.z) / q; } } const l = Math.hypot(ax, az) || 1; const nx = d.x + ax / l * 1.5 * dt, nz = d.z + az / l * 1.5 * dt; if (!w.map.deep(nx, nz)) { d.x = nx; d.z = nz; } i.mx = ax / l * 0.42; i.mz = az / l * 0.42; i.yaw = Math.atan2(d.x - f.x, d.z - f.z); return;
    }
    if (d.dragBy === f.id) d.dragBy = -1; f.helpT += dt; f.why = `is binding ${isCap ? 'your' : d.name + '’s'} wounds`; i.yaw = Math.atan2(d.x - f.x, d.z - f.z); (f as any).kneel = w.time;
    if (f.helpT > (isCap ? 2 : 3.2)) { this.lift(d, f); done(); }
  }
  /** A man tied up by a comrade lives, but is out of the fight. Only the captain can put him back on his feet to fight on; and the captain always gets up. */
  lift(d: Fighter, by: Fighter) {
    const w = this.w; if (d !== w.captain && by !== w.captain) { d.set('out', 9, w.time); d.rescued = true; w.ev('saved', d, { by: by.id }); this.say(by, 'saved', { who: d.name }, 4, true); return; }
    d.hp = d.maxHp * (d === w.captain ? 0.6 : 0.45); if (d === w.captain) d.rest = w.time + 2.5; d.st = 70; d.rescued = true; d.set('free', 0, w.time); d.morale = 0.85; d.fleeing = false; w.ev('up', d, { by: by.id }); if (d === w.captain) this.say(by, 'capup', {}, 1, true); else { this.later(0.8, d, 'thanks'); for (const m of this.men()) m.morale = Math.min(1, m.morale + 0.05); }
  }
  go(f: Fighter, x: number, z: number, run: boolean) {
    const w = this.w, now = w.time, i = f.intent; if (!f.path.length || now - f.pathT > 0.8 + (f.id % 5) * 0.1 || Math.hypot(x - f.pathX, z - f.pathZ) > 2.5) { f.path = w.map.path(f.x, f.z, x, z); f.pathT = now; f.pathX = x; f.pathZ = z; }
    let p = f.path[0]; while (p && f.path.length > 1 && Math.hypot(p.x - f.x, p.z - f.z) < 0.7) { f.path.shift(); p = f.path[0]; } if (!p) return; if (f.path.length === 1) p = { x, z }; const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz); if (d < 0.15) return;
    const k = Math.min(1, d / 0.8) * (run ? 1 : 0.55); i.mx = dx / d * k; i.mz = dz / d * k; i.sprint = run && d > 4 && f.st > 25; if (isNaN(i.yaw)) i.yaw = Math.atan2(dx, dz);
  }
  /** What the squad makes of something that just happened. */
  hear(e: any) {
    const w = this.w, v = w.by(e.id); if (!v) return; const mine = v.side === this.side;
    if ((e.k === 'down' || e.k === 'die') && mine) { this.lost++; if (v !== w.captain) { const big = v.kind === 'leader'; for (const f of this.men()) if (hyp(f, v) < 12) f.morale -= big ? 0.14 : 0.03; this.later(0.4, this.near(v, v), big ? 'leaddead' : 'down', { who: v.name }); if (e.k === 'die' && !big) this.later(2, this.near(v, v), 'grief', { who: v.name }); } else for (const f of this.men()) f.morale -= 0.1; }
    if ((e.k === 'down' || e.k === 'die') && !mine && e.by >= 0 && w.by(e.by)?.kind === 'captain' && w.rng.chance(0.5)) this.later(0.7, this.near(v), 'cheer'); if (!mine && (e.k === 'down' || e.k === 'die')) for (const f of this.men()) if (hyp(f, v) < 12) f.morale += 0.03;
    if (e.k === 'parry' && !mine && v === w.captain) for (const f of this.men()) if (hyp(f, v) < 8) f.morale -= 0.02;
    if (e.k === 'murder') { this.mercy = mine ? Math.max(0, this.mercy - 0.35) : this.mercy; if (mine) for (const f of this.men()) f.morale += 0.05; }
    if (e.k === 'hit' && mine && v !== w.captain && v.up && w.rng.chance(0.25)) this.say(v, 'hurt', {}, 9);
  }
}
const nearest = (a: Fighter, l: Fighter[]) => l.reduce((m, e) => Math.min(m, hyp(a, e)), 99);
const who = (t: Fighter) => t.kind === 'captain' ? 'you' : t.name;
// beside and ahead of the captain rather than straight behind, where the player's view is
const WEDGE: [number, number][] = [[-1.9, 0.5], [1.9, 0.5], [-3.3, 0.1], [3.3, 0.1], [-4.7, -0.5], [4.7, -0.5], [-2.8, -1.7], [2.8, -1.7], [-4.2, -2.6], [4.2, -2.6], [-5.8, -1.8]];
const CLOSE: [number, number][] = [[-1.2, 0.8], [1.2, 0.8], [-1.6, -0.6], [1.6, -0.6], [0, 1.7], [-2.6, 0.2], [2.6, 0.2], [-2.6, -1.6], [2.6, -1.6], [-3.6, -0.6], [3.6, -0.6]];
const GUARD: [number, number][] = [[-1.4, 6], [1.6, 6.2], [-4.6, 7.4], [5.2, 7], [0.4, 9], [-7, 11.4], [8.6, 9.4], [2, 12.4], [-2.6, 11], [4.4, 11.6], [0.6, 16], [3, 16.6]];
export { CHOICES, CONTEXTS, newBook };
