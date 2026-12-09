// Commander AI. A general plans only from what his units have seen (beliefs, not the true state),
// follows his culture's doctrine, and every order rides out by courier with a stated reason.
import * as D from './data';
import { DT, MAP_W, MAP_H, TYPES } from './data';
import type { World, Unit, Order } from './world';

export interface Belief { id: number; x: number; y: number; face: number; str: number; t: number; ti: number; broken: boolean; size: number }

export const IW = 30, IH = 20, IC = 16;      // threat map: 16 m cells

export class General {
  w: World; side: number; culture: number;
  beliefs = new Map<number, Belief>();
  notes: { t: number; s: string }[] = [];
  intent = 'Deploying the army.';
  phase = 'Deploying';
  active = true; dead = false; deadT = 0;
  thinkT: number;
  withdrawing = false; withdrawT = 0;
  holdSince = -1;
  agent = -1;
  relief = new Map<number, number>();
  flankers = new Map<number, number>();       // enemy unit → our unit sent at its flank
  lastOrder = new Map<number, { k: string; tg: number; x: number; y: number; t: number }>();
  threat = new Float32Array(IW * IH);
  fwd: number; seq = 0;
  refused = new Map<number, number>();      // wing role → flank guard unit id (-1 none)

  constructor(w: World, side: number) {
    this.w = w; this.side = side; this.culture = side;
    this.fwd = side === 0 ? -1 : 1;
    this.thinkT = 1 + side * 0.7;
    const cmd = w.units.find(u => u.side === side && u.t.cls === 'cmd');
    this.agent = cmd ? cmd.leader : -1;
  }

  // advance coordinate: grows toward the enemy
  a(y: number) { return this.side === 0 ? MAP_H - y : y; }
  yOf(a: number) { return this.side === 0 ? MAP_H - a : a; }

  observe(e: Unit) {
    this.beliefs.set(e.id, { id: e.id, x: e.mx, y: e.my, face: e.face, str: e.strength, t: this.w.t, ti: e.ti, broken: e.broken, size: e.initial });
  }

  note(s: string) {
    // one decision often sends the same order to several units: record the thought once
    const n = this.notes;
    for (let k = n.length - 1; k >= 0 && k >= n.length - 8; k--) if (n[k].s === s && this.w.t - n[k].t < 12) { this.intent = s; return; }
    n.push({ t: this.w.t, s }); if (n.length > 80) n.shift();
    this.intent = s;
  }

  update() {
    this.thinkT -= DT;
    if (this.thinkT > 0) return;
    this.thinkT = 1.5;
    this.computeThreat();
    if (this.dead) {
      if (this.w.t - this.deadT > 30) this.succession(); else { this.phase = 'Leaderless'; return; }
    }
    if (!this.active || this.w.phase !== 'battle') return;
    this.think();
  }

  private succession() {
    const w = this.w;
    let best = -1;
    const cmd = w.units.find(u => u.side === this.side && u.t.cls === 'cmd');
    if (cmd) for (const i of cmd.members) if (w.alive(i) && w.act[i] !== D.A_FLEE) { best = i; break; }
    if (best < 0) for (const u of w.units) if (u.side === this.side && !u.broken && u.leader >= 0 && w.alive(u.leader)) { best = u.leader; break; }
    this.dead = false;
    if (best >= 0) {
      this.agent = best; w.rank[best] = D.R_GENERAL;
      if (cmd && cmd.members.includes(best)) cmd.leader = best;
      this.note(`${w.names[best]} has taken command of the army.`);
      w.addLog(this.side, `${w.names[best]} takes command after the general's death.`, true);
    } else this.agent = -1;
  }

  private computeThreat() {
    const th = this.threat; th.fill(0);
    for (const b of this.beliefs.values()) {
      if (b.broken || this.w.t - b.t > 40) continue;
      const T = TYPES[b.ti];
      const pw = b.str * b.size * (T.mounted ? 1.4 : T.cls === 'pike' ? 1.3 : T.cls === 'skirm' || T.cls === 'archer' ? 0.5 : 1.1) * (1 - (this.w.t - b.t) / 60);
      const cx = Math.floor(b.x / IC), cy = Math.floor(b.y / IC);
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
        const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= IW || y >= IH) continue;
        const d = Math.hypot((x + 0.5) * IC - b.x, (y + 0.5) * IC - b.y);
        if (d < 80) th[y * IW + x] += pw * (1 - d / 80);
      }
    }
  }

  busyTarget(u: Unit): number {
    const lo = this.lastOrder.get(u.id);
    if (!lo || !lo.k.startsWith('attack') || lo.tg < 0 || this.w.t - lo.t > 75) return -1;
    const e = this.w.units[lo.tg];
    return e && !e.broken && e.state !== D.U_GONE ? lo.tg : -1;
  }

  private order(u: Unit, o: Order, reason: string, key = false) {
    const last = this.lastOrder.get(u.id);
    const tg = o.target ?? -1, x = o.x ?? -1, y = o.y ?? -1;
    if (last && last.k === o.kind + (o.approach || '') && last.tg === tg && Math.hypot(last.x - x, last.y - y) < 12 && this.w.t - last.t < 45) return;
    this.lastOrder.set(u.id, { k: o.kind + (o.approach || ''), tg, x, y, t: this.w.t });
    o.id = ++this.seq;
    this.w.issueOrder(this.side, u.id, o, reason);
    if (key) this.w.addLog(this.side, reason, true);
  }

  private think() {
    const w = this.w, s = this.side;
    const mine = w.units.filter(u => u.side === s && u.state !== D.U_GONE);
    const fresh = [...this.beliefs.values()].filter(b => w.t - b.t < 40 && w.units[b.id].state !== D.U_GONE);
    const live = fresh.filter(b => !b.broken);
    const isMain = (b: Belief) => { const c = TYPES[b.ti].cls; return c === 'heavy' || c === 'pike' || c === 'spear'; };
    const enemyMain = live.filter(isMain);
    const enemyCav = live.filter(b => TYPES[b.ti].cls === 'cav');

    const role = (r: number) => mine.filter(u => u.role === r && !u.broken);
    const line1 = role(D.ROLE_LINE1), line2 = role(D.ROLE_LINE2), reserve = role(D.ROLE_RESERVE);
    const screens = role(D.ROLE_SCREEN), resting = role(D.ROLE_RESTING);
    const wings = mine.filter(u => (u.role === D.ROLE_WING_L || u.role === D.ROLE_WING_R) && !u.broken);
    const cmd = mine.find(u => u.role === D.ROLE_CMD);

    // ---- how is the battle going? ----
    let own = 0;
    for (const u of mine) if (u.t.cls !== 'cmd' && !u.broken) own += u.inForm;
    const ownFrac = own / w.initialBySide[s];
    let enemyEst = 0; for (const b of live) enemyEst += b.str * b.size;
    const enemyFrac = enemyEst / w.initialBySide[1 - s];

    if (!this.withdrawing && ownFrac < 0.3 && enemyFrac > ownFrac * 1.25 && w.t > 60) {
      this.withdrawing = true; this.withdrawT = w.t;
      this.order(cmd ?? mine[0], { kind: 'withdraw', x: cmd ? cmd.cx : MAP_W / 2, y: this.yOf(6) }, 'The day is lost. Sound the retreat and fall back in order.', true);
    }
    if (this.withdrawing) {
      this.phase = 'Withdrawing';
      for (const u of mine) if (!u.broken) this.order(u, { kind: 'withdraw', x: u.mx, y: this.yOf(4), run: false }, '');
      return;
    }

    const a1 = line1.length ? Math.max(...line1.map(u => this.a(u.cy))) : this.a(MAP_H / 2) - 60;
    const aE = enemyMain.length ? Math.min(...enemyMain.map(b => this.a(b.y))) : 1e9;
    const gap = aE - a1;
    const anyEngaged = mine.some(u => u.state === D.U_ENGAGED && u.t.cls !== 'skirm' && u.t.cls !== 'archer');

    // ---- 1. line relief (Roman triplex acies) ----
    if (this.culture === 0) this.lineRelief(line1, line2);

    // ---- 2. main line: hold, advance or attack ----
    if (!enemyMain.length) {
      this.phase = 'Scouting';
      for (const u of line1) {
        const ty = this.yOf(Math.min(this.a(u.cy) + 30, this.a(MAP_H / 2) - 10));
        this.order(u, { kind: 'move', x: u.cx, y: ty, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 }, 'No sign of the enemy main body. Advancing carefully to find it.');
      }
    } else if (gap > 70 && !anyEngaged) {
      const why = this.holdReason(line1, enemyMain, a1, aE);
      if (why && (this.holdSince < 0 || w.t - this.holdSince < (this.culture === 0 ? 75 : 65))) {
        if (this.holdSince < 0) { this.holdSince = w.t; this.note(why); this.w.addLog(s, why, true); }
        this.phase = 'Holding';
        for (const u of line1) if (u.order.kind !== 'hold' && u.order.kind !== 'move') this.order(u, { kind: 'hold' }, '');
      } else {
        if (this.holdSince >= 0 && why) { this.note('Waiting has gained nothing. The whole line advances.'); this.holdSince = -2e9; }
        this.phase = 'Advancing';
        const at = Math.min(a1 + 35, aE - 55);
        for (const u of line1) {
          const tx = u.cx, ty = this.yOf(at + (this.a(u.cy) < a1 - 4 ? 0 : 0));
          this.order(u, { kind: 'move', x: tx, y: ty, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 }, `The line advances. The enemy is about ${Math.round(gap)} m away.`);
        }
      }
    } else {
      this.phase = anyEngaged ? 'Engaged' : 'Closing';
      this.assignTargets(line1, enemyMain);
    }

    // ---- 3. second line follows the first, fills gaps ----
    for (const u of line2) {
      if ([...this.relief.values()].includes(u.id)) continue;
      if ([...this.flankers.values()].includes(u.id)) continue;
      // step into a gap left by a broken unit of the first line
      const gapUnit = mine.find(b => b.role === D.ROLE_LINE1 && b.broken && Math.abs(b.mx - u.mx) < 40 && w.t - b.routT < 30);
      if (gapUnit && enemyMain.length) {
        const tgt = this.nearestBelief(enemyMain, gapUnit.mx, gapUnit.my);
        if (tgt) {
          u.role = D.ROLE_LINE1; gapUnit.role = D.ROLE_RESTING;
          this.order(u, { kind: 'attack', target: tgt.id, approach: 'front' }, `${gapUnit.name} has broken. ${u.name} steps into the gap against ${w.units[tgt.id].name}.`, true);
          continue;
        }
      }
      const lead = this.nearest(line1, u.mx, u.my);
      if (lead) {
        const ty = this.yOf(this.a(lead.cy) - 32);
        this.order(u, { kind: 'move', x: lead.cx, y: ty, face: lead.face }, '');
      }
    }

    // ---- 4. flank attacks on pinned enemy units ----
    if (anyEngaged) this.exploit(mine, line1, line2, reserve, wings, enemyMain);

    // ---- 5. reserve: answer threats, or commit in a crisis ----
    const brokenOwn = mine.filter(u => u.broken && u.t.cls !== 'skirm' && u.t.cls !== 'archer' && u.t.cls !== 'cmd').length;
    const answered = new Set<number>();
    const guards = new Set([...this.refused.values()]);
    for (const u of reserve) {
      const lo = this.lastOrder.get(u.id);
      if (lo && lo.k.startsWith('attack') && lo.tg >= 0 && !w.units[lo.tg].broken && w.units[lo.tg].state !== D.U_GONE && w.t - lo.t < 90) { answered.add(lo.tg); continue; }
      const threat = this.rearThreat(live.filter(b => !answered.has(b.id)), a1, u);
      if (threat) {
        answered.add(threat.id);
        this.order(u, { kind: 'attack', target: threat.id }, `${w.units[threat.id].name} is behind our line. ${u.name}, turn and face them.`, true);
        continue;
      }
      if ((brokenOwn >= 2 || ownFrac < 0.5) && enemyMain.length) {
        const tgt = this.nearestBelief(enemyMain, u.mx, u.my);
        if (tgt) {
          u.role = D.ROLE_LINE1;
          this.order(u, { kind: 'attack', target: tgt.id }, this.culture === 0 ? `It has come to the triarii. ${u.name} forward against ${w.units[tgt.id].name}.` : `Committing the reserve: ${u.name} against ${w.units[tgt.id].name}.`, true);
          continue;
        }
      }
      if (guards.has(u.id)) continue;
      const ref = line2.length ? line2 : line1;
      const lead = this.nearest(ref, u.mx, u.my);
      if (lead) this.order(u, { kind: 'move', x: u.cx, y: this.yOf(this.a(lead.cy) - 30), face: lead.face }, '');
    }

    // ---- 6. resting units recover, then rejoin as a second line ----
    for (const u of resting) {
      if (u.avgFatigue < 0.32 && u.cohesion > 0.6 && u.strength > 0.4) { u.role = D.ROLE_LINE2; this.note(`${u.name} have caught their breath and form a new second line.`); }
    }

    // ---- 7. skirmish screen ----
    for (const u of screens) {
      const tired = u.avgAmmo < 0.35 || u.strength < 0.5;
      if ((gap < 60 && line1.length) || tired) {
        const left = Math.min(...line1.map(l => l.mx)) - 20, right = Math.max(...line1.map(l => l.mx)) + 20;
        const tx = line1.length ? Math.max(left, Math.min(right, u.mx)) : u.mx;
        const ty = this.yOf(a1 - (u.t.cls === 'archer' ? 26 : 40));
        if (this.a(u.my) > a1 - 15 || tired) {
          this.order(u, { kind: 'move', x: tx, y: ty, run: true, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 },
            tired ? `${u.name} ${u.avgAmmo < 0.35 ? 'are out of missiles' : 'are badly hurt'}. Sending them to the rear.` : `The lines are closing. ${u.name} fall back behind the main line.`);
        } else this.order(u, { kind: 'hold' }, '');
        continue;
      }
      const tgt = this.bestScreenTarget(live, u);
      if (tgt) this.order(u, { kind: 'skirmish', target: tgt.id }, `${u.name}: harass ${w.units[tgt.id].name}.`);
      else this.order(u, { kind: 'move', x: u.cx, y: this.yOf(Math.min(this.a(u.cy) + 40, this.a(MAP_H / 2) + 20)) }, `${u.name} push forward to find the enemy.`);
    }

    // ---- 8. cavalry wings ----
    for (const u of wings) {
      // blown horses must rest before they can charge again
      if (u.avgFatigue > 0.55 && u.state !== D.U_ENGAGED) u.resting = true;
      if (u.resting && u.avgFatigue < 0.25) { u.resting = false; this.note(`${u.name} have rested their horses and are ready again.`); }
      if (u.strength < 0.35 || (u.avgStress > 0.8 && u.state !== D.U_ENGAGED) || u.resting) {
        this.order(u, { kind: 'move', x: u.cx, y: this.yOf(Math.max(12, a1 - 50)) }, u.resting ? `${u.name}: the horses are blown. Pull back and rest them.` : `${u.name} are spent. Pulling them back.`);
        continue;
      }
      if (this.busyTarget(u) >= 0) continue;
      if (u.order.kind === 'pursue' && u.order.target !== undefined) continue;
      const cav = this.nearestBelief(enemyCav, u.mx, u.my);
      // refuse a cavalry fight we would lose: fall back behind the infantry and guard the flank with spears
      if (cav && line1.length) {
        const q = (b: { str: number; size: number }, ti: number) => b.str * b.size * (TYPES[ti].courage + TYPES[ti].skill + TYPES[ti].armor);
        let theirs = 0, ours = 0;
        for (const b of enemyCav) if (Math.abs(b.x - u.mx) < 120 && Math.hypot(b.x - u.mx, b.y - u.my) < 320) theirs += q(b, b.ti);
        for (const o of wings) if (o.role === u.role) ours += q({ str: o.strength, size: o.initial }, o.ti);
        const inferior = theirs > ours * 1.6;
        if (inferior || this.refused.has(u.role)) {
          if (!inferior && theirs < ours * 1.05) { this.refused.delete(u.role); }
          else {
            const leftSide = (u.role === D.ROLE_WING_L) === (this.side === 0);
            const edge = leftSide ? Math.min(...line1.map(l => l.mx - l.width / 2)) : Math.max(...line1.map(l => l.mx + l.width / 2));
            const out = leftSide ? -1 : 1;
            if (!this.refused.has(u.role)) {
              let guard: Unit | null = null, gd = 1e9;
              for (const r of reserve) { if (this.busyTarget(r) >= 0 || [...this.refused.values()].includes(r.id)) continue; const d = Math.abs(r.mx - edge); if (d < gd) { gd = d; guard = r; } }
              this.refused.set(u.role, guard ? guard.id : -1);
              const ratio = (theirs / Math.max(1, ours)).toFixed(1);
              this.note(`Their horse is about ${ratio} times stronger on our ${leftSide ? 'left' : 'right'}. Our cavalry will not fight there; it falls back behind the line${guard ? `, and ${guard.name} guard the flank` : ''}.`);
              w.addLog(this.side, `${u.name} refuses battle with stronger enemy horse and falls back behind the infantry.`, true);
            }
            const gid = this.refused.get(u.role)!;
            this.order(u, { kind: 'move', x: edge - out * 12, y: this.yOf(a1 - 45), face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 }, '');
            if (gid >= 0) {
              const g = w.units[gid];
              if (!g.broken && this.busyTarget(g) < 0) this.order(g, { kind: 'move', x: edge + out * 10, y: this.yOf(a1 - 18), face: leftSide ? Math.PI : 0 }, '');
            }
            continue;
          }
        }
      }
      if (cav && Math.hypot(cav.x - u.mx, cav.y - u.my) < 230) {
        this.order(u, { kind: 'attack', target: cav.id }, `${u.name}: drive off ${w.units[cav.id].name}.`);
        continue;
      }
      if (anyEngaged) {
        const pinned = this.pinnedEnemies(mine, enemyMain).filter(b => !this.flankers.has(b.id));
        const tgt = this.nearestBelief(pinned, u.mx, u.my);
        if (tgt) {
          this.flankers.set(tgt.id, u.id);
          this.order(u, { kind: 'attack', target: tgt.id, approach: 'rear' }, `Hammer and anvil: ${u.name} ride into the rear of ${w.units[tgt.id].name}.`, true);
          continue;
        }
      }
      const homeX = u.role === D.ROLE_WING_L ? MAP_W / 2 + (this.side === 0 ? -1 : 1) * 115 : MAP_W / 2 + (this.side === 0 ? 1 : -1) * 115;
      this.order(u, { kind: 'move', x: homeX, y: this.yOf(Math.min(a1 + 5, aE - 70)) }, '');
    }

    // ---- 9. the general keeps his distance ----
    if (cmd && !cmd.broken) {
      const cx = line1.length ? line1.reduce((a, u) => a + u.mx, 0) / line1.length : MAP_W / 2;
      let best = { x: cx, y: this.yOf(a1 - 70) }, bv = 1e9;
      for (const dx of [-40, -20, 0, 20, 40]) for (const da of [-90, -70, -55]) {
        const x = Math.max(20, Math.min(MAP_W - 20, cx + dx)), y = Math.max(10, Math.min(MAP_H - 10, this.yOf(a1 + da)));
        const v = this.threatAt(x, y) * 1 + Math.abs(dx) * 0.4;
        if (v < bv) { bv = v; best = { x, y }; }
      }
      const danger = this.threatAt(cmd.mx, cmd.my);
      if (Math.hypot(best.x - cmd.cx, best.y - cmd.cy) > 15) this.order(cmd, { kind: 'move', x: best.x, y: best.y, run: danger > 40 }, danger > 40 ? 'The enemy is getting close to the command post. Moving back.' : '');
    }
  }

  // Romans: tired first-line units are relieved by the second line
  private lineRelief(line1: Unit[], line2: Unit[]) {
    const w = this.w;
    for (const [tired, fresh] of [...this.relief]) {
      const t = w.units[tired], f = w.units[fresh];
      if (t.broken || f.broken) { this.relief.delete(tired); continue; }
      const close = Math.hypot(t.mx - f.mx, t.my - f.my) < 18 || f.state === D.U_ENGAGED;
      if (close) {
        const sideOff = (t.mx < MAP_W / 2 ? 1 : -1) * 22;
        t.role = D.ROLE_RESTING; f.role = D.ROLE_LINE1;
        this.relief.delete(tired);
        this.order(t, { kind: 'withdraw', x: t.mx + sideOff, y: this.yOf(this.a(t.my) - 55), face: t.face },
          `${f.name} have reached the line. ${t.name} fall back through the gaps to rest.`, true);
      }
    }
    for (const u of line1) {
      if (this.relief.has(u.id) || u.state !== D.U_ENGAGED) continue;
      const spent = u.cohesion < 0.45 || u.avgFatigue > 0.55 || u.strength < 0.55;
      if (!spent) continue;
      const busy = new Set(this.relief.values());
      let best: Unit | null = null, bd = 1e9;
      for (const r of line2) {
        if (busy.has(r.id) || r.strength < 0.6 || [...this.flankers.values()].includes(r.id)) continue;
        const d = Math.abs(r.mx - u.mx) + Math.abs(r.my - u.my) * 0.3;
        if (d < bd) { bd = d; best = r; }
      }
      if (!best) continue;
      const tg = u.order.target ?? u.targetUnit;
      if (tg === undefined || tg < 0) continue;
      this.relief.set(u.id, best.id);
      const why = u.cohesion < 0.45 ? `ranks in disorder (cohesion ${Math.round(u.cohesion * 100)}%)` : u.avgFatigue > 0.55 ? `exhausted (fatigue ${Math.round(u.avgFatigue * 100)}%)` : `down to ${Math.round(u.strength * 100)}% strength`;
      this.order(best, { kind: 'attack', target: tg, approach: 'front' }, `${u.name} are ${why}. ${best.name} forward to relieve them.`, true);
    }
  }

  private holdReason(line1: Unit[], enemyMain: Belief[], a1: number, aE: number): string {
    const w = this.w, terr = w.terrain;
    const xs = line1.map(u => u.mx);
    const x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10;
    const enemyPikes = enemyMain.some(b => TYPES[b.ti].cls === 'pike');
    const band = (af: number, at: number, cls: D.Cls) => {
      let bad = 0, n = 0;
      for (let a = af; a < at; a += 6) for (let x = x0; x <= x1; x += 6) {
        n++; if (terr.disorder(x, this.yOf(a), cls) < 0.75 || !terr.passable(x, this.yOf(a))) bad++;
      }
      return n ? bad / n : 0;
    };
    const avgH = (us: { x: number; y: number }[]) => us.reduce((s, p) => s + terr.height(p.x, p.y), 0) / Math.max(1, us.length);
    const myH = avgH(line1.map(u => ({ x: u.mx, y: u.my })));
    const enH = avgH(enemyMain.map(b => ({ x: b.x, y: b.y })));
    const midH = avgH(line1.map(u => ({ x: u.mx, y: this.yOf((a1 + aE) / 2) })));
    if (this.culture === 0) {
      if (enemyPikes && band(a1 + 8, (a1 + aE) / 2, 'pike') > 0.14) return 'Broken ground lies in front of us. Let the phalanx cross it and lose its order before we close.';
      if (myH > midH + 2.5 && myH > enH + 1.5) return `We stand ${Math.round(myH - midH)} m above the ground they must cross. Let them come up to us.`;
    } else {
      if (myH > midH + 2.5 && myH > enH + 1.5) return `We hold the high ground, ${Math.round(myH - midH)} m above the slope. The phalanx waits for them.`;
      if (band((a1 + aE) / 2, aE - 8, 'pike') > 0.12) return 'The ground between us is broken. Pikes lose their order there. We wait for them to come to us.';
    }
    return '';
  }

  private assignTargets(line1: Unit[], enemyMain: Belief[]) {
    const w = this.w;
    const load = new Map<number, number>();
    const sorted = [...line1].sort((p, q) => p.mx - q.mx);
    const flankers = new Set(this.flankers.values());
    for (const u of sorted) {
      if (flankers.has(u.id)) continue;
      const bt = this.busyTarget(u);
      if (bt >= 0) { load.set(bt, (load.get(bt) || 0) + 1); continue; }
      let best: Belief | null = null, bc = 1e9;
      for (const b of enemyMain) {
        const c = Math.abs(b.x - u.mx) + Math.abs(this.a(b.y) - this.a(u.my)) * 0.25 + (load.get(b.id) || 0) * 22;
        if (c < bc) { bc = c; best = b; }
      }
      if (best) {
        load.set(best.id, (load.get(best.id) || 0) + 1);
        const tn = w.units[best.id].name;
        this.order(u, { kind: 'attack', target: best.id, approach: 'front' }, `${u.name} to engage ${tn}${TYPES[best.ti].cls === 'pike' && this.culture === 0 ? ' and pin it in place' : ''}.`);
      }
    }
  }

  // enemy units held from the front by our men: open to a flank or rear attack
  private pinnedEnemies(mine: Unit[], enemyMain: Belief[]): Belief[] {
    const w = this.w;
    return enemyMain.filter(b => {
      const e = w.units[b.id];
      let front = false;
      for (const k of e.contactUnits.keys()) { const o = w.units[k]; if (o.side === this.side && !o.broken) front = true; }
      return front && !e.broken;
    });
  }

  private exploit(mine: Unit[], line1: Unit[], line2: Unit[], reserve: Unit[], wings: Unit[], enemyMain: Belief[]) {
    const w = this.w;
    for (const [eid, uid] of [...this.flankers]) {
      const e = w.units[eid], u = w.units[uid];
      const lo = this.lastOrder.get(uid);
      if (e.broken || e.state === D.U_GONE || u.broken || !lo || lo.tg !== eid || w.t - lo.t > 90) this.flankers.delete(eid);
    }
    const pinned = this.pinnedEnemies(mine, enemyMain).filter(b => !this.flankers.has(b.id));
    if (!pinned.length) return;
    const busyRelief = new Set(this.relief.values());
    // Romans may spend principes beyond one kept back for relief; Macedon uses hypaspists and reserve
    const candidates: Unit[] = [];
    if (this.culture === 0) {
      const freeL2 = line2.filter(u => !busyRelief.has(u.id) && ![...this.flankers.values()].includes(u.id) && u.strength > 0.6);
      if (freeL2.length > 1) candidates.push(...freeL2.slice(1));
      if (w.t > 150) candidates.push(...reserve.filter(u => ![...this.flankers.values()].includes(u.id)));
    } else {
      candidates.push(...line1.filter(u => u.t.cls === 'spear' && u.state !== D.U_ENGAGED && ![...this.flankers.values()].includes(u.id)));
      candidates.push(...reserve.filter(u => ![...this.flankers.values()].includes(u.id)));
    }
    for (const c of candidates) {
      if (c.state === D.U_ENGAGED || c.broken || this.busyTarget(c) >= 0) continue;
      const tgt = this.nearestBelief(pinned.filter(b => !this.flankers.has(b.id)), c.mx, c.my);
      if (!tgt || Math.hypot(tgt.x - c.mx, tgt.y - c.my) > 170) continue;
      this.flankers.set(tgt.id, c.id);
      const e = w.units[tgt.id];
      const why = e.t.cls === 'pike' ? `${e.name} is pinned from the front and its pikes cannot turn. ${c.name} into its flank.` : `${e.name} is pinned. ${c.name} into its flank.`;
      this.order(c, { kind: 'attack', target: tgt.id, approach: 'flank' }, why, true);
    }
  }

  private rearThreat(live: Belief[], a1: number, u: Unit): Belief | null {
    let best: Belief | null = null, bd = 1e9;
    for (const b of live) {
      if (TYPES[b.ti].cls === 'skirm') continue;
      if (this.a(b.y) > a1 - 12) continue;              // not behind our front line
      const d = Math.hypot(b.x - u.mx, b.y - u.my);
      if (d < 140 && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  private bestScreenTarget(live: Belief[], u: Unit): Belief | null {
    let best: Belief | null = null, bs = -1e9;
    for (const b of live) {
      const T = TYPES[b.ti];
      const d = Math.hypot(b.x - u.mx, b.y - u.my); if (d > 260) continue;
      if (this.w.units[b.id].contactUnits.size) continue;
      const s = -d + (T.cls === 'pike' ? 40 : T.cls === 'heavy' ? 25 : T.cls === 'skirm' || T.cls === 'archer' ? 20 : 0) - (T.mounted ? 60 : 0);
      if (s > bs) { bs = s; best = b; }
    }
    return best;
  }

  threatAt(x: number, y: number): number {
    const cx = Math.floor(x / IC), cy = Math.floor(y / IC);
    if (cx < 0 || cy < 0 || cx >= IW || cy >= IH) return 0;
    return this.threat[cy * IW + cx];
  }
  nearest(list: Unit[], x: number, y: number): Unit | null {
    let b: Unit | null = null, bd = 1e9;
    for (const u of list) { const d = Math.hypot(u.mx - x, u.my - y); if (d < bd) { bd = d; b = u; } }
    return b;
  }
  nearestBelief(list: Belief[], x: number, y: number): Belief | null {
    let b: Belief | null = null, bd = 1e9;
    for (const u of list) { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; b = u; } }
    return b;
  }
}
