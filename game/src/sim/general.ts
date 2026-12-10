// Commander AI. A general plans only from what his units have seen (beliefs, not the true state),
// follows his culture's doctrine, and every order rides out by courier with a stated reason.
import * as D from './data';
import { DT, MAP_W, MAP_H, TYPES } from './data';
import type { World, Unit, Order } from './world';

// what our scouts and officers have seen of an enemy unit. form and waver are visible too: a square, men looking over their shoulders
export interface Belief { id: number; x: number; y: number; face: number; str: number; t: number; ti: number; broken: boolean; size: number; form: number; waver: boolean; limbered: boolean }

export const IC = 16;                         // threat map: 16 m cells
export let IW = 30, IH = 20;

export class General {
  w: World; side: number; culture: number; doc: string; era: number;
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
  threat: Float32Array;
  fwd: number; seq = 0;
  refused = new Map<number, number>();      // wing role → flank guard unit id (-1 none)
  avoid = new Map<number, number>();        // enemy squares our cavalry failed to break → when
  home = new Map<number, { x: number; y: number }>();   // musket era: where each battalion belongs in the line
  battleT = -1; assaultT = -1; guardT = -1; mainTarget = -1; waves = 0;

  constructor(w: World, side: number) {
    IW = Math.ceil(MAP_W / IC); IH = Math.ceil(MAP_H / IC); this.threat = new Float32Array(IW * IH);
    this.w = w; this.side = side; this.culture = w.cultures[side];
    this.doc = D.CULTURES[this.culture].key; this.era = D.CULTURES[this.culture].era;
    this.fwd = side === 0 ? -1 : 1;
    this.thinkT = 1 + side * 0.7;
    const cmd = w.units.find(u => u.side === side && u.t.cls === 'cmd');
    this.agent = cmd ? cmd.leader : -1;
  }

  // advance coordinate: grows toward the enemy
  a(y: number) { return this.side === 0 ? MAP_H - y : y; }
  yOf(a: number) { return this.side === 0 ? MAP_H - a : a; }

  observe(e: Unit) {
    this.beliefs.set(e.id, { id: e.id, x: e.mx, y: e.my, face: e.face, str: e.strength, t: this.w.t, ti: e.ti, broken: e.broken, size: e.initial,
      form: e.form, waver: e.avgStress > 0.5 || e.cohesion < 0.45, limbered: e.limbered });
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
      const pw = b.str * b.size * (T.gun ? 9 : T.mounted ? 1.4 : T.cls === 'pike' ? 1.3 : D.lightTroops(T.cls) ? 0.5 : T.ranged && D.isGunpowder(T.ranged.kind) ? 1.4 : 1.1) * (1 - (this.w.t - b.t) / 60);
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

  order(u: Unit, o: Order, reason: string, key = false) {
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
    const isMain = (b: Belief) => D.mainFoot(TYPES[b.ti].cls);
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
      this.order(cmd ?? mine[0], { kind: 'withdraw', x: cmd ? cmd.cx : this.w.cx0[this.side], y: this.yOf(6) }, 'The day is lost. Sound the retreat and fall back in order.', true);
    }
    if (this.withdrawing) {
      this.phase = 'Withdrawing';
      for (const u of mine) if (!u.broken) this.order(u, { kind: 'withdraw', x: u.mx, y: this.yOf(4), run: false }, '');
      return;
    }

    if (this.era === 1) { this.musketThink(mine, live, ownFrac, enemyFrac, cmd); return; }

    const a1 = line1.length ? Math.max(...line1.map(u => this.a(u.cy))) : this.a(this.w.midY) - 60;
    const aE = enemyMain.length ? Math.min(...enemyMain.map(b => this.a(b.y))) : 1e9;
    const gap = aE - a1;
    const anyEngaged = mine.some(u => u.state === D.U_ENGAGED && u.t.cls !== 'skirm' && u.t.cls !== 'archer');

    // ---- 1. line relief (Roman triplex acies) ----
    if (this.doc === 'rome') this.lineRelief(line1, line2);

    // ---- 2. main line: hold, advance or attack ----
    if (!enemyMain.length) {
      this.phase = 'Scouting';
      for (const u of line1) {
        const ty = this.yOf(Math.min(this.a(u.cy) + 30, this.a(this.w.midY) - 10));
        this.order(u, { kind: 'move', x: u.cx, y: ty, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 }, 'No sign of the enemy main body. Advancing carefully to find it.');
      }
    } else if (gap > 70 && !anyEngaged) {
      const shelled = line1.some(u => w.t - u.gunFireT < 8);
      if (shelled && this.holdSince > -1e9) {
        const m = 'Their fire-engines are killing us where we stand. Waiting is death: the whole line goes forward to close with them!';
        this.note(m); w.addLog(s, m, true); this.holdSince = -2e9;
      }
      const why = shelled ? '' : this.holdReason(line1, enemyMain, a1, aE);
      if (why && (this.holdSince < 0 || w.t - this.holdSince < (this.doc === 'rome' ? 75 : this.doc === 'england' ? 900 : 65))) {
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
          this.order(u, { kind: 'attack', target: tgt.id }, this.doc === 'rome' ? `It has come to the triarii. ${u.name} forward against ${w.units[tgt.id].name}.` : `Committing the reserve: ${u.name} against ${w.units[tgt.id].name}.`, true);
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
      if (u.t.stakes && this.doc === 'england') { this.englishArchers(u, mine, line1, enemyMain, a1); continue; }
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
      else this.order(u, { kind: 'move', x: u.cx, y: this.yOf(Math.min(this.a(u.cy) + 40, this.a(this.w.midY) + 20)) }, `${u.name} push forward to find the enemy.`);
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
      if (this.doc === 'valois' && !this.avoid.has(-1 - u.id) && u.strength > 0.6) {
        const bows = live.filter(b => TYPES[b.ti].cls === 'archer' && !b.broken);
        const tgt = this.nearestBelief(bows, u.mx, u.my);
        if (tgt && Math.hypot(tgt.x - u.mx, tgt.y - u.my) < 340) {
          this.order(u, { kind: 'attack', target: tgt.id }, `Their archers are shooting us to pieces. ${u.name}, ride them down before they loose again!`, true);
          continue;
        }
      }
      // a charge that broke on the stakes is not tried again
      if (this.doc === 'valois' && u.strength <= 0.6 && !this.avoid.has(-1 - u.id)) { this.avoid.set(-1 - u.id, w.t); this.note(`${u.name} have lost too many men and horses. No more charges at the archers.`); }
      const gunsB = this.openGuns(live, u, 240);
      if (gunsB) {
        this.order(u, { kind: 'attack', target: gunsB.id }, `Those smoking engines are tearing our men apart and no one guards them. ${u.name}, ride them down!`, true);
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
      const homeX = u.role === D.ROLE_WING_L ? this.w.cx0[this.side] + (this.side === 0 ? -1 : 1) * 115 : this.w.cx0[this.side] + (this.side === 0 ? 1 : -1) * 115;
      this.order(u, { kind: 'move', x: homeX, y: this.yOf(Math.min(a1 + 5, aE - 70)) }, '');
    }

    // ---- 9. the general keeps his distance ----
    this.placeCommand(cmd, line1, a1);
  }

  // English longbowmen: stand behind the stakes and shoot; move up with the line if it advances;
  // with the arrows gone, drop the bows and fall on the flanks of men already fighting
  private englishArchers(u: Unit, mine: Unit[], line1: Unit[], enemyMain: Belief[], a1: number) {
    const w = this.w;
    if (u.strength < 0.3) { this.order(u, { kind: 'move', x: u.cx, y: this.yOf(Math.max(10, a1 - 50)), run: true }, `${u.name} are cut to pieces. Back to the baggage.`); return; }
    if (u.avgAmmo < 0.12) {
      const pinned = this.pinnedEnemies(mine, enemyMain).filter(b => Math.hypot(b.x - u.mx, b.y - u.my) < 110);
      const tgt = this.nearestBelief(pinned, u.mx, u.my);
      if (tgt) { this.order(u, { kind: 'attack', target: tgt.id, approach: 'rear' }, `${u.name} have shot their last arrows. Down bows: out with mallets, axes and daggers, and into the flank of ${w.units[tgt.id].name}!`, true); return; }
      if (this.busyTarget(u) >= 0) return;
      this.order(u, { kind: 'hold' }, `${u.name} are out of arrows. They wait behind the stakes for a chance to go in.`);
      return;
    }
    if (this.busyTarget(u) >= 0) return;
    if (this.phase === 'Advancing' && line1.length && this.a(u.cy) < a1 - 12) {
      this.order(u, { kind: 'move', x: u.cx, y: this.yOf(a1 + 4), face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 }, `The line goes forward. ${u.name} pull up their stakes and go with it.`);
      return;
    }
    if (u.order.kind !== 'hold' && u.order.kind !== 'move') this.order(u, { kind: 'hold' }, `${u.name}: stand behind the stakes and loose at will.`);
    else if (u.order.kind === 'move' && Math.hypot(u.mx - u.cx, u.my - u.cy) < 5) this.order(u, { kind: 'hold' }, '');
  }

  placeCommand(cmd: Unit | undefined, line1: Unit[], a1: number) {
    if (cmd && !cmd.broken) {
      const cx = line1.length ? line1.reduce((a, u) => a + u.mx, 0) / line1.length : this.w.cx0[this.side];
      let best = { x: cx, y: this.yOf(a1 - 70) }, bv = 1e9;
      for (const dx of [-40, -20, 0, 20, 40]) for (const da of [-90, -70, -55]) {
        const x = Math.max(20, Math.min(MAP_W - 20, cx + dx)), y = Math.max(10, Math.min(MAP_H - 10, this.yOf(a1 + da)));
        const v = this.threatAt(x, y) * 1 + Math.abs(dx) * 0.4 + this.gunDanger(x, y);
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
        const sideOff = (t.mx < this.w.cx0[this.side] ? 1 : -1) * 22;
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
    if (this.doc === 'england') {
      // the English way: dig in, let the archers do the killing and make the enemy cross open ground
      const bows = this.w.units.filter(u => u.side === this.side && u.t.stakes && !u.broken);
      const arrows = bows.length ? bows.reduce((a, u) => a + u.avgAmmo, 0) / bows.length : 0;
      if (bows.length && arrows > 0.22) return myH > midH + 1.5 ? `We hold the rise with stakes in front of the archers. Let them climb ${Math.round(myH - midH)} m to us under the arrows.` : 'The archers stand behind their stakes. We will not go to them: let them cross the open ground under the arrows.';
      return '';
    }
    if (this.doc === 'valois') return '';            // the chivalry of France does not wait
    if (this.doc === 'rome') {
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
        this.order(u, { kind: 'attack', target: best.id, approach: 'front' }, `${u.name} to engage ${tn}${TYPES[best.ti].cls === 'pike' && this.doc === 'rome' ? ' and pin it in place' : ''}.`);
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
    if (this.doc === 'rome') {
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
      if (D.lightTroops(TYPES[b.ti].cls) || TYPES[b.ti].gun) continue;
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
      const s = -d + (T.gun ? 70 : T.cls === 'pike' ? 40 : T.cls === 'heavy' || T.cls === 'line' ? 25 : D.lightTroops(T.cls) ? 20 : 0) - (T.mounted ? 60 : 0);
      if (s > bs) { bs = s; best = b; }
    }
    return best;
  }

  // ======================= Musket and Line =======================
  // An enemy square our horsemen could not break: leave it to the guns and the infantry for a while.
  squareBalk(id: number) {
    const w = this.w;
    if (!this.avoid.has(id)) this.note(`${w.units[id].name} stands firm in square. Our horse cannot break it. Leave it to the guns.`);
    this.avoid.set(id, w.t);
  }

  // danger to a staff officer standing at x,y from enemy guns he knows about
  gunDanger(x: number, y: number): number {
    let v = 0;
    for (const b of this.beliefs.values()) {
      const G = TYPES[b.ti].gun; if (!G || b.broken || this.w.t - b.t > 40) continue;
      const d = Math.hypot(b.x - x, b.y - y); if (d < G.range) v += 30 * (1 - d / G.range);
    }
    return v;
  }

  // an enemy battery in action with no infantry close enough to protect it
  openGuns(live: Belief[], u: Unit, range: number): Belief | null {
    let best: Belief | null = null, bd = range;
    for (const b of live) {
      if (!TYPES[b.ti].gun) continue;
      const d = Math.hypot(b.x - u.mx, b.y - u.my); if (d > bd) continue;
      const guarded = live.some(o => D.mainFoot(TYPES[o.ti].cls) && Math.hypot(o.x - b.x, o.y - b.y) < 38);
      if (!guarded) { bd = d; best = b; }
    }
    return best;
  }

  // move a unit to a place unless it is already there or already on its way; when it arrives it holds
  private goTo(u: Unit, x: number, y: number, tol: number, reason: string, extra: Partial<Order> = {}, key = false) {
    const lo = this.lastOrder.get(u.id);
    if (Math.hypot(u.cx - x, u.cy - y) < tol) {
      if (u.order.kind !== 'hold' && !(lo && lo.k === 'hold' && this.w.t - lo.t < 40)) this.order(u, { kind: 'hold' }, '');
      return;
    }
    if (lo && lo.k === 'move' && Math.hypot(lo.x - x, lo.y - y) < tol && this.w.t - lo.t < 90) return;
    this.order(u, { kind: 'move', x, y, ...extra }, reason, key);
  }

  private musketThink(mine: Unit[], live: Belief[], ownFrac: number, enemyFrac: number, cmd: Unit | undefined) {
    const w = this.w;
    const role = (r: number) => mine.filter(u => u.role === r && !u.broken);
    const line1 = role(D.ROLE_LINE1), reserve = role(D.ROLE_RESERVE), screens = role(D.ROLE_SCREEN), guns = role(D.ROLE_GUNS);
    const wings = mine.filter(u => (u.role === D.ROLE_WING_L || u.role === D.ROLE_WING_R) && !u.broken);
    const enemyInf = live.filter(b => D.mainFoot(TYPES[b.ti].cls));
    const enemyCav = live.filter(b => TYPES[b.ti].mounted && TYPES[b.ti].cls !== 'cmd');
    if (this.battleT < 0) { this.battleT = w.t; for (const u of mine) this.home.set(u.id, { x: u.cx, y: u.cy }); }
    for (const [id, t] of [...this.avoid]) if (w.t - t > 45) this.avoid.delete(id);
    const a1 = line1.length ? Math.max(...line1.map(u => this.a(u.cy))) : this.a(this.w.midY) - 60;
    const aE = enemyInf.length ? Math.min(...enemyInf.map(b => this.a(b.y))) : 1e9;
    const gap = aE - a1;

    this.musketGuns(guns, enemyInf, a1, aE);
    this.musketScreens(screens, line1, live, enemyCav, a1, gap);
    if (this.doc === 'britain') this.britishInfantry(line1, reserve, enemyInf, a1, gap, ownFrac, enemyFrac);
    else this.frenchInfantry(line1, reserve, enemyInf, a1, aE, gap, ownFrac, enemyFrac);
    this.musketCavalry(wings, line1, live, enemyInf, enemyCav, a1);
    this.placeCommand(cmd, line1, a1);
  }

  private musketGuns(guns: Unit[], enemyInf: Belief[], a1: number, aE: number) {
    const w = this.w, brit = this.doc === 'britain';
    for (const g of guns) {
      const h = this.home.get(g.id) ?? { x: g.cx, y: g.cy };
      const R = g.t.gun!.range;
      let close = 1e9;
      for (const b of this.beliefs.values()) if (!b.broken && w.t - b.t < 20 && !TYPES[b.ti].gun) close = Math.min(close, Math.hypot(b.x - g.cx, b.y - g.cy));
      if (close < 130) { if (g.order.kind !== 'hold' && !g.limbered) this.order(g, { kind: 'hold' }, ''); else if (g.limbered) this.order(g, { kind: 'hold' }, `${g.name} unlimbers where it stands: the enemy is too close to go on.`); continue; }
      let ta: number;
      if (brit) {
        // Wellington kept his guns in the intervals of the line; they move up only if nothing is in range
        ta = aE < 1e9 && aE - this.a(h.y) > R * 0.85 ? Math.min(a1 + 4, aE - R * 0.7) : this.a(h.y);
      } else {
        // the grand battery: bring the guns forward to about 200 m, just beyond musket range
        ta = aE < 1e9 ? Math.min(this.a(h.y) + 120, aE - 205) : this.a(h.y) + 30;
      }
      ta = Math.max(this.a(h.y), ta);
      const ty = this.yOf(ta);
      this.goTo(g, h.x, ty, 22, brit ? `${g.name} moves up to bring the enemy into range.` : `${g.name} moves forward to join the grand battery, ${aE < 1e9 ? Math.round(aE - ta) : 'about 200'} m from their line.`,
        { face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }

  private musketScreens(screens: Unit[], line1: Unit[], live: Belief[], enemyCav: Belief[], a1: number, gap: number) {
    const w = this.w, fwd = this.side === 0 ? -Math.PI / 2 : Math.PI / 2;
    for (const u of screens) {
      const tired = u.avgAmmo < 0.3 || u.strength < 0.5;
      const cav = this.nearestBelief(enemyCav, u.mx, u.my);
      const cavNear = cav && Math.hypot(cav.x - u.mx, cav.y - u.my) < 110;
      const behind = () => {
        const lead = this.nearest(line1, u.mx, u.my);
        return { x: lead ? lead.cx + (u.mx < lead.cx ? -1 : 1) * (lead.width / 2 + 4) : u.mx, y: this.yOf((lead ? this.a(lead.cy) : a1) - 22) };
      };
      if (cavNear || tired || (gap < 55 && line1.length)) {
        const p = behind();
        if (this.a(u.my) > this.a(p.y) + 6 || tired)
          this.goTo(u, p.x, p.y, 10, cavNear ? `Enemy horse! ${u.name} run back behind the battalions.` : tired ? `${u.name} ${u.avgAmmo < 0.3 ? 'are out of cartridges' : 'are badly hurt'}. Sending them to the rear.` : `The lines are closing. ${u.name} fall back behind the main line.`, { run: true, face: fwd });
        else if (u.order.kind !== 'hold') this.order(u, { kind: 'hold' }, '');
        continue;
      }
      // skirmishers pick off gunners first, then the enemy's own skirmishers, then the formed battalions
      let best: Belief | null = null, bs = -1e9;
      for (const b of live) {
        const T = TYPES[b.ti], d = Math.hypot(b.x - u.mx, b.y - u.my);
        if (d > 270 || T.mounted) continue;
        const sc = -d + (T.gun ? 90 : D.lightTroops(T.cls) ? 40 : D.mainFoot(T.cls) ? 10 : 0);
        if (sc > bs) { bs = sc; best = b; }
      }
      if (best) this.order(u, { kind: 'skirmish', target: best.id }, TYPES[best.ti].gun ? `${u.name}: pick off the gunners of ${w.units[best.id].name}.` : `${u.name}: harass ${w.units[best.id].name}.`);
      else this.goTo(u, u.cx, this.yOf(Math.min(this.a(u.cy) + 40, this.a(this.w.midY) + 30)), 12, `${u.name} push forward to find the enemy.`);
    }
  }

  // the enemy battalion facing our unit u: in front of it and not too far to the side
  private facing(u: Unit, enemyInf: Belief[], maxD: number): Belief | null {
    let best: Belief | null = null, bd = maxD;
    for (const b of enemyInf) {
      const d = Math.hypot(b.x - u.mx, b.y - u.my);
      if (d < bd && Math.abs(b.x - u.mx) < u.width / 2 + 45) { bd = d; best = b; }
    }
    return best;
  }

  // Wellington's way: hold the ridge, let them come, volley at close range, then the bayonet; never pursue far
  private britishInfantry(line1: Unit[], reserve: Unit[], enemyInf: Belief[], a1: number, gap: number, ownFrac: number, enemyFrac: number) {
    const w = this.w, fwd = this.side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const since = w.t - this.battleT;
    const generalAdvance = enemyFrac < 0.42 && ownFrac > 0.45 && since > 60;
    const stalemate = since > 230 && gap > 120 && !generalAdvance;
    if (!enemyInf.length) this.phase = 'Holding the ridge';
    else if (generalAdvance) {
      if (this.phase !== 'General advance') { const m = 'Their army is falling apart. The whole line will advance!'; this.note(m); w.addLog(this.side, m, true); }
      this.phase = 'General advance';
    } else if (stalemate) {
      if (this.phase !== 'Advancing') { const m = 'They will not come on. The line advances to within musket range.'; this.note(m); w.addLog(this.side, m, true); }
      this.phase = 'Advancing';
    } else this.phase = gap < 80 ? 'Volley fire' : 'Holding the ridge';

    for (const u of line1) {
      const h = this.home.get(u.id) ?? { x: u.cx, y: u.cy };
      const tg = this.busyTarget(u);
      const b = this.facing(u, enemyInf, generalAdvance || stalemate ? 400 : 150);
      if (tg >= 0) {
        // a battalion carried away by its charge is called back before enemy horse catches it in the open
        if (this.a(u.cy) - this.a(h.y) > 60 && !generalAdvance && u.state !== D.U_ENGAGED) {
          this.lastOrder.delete(u.id);
          this.goTo(u, h.x, h.y, 10, `${u.name} has gone too far forward. Recall it to the ridge before their cavalry catch it.`, { face: fwd, form: D.F_LINE }, true);
        }
        continue;
      }
      if (b && (generalAdvance || ((b.waver || b.str < 0.6) && Math.hypot(b.x - u.mx, b.y - u.my) < 75 && u.cohesion > 0.6 && u.avgStress < 0.45 && u.form !== D.F_SQUARE))) {
        const e = w.units[b.id];
        this.order(u, { kind: 'attack', target: b.id, charge: true, form: D.F_LINE }, generalAdvance ? `${u.name} advances with the bayonet against ${e.name}.` : `${e.name} is wavering. ${u.name}, one volley and then the bayonet!`, !generalAdvance);
        continue;
      }
      if (stalemate && b) { this.order(u, { kind: 'attack', target: b.id, form: D.F_LINE }, `${u.name} advances to engage ${w.units[b.id].name} with musketry.`); continue; }
      if (Math.hypot(u.cx - h.x, u.cy - h.y) > 14) this.goTo(u, h.x, h.y, 10, '', { face: fwd, form: u.form === D.F_SQUARE ? undefined : D.F_LINE });
      else if (u.order.kind !== 'hold') this.order(u, { kind: 'hold' }, '');
    }

    // the Guards: lie in reserve behind the centre, then counter-attack whatever breaks through
    for (const u of reserve) {
      const h = this.home.get(u.id) ?? { x: u.cx, y: u.cy };
      if (this.busyTarget(u) >= 0) continue;
      let threat: Belief | null = null, td = 1e9, guardCol = false;
      for (const b of enemyInf) {
        const T = TYPES[b.ti], d = Math.hypot(b.x - u.mx, b.y - u.my);
        const through = this.a(b.y) > a1 - 25;                 // reached or passed our front line
        const isGuard = T.key === 'oldguard' && d < 150;
        if ((through && d < 130) || isGuard) { if (d < td) { td = d; threat = b; guardCol = isGuard; } }
      }
      const gapOpen = line1.length < this.home.size && w.units.some(o => o.side === this.side && o.role === D.ROLE_LINE1 && o.broken && w.t - o.routT < 40);
      if (threat && (gapOpen || guardCol || td < 90)) {
        const e = w.units[threat.id];
        this.order(u, { kind: 'attack', target: threat.id, charge: true, form: D.F_LINE },
          guardCol ? `Their Guard is coming. ${u.name}, stand up! Volley, then the bayonet against ${e.name}.` : `${e.name} has broken into our line. ${u.name}, now is your time: drive them out!`, true);
        continue;
      }
      if (generalAdvance) { const b = this.facing(u, enemyInf, 400); if (b) { this.order(u, { kind: 'attack', target: b.id, charge: true }, `${u.name} joins the general advance.`); continue; } }
      this.goTo(u, h.x, h.y, 12, '', { face: fwd });
    }
  }

  // Napoleon's way: the grand battery first, then columns with drums beating at the weakest point, then the Guard
  private frenchInfantry(line1: Unit[], reserve: Unit[], enemyInf: Belief[], a1: number, aE: number, gap: number, ownFrac: number, enemyFrac: number) {
    const w = this.w, fwd = this.side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const since = w.t - this.battleT;
    if (!enemyInf.length) {
      this.phase = 'Scouting';
      for (const u of line1) this.goTo(u, u.cx, this.yOf(Math.min(this.a(u.cy) + 30, this.a(this.w.midY) - 10)), 12, 'No sign of their battalions. The columns advance carefully to find them.', { face: fwd });
      return;
    }
    const tgtOk = (id: number) => { const b = this.beliefs.get(id); return !!b && !b.broken && w.t - b.t < 40 && w.units[id].state !== D.U_GONE; };
    // ---- bombardment: the columns wait out of musket range while the guns work ----
    if (this.assaultT < 0) {
      const ready = since > 85 || (since > 50 && enemyFrac < 0.85);
      if (!ready) {
        this.phase = 'Bombardment';
        if (this.phase !== 'Bombardment') { const m = 'The grand battery will prepare the attack. The columns wait out of musket range.'; this.note(m); w.addLog(this.side, m, true); }
        const wait = Math.min(a1 + 30, aE - 165);
        for (const u of line1) {
          const h = this.home.get(u.id) ?? { x: u.cx, y: u.cy };
          this.goTo(u, h.x, this.yOf(Math.max(this.a(h.y), wait)), 12, '', { face: fwd });
        }
        for (const u of reserve) { const h = this.home.get(u.id)!; this.goTo(u, h.x, this.yOf(Math.max(this.a(h.y), wait - 45)), 12, '', { face: fwd }); }
        return;
      }
      this.assaultT = w.t;
    }
    // ---- choose the point of attack: the weakest enemy battalion we can see ----
    if (!tgtOk(this.mainTarget)) {
      let best: Belief | null = null, bs = -1e9;
      for (const b of enemyInf) {
        const sc = (1 - b.str) * 100 + (b.waver ? 40 : 0) + (b.form === D.F_SQUARE ? 25 : 0) - Math.abs(b.x - this.w.cx0[this.side]) * 0.12 - (TYPES[b.ti].key === 'guards' ? 30 : 0);
        if (sc > bs) { bs = sc; best = b; }
      }
      if (best) {
        this.mainTarget = best.id; this.waves++;
        const m = this.waves === 1 ? `The guns have done their work. The columns will attack ${w.units[best.id].name}, where their line is weakest.` : `Another attack: the columns go in against ${w.units[best.id].name}.`;
        this.note(m); w.addLog(this.side, m, true);
      }
    }
    this.phase = this.guardT >= 0 ? 'The Guard attacks' : `Assault, wave ${this.waves}`;
    const main = this.beliefs.get(this.mainTarget);
    // the columns nearest the point of attack go in with the bayonet; the rest close up and pin the enemy with musketry
    const byDist = [...line1].sort((p, q) => (main ? Math.abs(p.mx - main.x) - Math.abs(q.mx - main.x) : 0));
    const assault = new Set(byDist.slice(0, Math.min(3, Math.max(1, Math.ceil(line1.length / 2)))).map(u => u.id));
    for (const u of line1) {
      if (w.t - u.stallT < 8 && w.t - u.stallT > 0.5 && this.lastOrder.get(u.id)?.k === 'attack' && u.order.charge) {
        // the column stopped short under fire: deploy and trade volleys until the enemy wavers
        this.order(u, { kind: 'attack', target: u.order.target!, charge: false }, `${u.name} has stopped under fire. Deploy into line and return fire.`, true);
        continue;
      }
      const cur = u.order.kind === 'attack' && u.order.target !== undefined ? this.beliefs.get(u.order.target) : undefined;
      if (cur && tgtOk(cur.id) && !u.order.charge && cur.waver && Math.hypot(cur.x - u.mx, cur.y - u.my) < 70 && u.avgStress < 0.5 && u.cohesion > 0.55) {
        this.order(u, { kind: 'attack', target: cur.id, charge: true }, `${w.units[cur.id].name} is shaken. ${u.name}, en avant, à la baïonnette!`, true);
        continue;
      }
      if (this.busyTarget(u) >= 0) continue;
      if (assault.has(u.id) && main) {
        this.order(u, { kind: 'attack', target: main.id, charge: true, form: D.F_COLUMN }, `${u.name} attacks ${w.units[main.id].name} in column, drums beating.`);
      } else {
        const b = this.facing(u, enemyInf, 400) ?? this.nearestBelief(enemyInf, u.mx, u.my);
        if (b) this.order(u, { kind: 'attack', target: b.id, charge: false }, `${u.name} closes on ${w.units[b.id].name} to pin it with musketry.`);
      }
    }
    // ---- the Guard: the last reserve, sent in when the enemy line is cracking or the day hangs in the balance ----
    for (const u of reserve) {
      if (this.busyTarget(u) >= 0) continue;
      const crisis = (w.t - this.assaultT > 45 && enemyFrac < 0.62) || ownFrac < 0.55 || w.t - this.assaultT > 150;
      if (crisis && this.guardT < 0) {
        this.guardT = w.t;
        const tb = main && tgtOk(main.id) ? main : this.nearestBelief(enemyInf, u.mx, u.my);
        if (tb) { const m = `La Garde au feu! The Old Guard advances against ${w.units[tb.id].name}.`; this.order(u, { kind: 'attack', target: tb.id, charge: true, form: D.F_COLUMN }, m, true); continue; }
      }
      if (this.guardT >= 0) {
        const tb = (main && tgtOk(main.id) ? main : null) ?? this.nearestBelief(enemyInf, u.mx, u.my);
        if (tb) this.order(u, { kind: 'attack', target: tb.id, charge: true }, '');
        continue;
      }
      const lead = this.nearest(line1, u.mx, u.my);
      if (lead) this.goTo(u, u.cx, this.yOf(this.a(lead.cy) - 45), 14, '', { face: fwd });
    }
  }

  // Napoleonic cavalry: counter-charge enemy horse, ride down guns and skirmishers, catch shaken infantry
  // that is not in square, and (French doctrine) force battalions into square so the guns can punish them.
  private musketCavalry(wings: Unit[], line1: Unit[], live: Belief[], enemyInf: Belief[], enemyCav: Belief[], a1: number) {
    const w = this.w, fr = this.doc === 'france';
    const claimed = new Set<number>();
    for (const u of wings) {
      const h = this.home.get(u.id) ?? { x: u.cx, y: u.cy };
      if (u.avgFatigue > 0.55 && u.state !== D.U_ENGAGED) u.resting = true;
      if (u.resting && u.avgFatigue < 0.25) { u.resting = false; this.note(`${u.name} have rested their horses and are ready again.`); }
      if (u.strength < 0.35 || (u.avgStress > 0.8 && u.state !== D.U_ENGAGED) || u.resting) {
        this.goTo(u, h.x, h.y, 14, u.resting ? `${u.name}: the horses are blown. Back to rally and rest them.` : `${u.name} are spent. Pulling them back.`);
        continue;
      }
      const tg = this.busyTarget(u);
      if (tg >= 0) {
        const tb = this.beliefs.get(tg);
        if (tb && tb.form === D.F_SQUARE && !tb.waver && !TYPES[tb.ti].mounted) { this.lastOrder.delete(u.id); this.avoid.set(tg, w.t); }
        else { claimed.add(tg); continue; }
      }
      if (u.order.kind === 'pursue' && u.order.target !== undefined) continue;
      let best: Belief | null = null, bs = -1e9, why = '';
      for (const b of live) {
        if (claimed.has(b.id) && !TYPES[b.ti].mounted) continue;
        const T = TYPES[b.ti], d = Math.hypot(b.x - u.mx, b.y - u.my);
        if (T.cls === 'cmd') continue;
        const toLine = line1.length ? Math.min(...line1.map(l => Math.hypot(l.mx - b.x, l.my - b.y))) : 1e9;
        let sc = -1e9, r = '';
        if (T.mounted) {
          if (d < 170 || toLine < 120) { sc = 120 - d * 0.4; r = `${u.name}: counter-charge ${w.units[b.id].name} before it reaches our infantry.`; }
        } else if (T.gun) {
          const g = this.openGuns([b, ...enemyInf], u, 240);
          if (g && !b.limbered) { sc = 90 - d * 0.3; r = `${w.units[b.id].name} has no infantry near it. ${u.name}, ride down the gunners!`; }
        } else if (D.lightTroops(T.cls)) {
          // skirmishers close to their own battalions are protected; only those caught alone are fair game
          const covered = live.some(o => (D.mainFoot(TYPES[o.ti].cls) || TYPES[o.ti].gun) && Math.hypot(o.x - b.x, o.y - b.y) < 55);
          const tooFar = !fr && this.a(b.y) > a1 + 70;        // British horse stays close to its own line
          if (d < 150 && !covered && !tooFar) { sc = 60 - d * 0.3; r = `${w.units[b.id].name} are scattered in the open. ${u.name}, ride them down.`; }
        } else if (b.form !== D.F_SQUARE && !this.avoid.has(b.id) && d < 240) {
          const e = w.units[b.id];
          const fixed = [...e.contactUnits.keys()].some(k => w.units[k].side === this.side) || (b.form === D.F_LINE && enemyInf.length > 0 && line1.some(l => l.targetUnit === b.id));
          if (b.waver || b.str < 0.55) { sc = 80 - d * 0.25; r = `${e.name} is wavering and not in square. ${u.name}, charge!`; }
          else if (fixed) { sc = 55 - d * 0.25; r = `${e.name} is busy with our infantry. ${u.name}, into its flank!`; }
          else if (fr && this.assaultT >= 0 && d < 200) { sc = 30 - d * 0.2; r = `${u.name}: ride at ${e.name}. Make it form square, then the guns will punish it.`; }
        } else if (b.form === D.F_SQUARE && b.waver && d < 200) { sc = 50 - d * 0.25; r = `${w.units[b.id].name} is shaken even in square. ${u.name}, try it!`; }
        if (sc > bs) { bs = sc; best = b; why = r; }
      }
      if (best && bs > -1e8) {
        claimed.add(best.id);
        const T = TYPES[best.ti], flank = !T.mounted && !T.gun && !D.lightTroops(T.cls) && best.form === D.F_LINE;
        this.order(u, { kind: 'attack', target: best.id, approach: flank ? 'flank' : undefined }, why, !T.mounted);
        continue;
      }
      this.goTo(u, h.x, this.yOf(Math.max(this.a(h.y), Math.min(a1 - 10, this.a(h.y) + 30))), 16, '');
    }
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
