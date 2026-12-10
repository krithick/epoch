// Runs a World in real time and talks to the page with messages.
// Used inside the Web Worker, or on the main thread if workers are unavailable.
import * as D from './data';
import { TYPES, DT } from './data';
import { World, Unit, orderText, SW, SH } from './world';
import { openRange } from './officer';
import { IW, IH } from './general';

export interface StartCfg { seed: number; kind: string; player: number; couriers: boolean; speed: number; cultures: number[] }
export type InMsg =
  | { type: 'start'; cfg: StartCfg }
  | { type: 'speed'; v: number }
  | { type: 'pause'; v: boolean }
  | { type: 'order'; unit: number; order: any }
  | { type: 'deploy'; unit: number; x: number; y: number; face?: number }
  | { type: 'begin' }
  | { type: 'inspect'; agent: number; unit: number }
  | { type: 'threat'; side: number }
  | { type: 'couriers'; v: boolean };

export class Host {
  w: World | null = null;
  speed = 1; paused = false;
  inspectA = -1; inspectU = -1; threatSide = -1;
  private acc = 0; private last = 0; private timer: any = null;
  private lastSnap = 0;
  constructor(private post: (m: any, tr?: Transferable[]) => void, private now: () => number) {}

  handle(m: InMsg) {
    const w = this.w;
    switch (m.type) {
      case 'start': this.start(m.cfg); break;
      case 'speed': this.speed = m.v; break;
      case 'pause': this.paused = m.v; break;
      case 'order': if (w && w.player >= 0) w.issueOrder(w.player, m.unit, m.order, '', true); break;
      case 'deploy': if (w) w.deployUnit(m.unit, m.x, m.y, m.face); this.snap(true); break;
      case 'begin': if (w) w.begin(); break;
      case 'inspect': this.inspectA = m.agent; this.inspectU = m.unit; this.snap(true); break;
      case 'threat': this.threatSide = m.side; break;
      case 'couriers': if (w) w.couriersOn = m.v; break;
    }
  }

  private start(c: StartCfg) {
    if (this.timer) clearTimeout(this.timer);
    const w = new World(c.seed, c.kind, c.player, c.cultures);
    w.couriersOn = c.couriers;
    this.w = w; this.speed = c.speed; this.paused = false;
    this.notesSentT = [-1, -1]; this.logT = -1; this.inspectA = -1; this.inspectU = -1;
    const t = w.terrain;
    this.post({
      type: 'static', seed: c.seed, kind: t.kind, player: c.player, cultures: w.cultures, wind: w.wind, smokeW: SW, smokeH: SH,
      terrain: { h: t.h, g: t.g, rivers: t.rivers, riverW: t.riverW, fords: t.fords, roads: t.roads },
      agents: { n: w.n, type: w.type.slice(0, w.n), unit: w.unit.slice(0, w.n), side: w.side.slice(0, w.n), rank: w.rank.slice(0, w.n), jx: w.jx.slice(0, w.n), names: w.names.slice(0, w.n) },
      units: w.units.map(u => ({ id: u.id, name: u.name, side: u.side, ti: u.ti, role: u.role, initial: u.initial, members: u.members })),
    });
    this.last = this.now(); this.acc = 0;
    this.snap(true);
    this.loop();
  }

  private loop = () => {
    const w = this.w; if (!w) return;
    const now = this.now();
    let dt = (now - this.last) / 1000; this.last = now;
    if (dt > 0.25) dt = 0.25;
    let ran = 0;
    if (!this.paused && !w.ended && w.phase === 'battle') {
      this.acc += dt * this.speed;
      const budget = this.now() + 30;
      while (this.acc >= DT && this.now() < budget) { w.step(); this.acc -= DT; ran++; }
      if (this.acc > 1) this.acc = 0;            // can't keep up: drop time rather than spiral
    }
    if (ran > 0 || now - this.lastSnap > 250) this.snap(false);
    if (w.ended) { this.post({ type: 'end', report: w.report() }); return; }
    this.timer = setTimeout(this.loop, ran > 0 ? 8 : 16);
  };

  snap(force: boolean) {
    const w = this.w; if (!w) return;
    this.lastSnap = this.now();
    const n = w.n;
    const ag = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      ag[o] = w.x[i]; ag[o + 1] = w.y[i]; ag[o + 2] = w.face[i]; ag[o + 3] = w.pose[i]; ag[o + 4] = w.poseT[i];
      ag[o + 5] = w.act[i]; ag[o + 6] = w.slot[i] >= 0 ? (w.slot[i] / w.units[w.unit[i]].files) | 0 : 9;
    }
    const nu = w.units.length, UN = 23;
    const un = new Float32Array(nu * UN);
    w.units.forEach((u, k) => {
      const o = k * UN, ord = u.order;
      un[o] = u.cx; un[o + 1] = u.cy; un[o + 2] = u.face; un[o + 3] = u.state; un[o + 4] = u.strength;
      un[o + 5] = u.cohesion; un[o + 6] = u.mx; un[o + 7] = u.my; un[o + 8] = u.files; un[o + 9] = u.ranks;
      un[o + 10] = u.visible[0] ? 1 : 0; un[o + 11] = u.visible[1] ? 1 : 0;
      un[o + 12] = ['hold', 'move', 'attack', 'skirmish', 'withdraw', 'pursue'].indexOf(ord.kind);
      const last = u.path.length ? u.path[u.path.length - 1] : null;
      un[o + 13] = last ? last.x : -1; un[o + 14] = last ? last.y : -1;
      un[o + 15] = ord.target ?? -1; un[o + 16] = u.courier ? 1 : 0; un[o + 17] = u.avgStress; un[o + 18] = u.alive; un[o + 19] = u.role;
      un[o + 20] = u.form;
      un[o + 21] = (u.limbered ? 1 : 0) | (u.limberT > 0 ? 2 : 0) | (u.prone ? 4 : 0) | (u.charging ? 8 : 0) | (u.atWill ? 16 : 0) | (w.t - u.formT < 4 ? 32 : 0);
      un[o + 22] = u.gunTarget;
    });
    const pr = new Float32Array(w.proj.length * 9);
    w.proj.forEach((p, k) => { const o = k * 9; pr[o] = p.x0; pr[o + 1] = p.y0; pr[o + 2] = p.x1; pr[o + 3] = p.y1; pr[o + 4] = p.t; pr[o + 5] = p.T; pr[o + 6] = p.kind; pr[o + 7] = p.side; pr[o + 8] = p.peak; });
    const live = w.couriers.filter(c => c.alive);
    const co = new Float32Array(live.length * 5);
    live.forEach((c, k) => { const u = w.units[c.unit]; const o = k * 5; co[o] = c.x; co[o + 1] = c.y; co[o + 2] = c.side; co[o + 3] = u.mx; co[o + 4] = u.my; });
    const gen = w.generals.map((g, s) => {
      const fresh = g.notes.filter(nn => nn.t > (this.notesSentT[s] ?? -1));
      if (fresh.length) this.notesSentT[s] = fresh[fresh.length - 1].t + 1e-6;
      return { phase: g.phase, intent: g.intent, dead: g.dead, notes: fresh, active: g.active };
    });
    const bel = w.generals.map(g => {
      const arr: number[] = [];
      for (const b of g.beliefs.values()) arr.push(b.id, b.x, b.y, b.face, b.t, b.broken ? 1 : 0, b.str);
      return new Float32Array(arr);
    });
    const log = w.log.filter(l => l.t > this.logT);
    if (log.length) this.logT = log[log.length - 1].t + 1e-6;
    // guns: unit, x, y, facing, seconds since it fired, working, crew
    const ga: number[] = [];
    for (const u of w.units) for (const gn of u.guns) ga.push(u.id, gn.x, gn.y, gn.face, Math.min(99, w.t - gn.fired), gn.ok ? 1 : 0, gn.crew);
    const gu = new Float32Array(ga);
    let sm: Uint8Array | null = null;
    if (w.smokeOn || this.smokeWas) { sm = new Uint8Array(SW * SH); for (let k = 0; k < sm.length; k++) sm[k] = Math.min(255, w.smoke[k] * 80) | 0; }
    this.smokeWas = w.smokeOn;
    const msg: any = { type: 'snap', t: w.t, phase: w.phase, ag, un, pr, co, gu, sm, ev: w.events, gen, bel, log, speed: this.speed, paused: this.paused };
    w.events = [];
    if (this.threatSide >= 0) msg.thr = w.generals[this.threatSide].threat.slice();
    if (this.inspectA >= 0 && this.inspectA < n) msg.insA = this.inspectAgent(this.inspectA);
    if (this.inspectU >= 0 && this.inspectU < nu) msg.insU = this.inspectUnit(w.units[this.inspectU]);
    const tr: Transferable[] = [ag.buffer, un.buffer, pr.buffer, co.buffer, gu.buffer];
    if (sm) tr.push(sm.buffer);
    this.post(msg, tr);
    void force;
  }
  private notesSentT: number[] = [-1, -1];
  private smokeWas = false;
  private logT = -1;

  private inspectAgent(i: number) {
    const w = this.w!, T = TYPES[w.type[i]], u = w.units[w.unit[i]];
    const fr = [w.friendA[i], w.friendB[i]].filter(f => f >= 0).map(f => ({ name: w.names[f], alive: w.alive(f) }));
    return {
      i, name: w.names[i], type: T.name, unit: u.name, unitId: u.id, side: w.side[i], rank: w.rank[i],
      hp: w.hp[i], maxhp: w.maxhp[i], stress: w.stress[i], ceff: w.ceff[i] || w.courage[i], courage: w.courage[i], skill: w.skill[i],
      fatigue: w.fatigue[i], act: w.act[i], scores: Array.from(w.scores.slice(i * 6, i * 6 + 6)),
      thoughts: w.mem[i].slice().reverse(), kills: w.kills[i], ammo: w.ammo[i], maxAmmo: T.ranged ? T.ranged.ammo : 0,
      shield: w.shieldMul[i], friends: fr, x: w.x[i], y: w.y[i],
      reload: T.ranged && D.isGunpowder(T.ranged.kind) ? Math.max(0, w.rcd[i]) : -1, gunpowder: !!T.ranged && D.isGunpowder(T.ranged.kind),
    };
  }

  private inspectUnit(u: Unit) {
    const w = this.w!;
    const tot = u.causes.reduce((a, b) => a + b, 0);
    const causes = Array.from(u.causes).map((v, k) => ({ k, v })).filter(c => c.v > 0.02 && tot > 0).sort((a, b) => b.v - a.v).slice(0, 3)
      .map(c => ({ name: D.CAUSE_NAMES[c.k], share: c.v / tot }));
    const courier = w.couriers.find(c => c.alive && c.unit === u.id);
    return {
      id: u.id, name: u.name, side: u.side, ti: u.ti, state: u.state, order: orderText(w, u.order),
      courier: courier ? { dist: Math.hypot(courier.x - u.mx, courier.y - u.my), order: orderText(w, courier.order) } : null,
      strength: u.strength, alive: u.alive, initial: u.initial, inForm: u.inForm, fleeing: u.fleeing, cohesion: u.cohesion,
      stress: u.avgStress, fatigue: u.avgFatigue, ammo: u.avgAmmo, leader: u.leader >= 0 && w.alive(u.leader) ? w.names[u.leader] : null,
      leaderless: u.leaderless > 0, role: D.ROLE_NAMES[u.role], causes, routs: u.routs, broke: u.brokeCauses,
      giving: u.givingGround, balked: u.balked, resting: u.resting,
      form: u.t.forms ? D.FORM_NAMES[u.form] : null, prone: u.prone, limbered: u.limbered, limbering: u.limberT > 0,
      volleys: u.volleys, atWill: u.atWill, openRange: u.t.ranged && D.isGunpowder(u.t.ranged.kind) ? Math.round(openRange(u)) : 0,
      guns: u.t.gun ? { n: u.guns.length, ok: u.guns.filter(g => g.ok).length, crew: u.guns.reduce((a, g) => a + g.crew, 0), name: u.t.gun.name, target: u.gunTarget >= 0 ? w.units[u.gunTarget].name : null } : null,
      exposure: w.eras[u.side] === 0 ? u.exposure : -1, culture: u.t.culture,
    };
  }
}
