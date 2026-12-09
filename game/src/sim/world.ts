// The battle simulation. Pure logic with no access to the page, so it runs in a Web Worker,
// in Node for automated AI-vs-AI testing, or on the main thread as a fallback.
import * as D from './data';
import { DT, MAP_W, MAP_H, TYPES, UType } from './data';
import { Terrain, DEPLOY, Pt } from './terrain';
import { Rng } from './rng';
import { soldierName, officerTitle, standardTitle, shortName, greekCommander, ROMAN_ORD } from './names';
import { General } from './general';
import { unitTick, assignSlots, slotPos } from './officer';

export interface Order {
  kind: 'hold' | 'move' | 'attack' | 'skirmish' | 'withdraw' | 'pursue';
  x?: number; y?: number; face?: number; target?: number; run?: boolean;
  approach?: 'front' | 'flank' | 'rear'; side?: number; id?: number;
}

export class Unit {
  id: number; side: number; ti: number; t: UType; name: string; role: number;
  members: number[] = [];
  files: number; ranks: number; grid: Int32Array;
  cx = 0; cy = 0; face = 0; goalFace = 0;
  order: Order = { kind: 'hold' }; orderT = 0; orderSeq = 0;
  path: Pt[] = []; pathI = 0; pathT = 0;
  state = D.U_READY;
  leader = -1; standard = -1; leaderless = 0;
  cohesion = 1; strength = 1; initial = 0; alive = 0; inForm = 0; fleeing = 0; rallying = 0;
  avgStress = 0; avgFatigue = 0; avgAmmo = 0; lag = 0; mx = 0; my = 0;
  speed = 0; pace = 0; charging = false; chargeT = 0; halt = false;
  contactFront = 0; contactFlank = 0; contactUnits = new Map<number, number>(); engagedT = -99; flankFrom = -1;
  enemyNear = false; nearestEnemyD = 1e9;
  targetUnit = -1; fireOk = false; volleyNow = 0; volleyT = 0; pilaDone = false;
  balked = false; recoilT = 0; pursueT = 0;
  routs = 0; rallyX = 0; rallyY = 0; routT = 0;
  seen = [-1e9, -1e9]; visible = [false, false];
  causes = new Float32Array(D.N_CAUSES);
  thinkT = 0; compactT = 0; losT = 0;
  courier = false; lastFaceThreatT = -99; brokeCauses: string[] = [];
  engagedSince = 0; backStep = false; pilaWindow = 0; fallbackT = -99; press = 1; shockT = -99; resting = false;
  pikeHits = 0; pikeBlocked = 0; givingGround = false;
  constructor(id: number, side: number, ti: number, name: string, role: number) {
    this.id = id; this.side = side; this.ti = ti; this.t = TYPES[ti]; this.name = name; this.role = role;
    this.files = this.t.files; this.ranks = this.t.ranks;
    this.grid = new Int32Array(this.files * this.ranks).fill(-1);
  }
  get width() { return (this.files - 1) * this.t.spacing; }
  get depth() { return (this.ranks - 1) * this.t.rowGap; }
  get broken() { return this.state === D.U_ROUTING || this.state === D.U_SHATTERED || this.state === D.U_GONE; }
}

export interface Projectile {
  x0: number; y0: number; x1: number; y1: number; t: number; T: number; kind: number;
  side: number; dmg: number; shooter: number; peak: number;
}
export interface Courier { side: number; x: number; y: number; unit: number; order: Order; alive: boolean; reason: string }
export interface Thought { t: number; s: string }
export interface LogEntry { t: number; side: number; s: string; key: boolean }
export type SimEvent =
  | { k: 'snd'; s: string; x: number; y: number; n: number }
  | { k: 'die'; i: number }
  | { k: 'hit'; x: number; y: number; b: number };

const HC = 4, HW = MAP_W / HC, HH = MAP_H / HC;

export class World {
  seed: number; rng: Rng; terrain: Terrain; mapKind: string;
  t = 0; tick = 0; phase: 'deploy' | 'battle' = 'battle';
  n = 0; cap: number;
  x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; face: Float32Array;
  hp: Float32Array; maxhp: Float32Array; stress: Float32Array; fatigue: Float32Array;
  courage: Float32Array; skill: Float32Array; shieldMul: Float32Array; jx: Float32Array; jy: Float32Array;
  unit: Int16Array; side: Int8Array; type: Uint8Array; slot: Int16Array; rank: Uint8Array;
  act: Uint8Array; pose: Uint8Array; poseT: Float32Array; think: Float32Array;
  cd: Float32Array; rcd: Float32Array; ammo: Uint8Array; tgt: Int32Array;
  missileT: Float32Array; calmT: Float32Array; friendA: Int32Array; friendB: Int32Array;
  kills: Uint16Array; scores: Float32Array; ceff: Float32Array; heldOnce: Uint8Array;
  names: string[] = []; mem: Thought[][] = [];
  units: Unit[] = [];
  generals: General[] = [];
  proj: Projectile[] = [];
  couriers: Courier[] = [];
  events: SimEvent[] = [];
  log: LogEntry[] = [];
  player = -1; couriersOn = true;
  ended = false; winner = -1; endReason = '';
  head = new Int32Array(HW * HH); nxt: Int32Array; qb = new Int32Array(4096); qn = 0;
  initialBySide = [0, 0];
  private sndAcc = new Map<string, { x: number; y: number; n: number }>();

  constructor(seed: number, mapKind: string, player = -1, cap = 1400) {
    this.seed = seed; this.rng = new Rng(seed); this.mapKind = mapKind;
    this.terrain = new Terrain(seed, mapKind);
    this.cap = cap;
    const F = () => new Float32Array(cap);
    this.x = F(); this.y = F(); this.vx = F(); this.vy = F(); this.face = F();
    this.hp = F(); this.maxhp = F(); this.stress = F(); this.fatigue = F(); this.courage = F(); this.skill = F();
    this.shieldMul = F(); this.jx = F(); this.jy = F(); this.poseT = F(); this.think = F(); this.cd = F(); this.rcd = F();
    this.missileT = F(); this.calmT = F(); this.ceff = F();
    this.unit = new Int16Array(cap); this.side = new Int8Array(cap); this.type = new Uint8Array(cap);
    this.slot = new Int16Array(cap); this.rank = new Uint8Array(cap); this.act = new Uint8Array(cap);
    this.pose = new Uint8Array(cap); this.ammo = new Uint8Array(cap); this.tgt = new Int32Array(cap).fill(-1);
    this.friendA = new Int32Array(cap).fill(-1); this.friendB = new Int32Array(cap).fill(-1);
    this.kills = new Uint16Array(cap); this.scores = new Float32Array(cap * 6); this.heldOnce = new Uint8Array(cap);
    this.nxt = new Int32Array(cap);
    this.player = player;
    this.deployArmies();
    this.generals = [new General(this, 0), new General(this, 1)];
    if (player >= 0) { this.generals[player].active = false; this.phase = 'deploy'; }
  }

  // ---------------- setup ----------------
  private deployArmies() {
    const R = (k: string) => D.TYPE_INDEX[k];
    // [type, lateral offset (+ = army's right), depth behind the front line, role, name]
    const rome: [number, number, number, number, string][] = [];
    // the manipular legion: velites in front, then hastati, principes and triarii, with gaps between maniples
    [-44, 0, 44].forEach((l, k) => rome.push([R('velites'), l, -26, D.ROLE_SCREEN, `Velites ${ROMAN_ORD[k]}`]));
    [-66, -22, 22, 66].forEach((l, k) => rome.push([R('hastati'), l, 0, D.ROLE_LINE1, `Hastati ${ROMAN_ORD[k]}`]));
    [-66, -22, 22, 66].forEach((l, k) => rome.push([R('principes'), l, 32, D.ROLE_LINE2, `Principes ${ROMAN_ORD[k]}`]));
    [-44, 0, 44].forEach((l, k) => rome.push([R('triarii'), l, 64, D.ROLE_RESERVE, `Triarii ${ROMAN_ORD[k]}`]));
    rome.push([R('equites'), -110, 8, D.ROLE_WING_L, 'Equites, left']);
    rome.push([R('socii'), -136, 12, D.ROLE_WING_L, 'Allied horse, left']);
    rome.push([R('equites'), 112, 8, D.ROLE_WING_R, 'Equites, right']);
    rome.push([R('rgeneral'), 0, 92, D.ROLE_CMD, 'The consul']);

    const nameRng = new Rng(this.seed ^ 0x1234567);
    const used = new Set<string>();
    const cmdr = () => { let n = greekCommander(nameRng); for (let k = 0; k < 9 && used.has(n); k++) n = greekCommander(nameRng); used.add(n); return n; };
    const mac: [number, number, number, number, string][] = [];
    [-36, -18, 0, 18].forEach(l => mac.push([R('phalangites'), l + 9, 0, D.ROLE_LINE1, `Taxis of ${cmdr()}`]));
    mac.push([R('hypaspists'), 54, 0, D.ROLE_LINE1, 'Hypaspists, right']);
    mac.push([R('hypaspists'), -54, 0, D.ROLE_LINE1, 'Hypaspists, left']);
    mac.push([R('peltasts'), 62, -24, D.ROLE_SCREEN, 'Thracian peltasts, right']);
    mac.push([R('peltasts'), -62, -24, D.ROLE_SCREEN, 'Thracian peltasts, left']);
    mac.push([R('archers'), 22, -20, D.ROLE_SCREEN, 'Cretan archers, right']);
    mac.push([R('archers'), -22, -20, D.ROLE_SCREEN, 'Cretan archers, left']);
    mac.push([R('companions'), 88, 6, D.ROLE_WING_R, 'Companions, royal ile']);
    mac.push([R('companions'), 112, 12, D.ROLE_WING_R, 'Companions, second ile']);
    mac.push([R('thessalians'), -92, 6, D.ROLE_WING_L, 'Thessalian horse']);
    mac.push([R('mgeneral'), 0, 58, D.ROLE_CMD, 'The strategos']);

    const armies = [rome, mac];
    for (let s = 0; s < 2; s++) {
      const face = s === 0 ? -Math.PI / 2 : Math.PI / 2;
      const fx = Math.cos(face), fy = Math.sin(face), rx = -fy, ry = fx;
      const frontY = s === 0 ? MAP_H - 88 : 88;
      for (const [ti, lat, dep, role, name] of armies[s]) {
        const u = new Unit(this.units.length, s, ti, name, role);
        let cx = MAP_W / 2 + rx * lat - fx * dep, cy = frontY + ry * lat - fy * dep;
        // keep the block off water
        for (let k = 0; k < 20 && !this.blockDry(cx, cy, u.width + 4); k++) cx += (cx < MAP_W / 2 ? 6 : -6);
        u.cx = cx; u.cy = cy; u.face = face; u.goalFace = face;
        u.rallyX = cx; u.rallyY = s === 0 ? Math.min(MAP_H - 12, cy + 50) : Math.max(12, cy - 50);
        this.units.push(u);
        this.spawnUnit(u);
      }
    }
  }

  blockDry(cx: number, cy: number, w: number): boolean {
    for (let dx = -w / 2; dx <= w / 2; dx += 3) for (let dy = -6; dy <= 6; dy += 3) if (!this.terrain.passable(cx + dx, cy + dy)) return false;
    return true;
  }

  private spawnUnit(u: Unit) {
    const T = u.t, rng = this.rng;
    const count = u.files * u.ranks;
    const offFile = T.cls === 'cmd' ? 1 : u.t.culture === 0 && T.cls !== 'cav' ? u.files - 1 : Math.floor(u.files / 2);
    for (let s = 0; s < count; s++) {
      const i = this.n++;
      u.members.push(i);
      this.unit[i] = u.id; this.side[i] = u.side; this.type[i] = u.ti; this.slot[i] = s; u.grid[s] = i;
      this.jx[i] = (rng.next() * 2 - 1) * T.jitter * T.spacing; this.jy[i] = (rng.next() * 2 - 1) * T.jitter * T.rowGap;
      const p = slotPos(this, u, s);
      this.x[i] = p.x; this.y[i] = p.y; this.face[i] = u.face;
      const vet = rng.gauss() * 0.07;
      this.courage[i] = Math.max(0.3, T.courage + vet + rng.gauss() * 0.05);
      this.skill[i] = Math.max(0.2, T.skill + vet + rng.gauss() * 0.06);
      this.maxhp[i] = this.hp[i] = T.hp * rng.range(0.9, 1.1);
      this.stress[i] = rng.range(0.03, 0.12);
      this.shieldMul[i] = 1;
      this.ammo[i] = T.ranged ? T.ranged.ammo : 0;
      this.think[i] = rng.range(0, 0.5);
      this.act[i] = D.A_FORM;
      this.names[i] = soldierName(rng, T.culture);
      this.mem[i] = [];
      const file = s % u.files, rk = Math.floor(s / u.files);
      if (T.cls === 'cmd' && s === 1) { this.rank[i] = D.R_GENERAL; u.leader = i; }
      else if (rk === 0 && file === offFile && T.cls !== 'cmd') { this.rank[i] = D.R_OFFICER; u.leader = i; this.courage[i] += 0.12; this.skill[i] += 0.08; }
      else if (rk === 1 && file === Math.floor(u.files / 2) && T.cls !== 'cmd') { this.rank[i] = D.R_STANDARD; u.standard = i; this.courage[i] += 0.06; }
      else if (rk === 1 && file === Math.floor(u.files / 2) + 1 && T.cls !== 'skirm' && T.cls !== 'cmd') this.rank[i] = D.R_MUSICIAN;
    }
    // friends: the man beside you and a tent-mate from your unit
    const m = u.members;
    for (let k = 0; k < m.length; k++) {
      const i = m[k];
      this.friendA[i] = m[k % u.files === u.files - 1 ? k - 1 : k + 1] ?? -1;
      this.friendB[i] = m[(k + 3 + rng.int(Math.max(1, m.length - 6))) % m.length];
      if (this.friendB[i] === i) this.friendB[i] = -1;
    }
    u.initial = count; u.alive = count; u.inForm = count; u.mx = u.cx; u.my = u.cy;
    this.initialBySide[u.side] += u.t.cls === 'cmd' ? 0 : count;
    if (u.leader >= 0) {
      const ti = officerTitle(T.culture, T.cls);
      if (this.rank[u.leader] !== D.R_GENERAL) this.names[u.leader] = ti + ' ' + this.names[u.leader];
      else this.names[u.leader] = (T.culture === 0 ? 'Consul ' : 'Strategos ') + this.names[u.leader];
    }
    if (u.standard >= 0) this.names[u.standard] = standardTitle(T.culture) + ' ' + this.names[u.standard];
  }

  // ---------------- helpers ----------------
  think_(i: number, s: string) {
    const m = this.mem[i];
    if (m.length && m[m.length - 1].s === s) return;
    m.push({ t: this.t, s }); if (m.length > 9) m.shift();
  }
  addLog(side: number, s: string, key = false) { this.log.push({ t: this.t, side, s, key }); if (this.log.length > 600) this.log.shift(); }
  sound(s: string, x: number, y: number, n = 1) {
    const k = s + ((x / 40) | 0) + ',' + ((y / 40) | 0);
    const e = this.sndAcc.get(k);
    if (e) e.n += n; else this.sndAcc.set(k, { x, y, n });
  }
  flushSounds() {
    for (const [k, v] of this.sndAcc) this.events.push({ k: 'snd', s: k.replace(/[-\d.,]+$/, ''), x: v.x, y: v.y, n: v.n });
    this.sndAcc.clear();
  }
  private nSpark = 0;
  spark(x: number, y: number, b: number) {
    if (this.events.length > 1200) return;
    if (++this.nSpark % 2) this.events.push({ k: 'hit', x, y, b });
  }
  alive(i: number) { return this.act[i] < D.A_DEAD; }
  fighting(i: number) { const a = this.act[i]; return a !== D.A_FLEE && a !== D.A_SURRENDER && a !== D.A_RALLY && a < D.A_DEAD; }
  addStress(i: number, v: number, cause: number) {
    this.stress[i] += v;
    if (cause >= 0 && v > 0) this.units[this.unit[i]].causes[cause] += v;
  }
  general(side: number) { return this.generals[side]; }

  private buildHash() {
    this.head.fill(-1);
    for (let i = 0; i < this.n; i++) {
      if (this.act[i] >= D.A_DEAD) continue;
      let cx = (this.x[i] / HC) | 0, cy = (this.y[i] / HC) | 0;
      if (cx < 0) cx = 0; else if (cx >= HW) cx = HW - 1;
      if (cy < 0) cy = 0; else if (cy >= HH) cy = HH - 1;
      const c = cy * HW + cx; this.nxt[i] = this.head[c]; this.head[c] = i;
    }
  }
  query(x: number, y: number, r: number): number {
    const x0 = Math.max(0, ((x - r) / HC) | 0), x1 = Math.min(HW - 1, ((x + r) / HC) | 0);
    const y0 = Math.max(0, ((y - r) / HC) | 0), y1 = Math.min(HH - 1, ((y + r) / HC) | 0);
    const r2 = r * r; let n = 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      for (let j = this.head[cy * HW + cx]; j !== -1; j = this.nxt[j]) {
        const dx = this.x[j] - x, dy = this.y[j] - y;
        if (dx * dx + dy * dy <= r2 && n < this.qb.length) this.qb[n++] = j;
      }
    }
    this.qn = n; return n;
  }

  // ---------------- commands ----------------
  issueOrder(side: number, uid: number, order: Order, reason: string, fromPlayer = false) {
    const u = this.units[uid];
    if (!u || u.side !== side || u.state === D.U_GONE) return;
    const g = this.generals[side];
    order.side = side;
    if (!fromPlayer && reason) g.note(reason);
    const ga = g.agent;
    const instant = !this.couriersOn || this.phase === 'deploy' || ga < 0 || !this.alive(ga) ||
      Math.hypot(this.x[ga] - u.mx, this.y[ga] - u.my) < 30 || u.t.cls === 'cmd';
    if (instant) { this.applyOrder(u, order); return; }
    // replace an order already riding to this unit
    for (const c of this.couriers) if (c.alive && c.unit === uid) c.alive = false;
    this.couriers.push({ side, x: this.x[ga], y: this.y[ga], unit: uid, order, alive: true, reason });
    u.courier = true;
  }

  applyOrder(u: Unit, o: Order) {
    u.order = o; u.orderT = this.t; u.orderSeq++;
    u.path = []; u.pathI = 0; u.pathT = 0; u.balked = false; u.recoilT = 0; u.pursueT = 0;
    if (o.kind === 'attack' || o.kind === 'skirmish' || o.kind === 'pursue') u.targetUnit = o.target ?? -1;
    else u.targetUnit = -1;
    if (u.leader >= 0 && this.alive(u.leader)) this.think_(u.leader, orderText(this, o));
  }

  deployUnit(uid: number, x: number, y: number, face?: number) {
    const u = this.units[uid]; if (!u || this.phase !== 'deploy' || u.side !== this.player) return;
    const d = DEPLOY[u.side];
    x = Math.max(d.x0 - 60, Math.min(d.x1 + 60, x)); y = Math.max(d.y0, Math.min(d.y1, y));
    if (!this.blockDry(x, y, u.width)) return;
    u.cx = x; u.cy = y; u.mx = x; u.my = y; if (face !== undefined) { u.face = face; u.goalFace = face; }
    u.rallyX = x; u.rallyY = u.side === 0 ? Math.min(MAP_H - 12, y + 50) : Math.max(12, y - 50);
    u.order = { kind: 'hold' }; u.path = [];
    for (const i of u.members) {
      if (this.slot[i] < 0) continue;
      const p = slotPos(this, u, this.slot[i], i); this.x[i] = p.x; this.y[i] = p.y; this.face[i] = u.face;
    }
  }

  begin() { if (this.phase === 'deploy') { this.phase = 'battle'; this.addLog(-1, 'The battle begins.', true); } }

  // ---------------- main loop ----------------
  step() {
    if (this.ended) return;
    if (this.phase === 'deploy') { this.buildHash(); return; }
    this.t += DT; this.tick++;
    this.buildHash();
    this.stepCouriers();
    this.stepVisibility();
    for (const g of this.generals) g.update();
    for (const u of this.units) unitTick(this, u);
    this.stepAgents();
    this.stepProjectiles();
    this.flushSounds();
    if (this.tick % 10 === 0) this.checkEnd();
  }

  private stepCouriers() {
    for (const c of this.couriers) {
      if (!c.alive) continue;
      const u = this.units[c.unit];
      if (u.state === D.U_GONE) { c.alive = false; continue; }
      // ride to the rear of the unit, the safe side, then in
      const back = c.side === 0 ? 1 : -1;
      const behindY = u.my + back * (u.depth + 10);
      const far = Math.hypot(u.mx - c.x, behindY - c.y) > 12 && (c.side === 0 ? c.y < behindY - 2 : c.y > behindY + 2);
      const tx = u.mx, ty = far ? behindY : u.my, dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      if (!far && d < 6) {
        c.alive = false; u.courier = this.couriers.some(o => o.alive && o.unit === u.id);
        this.applyOrder(u, c.order);
        continue;
      }
      const sp = 9.5 * this.terrain.speedMul(c.x, c.y, true);
      c.x += dx / d * sp * DT; c.y += dy / d * sp * DT;
      // couriers riding close to the enemy can be cut down
      if (this.tick % 5 === 0) {
        const n = this.query(c.x, c.y, 4);
        for (let k = 0; k < n; k++) {
          const j = this.qb[k];
          if (this.side[j] !== c.side && this.fighting(j) && this.rng.chance(0.1)) {
            c.alive = false; u.courier = false;
            this.generals[c.side].note(`A courier riding to ${u.name} was cut down. The order never arrived.`);
            this.addLog(c.side, `Courier to ${u.name} killed; order lost.`);
            break;
          }
        }
      }
    }
    if (this.couriers.length > 40) this.couriers = this.couriers.filter(c => c.alive);
  }

  // Each unit looks for enemy units it can see. Generals only know what their units have seen.
  private stepVisibility() {
    for (const u of this.units) {
      if (u.state === D.U_GONE) continue;
      u.losT -= DT;
      if (u.losT > 0) continue;
      u.losT = 1 + (u.id % 5) * 0.05;
      const eye = u.t.mounted ? 2.6 : 1.7;
      const ox = u.leader >= 0 && this.alive(u.leader) ? this.x[u.leader] : u.mx;
      const oy = u.leader >= 0 && this.alive(u.leader) ? this.y[u.leader] : u.my;
      const g = this.generals[u.side];
      for (const e of this.units) {
        if (e.side === u.side || e.state === D.U_GONE || e.alive === 0) continue;
        const d = Math.hypot(e.mx - ox, e.my - oy);
        if (d > 420) continue;
        let vis = this.terrain.los(ox, oy, eye, e.mx, e.my, e.t.mounted ? 2.4 : 1.6);
        if (!vis && d < 160) {
          // try the closest soldier of that unit too
          let best = -1, bd = 1e9;
          for (const j of e.members) if (this.alive(j)) { const dd = (this.x[j] - ox) ** 2 + (this.y[j] - oy) ** 2; if (dd < bd) { bd = dd; best = j; } }
          if (best >= 0) vis = this.terrain.los(ox, oy, eye, this.x[best], this.y[best], 1.6);
        }
        if (vis) { e.seen[u.side] = this.t; g.observe(e); }
      }
    }
    for (const u of this.units) { u.visible[0] = this.t - u.seen[0] < 1.6; u.visible[1] = this.t - u.seen[1] < 1.6; }
  }

  // ---------------- soldiers ----------------
  private stepAgents() {
    const T0 = TYPES;
    for (let i = 0; i < this.n; i++) {
      const a = this.act[i];
      if (a >= D.A_DEAD) continue;
      const u = this.units[this.unit[i]], T = T0[this.type[i]];
      this.cd[i] -= DT; this.rcd[i] -= DT; this.poseT[i] += DT; this.think[i] -= DT; this.calmT[i] += DT;
      if (this.think[i] <= 0) { this.think[i] = 0.45 + this.rng.next() * 0.15; this.decide(i, u, T); }
      this.actAndMove(i, u, T);
    }
  }

  // Utility AI: perception, stress, and choosing an action. Runs about twice a second per soldier.
  private decide(i: number, u: Unit, T: UType) {
    const dtT = 0.5, x = this.x[i], y = this.y[i], s = this.side[i], f = this.face[i];
    const fx = Math.cos(f), fy = Math.sin(f);
    const n = this.query(x, y, 16);
    let eFront = 0, eSide = 0, near = 1e9, nearJ = -1, inReach = false, friends = 0, friendsNear8 = 0, enemies8 = 0;
    let routers = 0, enemyRouters = 0, cavThreat = false;
    const reach = T.reach + T.radius + 0.5;
    for (let k = 0; k < n; k++) {
      const j = this.qb[k]; if (j === i) continue;
      const dx = this.x[j] - x, dy = this.y[j] - y, d = Math.hypot(dx, dy);
      if (this.side[j] === s) {
        if (d < 3) friends++;
        if (d < 8 && this.fighting(j)) friendsNear8++;
        // skirmishers are expected to run back through the line: their flight scares formed troops far less
        if (d < 9 && this.act[j] === D.A_FLEE) routers += D.lightTroops(TYPES[this.type[j]].cls) && !D.lightTroops(T.cls) ? 0.2 : 1;
        continue;
      }
      const aj = this.act[j];
      if (aj === D.A_SURRENDER) continue;
      if (aj === D.A_FLEE) { if (d < 20) enemyRouters++; continue; }
      if (d < 8) enemies8++;
      if (d < near) { near = d; nearJ = j; }
      if (d < 6 && !(T.mounted && TYPES[this.type[j]].mounted)) {
        // flank and rear are judged against the formation's front, not the man's own facing
        const rf = this.slot[i] >= 0 ? u.face : f;
        const dot = (dx * Math.cos(rf) + dy * Math.sin(rf)) / (d || 1);
        if (dot > 0.2 || d > 4) eFront++; else eSide++;
      }
      if (d < reach) inReach = true;
      if (TYPES[this.type[j]].mounted && d < 32 && T.brace) {
        const sp = Math.hypot(this.vx[j], this.vy[j]);
        if (sp > 3 && (this.vx[j] * -dx + this.vy[j] * -dy) / (d * sp) > 0.6 && (dx * fx + dy * fy) / d > 0.3) cavThreat = true;
      }
    }

    // ---- stress dynamics ----
    let ds = 0;
    const fat = this.fatigue[i];
    if (eSide > 0) { const v = Math.min(0.12, eSide * 0.03) * dtT; ds += v; u.causes[D.C_FLANK] += v; }
    if (eFront > 0) ds += Math.min(0.035, eFront * 0.008) * dtT;
    if ((eSide > 0 && enemies8 > friendsNear8 + 1) || enemies8 > friendsNear8 * 2.5 + 2) { const v = 0.035 * dtT; ds += v; u.causes[D.C_OUTNUMBERED] += v; }
    if (routers > 0) { const v = Math.min(0.05, routers * 0.006) * dtT; ds += v; u.causes[D.C_ROUT] += v; }
    if (enemyRouters > 0) ds -= Math.min(0.15, enemyRouters * 0.03) * dtT;
    if (fat > 0.7) { const v = 0.025 * dtT; ds += v; u.causes[D.C_FATIGUE] += v; }
    // stress relaxes toward what the situation sustains: comrades, order and officers steady a man
    const steady = this.act[i] === D.A_FLEE ? (near > 25 ? 0.07 : 0.01)
      : 0.045 + 0.05 * u.cohesion + (friends >= 3 ? 0.02 : 0) + (u.leader >= 0 ? 0.015 : 0);
    ds -= this.stress[i] * steady * dtT;
    if (near > 30 && this.t - this.missileT[i] > 4) ds -= 0.03 * dtT * (1 + u.cohesion);
    this.stress[i] = Math.max(0, this.stress[i] + ds);

    // support: officer, standard, general, friends close by
    let support = 0;
    const ld = u.leader, sd = u.standard, ga = this.generals[s].agent;
    if (ld >= 0 && ld !== i && this.alive(ld) && Math.hypot(this.x[ld] - x, this.y[ld] - y) < 11) support += 0.06;
    if (sd >= 0 && sd !== i && this.alive(sd) && Math.hypot(this.x[sd] - x, this.y[sd] - y) < 13) support += 0.06;
    if (ga >= 0 && this.alive(ga) && Math.hypot(this.x[ga] - x, this.y[ga] - y) < 28) support += 0.06;
    if (friends >= 3) support += 0.05;
    const ceff = this.courage[i] * (1 - 0.35 * fat) * (0.55 + 0.45 * this.hp[i] / this.maxhp[i]) + support - (u.leaderless > 0 ? 0.06 : 0)
      + (this.rank[i] === D.R_GENERAL ? 0.3 : 0);
    this.ceff[i] = ceff;
    const ratio = this.stress[i] / Math.max(0.05, ceff);

    const a = this.act[i];
    const sc = this.scores; const o = i * 6;
    sc[o + 5] = Math.min(1.5, ratio);

    // ---- fleeing, rallying, surrender ----
    if (a === D.A_FLEE) {
      if (near < 2.4 && (this.hp[i] < this.maxhp[i] * 0.5 || fat > 0.75) && this.rng.chance(0.22)) {
        this.act[i] = D.A_SURRENDER; this.vx[i] = this.vy[i] = 0;
        this.think_(i, 'Caught. I threw down my weapon and begged for mercy.');
        return;
      }
      if (near > 38 && ratio < 0.5 && u.state !== D.U_SHATTERED && this.rng.chance(0.5 + T.discipline * 0.4)) {
        this.act[i] = D.A_RALLY;
        this.think_(i, u.state === D.U_ROUTING ? 'They are not chasing us. Back to the standard.' : 'Breath back. Rejoining my unit.');
      }
      return;
    }
    if (a === D.A_SURRENDER) return;
    if (a === D.A_RALLY) {
      if (ratio > 1.05 && near < 20) { this.flee(i, u, 'They are on us again. Run!'); }
      return;
    }

    // ---- panic check ----
    if (ratio > 1) {
      // a centurion or standard close by can hold a man in place once
      if (!this.heldOnce[i] && support >= 0.06 && this.rng.chance(T.discipline * 0.6)) {
        this.heldOnce[i] = 1; this.stress[i] *= 0.9;
        this.think_(i, ld >= 0 && this.alive(ld) ? `Wanted to run. ${shortName(this.names[ld].split(' ').slice(1).join(' ') || 'The officer')} held me in the line.` : 'Wanted to run. Held my ground.');
      } else {
        this.flee(i, u, eSide > 0 ? 'Enemies on our flank. I ran.' : routers > 1 ? 'Everyone around me is running.' :
          this.hp[i] < this.maxhp[i] * 0.5 ? 'Badly wounded. I cannot stay.' : 'I could not hold any longer.');
        return;
      }
    }

    // ---- utility scores ----
    const stressN = Math.min(1, ratio);
    const engaged = u.state === D.U_ENGAGED;
    const sForm = 0.45 + 0.25 * T.discipline + (u.state === D.U_MOVING ? 0.15 : 0) - (inReach && engaged ? 0.3 : 0);
    let sFight = 0;
    if (inReach) sFight = 0.72 + 0.15 * (1 - T.discipline) - 0.22 * stressN + (engaged ? 0.15 : 0);
    else if (near < 4.5 && (engaged || T.cls === 'skirm' || T.cls === 'archer')) sFight = 0.5;
    const canShoot = !!T.ranged && this.ammo[i] > 0 && u.fireOk && u.targetUnit >= 0 && near > 4;
    const sShoot = canShoot ? 0.66 + 0.2 * T.discipline : 0;
    const sBrace = cavThreat ? 0.95 : 0;
    const sCover = (this.t - this.missileT[i] < 2.5) && T.shield * this.shieldMul[i] >= 0.3 && near > 5 && !u.charging && !T.ranged && !T.mounted
      ? 0.38 + 0.45 * stressN : 0;
    sc[o] = sForm; sc[o + 1] = sFight; sc[o + 2] = sShoot; sc[o + 3] = sBrace; sc[o + 4] = sCover;
    let best = D.A_FORM, bv = sForm;
    if (sFight > bv) { best = D.A_FIGHT; bv = sFight; }
    if (sShoot > bv) { best = D.A_SHOOT; bv = sShoot; }
    if (sBrace > bv) { best = D.A_BRACE; bv = sBrace; }
    if (sCover > bv) { best = D.A_COVER; bv = sCover; }
    if (best !== a) {
      this.act[i] = best;
      if (best === D.A_BRACE) this.think_(i, 'Horses coming at us. Plant the butt, points up.');
      else if (best === D.A_COVER) this.think_(i, 'Missiles falling. Shield up.');
      else if (best === D.A_FIGHT && nearJ >= 0) this.think_(i, `Engaging ${shortName(this.names[nearJ])}, a ${TYPES[this.type[nearJ]].name.toLowerCase()}.`);
      else if (best === D.A_SHOOT) this.think_(i, T.ranged!.kind === D.K_ARROW ? 'Nocking. Waiting for the call to loose.' : 'In range. Throwing.');
    }
    this.tgt[i] = nearJ;
  }

  flee(i: number, u: Unit, why: string) {
    this.act[i] = D.A_FLEE;
    if (this.slot[i] >= 0) { u.grid[this.slot[i]] = -1; this.slot[i] = -1; }
    this.think_(i, why);
  }

  private actAndMove(i: number, u: Unit, T: UType) {
    const a = this.act[i], x = this.x[i], y = this.y[i], s = this.side[i];
    let dvx = 0, dvy = 0, wantFace = this.face[i], maxSp = T.walk;
    const fatigue = this.fatigue[i];

    // neighbours: separation, melee targets
    const nearForm = u.enemyNear || a === D.A_FIGHT || a === D.A_FLEE;
    const R = nearForm ? Math.max(2.4, T.reach + T.radius + 1.4) : (T.mounted ? 3 : 2.2);
    const n = this.query(x, y, R);
    let sepX = 0, sepY = 0, tj = -1, td = 1e9, pikeWall = false;
    const fx = Math.cos(this.face[i]), fy = Math.sin(this.face[i]);
    const reach = T.reach + T.radius;
    const myRank = this.slot[i] >= 0 ? Math.floor(this.slot[i] / u.files) : 9;
    for (let k = 0; k < n; k++) {
      const j = this.qb[k]; if (j === i) continue;
      const dx = this.x[j] - x, dy = this.y[j] - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 0.01;
      const Tj = TYPES[this.type[j]];
      const minD = T.radius + Tj.radius + (this.side[j] === s ? 0.12 : 0.25);
      if (d < minD) {
        const push = (minD - d) / minD;
        const pj = this.units[this.unit[j]].press, pi = u.press;
        const w = this.side[j] === s ? (Tj.mass / (T.mass + Tj.mass)) * 2 : 2.4 * pj / (pi + pj);
        sepX -= dx / d * push * w; sepY -= dy / d * push * w;
      }
      if (this.side[j] === s || this.act[j] === D.A_SURRENDER) continue;
      // the pike wall: a cohesive pike block keeps shorter weapons at the points
      const uj = this.units[this.unit[j]];
      if (Tj.cls === 'pike' && T.cls !== 'pike' && this.fighting(j)) {
        const wall = Math.max(0, Math.min(1, (uj.cohesion - 0.5) / 0.3));
        const wd = 1.3 + 2.1 * wall;
        if (wall > 0 && d < wd) {
          const ufx = Math.cos(uj.face), ufy = Math.sin(uj.face);
          if ((-dx * ufx - dy * ufy) / d > 0.5) {
            pikeWall = true;
            const push = (wd - d) / wd;
            sepX -= dx / d * push * 2.2 * wall; sepY -= dy / d * push * 2.2 * wall;
          }
        }
      }
      // horses will not run onto a braced wall of points
      if (T.mounted && Tj.brace && uj.cohesion > 0.5 && this.fighting(j) && d < 3.2 && this.act[j] !== D.A_FLEE) {
        const ufx = Math.cos(uj.face), ufy = Math.sin(uj.face);
        if ((-dx * ufx - dy * ufy) / d > 0.45) { const push = (3.2 - d) / 3.2; sepX -= dx / d * push * 1.6; sepY -= dy / d * push * 1.6; }
      }
      if (d < reach + Tj.radius) {
        const dot = (dx * fx + dy * fy) / d;
        if (dot > 0.2 || d < 1.4) {
          let ok = true;
          if (T.cls === 'pike' && d > 1.8) {
            const ufx = Math.cos(u.face), ufy = Math.sin(u.face);
            ok = myRank < T.ranksStrike && (this.slot[i] < 0 || (dx * ufx + dy * ufy) / d > 0.55);
          }
          if (ok && d < td) { td = d; tj = j; }
        }
      }
    }
    if (pikeWall) { const v = 0.0012; this.stress[i] += v; u.causes[D.C_PIKES] += v; u.pikeHits++; }

    // --- melee ---
    if (tj >= 0 && this.fighting(i) && a !== D.A_SHOOT && this.cd[i] <= 0) this.melee(i, tj, T, td, u);
    // --- ranged ---
    if (a === D.A_SHOOT && T.ranged && this.rcd[i] <= 0 && this.ammo[i] > 0) this.shoot(i, u, T);

    // --- desired movement ---
    let sp = T.walk;
    if (a === D.A_FORM || a === D.A_BRACE || a === D.A_COVER || a === D.A_SHOOT || (a === D.A_FIGHT && tj < 0)) {
      if (this.slot[i] >= 0) {
        const p = slotPos(this, u, this.slot[i], i);
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
        const pace = u.pace || T.walk;
        sp = d > 3 ? Math.max(pace, T.run * 0.8) : pace * Math.min(1.25, 0.3 + d / 1.5);
        if (a === D.A_FIGHT && this.tgt[i] >= 0 && this.alive(this.tgt[i])) {
          // step toward the nearest foe, but stay within a short leash of the slot
          const j = this.tgt[i], ex = this.x[j] - x, ey = this.y[j] - y, ed = Math.hypot(ex, ey);
          const leash = T.cls === 'skirm' || T.cls === 'archer' ? 6 : T.mounted ? 5 : 2.6;
          if (d < leash && ed > reach * 0.7) { dvx = ex / ed; dvy = ey / ed; sp = T.walk * 1.1; wantFace = Math.atan2(ey, ex); }
          else if (d > 0.2) { dvx = dx / d; dvy = dy / d; wantFace = Math.atan2(ey, ex); }
        } else if (d > 0.15) { dvx = dx / d; dvy = dy / d; }
        if (!(a === D.A_FIGHT)) wantFace = (a === D.A_SHOOT && u.targetUnit >= 0) ? Math.atan2(this.units[u.targetUnit].my - y, this.units[u.targetUnit].mx - x) : (d > 4 && !u.halt ? Math.atan2(dy, dx) : u.face);
        if (a === D.A_COVER) sp *= 0.5;
        if (a === D.A_BRACE) sp *= 0.2;
        if (u.charging && d < 6) sp = Math.max(sp, u.pace);
      }
    } else if (a === D.A_FIGHT && tj >= 0) {
      const ex = this.x[tj] - x, ey = this.y[tj] - y, ed = Math.hypot(ex, ey);
      wantFace = Math.atan2(ey, ex);
      const keep = (T.cls === 'pike' ? 2.2 : reach * 0.75);
      if (ed > keep) { dvx = ex / ed; dvy = ey / ed; sp = T.walk; }
      // stay near the slot when in formation
      if (this.slot[i] >= 0) {
        const p = slotPos(this, u, this.slot[i], i), dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
        if (d > (T.mounted ? 4 : 2.2)) { dvx = dvx * 0.4 + dx / d * 0.6; dvy = dvy * 0.4 + dy / d * 0.6; sp = T.walk; }
      }
    } else if (a === D.A_FLEE) {
      // run home, away from the nearest enemies
      const homeY = s === 0 ? MAP_H + 30 : -30;
      let ax = 0, ay = (homeY - y) / Math.abs(homeY - y || 1);
      const tg = this.tgt[i];
      if (tg >= 0 && this.alive(tg)) { const ex = x - this.x[tg], ey = y - this.y[tg], ed = Math.hypot(ex, ey) || 1; if (ed < 20) { ax += ex / ed * 1.2; ay += ey / ed * 1.2; } }
      const L = Math.hypot(ax, ay) || 1; dvx = ax / L; dvy = ay / L;
      sp = T.mounted ? T.run * 1.1 : T.run; wantFace = Math.atan2(dvy, dvx);
    } else if (a === D.A_RALLY) {
      let tx: number, ty: number;
      if (u.state === D.U_ROUTING || u.state === D.U_RALLYING) { tx = u.rallyX; ty = u.rallyY; }
      else { tx = u.mx; ty = u.my; }
      const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
      if (d > 3) { dvx = dx / d; dvy = dy / d; }
      sp = T.walk * 1.3; wantFace = d > 3 ? Math.atan2(dy, dx) : u.face;
      // rejoin a unit that is in good order
      if (d < 10 && !u.broken && u.state !== D.U_RALLYING) {
        let free = -1;
        for (let k = u.grid.length - 1; k >= 0; k--) if (u.grid[k] < 0) { free = k; break; }
        if (free >= 0) { u.grid[free] = i; this.slot[i] = free; this.act[i] = D.A_FORM; this.stress[i] *= 0.8; this.think_(i, 'Back in the ranks.'); }
      }
    } else if (a === D.A_SURRENDER) { sp = 0; }

    // speed limits from terrain, slope, fatigue and wounds
    const terr = this.terrain.speedMul(x, y, T.mounted);
    let slopeMul = 1;
    if (dvx || dvy) {
      const h0 = this.terrain.height(x, y), h1 = this.terrain.height(x + dvx * 2, y + dvy * 2);
      const sl = (h1 - h0) / 2; slopeMul = Math.max(0.55, Math.min(1.1, 1 - sl * 2.8));
    }
    maxSp = sp * terr * slopeMul * (1 - 0.35 * fatigue) * (this.hp[i] < this.maxhp[i] * 0.5 ? 0.8 : 1);
    const inertia = T.mounted ? 0.22 : 0.5;
    const tvx = dvx * maxSp + sepX * 2.2, tvy = dvy * maxSp + sepY * 2.2;
    this.vx[i] += (tvx - this.vx[i]) * inertia; this.vy[i] += (tvy - this.vy[i]) * inertia;
    let nx = x + this.vx[i] * DT, ny = y + this.vy[i] * DT;
    if (!this.terrain.passable(nx, ny)) {
      if (this.terrain.passable(nx, y)) ny = y; else if (this.terrain.passable(x, ny)) nx = x; else { nx = x; ny = y; this.vx[i] *= 0.3; this.vy[i] *= 0.3; }
    }
    if (a !== D.A_FLEE) { nx = Math.max(1, Math.min(MAP_W - 1, nx)); ny = Math.max(1, Math.min(MAP_H - 1, ny)); }
    else if (nx < -2 || ny < -2 || nx > MAP_W + 2 || ny > MAP_H + 2) {
      this.act[i] = D.A_GONE; this.think_(i, 'Off the field. Alive.');
      return;
    }
    this.x[i] = nx; this.y[i] = ny;

    // facing
    let df = wantFace - this.face[i];
    while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
    const tr = (T.mounted ? 2.6 : 4.5) * DT;
    this.face[i] += Math.max(-tr, Math.min(tr, df));

    // fatigue
    const speed = Math.hypot(this.vx[i], this.vy[i]);
    let dfat = speed > T.walk * 1.5 ? (T.mounted ? 0.006 : 0.011) : speed > 0.4 ? 0.0015 : -0.006;
    if (a === D.A_FIGHT) dfat += 0.002;
    this.fatigue[i] = Math.max(0, Math.min(1, fatigue + dfat * DT * 10 * 0.1));

    // pose for the renderer
    const p = this.pose[i];
    const transient = (p === D.P_ATTACK && this.poseT[i] < 0.45) || ((p === D.P_SHOOT || p === D.P_THROW) && this.poseT[i] < 0.7) || (p === D.P_HIT && this.poseT[i] < 0.3);
    if (!transient) {
      let np = D.P_IDLE;
      if (a === D.A_FLEE) np = D.P_FLEE;
      else if (a === D.A_SURRENDER) np = D.P_SURRENDER;
      else if (a === D.A_BRACE) np = D.P_BRACE;
      else if (a === D.A_COVER) np = D.P_COVER;
      else if (T.mounted && speed > T.run * 0.75) np = D.P_CHARGE;
      else if (speed > 0.35) np = D.P_WALK;
      if (np !== p) { this.pose[i] = np; this.poseT[i] = 0; }
    }
  }

  private melee(i: number, j: number, T: UType, d: number, u: Unit) {
    const Tj = TYPES[this.type[j]], uj = this.units[this.unit[j]];
    this.cd[i] = T.meleeInterval * (1 + 0.5 * this.fatigue[i]) * this.rng.range(0.8, 1.25);
    this.pose[i] = D.P_ATTACK; this.poseT[i] = 0;
    // which side of the target are we on?
    const ax = this.x[i] - this.x[j], ay = this.y[i] - this.y[j], ad = Math.hypot(ax, ay) || 1;
    const tf = this.face[j], dot = (ax * Math.cos(tf) + ay * Math.sin(tf)) / ad;
    const ufd = (ax * Math.cos(uj.face) + ay * Math.sin(uj.face)) / ad;
    const flank = ufd < 0.35;
    // record the contact for both units
    u.contactUnits.set(uj.id, (u.contactUnits.get(uj.id) || 0) + 1);
    uj.contactUnits.set(u.id, (uj.contactUnits.get(u.id) || 0) + 1);
    if (flank && !uj.broken) { uj.contactFlank++; uj.flankFrom = u.id; } else uj.contactFront++;
    u.engagedT = this.t; uj.engagedT = this.t;

    let p = 0.8 * T.meleeHit * (0.5 + 0.7 * this.skill[i]) * (1 - 0.35 * this.fatigue[i]) * (1 - 0.25 * Math.min(1, this.stress[i] / Math.max(0.1, this.ceff[i])));
    const dh = this.terrain.height(this.x[i], this.y[i]) - this.terrain.height(this.x[j], this.y[j]);
    if (dh > 1.2) p *= 1.18; else if (dh < -1.2) p *= 0.86;
    const aj = this.act[j];
    if (aj === D.A_FLEE) p *= 1.9;
    else if (dot > 0.45) p *= 1 - Math.min(0.85, Tj.shield * this.shieldMul[j] * (aj === D.A_FIGHT ? 0.85 : 1));
    else if (dot > -0.3) p *= 1.25; else p *= 1.6;
    if (T.cls === 'pike' && d < 1.8) p *= 0.45;                     // a sarissa is useless at arm's length
    if (T.cls === 'pike') { const rk = this.slot[i] >= 0 ? Math.floor(this.slot[i] / u.files) : 0; if (rk > 0) p *= 0.42; }
    if (Tj.mounted && (T.cls === 'spear' || T.cls === 'pike')) p *= 1.45;
    if (T.mounted && !Tj.mounted) p *= 1.1;
    let dmg = T.meleeDmg * this.rng.range(0.7, 1.3);
    // charge impact
    const sp = Math.hypot(this.vx[i], this.vy[i]);
    if (sp > T.run * 0.85 && (T.mounted || u.charging)) {
      p = Math.min(0.95, p * (Tj.mounted ? Math.min(1.4, T.chargeMult) : T.chargeMult));
      dmg *= T.mounted ? (Tj.mounted ? 1.05 : 1.4) : 1.15;
      // the shock of a cavalry charge hits the whole block once, not with every lance
      if (T.mounted && !Tj.brace && this.t - uj.shockT > 8) {
        uj.shockT = this.t;
        const shock = Tj.mounted ? 0.05 : 0.12;
        const near = this.query(this.x[j], this.y[j], 10);
        for (let k = 0; k < near; k++) { const q = this.qb[k]; if (this.side[q] === this.side[j] && this.unit[q] === uj.id) { this.addStress(q, shock, D.C_CHARGE); this.think_(q, 'Horses crashed into us. The ground shook.'); } }
      }
    }
    this.fatigue[i] = Math.min(1, this.fatigue[i] + 0.008);
    if (this.rng.next() < p) {
      dmg *= 1 - Tj.armor;
      this.hurt(j, dmg, i);
      this.spark(this.x[j], this.y[j], 0);
      if (this.rng.chance(0.25)) this.sound('clash', this.x[i], this.y[i]);
    } else if (dot > 0.45 && Tj.shield > 0) {
      this.spark((this.x[i] + this.x[j]) / 2, (this.y[i] + this.y[j]) / 2, 1);
      if (this.rng.chance(0.12)) this.sound('shield', this.x[j], this.y[j]);
    }
  }

  private shoot(i: number, u: Unit, T: UType) {
    const R = T.ranged!;
    if (R.volley && u.volleyNow <= 0 && u.leaderless <= 0) return;     // wait for the order to loose
    const tu = this.units[u.targetUnit];
    if (!tu || tu.alive === 0) return;
    // pick a soldier in the target unit, preferring the nearest of a few
    let best = -1, bd = 1e9;
    for (let k = 0; k < 4; k++) {
      const j = tu.members[this.rng.int(tu.members.length)];
      if (!this.alive(j)) continue;
      const d = (this.x[j] - this.x[i]) ** 2 + (this.y[j] - this.y[i]) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    if (best < 0) return;
    const d = Math.sqrt(bd);
    if (d > R.range * 1.05 || d < R.minRange) return;
    const flight = d / R.speed;
    const sd = R.spread * d * (1 + 0.8 * Math.min(1.2, this.stress[i] / Math.max(0.1, this.ceff[i])) + 0.4 * this.fatigue[i]) + 0.35;
    const ax = this.x[best] + this.vx[best] * flight * 0.8, ay = this.y[best] + this.vy[best] * flight * 0.8;
    const ux = (ax - this.x[i]) / d, uy = (ay - this.y[i]) / d;
    const along = this.rng.gauss() * sd * 1.4, across = this.rng.gauss() * sd;
    const tx = ax + ux * along - uy * across, ty = ay + uy * along + ux * across;
    this.proj.push({ x0: this.x[i], y0: this.y[i], x1: tx, y1: ty, t: 0, T: flight, kind: R.kind, side: this.side[i], dmg: R.dmg, shooter: i,
      peak: R.kind === D.K_ARROW ? Math.min(28, d * 0.2) : d * 0.13 });
    this.ammo[i]--;
    this.rcd[i] = R.interval * this.rng.range(0.85, 1.2) * (1 + 0.3 * this.fatigue[i]);
    this.pose[i] = R.kind === D.K_ARROW ? D.P_SHOOT : D.P_THROW; this.poseT[i] = 0;
    this.face[i] = Math.atan2(ty - this.y[i], tx - this.x[i]);
    this.sound(R.kind === D.K_ARROW ? 'bow' : 'throw', this.x[i], this.y[i]);
    if (this.ammo[i] === 0) this.think_(i, R.kind === D.K_ARROW ? 'Quiver empty.' : 'Out of javelins.');
  }

  private stepProjectiles() {
    const keep: Projectile[] = [];
    for (const p of this.proj) {
      p.t += DT;
      if (p.t < p.T) { keep.push(p); continue; }
      // impact
      const n = this.query(p.x1, p.y1, 3);
      let hit = -1, hd = 1e9;
      for (let k = 0; k < n; k++) {
        const j = this.qb[k];
        if (this.act[j] === D.A_SURRENDER) continue;
        const d = Math.hypot(this.x[j] - p.x1, this.y[j] - p.y1);
        if (d < TYPES[this.type[j]].radius + 0.45 && d < hd) { hd = d; hit = j; }
        this.missileT[j] = this.t;
        if (this.side[j] !== p.side && d < 2.2) this.addStress(j, 0.009, D.C_MISSILES);
      }
      if (hit >= 0) {
        const Tj = TYPES[this.type[hit]];
        const ix = p.x0 - p.x1, iy = p.y0 - p.y1, il = Math.hypot(ix, iy) || 1;
        const dot = (ix * Math.cos(this.face[hit]) + iy * Math.sin(this.face[hit])) / il;
        let block = 0;
        if (dot > 0.3 && this.act[hit] !== D.A_FLEE) block = Math.min(0.92, Tj.shield * this.shieldMul[hit] * (this.act[hit] === D.A_COVER ? 1.5 : 1));
        if (p.kind === D.K_ARROW) block *= 0.95;
        if (this.rng.next() < block) {
          if (p.kind === D.K_PILUM && this.shieldMul[hit] > 0.4) {
            this.shieldMul[hit] *= 0.45;
            this.think_(hit, 'A pilum stuck in my shield and bent. The shield is dead weight now.');
          }
          this.sound('shield', p.x1, p.y1);
          this.spark(this.x[hit], this.y[hit], 1);
        } else {
          this.hurt(hit, p.dmg * this.rng.range(0.75, 1.25) * (1 - Tj.armor * (p.kind === D.K_ARROW ? 0.85 : 0.65)), p.shooter);
          if (this.side[hit] === p.side) this.think_(hit, 'Hit by our own side\'s missile!');
        }
      }
    }
    this.proj = keep;
  }

  hurt(j: number, dmg: number, by: number) {
    if (!this.alive(j)) return;
    this.hp[j] -= dmg;
    if (this.hp[j] <= 0) { this.die(j, by); return; }
    this.pose[j] = D.P_HIT; this.poseT[j] = 0;
    this.addStress(j, this.hp[j] < this.maxhp[j] * 0.4 ? 0.16 : 0.08, D.C_LOSSES);
    this.think_(j, this.hp[j] < this.maxhp[j] * 0.4 ? 'Badly wounded. Everything is going grey.' : by >= 0 ? `Wounded by ${shortName(this.names[by])}.` : 'Wounded.');
  }

  die(j: number, by: number) {
    const u = this.units[this.unit[j]];
    this.act[j] = D.A_DEAD; this.pose[j] = D.P_DEAD; this.poseT[j] = 0; this.hp[j] = 0;
    this.vx[j] = this.vy[j] = 0;
    if (this.slot[j] >= 0) { u.grid[this.slot[j]] = -1; this.slot[j] = -1; }
    this.events.push({ k: 'die', i: j });
    if (by >= 0) {
      this.kills[by]++;
      if (this.alive(by)) this.think_(by, this.kills[by] === 1 ? `Killed ${shortName(this.names[j])}. My first.` : `Cut down ${shortName(this.names[j])}.`);
    }
    // those who saw it
    const n = this.query(this.x[j], this.y[j], 7);
    for (let k = 0; k < n; k++) {
      const q = this.qb[k]; if (q === j || this.side[q] !== this.side[j]) continue;
      this.addStress(q, 0.03, D.C_LOSSES);
    }
    for (let k = 0; k < u.members.length; k++) {
      const q = u.members[k];
      if ((this.friendA[q] === j || this.friendB[q] === j) && this.alive(q) && Math.hypot(this.x[q] - this.x[j], this.y[q] - this.y[j]) < 22) {
        this.addStress(q, 0.1, D.C_LOSSES);
        this.think_(q, `Saw ${shortName(this.names[j].replace(/^(Centurion|Signifer|Standard-bearer|Taxiarch|Lochagos|Decurion|Ilarch|Leader) /, ''))} go down. We shared a tent.`);
      }
    }
    if (this.rank[j] === D.R_GENERAL) {
      const g = this.generals[u.side];
      g.dead = true; g.deadT = this.t;
      this.addLog(u.side, `${this.names[j]} has been killed!`, true);
      for (let q = 0; q < this.n; q++) if (this.side[q] === u.side && this.alive(q)) this.addStress(q, 0.14, D.C_LEADER);
      u.leader = -1;
    } else if (j === u.leader) {
      u.leader = -1; u.leaderless = 8;
      this.addLog(u.side, `${this.names[j]} of ${u.name} is down.`);
      for (const q of u.members) if (this.alive(q)) { this.addStress(q, 0.12, D.C_LEADER); this.think_(q, `${shortName(this.names[j].split(' ').slice(1).join(' '))} is down! Who commands?`); }
    } else if (j === u.standard) {
      u.standard = -1;
      for (const q of u.members) if (this.alive(q)) { this.addStress(q, 0.07, D.C_LEADER); }
    }
  }

  // ---------------- end of battle ----------------
  effective(side: number): number {
    let e = 0;
    for (const u of this.units) if (u.side === side && u.t.cls !== 'cmd' && !u.broken) e += u.inForm;
    return e;
  }
  private checkEnd() {
    const e0 = this.effective(0) / this.initialBySide[0], e1 = this.effective(1) / this.initialBySide[1];
    const g = this.generals;
    let w = -1, why = '';
    if (e0 < 0.12 && e1 < 0.12) { w = e0 > e1 ? 0 : 1; why = 'Both armies have collapsed.'; }
    else if (e0 < 0.12) { w = 1; why = 'The Roman army is broken.'; }
    else if (e1 < 0.12) { w = 0; why = 'The Macedonian army is broken.'; }
    else if (g[0].withdrawing && e0 < e1 && this.t - g[0].withdrawT > 40) { w = 1; why = 'Rome has withdrawn from the field.'; }
    else if (g[1].withdrawing && e1 < e0 && this.t - g[1].withdrawT > 40) { w = 0; why = 'Macedon has withdrawn from the field.'; }
    else if (this.t > 20 * 60) { w = e0 >= e1 ? 0 : 1; why = 'Night falls on an undecided field.'; }
    if (w >= 0) {
      this.ended = true; this.winner = w; this.endReason = why;
      this.addLog(-1, why, true);
    }
  }

  report() {
    const sides = [0, 1].map(s => {
      let killed = 0, fled = 0, surrendered = 0, standing = 0, total = 0;
      for (let i = 0; i < this.n; i++) {
        if (this.side[i] !== s) continue; total++;
        const a = this.act[i];
        if (a === D.A_DEAD) killed++; else if (a === D.A_GONE || a === D.A_FLEE) fled++; else if (a === D.A_SURRENDER) surrendered++; else standing++;
      }
      return { total, killed, fled, surrendered, standing };
    });
    let topKiller = -1;
    for (let i = 0; i < this.n; i++) if (topKiller < 0 || this.kills[i] > this.kills[topKiller]) topKiller = i;
    return {
      winner: this.winner, reason: this.endReason, t: this.t, sides,
      key: this.log.filter(l => l.key).map(l => ({ t: l.t, side: l.side, s: l.s })),
      hero: topKiller >= 0 && this.kills[topKiller] > 0 ? { name: this.names[topKiller], unit: this.units[this.unit[topKiller]].name, kills: this.kills[topKiller], alive: this.alive(topKiller) } : null,
      seed: this.seed, map: this.terrain.kind,
    };
  }
}

export function orderText(w: World, o: Order): string {
  const tn = o.target !== undefined && w.units[o.target] ? w.units[o.target].name : 'the enemy';
  switch (o.kind) {
    case 'attack': return `Orders: attack ${tn}${o.approach === 'flank' ? ' in the flank' : o.approach === 'rear' ? ' from behind' : ''}.`;
    case 'skirmish': return `Orders: harass ${tn} with missiles.`;
    case 'move': return o.run ? 'Orders: double time to a new position.' : 'Orders: march to a new position.';
    case 'withdraw': return 'Orders: fall back.';
    case 'pursue': return `Orders: run down ${tn}.`;
    default: return 'Orders: hold here.';
  }
}
