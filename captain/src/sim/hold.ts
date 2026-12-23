// Ranulf before our walls. He comes three times: first with ladders, then with a ram, and at last himself, with everything he has. Between the assaults there is
// time to mend the gate, bind wounds and hire men. Our companies have duties (the wall, the gate, the yard) and see to them alone; the captain can push ladders off,
// throw the big stones, tip burning pitch over the gate, and put a shoulder to the doors.
import type { Fighter } from './core';
import type { Company, Kind, Soldier } from './host';
import { GATE, SITES, WALK, gallery, gaps, ground, raised, within } from './map';
import type { Ladder } from './siege';
import type { War } from './war';

type P = { x: number; z: number };
export type Duty = 'wall' | 'gate' | 'yard';
export interface Siegers { /** How many come in all, and how many we were at the start. */ foes: number; men: number }
/** Heaps of stones along the wall, and the two ends of the beam that tips the cauldron over the gate. */
export const HEAPS: P[] = WALK.sides.flatMap(w => [w.x0 + 1.1, w.x0 + 4.4, w.x1 - 4.2, w.x1 - 1.2].map(x => ({ x, z: 97.02 }))), POTS: P[] = [{ x: WALK.sides[0].x1 - 0.45, z: 99.1 }, { x: WALK.sides[1].x0 + 0.45, z: 99.1 }], HOT = 38;
const DOORS: P[] = [-0.45, 0.45, -1.25, 1.25].flatMap(x => [{ x: GATE.x + x, z: 97.85 }]).concat([-0.45, 0.45, -1.25, 1.25].map(x => ({ x: GATE.x + x, z: 98.75 }))), POST: P = { x: GATE.x, z: 97.75 };
const hyp = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
type Role = 'ladders' | 'ram' | 'bows' | 'after';
/** Who comes in each assault: what part of his army, and what each company does. */
const WAVES: { share: number; says: string; line: [Kind, Role, number, number][] }[] = [
  { share: 0.25, says: 'They come with ladders', line: [['sword', 'ladders', 0.38, -10], ['spear', 'ladders', 0.36, 14], ['bow', 'bows', 0.26, 3]] },
  { share: 0.33, says: 'They are bringing a ram', line: [['axe', 'ram', 0.30, 5], ['sword', 'ladders', 0.27, -11], ['spear', 'after', 0.25, 12], ['bow', 'bows', 0.18, -2]] },
  { share: 0.42, says: 'Ranulf himself is coming, with everything he has', line: [['axe', 'ram', 0.26, 5], ['sword', 'ladders', 0.22, -12], ['spear', 'ladders', 0.20, 15], ['sword', 'after', 0.16, -3], ['bow', 'bows', 0.16, 9]] },
];
export const ASSAULTS = WAVES.length, DUTY: Record<Kind, Duty> = { bow: 'wall', sword: 'wall', spear: 'gate', axe: 'yard' };

export class Hold {
  wave = 0; phase: 'ready' | 'assault' | 'lull' | 'end' = 'ready'; /** Seconds until they come. */ clock = 42; ended: '' | 'won' | 'lost' = ''; /** The cauldron is hot when this is zero. */ pitch = 0; /** Burning pitch before the gate. */ flames = 0; pours = 0; pushed = 0; came = 0; /** Where he looks, for his stones. */ look = Math.PI;
  private role = new Map<number, Role>(); private t0 = 0; private n0 = 0; private slow = 0; private burnT = 0; private thrown = 0; private lostT = 0; private rush = -1; private gone = 0; private tip = 0; private told = new Set<string>();
  constructor(public war: War) {}
  get w() { return this.war.w; }
  /** Nobody is attacking just now. */
  get quiet() { return this.phase === 'ready' || this.phase === 'lull'; }
  /** The men of the present assault who still have a mind to go on. */
  foes() { let n = 0; for (const c of this.war.cos) if (c.side && c.fit) n += c.alive; return n; }
  /** What is left of his whole army, those who have not yet come included. */
  get left() { let n = this.quiet || this.phase === 'assault' ? WAVES.slice(this.wave).reduce((q, v) => q + Math.round(v.share * this.war.s.hold!.foes), 0) : 0; return n + this.foes(); }
  private ev(what: string, p: P, more: object = {}) { this.w.ev('siege', { id: -1, x: p.x, z: p.z }, { what, ...more }); }
  private once(k: string, text: string) { if (this.told.has(k)) return; this.told.add(k); this.war.tell(text, null, true); }

  // ---------- the clock ----------
  begin() { for (const c of this.war.mine4()) { c.duty = DUTY[c.kind]; c.led = false; this.post(c); this.war.settleIn(c); } }
  /** The captain has seen enough waiting. */
  hurry() { if (this.quiet && this.clock > 4) { this.clock = 4; return true; } return false; }
  tick(dt: number) {
    if (this.phase === 'end') return; const W = this.war, Z = W.siege, was = this.pitch; this.pitch = Math.max(0, this.pitch - dt); if (was && !this.pitch) this.ev('hot', GATE); this.fires(dt); this.deeds(dt);
    if (this.quiet) { const c = Math.ceil(this.clock); this.clock -= dt; if (Math.ceil(this.clock) !== c && this.clock > 0 && this.clock < 5) this.ev('count', GATE, { n: Math.ceil(this.clock) }); if (this.clock <= 0) this.come(); return; }
    if ((this.slow -= dt) > 0) return; this.slow = 0.5; this.lead(); const n = this.foes(), inn = Z.inside().filter(m => !m.co.broken).length, t = W.t - this.t0;
    const ladders = Z.ladders.some(l => l.state !== 'broken' && l.co), ram = Z.ram.state === 'rolling' || Z.ram.state === 'gate' || Z.ram.state === 'idle';
    if (n < this.n0 * 0.27 || t > 30 && !Z.opened && inn < 3 && !ladders && !ram || t > 210 && inn < 4 && !Z.opened || t > 330 && n < this.n0 * 0.5) { this.ebb(); return; }
    // the castle is lost when they stand in the yard and nobody is left to throw them out
    const ours = W.count(0); this.lostT = inn >= 6 && ours < Math.max(3, inn * 0.2) ? this.lostT + 0.5 : 0; if (this.lostT > 9) { this.phase = 'end'; this.ended = 'lost'; W.tell('The castle is lost!', null, true); }
  }
  /** One more assault: they step out of the mist, form up, and come. */
  private come() {
    const W = this.war, Z = W.siege, V = WAVES[this.wave], N = Math.round(V.share * W.s.hold!.foes); this.wave++; this.phase = 'assault'; this.t0 = W.t; this.rush = -1; this.role.clear(); this.lostT = 0; this.told.clear(); let left = N;
    for (const l of Z.ladders) { l.state = 'stack'; l.co = null; l.push = 0; l.t = 0; } if (V.line.some(q => q[1] === 'ram')) { this.w.map.wreck(); Z.bring(); } else Z.sendAway();
    V.line.forEach(([kind, role, part, x], i) => { const n = i === V.line.length - 1 ? left : Math.max(2, Math.round(N * part)); left -= n; const c = W.enter(kind, n, x, role === 'bows' ? 46 : role === 'after' ? 43 : role === 'ram' ? 47.5 : 50); this.role.set(c.id, role); if (this.wave === ASSAULTS && role === 'ram') { const m = c.men[0]; m.head = true; m.name = 'Ranulf'; m.hp = 260; W.general = m; } });
    this.n0 = this.foes(); this.came += this.n0; W.noise('horn', { x: 4, z: 60 }); this.w.ev('wave', this.w.captain!, { n: this.wave, of: ASSAULTS, says: V.says, men: this.n0 }); this.lead();
  }
  /** They have had enough, for now or for good. Whoever is shut in with us throws down his weapon. */
  private ebb() {
    const W = this.war, Z = W.siege, shut = !Z.opened, last = this.wave >= ASSAULTS; for (const c of W.cos) if (c.side && !c.broken && c.alive) W.rout(c); if (Z.ram.state !== 'done') Z.sendAway(); for (const l of Z.ladders) if (l.state === 'carried') { l.state = 'down'; l.co = null; l.t = 0; } else l.co = null;
    if (shut) for (const m of W.men) if (m.side && m.up && within(m.x, m.z) && m.job !== 'climb') { if (m.real) { m.real.set('yield', 9, this.w.time); m.real.blocking = false; this.w.ev('yield', m.real); } else W.yields(m); }
    W.noise('horn', { x: 4, z: 60 }); if (last) { this.phase = 'end'; this.ended = 'won'; this.w.ev('held', this.w.captain!, { left: W.count(0) }); W.b.valley!.win(); return; }
    this.phase = 'lull'; this.clock = 40; this.gone = 0; const was = Z.opened, max = Z.max; W.after(4, () => { if (this.phase !== 'lull') return; const back = W.rest(); Z.mend(was ? max * 0.6 : Math.min(max, Z.hp + max * 0.35)); for (const c of W.mine4()) { if (!c.duty) c.duty = DUTY[c.kind]; c.led = false; this.post(c); } this.w.ev('lull', this.w.captain!, { back, beams: !!was }); });
    this.w.ev('ebb', this.w.captain!, { n: this.wave, of: ASSAULTS });
  }

  // ---------- his side ----------
  private lead() {
    const W = this.war, Z = W.siege, t = W.t - this.t0, open = Z.opened > 0; if (open && this.rush < 0) this.rush = W.t; let after: Company | null = null;
    for (const c of W.cos) {
      if (!c.side || !c.fit || c.asleep) continue; const role = this.role.get(c.id), m = c.middle(), inn = within(m.x, m.z); if (!role) continue;
      if (role === 'bows') { if (open && W.t - this.rush > 14) { if (c.order !== 'charge') W.give(c, 'charge'); } else if (c.order !== 'move' && m.z < 72) { W.give(c, 'move', { x: 2 + (m.x - 2) * 0.7, z: 77 }, 0); } continue; }
      if (open) { if (!c.task && c.order !== 'charge') W.give(c, 'charge'); continue; }
      if (c.task) continue; if (role === 'ram' && Z.ram.state === 'idle') { Z.order(c, 'ram'); continue; }
      if (role === 'ladders' && !inn) { if (!Z.order(c, 'ladders', m.x < GATE.x ? -9 : 12.5)) this.role.set(c.id, 'after'); continue; }
      if (role === 'ram' && Z.ram.fire <= 0 && (Z.ram.state === 'gate' || Z.ram.state === 'rolling') && !Z.ram.co) { Z.order(c, 'ram'); continue; }
      // the ram is gone: they take ladders, if there are any left
      if (role === 'ram' && Z.ram.state === 'done' && Z.ram.fire <= 0) { this.role.set(c.id, 'ladders'); this.once('sw' + c.id, 'Their axes are taking up ladders!'); continue; }
      if (role === 'after') { after = c; if (!Z.ram.co && Z.ram.fire <= 0 && (Z.ram.state === 'gate' || Z.ram.state === 'rolling')) { Z.order(c, 'ram'); continue; } if (t > 55 && Z.ladders.some(l => l.state === 'stack')) { Z.order(c, 'ladders', m.x < GATE.x ? -6 : 10); continue; } if (c.order === 'hold' && m.z < 70) W.give(c, 'move', { x: m.x < GATE.x ? -2 : 8, z: 76 }, 0); }
    } void after;
  }

  // ---------- our side ----------
  /** A duty for a company, from the captain. */
  duty(c: Company, d: Duty) { if (!c.fit || c.side) return false; c.duty = d; c.led = false; this.war.release(c); this.post(c); return true; }
  /** Everybody to the place his duty gives him. */
  post(c: Company) {
    const L = c.men.filter(m => m.up), Z = this.war.siege; c.to = null; c.column = false; c.path = []; c.prey = null; c.face = Math.PI; c.order = 'hold'; c.home = { x: SITES.keep.x, z: SITES.keep.z + 14 };
    if (c.duty === 'wall') { const n = Math.ceil(L.length / 2); c.spots = new Map(); L.sort((a, b) => a.x - b.x); L.forEach((m, i) => { const s = i < n ? 0 : 1, q = WALK.sides[s], k = s ? i - n : i, N = s ? L.length - n : n, u = (k + 0.5) / N; if (c.kind === 'bow') { const G = gaps(s as 0 | 1); c.spots!.set(m.id, { x: G[Math.min(G.length - 1, Math.floor(u * G.length))], z: 97.2 }); } else c.spots!.set(m.id, { x: q.x0 + 1.1 + (q.x1 - q.x0 - 2.2) * u, z: 99.3 }); }); }
    else if (c.duty === 'gate' && !Z.opened) { c.spots = new Map(); L.sort((a, b) => hyp(a, POST) - hyp(b, POST)); L.forEach((m, i) => { const k = i - DOORS.length; c.spots!.set(m.id, k < 0 ? DOORS[i] : { x: GATE.x + (k % 6 - 2.5) * 1.05, z: 101.6 + Math.floor(k / 6) * 1.25 }); }); }
    else { c.spots = null; c.x = SITES.keep.x + (c.duty === 'gate' ? 0 : 0); c.z = c.duty === 'gate' ? 103.4 : 110.5; c.files = c.duty === 'gate' ? 7 : 5; c.keep = { x: c.x, z: c.z, face: Math.PI }; if (c.duty === 'gate') c.order = 'wall'; this.war.line(c); }
    for (const m of c.men) if (m.up && !m.real) m.thinkT = 0;
  }
  private charge(c: Company) { this.war.ownWay(c, 'charge'); }
  /** What our men make of it, a few times a second. Called by the siege. */
  guards() {
    const W = this.war, Z = W.siege, cap = this.w.captain!, inn = Z.inside(), aloft = [0, 0]; let yard = 0; for (const m of inn) { if (m.co.broken) continue; const g = gallery(m.x, m.z); if (g >= 0 && raised(m.x, m.z) > 1) aloft[g]++; else yard++; }
    const ups = [0, 1].map(s => Z.ladders.filter(l => l.side === s && l.co && (l.state === 'up' || l.state === 'raising'))), taken = [0, 0]; let lean = 0;
    for (const c of W.mine4()) {
      for (const m of c.men) if (m.up && !m.real && !Z.opened && hyp(m, GATE) < 2.6 && m.z > GATE.z && raised(m.x, m.z) < 1) lean++; if (!c.fit || c.led || !c.duty) continue; if (c.spots && c.men.some(m => m.up && !c.spots!.has(m.id))) this.post(c); if (c.order === 'charge') { if (yard + aloft[0] + aloft[1] === 0) this.post(c); continue; }
      if (c.duty === 'gate') { if (Z.opened) { if (c.spots) this.post(c); if (yard > c.alive * 0.8 || c.engaged > 0.45 && this.rush > 0 && W.t - this.rush > 7) this.charge(c); } else { if (!c.spots) this.post(c); if (yard > 1) this.charge(c); } continue; }
      if (c.duty === 'yard') { const s = aloft[0] >= aloft[1] ? 0 : 1; if (yard > 1 || Z.opened && this.foes()) { this.charge(c); continue; } if (aloft[s] > 1) { const q = WALK.sides[s]; c.spots = new Map(); c.order = 'hold'; let i = 0; for (const m of c.men) if (m.up) { c.spots.set(m.id, { x: clamp((q.s0 + q.s1) / 2 + ((i % 5) - 2), q.x0 + 0.6, q.x1 - 0.6), z: 98.1 + (i % 2) * 1.2 }); i++; } continue; } if (c.spots) this.post(c); continue; }
      if (!c.spots) this.post(c); if (c.kind === 'bow') { if (Z.opened && yard > 9 && W.mine4().filter(k => k.fit && k !== c).length < 2) this.charge(c); continue; }
      // swords to the tops of the ladders; and down into the yard when the gate is gone and the wall is quiet
      if (Z.opened && !aloft[0] && !aloft[1] && yard > 2) { this.charge(c); continue; } for (const m of c.men) { const p = m.up ? c.spots!.get(m.id) : null; if (!p) continue; const s = p.x < GATE.x ? 0 : 1, L = ups[s]; if (!L.length) continue; const l = L[taken[s] % L.length], k = Math.floor(taken[s] / L.length); p.x = clamp(l.lx + [0, 0.95, -0.95, 1.9, -1.9, 0.5, -0.5][k % 7], WALK.sides[s].x0 + 0.6, WALK.sides[s].x1 - 0.6); p.z = k < 3 ? 98.0 : 99.3; taken[s]++; }
    }
    const me = cap.phase === 'heave' && cap.lad === 'gate'; Z.brace = clamp(1 - Math.min(8, lean) * 0.05 - (me ? 0.28 : 0), 0.35, 1); if (!Z.opened && Z.hp < Z.max && lean > 1) W.s.gate = Math.min(Z.max, Z.hp + Math.min(8, lean) * (this.quiet ? 0.16 : Z.ram.state === 'gate' ? 0 : 0.05));
    for (const c of W.mine4()) if (c.fit && !c.asleep) for (const m of c.men) { if (!m.up || m.real || m.job || m.act || m.foe || raised(m.x, m.z) < 3 || m.z > 99.2) continue; if (W.b.rng.next() > (m.kind === 'bow' ? 0.015 : 0.042)) continue; if (Z.mark(m)) { m.job = 'stone'; m.jobT = 0; m.done = false; m.foe = null; m.yaw = Math.PI; } }
  }

  // ---------- the captain ----------
  /** What there is to do where he stands. */
  what(f: Fighter): { k: 'ladder' | 'stone' | 'pitch' | 'gate'; l?: Ladder } | null {
    const Z = this.war.siege; if (raised(f.x, f.z) > 3) { let b: Ladder | null = null, bd = 1.25; for (const l of Z.ladders) if (l.state === 'up' && f.z < 98.6) { const d = Math.abs(l.lx - f.x); if (d < bd) { bd = d; b = l; } } if (b) return { k: 'ladder', l: b }; for (const p of POTS) if (hyp(p, f) < 1.25) return { k: 'pitch' }; for (const p of HEAPS) if (hyp({ x: p.x, z: 97.75 }, f) < 1.0) return { k: 'stone' }; return null; }
    if (!Z.opened && hyp(f, POST) < 2.1 && f.z > GATE.z) return { k: 'gate' }; return null;
  }
  /** Is there anybody down there worth a stone? */
  mark(f: Fighter): { x: number; y: number; z: number } | null {
    const W = this.war, R = W.siege.ram, sy = Math.sin(this.look), cy = Math.cos(this.look); let b: { x: number; y: number; z: number } | null = null, bs = 0; const see = (x: number, y: number, z: number, worth: number) => { const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz) || 1, a = (dx * sy + dz * cy) / d; if (d > 13 || a < 0.1) return; const s = worth * (0.4 + a) * (1.3 - d / 22); if (s > bs) { bs = s; b = { x, y, z }; } };
    if ((R.state === 'gate' || R.state === 'rolling') && R.z > 84) see(R.x, 9, Math.min(94.4, R.z + 0.6), 4.2); const L = W.men.filter(m => m.side && m.up && !m.real && !m.co.broken && !within(m.x, m.z) && m.z > 82); for (const m of L) { let n = 1; for (const o of L) if (o !== m && hyp(o, m) < 1.3) n += 0.7; const T = 0.55 + hyp(m, f) * 0.045; see(m.x + m.vx * T, m.alt !== null ? m.alt + 1.4 : ground(m.x, m.z) + 1, m.z + m.vz * T, n + (m.job === 'climb' ? 2.2 : 0)); } return b;
  }
  /** E, on the wall or at the gate. */
  deed(f: Fighter, now: number): boolean {
    const d = this.what(f); if (!d || f.phase !== 'free') return false; f.blocking = false; if (d.k === 'stone') { f.set('stagger', 1.15, now); f.arming = true; f.doing = 'stone'; this.thrown = 0; const g = this.mark(f); f.yaw = g ? Math.atan2(g.x - f.x, g.z - f.z) : Math.PI; f.vx = f.vz = 0; return true; }
    if (d.k === 'pitch') { if (this.pitch > 0) return false; f.lad = 'pot'; this.tip = 0; } else f.lad = d.k === 'ladder' ? d.l! : 'gate'; f.set('heave', 1e9, now); this.w.ev('heave', f); return true;
  }
  /** Leaning against something with all his weight. */
  lean(f: Fighter, dt: number, now: number) {
    const i = f.intent, Z = this.war.siege, go = () => { f.lad = null; f.set('free', 0, now); }; if (Math.hypot(i.mx, i.mz) > 0.5 && f.t > 0.35 || i.block || i.strike || i.dodge) { go(); return; } let x = POST.x, z = POST.z, yaw = Math.PI; if (f.lad === 'gate') { if (Z.opened) { go(); return; } if (Z.hp < Z.max) this.war.s.gate = Math.min(Z.max, Z.hp + dt * (this.quiet ? 5 : Z.ram.state === 'gate' ? 0.8 : 2.4)); }
    else if (f.lad === 'pot') { const p = POTS[f.x < GATE.x ? 0 : 1]; x = p.x; z = p.z; yaw = p.x < GATE.x ? Math.PI / 2 : -Math.PI / 2; this.tip += dt; if (this.tip > 0.85) { this.pour(); go(); return; } }
    else { const l = f.lad as Ladder; if (!l || l.state !== 'up') { go(); return; } x = l.lx; z = 97.3; }
    const a = 1 - Math.exp(-9 * dt), ox = f.x, oz = f.z; f.x += (x - f.x) * a; f.z += (z - f.z) * a; f.vx = (f.x - ox) / dt * 0.3; f.vz = (f.z - oz) / dt * 0.3; let q = yaw - f.yaw; while (q > Math.PI) q -= 6.2832; while (q < -Math.PI) q += 6.2832; f.yaw += clamp(q, -7 * dt, 7 * dt);
  }
  private deeds(dt: number) { const c = this.w.captain!; void dt; if (c.phase === 'stagger' && c.doing === 'stone' && !this.thrown && c.t > 0.62) { this.thrown = 1; const g = this.mark(c) || { x: c.x + Math.sin(this.look) * 3, y: 6, z: Math.min(92.5, c.z + Math.cos(this.look) * 5) }; this.war.siege.heavy(c, g); } }
  /** The cauldron goes over: fire on everything before the gate. */
  pour() {
    if (this.pitch > 0) return false; this.pitch = HOT; this.flames = 6.5; this.burnT = 0; this.pours++; const W = this.war, R = W.siege.ram, r = W.b.rng, at = { x: GATE.x, z: 93.6 }; this.ev('pour', at); let n = 0; for (const m of W.men) if (m.side && m.up && !m.real && !within(m.x, m.z) && Math.abs(m.x - at.x) < 2.5 && Math.abs(m.z - at.z) < 2.6) { n++; if (W.wound(m, r.range(45, 130), Math.atan2(m.x - at.x, m.z - at.z), true)) this.w.feed(this.w.captain!, 5); }
    if ((R.state === 'gate' || R.state === 'rolling') && R.z > 90.6) { R.fire = 7; this.ev('ramFire', R); W.tell('The ram is on fire!', null, true); } this.gone = n; return true;
  }
  private fires(dt: number) { if (this.flames <= 0) return; this.flames -= dt; if ((this.burnT -= dt) > 0) return; this.burnT = 0.45; const W = this.war; for (const m of W.men) if (m.side && m.up && !m.real && Math.abs(m.x - GATE.x) < 2.2 && m.z > 91.4 && m.z < 95.8) W.wound(m, W.b.rng.range(10, 26), Math.PI, true); }

  /** One line about how it stands. */
  get news() {
    const Z = this.war.siege; if (this.ended) return this.ended === 'won' ? 'The castle stands' : 'The castle is lost'; if (this.quiet) return this.wave ? `They have pulled back. Attack ${this.wave + 1} of ${ASSAULTS} is coming` : 'Ranulf is on his way with an army'; const n = this.foes(); return Z.opened ? `They are in the castle! Throw them out: ${n} left` : Z.ram.state === 'gate' ? 'The ram is at the gate: tip the pitch over it' : `Attack ${this.wave} of ${ASSAULTS}: ${n} of them left`;
  }
}
