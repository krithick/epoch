// The battle simulation. Pure logic with no access to the page, so it runs in a Web Worker,
// in Node for automated AI-vs-AI testing, or on the main thread as a fallback.
import * as D from './data';
import { DT, MAP_W, MAP_H, TYPES, UType, setMapSize, CELL, GW } from './data';
import { Terrain, deployZone, Pt, Rect } from './terrain';
import { Rng } from './rng';
import { soldierName, officerTitle, standardTitle, musicianTitle, shortName } from './names';
import { armyFor } from './armies';
import { General } from './general';
import { unitTick, layout, slotPos, slotFace, freeSlot, setForm, assignSlots } from './officer';

// A battle set up by hand (the editor) or by the campaign: the table, the armies and the conditions.
export interface ScenUnit { side: number; k: string; x: number; y: number; face?: number; strength?: number; name?: string; form?: number; role?: number; exp?: number; morale?: number; ref?: string }
export interface Scenario {
  w: number; h: number; kind?: string;
  terrain?: { h: Float32Array; g: Uint8Array };
  units?: ScenUnit[];
  weather?: string; hour?: number; day?: number; timeScale?: number; frozen?: boolean;
  dayCycle?: boolean;          // night falls and the battle can go on for several days
  name?: string;
}

export interface Order {
  kind: 'hold' | 'move' | 'attack' | 'skirmish' | 'withdraw' | 'pursue';
  x?: number; y?: number; face?: number; target?: number; run?: boolean;
  approach?: 'front' | 'flank' | 'rear'; side?: number; id?: number;
  charge?: boolean;        // musket infantry: close with the bayonet instead of standing to fire
  form?: number;           // formation to take for this order
}

export interface Gun { x: number; y: number; face: number; reload: number; fired: number; ok: boolean; crew: number }

export class Unit {
  id: number; side: number; ti: number; t: UType; name: string; role: number;
  ref = '';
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
  // musket era
  form = D.F_LINE; formPrev = D.F_LINE; formT = -99; cavClearT = 0;
  prone = false; standT = 0; gunFireT = -99;
  atWill = false; volleys = 0; lastVolleyT = -99; volleyShots = 0; volleyHits = 0; volleyTarget = -1; fireTargetT = -99;
  stallT = -99; chargeShockT = -99; squareT = 0; homeX = 0; homeY = 0;
  limbered = false; limberT = 0; guns: Gun[] = []; gunTarget = -1; gunTargetT = -99;
  exposure = 0;            // how much gunfire a Classical or Medieval unit has lived through
  stakeX = -1; stakeY = -1; stakeT = -99;   // longbowmen: where they planted their stakes, and when
  constructor(id: number, side: number, ti: number, name: string, role: number) {
    this.id = id; this.side = side; this.ti = ti; this.t = TYPES[ti]; this.name = name; this.role = role;
    this.files = this.t.files; this.ranks = this.t.ranks;
    this.grid = new Int32Array(this.files * this.ranks + 24).fill(-1);
  }
  get width() {
    if (this.t.gun) return (this.t.gun.n - 1) * this.t.gun.spacing + 3;
    return this.form === D.F_SQUARE ? this.side2 : (this.files - 1) * this.t.spacing;
  }
  get depth() {
    if (this.t.gun) return 5;
    return this.form === D.F_SQUARE ? this.side2 : (this.ranks - 1) * this.t.rowGap;
  }
  get side2() { return (this.files / 4) * this.t.spacing + 1.2; }
  // a formed square, or a wall of points that horses will not face
  get braced() { return (this.t.brace || (this.form === D.F_SQUARE && this.formT > -99) || this.atStakes) && this.cohesion > 0.5; }
  // standing behind the stakes they planted (it takes a quarter of a minute to drive them in)
  get atStakes() { return !!this.t.stakes && this.stakeX >= 0 && Math.hypot(this.mx - this.stakeX, this.my - this.stakeY) < 11; }
  get broken() { return this.state === D.U_ROUTING || this.state === D.U_SHATTERED || this.state === D.U_GONE; }
}

export interface Projectile {
  x0: number; y0: number; x1: number; y1: number; t: number; T: number; kind: number;
  side: number; dmg: number; shooter: number; peak: number;
  // round shot: distance travelled, energy left, distance of first graze
  s?: number; e?: number; g?: number;
}
export interface Courier { side: number; x: number; y: number; unit: number; order: Order; alive: boolean; reason: string }
export interface Thought { t: number; s: string }
export interface LogEntry { t: number; side: number; s: string; key: boolean }
export type SimEvent =
  | { k: 'snd'; s: string; x: number; y: number; n: number }
  | { k: 'die'; i: number }
  | { k: 'hit'; x: number; y: number; b: number }
  | { k: 'fire'; x: number; y: number; f: number }           // musket flash
  | { k: 'boom'; x: number; y: number; f: number; c: number } // cannon: c = 1 for canister
  | { k: 'graze'; x: number; y: number; b: number };          // round shot striking the ground

const HC = 4;
let HW = MAP_W / HC, HH = MAP_H / HC;
const BALL_SPEED = 150;                // round shot, m/s (slowed from about 450 so you can follow it)
export const SC = 8;                   // smoke and fire grid: 8 m cells
export let SW = MAP_W / SC, SH = MAP_H / SC;
const SPARE = 4000;                    // room for reinforcements dropped in during the battle

export class World {
  seed: number; rng: Rng; terrain: Terrain; mapKind: string;
  cultures: number[]; eras: number[];
  smoke: Float32Array; private smoke2: Float32Array; wind = { x: 0, y: 0 };
  // fire: how fiercely each 8 m block burns, and what is left in it to burn
  fire: Float32Array; fuel: Float32Array; burning: number[] = []; fireOn = false;
  // weather and the battle clock
  weather = 'clear'; hour = 10; day = 1; timeScale = 0; dayCycle = false; dusk = false; nightFight = false;
  custom = false; rules2 = false; cx0 = [MAP_W / 2, MAP_W / 2]; midY = MAP_H / 2;
  patches: Rect[] = [];                 // ground that changed since the page last heard
  added: number[] = [];                 // units that joined since the page last heard
  scenName = '';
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
  names: string[] = []; bare: string[] = []; mem: Thought[][] = [];
  units: Unit[] = [];
  generals: General[] = [];
  proj: Projectile[] = [];
  couriers: Courier[] = [];
  events: SimEvent[] = [];
  log: LogEntry[] = [];
  player = -1; couriersOn = true;
  ended = false; winner = -1; endReason = '';
  head: Int32Array; nxt: Int32Array; qb = new Int32Array(4096); qn = 0;
  initialBySide = [0, 0];
  private sndAcc = new Map<string, { x: number; y: number; n: number }>();

  constructor(seed: number, mapKind: string, player = -1, cultures: number[] = [0, 1], scen?: Scenario) {
    setMapSize(scen ? scen.w : 480, scen ? scen.h : 320);
    HW = MAP_W / HC; HH = MAP_H / HC; SW = MAP_W / SC; SH = MAP_H / SC;
    this.head = new Int32Array(HW * HH);
    this.smoke = new Float32Array(SW * SH); this.smoke2 = new Float32Array(SW * SH);
    this.fire = new Float32Array(SW * SH); this.fuel = new Float32Array(SW * SH).fill(-1);
    this.cx0 = [MAP_W / 2, MAP_W / 2]; this.midY = MAP_H / 2;
    this.seed = seed; this.rng = new Rng(seed); this.mapKind = mapKind;
    this.terrain = new Terrain(seed, scen && scen.kind ? scen.kind : mapKind, scen ? scen.terrain : undefined);
    this.cultures = cultures.slice(0, 2); this.eras = this.cultures.map(c => D.CULTURES[c].era);
    const nameRng0 = new Rng(seed ^ 0x1234567);
    let cap: number;
    if (scen && scen.units) {
      this.custom = true;
      cap = scen.units.reduce((a, su) => a + TYPES[D.TYPE_INDEX[su.k]].files * TYPES[D.TYPE_INDEX[su.k]].ranks, 0) + 8 + SPARE;
    } else cap = this.cultures.reduce((a, c) => a + armyFor(c, nameRng0).reduce((b, d) => b + TYPES[D.TYPE_INDEX[d.k]].files * TYPES[D.TYPE_INDEX[d.k]].ranks, 0), 0) + 8 + (scen ? SPARE : 0);
    if (scen) {
      this.rules2 = true;
      this.weather = scen.weather && D.WEATHER_INDEX[scen.weather] !== undefined ? scen.weather : 'clear';
      this.hour = scen.hour ?? 10; this.day = scen.day ?? 1;
      // bigger tables take longer to cross, so the battle clock runs slower on them
      this.timeScale = scen.timeScale ?? Math.round(28800 / MAP_W);
      this.dayCycle = scen.dayCycle ?? true; this.scenName = scen.name || '';
      if (scen.frozen) this.terrain.setFrozen(true);
    }
    this.cap = cap;
    const wr = new Rng(seed ^ 0x77aa11), wa = wr.range(0, Math.PI * 2), ws = wr.range(0.35, 1.1);
    this.wind = { x: Math.cos(wa) * ws, y: Math.sin(wa) * ws };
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
    if (scen && scen.units) this.deployScenario(scen.units); else this.deployArmies();
    this.generals = [new General(this, 0), new General(this, 1)];
    if (player >= 0) { this.generals[player].active = false; this.phase = 'deploy'; }
  }

  // ---------------- setup ----------------
  private deployArmies() {
    const nameRng = new Rng(this.seed ^ 0x1234567);
    for (let s = 0; s < 2; s++) {
      const army = armyFor(this.cultures[s], nameRng);
      const face = s === 0 ? -Math.PI / 2 : Math.PI / 2;
      const fx = Math.cos(face), fy = Math.sin(face), rx = -fy, ry = fx;
      const frontY = s === 0 ? MAP_H - 88 : 88;
      for (const d of army) {
        const u = new Unit(this.units.length, s, D.TYPE_INDEX[d.k], d.name, d.role);
        if (d.form !== undefined) { u.form = d.form; u.formPrev = d.form === D.F_COLUMN ? D.F_COLUMN : D.F_LINE; }
        [u.files, u.ranks] = layout(u, u.t.files * u.t.ranks);
        let cx = MAP_W / 2 + rx * d.lat - fx * d.dep, cy = frontY + ry * d.lat - fy * d.dep;
        // keep the block off water
        for (let k = 0; k < 20 && !this.blockDry(cx, cy, u.width + 4); k++) cx += (cx < MAP_W / 2 ? 6 : -6);
        u.cx = cx; u.cy = cy; u.face = face; u.goalFace = face; u.homeX = cx; u.homeY = cy;
        u.rallyX = cx; u.rallyY = s === 0 ? Math.min(MAP_H - 12, cy + 50) : Math.max(12, cy - 50);
        this.units.push(u);
        this.spawnUnit(u);
      }
    }
  }

  // A hand-made or campaign order of battle: every unit where it was put, at the strength it has left.
  private deployScenario(list: ScenUnit[]) {
    const nameRng = new Rng(this.seed ^ 0x1234567);
    const sides = [list.filter(u => u.side === 0), list.filter(u => u.side === 1)];
    // every army needs someone to command it
    for (let s = 0; s < 2; s++) {
      if (!sides[s].length || sides[s].some(u => TYPES[D.TYPE_INDEX[u.k]].cls === 'cmd')) continue;
      const c = this.cultures[s], gk = TYPES.find(t => t.culture === c && t.cls === 'cmd');
      if (!gk) continue;
      const mx = sides[s].reduce((a, u) => a + u.x, 0) / sides[s].length;
      const back = s === 0 ? Math.max(...sides[s].map(u => u.y)) : Math.min(...sides[s].map(u => u.y));
      const gy = s === 0 ? Math.min(MAP_H - 8, back + 28) : Math.max(8, back - 28);
      const g = { side: s, k: gk.key, x: mx, y: gy, face: s === 0 ? -Math.PI / 2 : Math.PI / 2 };
      list = [...list, g]; sides[s].push(g);
    }
    for (let s = 0; s < 2; s++) if (sides[s].length) {
      const foot = sides[s].filter(u => TYPES[D.TYPE_INDEX[u.k]].cls !== 'cmd');
      if (foot.length) this.cx0[s] = foot.reduce((a, u) => a + u.x, 0) / foot.length;
    }
    if (sides[0].length && sides[1].length) this.midY = (sides[0].reduce((a, u) => a + u.y, 0) / sides[0].length + sides[1].reduce((a, u) => a + u.y, 0) / sides[1].length) / 2;
    const used = new Set<string>();
    for (const su of list) {
      const ti = D.TYPE_INDEX[su.k]; if (ti === undefined) continue;
      const T = TYPES[ti];
      let name = su.name || '';
      if (!name) { let k = 1; do { name = `${T.plural}${k > 1 || list.filter(o => o.k === su.k && o.side === su.side).length > 1 ? ' ' + roman(k) : ''}`; k++; } while (used.has(name) && k < 60); }
      used.add(name);
      const role = su.role ?? this.autoRole(su, sides[su.side]);
      this.addUnit(su, ti, name, role, false);
    }
    void nameRng;
  }

  // The general's reading of a unit he was handed: where does it belong in his plan?
  autoRole(su: ScenUnit, mine: ScenUnit[]): number {
    const T = TYPES[D.TYPE_INDEX[su.k]], s = su.side;
    if (T.cls === 'cmd') return D.ROLE_CMD;
    if (T.gun) return D.ROLE_GUNS;
    if (D.lightTroops(T.cls)) return D.ROLE_SCREEN;
    const adv = (u: ScenUnit) => s === 0 ? -u.y : u.y;
    if (T.cls === 'cav') {
      const mx = mine.length ? mine.reduce((a, u) => a + u.x, 0) / mine.length : MAP_W / 2;
      const left = s === 0 ? su.x < mx : su.x > mx;
      return left ? D.ROLE_WING_L : D.ROLE_WING_R;
    }
    if (su.k === 'principes') return D.ROLE_LINE2;
    if (su.k === 'triarii' || su.k === 'guards' || su.k === 'oldguard') return D.ROLE_RESERVE;
    const foot = mine.filter(u => D.mainFoot(TYPES[D.TYPE_INDEX[u.k]].cls));
    const front = foot.length ? Math.max(...foot.map(adv)) : adv(su);
    return front - adv(su) > 28 ? D.ROLE_RESERVE : D.ROLE_LINE1;
  }

  // Put a unit on the table. Returns it, or null if there is no room left.
  addUnit(su: ScenUnit, ti: number, name: string, role: number, live: boolean): Unit | null {
    const T = TYPES[ti];
    const full = T.files * T.ranks, str = Math.max(0.05, Math.min(1, su.strength ?? 1));
    const count = T.gun ? Math.max(T.gun.crew * 1, Math.round(full * str)) : T.cls === 'cmd' ? full : Math.max(4, Math.round(full * str));
    if (this.n + count > this.cap) return null;
    const u = new Unit(this.units.length, su.side, ti, name, role);
    u.ref = su.ref || '';
    if (su.form !== undefined && T.forms) { u.form = su.form; u.formPrev = su.form === D.F_COLUMN ? D.F_COLUMN : D.F_LINE; }
    else if (T.forms && D.CULTURES[T.culture].key === 'france' && role !== D.ROLE_SCREEN) { u.form = D.F_COLUMN; u.formPrev = D.F_COLUMN; }
    [u.files, u.ranks] = layout(u, count);
    const face = su.face ?? (su.side === 0 ? -Math.PI / 2 : Math.PI / 2);
    let cx = Math.max(4, Math.min(MAP_W - 4, su.x)), cy = Math.max(4, Math.min(MAP_H - 4, su.y));
    for (let k = 0; k < 24 && !this.blockDry(cx, cy, u.width + 4); k++) { const a = k * 2.4, r = 4 + k * 3; cx = su.x + Math.cos(a) * r; cy = su.y + Math.sin(a) * r; }
    u.cx = cx; u.cy = cy; u.face = face; u.goalFace = face; u.homeX = cx; u.homeY = cy;
    u.rallyX = cx; u.rallyY = su.side === 0 ? Math.min(MAP_H - 12, cy + 50) : Math.max(12, cy - 50);
    this.units.push(u);
    this.spawnUnit(u, count, su.exp ?? 0, su.morale ?? 1);
    if (live) {
      this.added.push(u.id);
      for (const g of this.generals) if (g.side === u.side && g.battleT >= 0) g.home.set(u.id, { x: cx, y: cy });
    }
    return u;
  }

  blockDry(cx: number, cy: number, w: number): boolean {
    for (let dx = -w / 2; dx <= w / 2; dx += 3) for (let dy = -6; dy <= 6; dy += 3) if (!this.terrain.passable(cx + dx, cy + dy)) return false;
    return true;
  }

  private spawnUnit(u: Unit, count = u.t.files * u.t.ranks, exp = 0, morale = 1) {
    const T = u.t, rng = this.rng;
    const offFile = T.cls === 'cmd' ? 1 : u.t.culture === 0 && T.cls !== 'cav' ? u.files - 1 : Math.floor(u.files / 2);
    for (let s = 0; s < count; s++) {
      const i = this.n++;
      u.members.push(i);
      this.unit[i] = u.id; this.side[i] = u.side; this.type[i] = u.ti; this.slot[i] = s; u.grid[s] = i;
      this.jx[i] = (rng.next() * 2 - 1) * T.jitter * T.spacing; this.jy[i] = (rng.next() * 2 - 1) * T.jitter * T.rowGap;
      const p = slotPos(this, u, s);
      this.x[i] = p.x; this.y[i] = p.y; this.face[i] = u.face;
      const vet = rng.gauss() * 0.07;
      this.courage[i] = Math.max(0.3, T.courage + vet + exp * 0.12 + rng.gauss() * 0.05);
      this.skill[i] = Math.max(0.2, T.skill + vet + exp * 0.1 + rng.gauss() * 0.06);
      this.maxhp[i] = this.hp[i] = T.hp * rng.range(0.9, 1.1);
      this.stress[i] = rng.range(0.03, 0.12) + (morale < 1 ? (1 - morale) * 0.35 : 0);
      this.shieldMul[i] = 1;
      this.ammo[i] = T.ranged ? T.ranged.ammo : 0;
      this.think[i] = rng.range(0, 0.5);
      this.act[i] = D.A_FORM;
      this.names[i] = this.bare[i] = soldierName(rng, T.culture);
      this.mem[i] = [];
      const file = s % u.files, rk = Math.floor(s / u.files);
      if (s >= u.files * u.ranks) { this.slot[i] = -1; u.grid[s] = -1; }
      if (T.cls === 'cmd' && s === 1) { this.rank[i] = D.R_GENERAL; u.leader = i; }
      else if (rk === 0 && file === offFile && T.cls !== 'cmd') { this.rank[i] = D.R_OFFICER; u.leader = i; this.courage[i] += 0.12; this.skill[i] += 0.08; }
      else if (rk === Math.min(1, u.ranks - 1) && file === Math.floor(u.files / 2) + (u.ranks === 1 ? 2 : 0) && T.cls !== 'cmd' && T.cls !== 'art' && T.cls !== 'light') { this.rank[i] = D.R_STANDARD; u.standard = i; this.courage[i] += 0.06; }
      else if (rk === Math.min(1, u.ranks - 1) && file === Math.floor(u.files / 2) + 1 && T.cls !== 'skirm' && T.cls !== 'cmd' && T.cls !== 'art') this.rank[i] = D.R_MUSICIAN;
    }
    if (T.gun) {
      for (let g = 0; g < T.gun.n; g++) u.guns.push({ x: 0, y: 0, face: u.face, reload: rng.range(0, 6), fired: -99, ok: true, crew: T.gun.crew });
      this.placeGuns(u);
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
      this.names[u.leader] = (this.rank[u.leader] === D.R_GENERAL ? officerTitle(T.culture, 'cmd') : ti) + ' ' + this.names[u.leader];
    }
    if (u.standard >= 0) this.names[u.standard] = standardTitle(T.culture, T.cls) + ' ' + this.names[u.standard];
    const mt = musicianTitle(T.culture, T.cls);
    if (mt) for (const i of u.members) if (this.rank[i] === D.R_MUSICIAN) this.names[i] = mt + ' ' + this.names[i];
  }

  // Guns sit in a line across the battery's front, unless the crew has run and left them.
  placeGuns(u: Unit) {
    const G = u.t.gun; if (!G || u.broken) return;
    const fx = Math.cos(u.face), fy = Math.sin(u.face);
    for (let g = 0; g < u.guns.length; g++) {
      const lat = (g - (G.n - 1) / 2) * G.spacing;
      const gn = u.guns[g];
      gn.x = u.cx - fy * lat + fx * (u.limbered ? -1 : 0); gn.y = u.cy + fx * lat + fy * (u.limbered ? -1 : 0);
      gn.face = u.face;
    }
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
    if (o.form !== undefined && u.t.forms) { if (u.form === D.F_SQUARE) u.formPrev = o.form; else setForm(this, u, o.form); }
    if (u.leader >= 0 && this.alive(u.leader)) this.think_(u.leader, orderText(this, o, u));
  }

  deployUnit(uid: number, x: number, y: number, face?: number) {
    const u = this.units[uid]; if (!u || this.phase !== 'deploy' || u.side !== this.player) return;
    const d = deployZone(u.side);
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
    if (this.tick % 10 === 0) this.stepStakes();
    this.stepAgents();
    this.stepGuns();
    this.stepProjectiles();
    this.stepSmoke();
    if (this.fireOn && this.tick % 5 === 0) this.stepFire();
    if (this.timeScale > 0) this.stepClock();
    this.flushSounds();
    if (this.tick % 10 === 0) this.checkEnd();
  }

  // Longbowmen who stand still drive sharpened stakes into the ground in front of them. Horses will not
  // ride onto them; a rider who is pushed onto them is hurt. Marching off leaves the stakes behind.
  private stepStakes() {
    for (const u of this.units) {
      if (!u.t.stakes || u.broken || u.state === D.U_GONE) continue;
      const still = u.state !== D.U_MOVING && Math.hypot(u.mx - u.cx, u.my - u.cy) < 4;
      if (u.stakeX < 0 || !u.atStakes) {
        if (!still) { u.stakeT = -99; continue; }
        if (u.stakeT < 0) { u.stakeT = this.t; continue; }
        if (this.t - u.stakeT > 15) {
          u.stakeX = u.mx; u.stakeY = u.my;
          if (this.t > 20) this.addLog(u.side, `${u.name} drive their stakes into the ground.`);
          if (u.leader >= 0 && this.alive(u.leader)) this.think_(u.leader, 'Stakes in. Let their horse come now.');
        }
      }
    }
  }

  // ---------------- weather, light and the battle clock ----------------
  get wx() { return D.WEATHER[D.WEATHER_INDEX[this.weather] ?? 0]; }
  light() { return this.rules2 ? D.daylight(this.hour) : 1; }
  // how far a scout can make out troops right now
  sightRange() { return Math.min(420, this.wx.sight) * (0.25 + 0.75 * this.light()); }
  private stepClock() {
    const before = this.hour;
    this.hour += DT * this.timeScale / 3600;
    if (Math.floor(before) !== Math.floor(this.hour)) {
      const h = Math.floor(this.hour) % 24;
      if (h === 19) this.addLog(-1, 'The sun is going down. Two hours of light left.', true);
      if (h === 21) this.addLog(-1, 'Night has fallen on the field.', true);
      if (h === 5) this.addLog(-1, 'First light in the east.', true);
    }
    if (this.dayCycle && !this.nightFight && !this.dusk && before < 21 && this.hour >= 21) this.dusk = true;
    // the dark frightens men who cannot see what is coming
    if (this.light() < 0.3 && this.tick % 10 === 0) {
      for (let i = 0; i < this.n; i++) if (this.fighting(i) && this.rng.chance(0.08)) this.addStress(i, 0.004, D.C_NIGHT);
    }
  }
  setWeather(k: string) {
    if (D.WEATHER_INDEX[k] === undefined || k === this.weather) return;
    this.weather = k; const W = this.wx;
    this.addLog(-1, k === 'rain' ? 'Rain sweeps over the field. Powder gets damp, the ground turns to mud.' : k === 'storm' ? 'A thunderstorm breaks. Half the muskets will not fire.' :
      k === 'fog' ? 'Fog rolls in. Nobody can see more than a hundred paces.' : k === 'snow' ? 'Snow begins to fall. Every step is harder.' :
      k === 'heat' ? 'The sun beats down. Men tire fast and thirst.' : `The weather turns ${W.name.toLowerCase()}.`, true);
    const a = Math.atan2(this.wind.y, this.wind.x), sp = Math.max(0.3, Math.hypot(this.wind.x, this.wind.y)) * (W.wind / Math.max(0.3, W.wind));
    this.wind = { x: Math.cos(a) * Math.min(1.6, sp * W.wind), y: Math.sin(a) * Math.min(1.6, sp * W.wind) };
  }
  setWind(angle: number, speed: number) { this.wind = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed }; }
  setHour(h: number) {
    const was = this.light();
    this.hour = h; this.dusk = false;
    const hd = ((h % 24) + 24) % 24;
    this.nightFight = hd >= 21 || hd < 5;
    this.addLog(-1, `The clock moves on to ${clockText(h)}${this.light() < 0.3 ? ': it is dark' : was < 0.3 ? ': daylight returns' : ''}.`, true);
  }

  // ---------------- fire ----------------
  private fuelAt(k: number) {
    if (this.fuel[k] >= 0) return this.fuel[k];
    const cx = k % SW, cy = (k / SW) | 0, per = SC / CELL;
    let f = 0;
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) f += D.FUEL(this.terrain.g[(cy * per + j) * GW + cx * per + i]);
    return (this.fuel[k] = f / (per * per));
  }
  ignite(x: number, y: number, r = 10) {
    let any = false;
    for (let dy = -r; dy <= r; dy += SC) for (let dx = -r; dx <= r; dx += SC) {
      if (dx * dx + dy * dy > r * r) continue;
      const cx = Math.floor((x + dx) / SC), cy = Math.floor((y + dy) / SC);
      if (cx < 0 || cy < 0 || cx >= SW || cy >= SH) continue;
      const k = cy * SW + cx;
      if (this.fuelAt(k) < 0.08 || this.fire[k] > 0) continue;
      this.fire[k] = 0.35; this.burning.push(k); any = true;
    }
    if (any) { this.fireOn = true; this.addLog(-1, this.burning.length > 3 ? 'Flames take hold and start to spread.' : 'A fire is started.', true); }
    return any;
  }
  private stepFire() {
    const W = this.wx, out: number[] = [];
    const wl = Math.hypot(this.wind.x, this.wind.y) || 1, wx = this.wind.x / wl, wy = this.wind.y / wl;
    const ash: number[] = [];
    for (const k of this.burning) {
      let f = this.fire[k];
      const fuel = this.fuelAt(k);
      if (fuel > 0.02) { f = Math.min(1, f + 0.08 * W.fire); this.fuel[k] = Math.max(0, fuel - 0.022 * f); }
      else f -= 0.12;
      if (W.fire < 0.5) f -= (0.5 - W.fire) * 0.12;          // rain and snow put it out
      if (f <= 0.03) {
        this.fire[k] = 0;
        // what burned is left as ash
        const cx = k % SW, cy = (k / SW) | 0, per = SC / CELL;
        for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
          const ci = (cy * per + j) * GW + cx * per + i, gt = this.terrain.g[ci];
          if (gt === D.G_FOREST || gt === D.G_TOWN || gt === D.G_FIELD) ash.push(ci);
        }
        continue;
      }
      this.fire[k] = f; out.push(k);
      const x = (k % SW + 0.5) * SC, y = (((k / SW) | 0) + 0.5) * SC;
      this.addSmoke(x + this.wind.x * 4, y + this.wind.y * 4, 0.22 * f);
      // spread, mostly downwind
      const cx = k % SW, cy = (k / SW) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const nx = cx + i, ny = cy + j; if (nx < 0 || ny < 0 || nx >= SW || ny >= SH) continue;
        const nk = ny * SW + nx; if (this.fire[nk] > 0) continue;
        const nf = this.fuelAt(nk); if (nf < 0.06) continue;
        const down = (i * wx + j * wy) / Math.hypot(i, j);
        const p = 0.05 * f * nf * W.fire * (1 + 1.6 * Math.max(0, down) * wl) * (i && j ? 0.7 : 1);
        if (this.rng.next() < p) { this.fire[nk] = 0.2; out.push(nk); }
      }
      // men caught in the flames
      if (f > 0.25) {
        const n = this.query(x, y, SC * 0.75);
        for (let q = 0; q < n; q++) {
          const a = this.qb[q];
          this.addStress(a, 0.06 * f, D.C_FIRE);
          if (this.rng.chance(0.25 * f)) this.hurt(a, 14 * f, -1, 'fire');
          this.think_(a, 'Fire! The smoke is choking us. Get out!');
        }
      }
      if (this.rng.chance(0.08)) this.sound('fire', x, y);
    }
    this.burning = out;
    this.fireOn = out.length > 0;
    if (ash.length) { const rc = this.terrain.setCells(ash, D.G_ASH); if (rc) this.patches.push(rc); }
  }

  // ---------------- powers: the hand of the player on the war ----------------
  paintGround(x: number, y: number, r: number, brush: string) {
    const rc = this.terrain.paint(x, y, r, brush);
    if (!rc) return false;
    this.patches.push(rc);
    for (let k = Math.floor((rc.y0 * CELL) / SC); k <= Math.floor((rc.y1 * CELL) / SC) && k < SH; k++)
      for (let m = Math.floor((rc.x0 * CELL) / SC); m <= Math.floor((rc.x1 * CELL) / SC) && m < SW; m++) this.fuel[k * SW + m] = -1;
    // anyone standing where deep water or a wall now is gets out of the way, or drowns
    let drowned = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive(i)) continue;
      const dx = this.x[i] - x, dy = this.y[i] - y; if (dx * dx + dy * dy > (r + 2) * (r + 2)) continue;
      if (this.terrain.passable(this.x[i], this.y[i])) continue;
      const gt = this.terrain.ground(this.x[i], this.y[i]);
      if (gt === D.G_WATER && this.rng.chance(TYPES[this.type[i]].mounted ? 0.5 : 0.35)) { this.die(i, -1, 'drowned'); drowned++; continue; }
      // step to the nearest dry ground
      for (let k = 1; k < 30; k++) { const a = k * 2.4, d = k * 0.8, nx = this.x[i] + Math.cos(a) * d, ny = this.y[i] + Math.sin(a) * d; if (this.terrain.passable(nx, ny)) { this.x[i] = nx; this.y[i] = ny; break; } }
    }
    if (drowned) this.addLog(-1, `${drowned} men are swept away and drown.`, true);
    for (const u of this.units) { u.path = []; u.pathI = 0; u.pathT = 0; }
    return true;
  }
  shell(x: number, y: number, power = 1) {
    // a heavy shell or a powder mine: men nearby are thrown down, the ground is torn up
    this.events.push({ k: 'boom', x, y, f: -Math.PI / 2, c: 0 });
    for (let k = 0; k < 8; k++) this.events.push({ k: 'graze', x: x + this.rng.gauss() * 3, y: y + this.rng.gauss() * 3, b: 1 });
    this.sound('cannon', x, y, 2); this.addSmoke(x, y, 0.9 * power);
    const R = 7 * power, n = this.query(x, y, R * 3);
    for (let q = 0; q < n; q++) {
      const i = this.qb[q], d = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (d < R && this.rng.chance(0.75 - d / R * 0.5)) this.hurt(i, 160 * (1 - d / (R * 1.4)), -1, 'shot');
      this.addStress(i, 0.25 * (1 - d / (R * 3)), D.C_GUNS); this.strange(i, 0.15);
      this.missileT[i] = this.t; this.units[this.unit[i]].gunFireT = this.t;
    }
    const cells: number[] = [];
    for (let dy = -R * 0.6; dy <= R * 0.6; dy += CELL) for (let dx = -R * 0.6; dx <= R * 0.6; dx += CELL) {
      if (dx * dx + dy * dy > R * R * 0.36) continue;
      const i = this.terrain.idx(x + dx, y + dy), gt = this.terrain.g[i];
      if (gt === D.G_WALL || gt === D.G_BRIDGE) cells.push(i);
      else if (gt !== D.G_WATER && gt !== D.G_ROCK && gt !== D.G_TRENCH) { cells.push(i); this.terrain.h[i] = Math.max(0, this.terrain.h[i] - 0.35); }
    }
    // a bridge hit squarely falls into the river; a wall is breached
    const br = cells.filter(i => this.terrain.g[i] === D.G_BRIDGE);
    const rest = cells.filter(i => this.terrain.g[i] !== D.G_BRIDGE);
    if (br.length) { const rc = this.terrain.setCells(br, D.G_WATER); if (rc) this.patches.push(rc); this.addLog(-1, 'The bridge is blown into the river!', true); this.paintGround(x, y, 0.1, 'water'); }
    if (rest.length) { if (rest.some(i => this.terrain.g[i] === D.G_WALL)) this.addLog(-1, 'The wall is breached!', true); const rc = this.terrain.setCells(rest, D.G_ROUGH); if (rc) this.patches.push(rc); }
    for (const u of this.units) { u.path = []; u.pathI = 0; u.pathT = 0; }
  }
  spawnLive(su: ScenUnit): Unit | null {
    const ti = D.TYPE_INDEX[su.k]; if (ti === undefined) return null;
    const T = TYPES[ti];
    let k = 1, name = '';
    do { name = `${T.plural} (reinforcements${k > 1 ? ' ' + roman(k) : ''})`; k++; } while (this.units.some(u => u.name === name) && k < 99);
    const mine = this.units.filter(u => u.side === su.side && u.state !== D.U_GONE).map(u => ({ side: u.side, k: u.t.key, x: u.mx, y: u.my }));
    const u = this.addUnit(su, ti, su.name || name, su.role ?? this.autoRole(su, mine), true);
    if (!u) return null;
    this.initialBySide[u.side] += 0;   // spawnUnit has already counted it
    this.addLog(u.side, `${u.name} arrive on the field.`, true);
    if (u.leader >= 0) this.think_(u.leader, 'We have marched all night to get here. Where do you want us?');
    return u;
  }
  removeUnit(uid: number) {
    const u = this.units[uid]; if (!u || u.state === D.U_GONE) return;
    for (const i of u.members) if (this.act[i] < D.A_DEAD) { this.act[i] = D.A_GONE; if (this.slot[i] >= 0) { u.grid[this.slot[i]] = -1; this.slot[i] = -1; } }
    if (u.members.includes(this.generals[u.side].agent)) { this.generals[u.side].dead = true; this.generals[u.side].deadT = this.t; }
    u.state = D.U_GONE; u.alive = 0; u.inForm = 0; u.leader = -1;
    for (const c of this.couriers) if (c.unit === uid) c.alive = false;
    this.addLog(u.side, `${u.name} is taken off the field.`, true);
  }
  inspire(uid: number) {
    const u = this.units[uid]; if (!u || u.state === D.U_GONE) return;
    for (const i of u.members) {
      if (!this.alive(i)) continue;
      this.stress[i] = 0; this.courage[i] = Math.min(1.6, this.courage[i] + 0.25); this.fatigue[i] *= 0.5;
      if (this.act[i] === D.A_FLEE || this.act[i] === D.A_SURRENDER) this.act[i] = D.A_RALLY;
      this.think_(i, 'Something has come over us. We will not run today.');
    }
    if (u.state === D.U_ROUTING || u.state === D.U_SHATTERED) { u.state = D.U_RALLYING; u.rallyX = u.mx; u.rallyY = u.my; }
    u.causes.fill(0);
    this.addLog(u.side, `${u.name} is filled with fresh courage.`, true);
  }
  panic(uid: number) {
    const u = this.units[uid]; if (!u || u.state === D.U_GONE) return;
    for (const i of u.members) if (this.alive(i)) { this.addStress(i, Math.max(0.6, this.courage[i] * 1.4), D.C_ROUT); this.think_(i, 'Something is wrong. Everyone is running. Run!'); }
    this.addLog(u.side, `Panic sweeps through ${u.name}.`, true);
  }
  killGeneral(side: number) {
    const g = this.generals[side], a = g.agent;
    if (a >= 0 && this.alive(a)) { this.die(a, -1, 'shot'); return true; }
    return false;
  }
  supply(side: number, full: boolean) {
    for (let i = 0; i < this.n; i++) {
      if (this.side[i] !== side || !this.alive(i)) continue;
      const T = TYPES[this.type[i]]; if (!T.ranged) continue;
      this.ammo[i] = full ? T.ranged.ammo : 0;
      if (!full) this.think_(i, 'No more cartridges are coming. The wagons were taken.');
    }
    this.addLog(side, full ? `Fresh ammunition reaches the ${D.CULTURES[this.cultures[side]].adj} army.` : `The ${D.CULTURES[this.cultures[side]].adj} supply train is cut. The ammunition is gone.`, true);
  }
  fatigueAll(side: number, v: number) {
    for (let i = 0; i < this.n; i++) if (this.side[i] === side && this.alive(i)) this.fatigue[i] = v;
    this.addLog(side, v > 0.5 ? `The ${D.CULTURES[this.cultures[side]].adj} army is exhausted.` : `The ${D.CULTURES[this.cultures[side]].adj} army is rested.`, true);
  }
  freeze(v: boolean) {
    this.terrain.setFrozen(v);
    for (const u of this.units) { u.path = []; u.pathI = 0; u.pathT = 0; }
    this.addLog(-1, v ? 'A hard frost: the rivers freeze and can be crossed on the ice.' : 'The ice breaks up.', true);
  }
  // Call it a day: night separates the armies, men drift back to their colours, and at dawn the battle can go on.
  nextDay() {
    this.day++; this.hour = 5.5; this.dusk = false; this.nightFight = false;
    let back = 0, deserted = 0, captured = 0;
    const rng = this.rng;
    for (const u of this.units) {
      if (u.state === D.U_GONE) continue;
      const list: number[] = [];
      for (const i of u.members) {
        const a = this.act[i];
        if (a >= D.A_DEAD) continue;
        if (a === D.A_SURRENDER) { this.act[i] = D.A_GONE; captured++; continue; }
        if (a === D.A_FLEE || a === D.A_RALLY) { if (rng.chance(0.62)) { back++; } else { this.act[i] = D.A_GONE; deserted++; continue; } }
        list.push(i);
      }
      // gone men come back too, if their unit still exists
      for (const i of u.members) if (this.act[i] === D.A_GONE && this.hp[i] > 0 && !list.includes(i) && rng.chance(0.25)) { list.push(i); back++; }
      if (!list.length) { u.state = D.U_GONE; u.alive = 0; continue; }
      for (const i of list) {
        this.act[i] = D.A_FORM; this.stress[i] *= 0.3; this.fatigue[i] = 0; this.hp[i] = Math.min(this.maxhp[i], this.hp[i] + this.maxhp[i] * 0.3);
        const T = TYPES[this.type[i]]; if (T.ranged) this.ammo[i] = T.ranged.ammo;
        this.vx[i] = this.vy[i] = 0; this.pose[i] = D.P_IDLE; this.think_(i, `Dawn, day ${this.day}. A cold night, little sleep. Back in the ranks.`);
      }
      // the armies draw apart in the dark
      let x = u.mx, y = u.my;
      for (let k = 0; k < 40; k++) {
        let close = false;
        for (const e of this.units) if (e.side !== u.side && e.state !== D.U_GONE && e.alive > 0 && Math.hypot(e.mx - x, e.my - y) < 110) { close = true; break; }
        if (!close) break;
        y += u.side === 0 ? 5 : -5; y = Math.max(8, Math.min(MAP_H - 8, y));
      }
      u.state = D.U_READY; u.routs = Math.max(0, u.routs - 1); u.causes.fill(0); u.prone = false; u.charging = false; u.limberT = 0;
      u.cx = x; u.cy = y; u.face = u.side === 0 ? -Math.PI / 2 : Math.PI / 2; u.goalFace = u.face;
      u.order = { kind: 'hold' }; u.path = []; u.pathI = 0; u.targetUnit = -1;
      if (u.t.forms && u.form === D.F_SQUARE) u.form = u.formPrev;
      for (const i of u.members) if (!list.includes(i) && this.slot[i] >= 0) { u.grid[this.slot[i]] = -1; this.slot[i] = -1; }
      assignSlots(this, u, list);
      for (const i of list) { const p = slotPos(this, u, this.slot[i], i); this.x[i] = p.x; this.y[i] = p.y; this.face[i] = u.face; }
      u.alive = list.length; u.inForm = list.length; u.mx = u.cx; u.my = u.cy;
      u.rallyX = u.cx; u.rallyY = u.side === 0 ? Math.min(MAP_H - 12, u.cy + 50) : Math.max(12, u.cy - 50);
      if (u.leader >= 0 && !list.includes(u.leader)) u.leader = -1;
      if (u.leader < 0) { const i = list[0]; u.leader = i; this.rank[i] = this.rank[i] === D.R_GENERAL ? D.R_GENERAL : D.R_OFFICER; }
      if (u.t.gun) this.placeGuns(u);
    }
    this.couriers = []; this.proj = [];
    this.smoke.fill(0);
    const active = this.generals.map(g => g.active);
    this.generals = [new General(this, 0), new General(this, 1)];
    this.generals.forEach((g, k) => { g.active = active[k]; });
    this.addLog(-1, `Dawn of day ${this.day}. In the night ${back} men found their way back to the colours, ${deserted} slipped away${captured ? ` and ${captured} prisoners were marched off` : ''}.`, true);
  }
  // End the battle here, by agreement or because the player says so
  forceEnd(reason: string) {
    if (this.ended) return;
    const e0 = this.effective(0) / Math.max(1, this.initialBySide[0]), e1 = this.effective(1) / Math.max(1, this.initialBySide[1]);
    this.winner = Math.abs(e0 - e1) < 0.1 ? -1 : e0 > e1 ? 0 : 1;
    this.ended = true; this.endReason = reason + (this.winner < 0 ? ' Neither side can claim the day.' : ` ${D.CULTURES[this.cultures[this.winner]].name} holds the stronger position.`);
    this.addLog(-1, this.endReason, true);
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
    const sight = this.rules2 ? this.sightRange() : 420;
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
        if (d > sight) continue;
        const th = e.t.mounted ? 2.4 : e.prone ? 0.5 : this.terrain.lowProfile(e.mx, e.my) ? 0.7 : 1.6;
        let vis = this.terrain.los(ox, oy, eye, e.mx, e.my, th);
        if (!vis && d < 160) {
          // try the closest soldier of that unit too
          let best = -1, bd = 1e9;
          for (const j of e.members) if (this.alive(j)) { const dd = (this.x[j] - ox) ** 2 + (this.y[j] - oy) ** 2; if (dd < bd) { bd = dd; best = j; } }
          if (best >= 0) vis = this.terrain.los(ox, oy, eye, this.x[best], this.y[best], th);
        }
        // a bank of powder smoke hides what is behind it, except close up
        if (vis && d > 35 && this.smokeSum(ox, oy, e.mx, e.my) > 2.6) vis = false;
        if (vis) { e.seen[u.side] = this.t; g.observe(e); }
      }
    }
    for (const u of this.units) { u.visible[0] = this.t - u.seen[0] < 1.6; u.visible[1] = this.t - u.seen[1] < 1.6; }
  }

  // ---------------- soldiers ----------------
  moveMul = 1; fatMul = 1;
  private stepAgents() {
    const T0 = TYPES;
    const W = this.wx; this.moveMul = W.move; this.fatMul = W.fatigue;
    for (let i = 0; i < this.n; i++) {
      const a = this.act[i];
      if (a >= D.A_DEAD) continue;
      const u = this.units[this.unit[i]], T = T0[this.type[i]];
      // a musket is reloaded standing in the ranks, not while running or fighting hand to hand
      const gp = T.ranged && D.isGunpowder(T.ranged.kind);
      this.cd[i] -= DT; this.poseT[i] += DT; this.think[i] -= DT; this.calmT[i] += DT;
      if (!gp || (a !== D.A_FLEE && a !== D.A_FIGHT && a !== D.A_RALLY)) this.rcd[i] -= DT;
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
        const rf = this.slot[i] >= 0 ? slotFace(u, this.slot[i]) : f;
        const dot = (dx * Math.cos(rf) + dy * Math.sin(rf)) / (d || 1);
        if (dot > 0.2 || d > 4) eFront++; else eSide++;
      }
      if (d < reach) inReach = true;
      if (TYPES[this.type[j]].mounted && d < 32 && (T.brace || u.form === D.F_SQUARE || u.atStakes)) {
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
    const gp = !!T.ranged && D.isGunpowder(T.ranged.kind);
    const rankOk = !gp || this.slot[i] < 0 || ((this.slot[i] / u.files) | 0) < (T.ranged!.fireRanks ?? 2);
    let faceOk = true;
    if (u.form === D.F_SQUARE && u.targetUnit >= 0 && this.slot[i] >= 0) {
      const tu = this.units[u.targetUnit];
      let df = Math.atan2(tu.my - y, tu.mx - x) - slotFace(u, this.slot[i]);
      while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      faceOk = Math.abs(df) < 1.05;               // each face of a square fires to its own front
    }
    const canShoot = !!T.ranged && this.ammo[i] > 0 && u.fireOk && u.targetUnit >= 0 && near > (gp ? 2.5 : 4) && rankOk && faceOk && !u.prone;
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
      if (best === D.A_BRACE) this.think_(i, u.form === D.F_SQUARE ? 'Horses! Kneel, bayonets out, hold the square.' : 'Horses coming at us. Plant the butt, points up.');
      else if (best === D.A_COVER) this.think_(i, 'Missiles falling. Shield up.');
      else if (best === D.A_FIGHT && nearJ >= 0) this.think_(i, `Engaging ${shortName(this.names[nearJ])}, a ${TYPES[this.type[nearJ]].name.toLowerCase()}.`);
      else if (best === D.A_SHOOT) this.think_(i, T.ranged!.kind === D.K_ARROW ? 'Nocking. Waiting for the call to loose.' : T.ranged!.kind === D.K_BOLT ? 'Crossbow wound and loaded. Waiting for the word.' : gp ? (u.atWill ? 'Firing as fast as I can load.' : 'Musket at the shoulder. Waiting for the word.') : 'In range. Throwing.');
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
      // horses will not run onto a braced wall of points, or into the bayonets of a square
      if (T.mounted && uj.braced && this.fighting(j) && d < 3.2 && this.act[j] !== D.A_FLEE) {
        const jf = slotFace(uj, this.slot[j]), ufx = Math.cos(jf), ufy = Math.sin(jf);
        if ((-dx * ufx - dy * ufy) / d > 0.45) {
          const push = (3.2 - d) / 3.2; sepX -= dx / d * push * 1.6; sepY -= dy / d * push * 1.6;
          // stakes: a horse driven onto them is gored
          if (uj.atStakes && d < 2.4 && Math.hypot(this.vx[i], this.vy[i]) > 2.5 && this.rng.chance(0.06)) {
            this.hurt(i, 34 * (1 - T.armor * 0.5), j);
            this.addStress(i, 0.05, D.C_PIKES);
            this.think_(i, 'My horse is on the stakes! It screams and rears.');
          }
        }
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
        if (!(a === D.A_FIGHT)) wantFace = (a === D.A_SHOOT && u.targetUnit >= 0) ? Math.atan2(this.units[u.targetUnit].my - y, this.units[u.targetUnit].mx - x) : (d > 4 && !u.halt ? Math.atan2(dy, dx) : slotFace(u, this.slot[i]));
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
        const free = freeSlot(u);
        if (free >= 0) { u.grid[free] = i; this.slot[i] = free; this.act[i] = D.A_FORM; this.stress[i] *= 0.8; this.think_(i, 'Back in the ranks.'); }
      }
    } else if (a === D.A_SURRENDER) { sp = 0; }

    // speed limits from terrain, slope, fatigue and wounds
    const terr = this.terrain.speedMul(x, y, T.mounted) * this.moveMul;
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
    if (dfat > 0) dfat *= this.fatMul;
    if (a === D.A_FIGHT) dfat += 0.002;
    this.fatigue[i] = Math.max(0, Math.min(1, fatigue + dfat * DT * 10 * 0.1));

    // pose for the renderer
    const p = this.pose[i];
    const transient = (p === D.P_ATTACK && this.poseT[i] < 0.45) || ((p === D.P_SHOOT || p === D.P_THROW) && this.poseT[i] < 0.7) || (p === D.P_HIT && this.poseT[i] < 0.3);
    if (!transient) {
      let np = D.P_IDLE;
      const gp = T.ranged && D.isGunpowder(T.ranged.kind);
      if (a === D.A_FLEE) np = D.P_FLEE;
      else if (a === D.A_SURRENDER) np = D.P_SURRENDER;
      else if (a === D.A_BRACE) np = D.P_BRACE;
      else if (a === D.A_COVER) np = D.P_COVER;
      else if (T.mounted && speed > T.run * 0.75) np = D.P_CHARGE;
      else if (gp && u.charging && speed > T.walk * 1.4) np = D.P_CHARGE;
      else if (u.prone && a === D.A_FORM && speed < 0.5) np = D.P_PRONE;
      else if (gp && a === D.A_SHOOT && this.rcd[i] > 0) np = D.P_RELOAD;
      else if (T.gun && this.slot[i] >= 0 && a === D.A_FORM) {
        const gn = u.guns[(this.slot[i] / T.gun.crew) | 0], since = this.t - (gn ? gn.fired : -99), c = this.slot[i] % T.gun.crew;
        if (since < 7 && c < 2) np = D.P_RELOAD; else if (speed > 0.35) np = D.P_WALK;
      }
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
    const flank = uj.form !== D.F_SQUARE && !uj.t.gun && ufd < 0.35;          // a square has no flank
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
    else if (Tj.mounted && u.form === D.F_SQUARE) p *= 1.3;
    if (T.mounted && !Tj.mounted) p *= 1.1;
    let dmg = T.meleeDmg * this.rng.range(0.7, 1.3);
    // charge impact
    const sp = Math.hypot(this.vx[i], this.vy[i]);
    if (sp > T.run * 0.85 && (T.mounted || u.charging)) {
      p = Math.min(0.95, p * (Tj.mounted ? Math.min(1.4, T.chargeMult) : T.chargeMult));
      dmg *= T.mounted ? (Tj.mounted ? 1.05 : 1.4) : 1.15;
      // the shock of a cavalry charge hits the whole block once, not with every lance
      if (T.mounted && !uj.braced && this.t - uj.shockT > 8) {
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
    if (D.isGunpowder(R.kind)) { this.fireMusket(i, u, T); return; }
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
    const sd = (R.spread * d * (1 + 0.8 * Math.min(1.2, this.stress[i] / Math.max(0.1, this.ceff[i])) + 0.4 * this.fatigue[i]) + 0.35) / (this.weather === 'clear' ? 1 : this.wx.bow) / (this.light() < 1 ? 0.4 + 0.6 * this.light() : 1);
    const ax = this.x[best] + this.vx[best] * flight * 0.8, ay = this.y[best] + this.vy[best] * flight * 0.8;
    const ux = (ax - this.x[i]) / d, uy = (ay - this.y[i]) / d;
    const along = this.rng.gauss() * sd * 1.4, across = this.rng.gauss() * sd;
    const tx = ax + ux * along - uy * across, ty = ay + uy * along + ux * across;
    this.proj.push({ x0: this.x[i], y0: this.y[i], x1: tx, y1: ty, t: 0, T: flight, kind: R.kind, side: this.side[i], dmg: R.dmg, shooter: i,
      peak: R.kind === D.K_ARROW ? Math.min(28, d * 0.2) : R.kind === D.K_BOLT ? Math.min(12, d * 0.08) : d * 0.13 });
    this.ammo[i]--;
    this.rcd[i] = R.interval * this.rng.range(0.85, 1.2) * (1 + 0.3 * this.fatigue[i]);
    this.pose[i] = D.isShaft(R.kind) ? D.P_SHOOT : D.P_THROW; this.poseT[i] = 0;
    this.face[i] = Math.atan2(ty - this.y[i], tx - this.x[i]);
    this.sound(R.kind === D.K_ARROW ? 'bow' : R.kind === D.K_BOLT ? 'xbow' : 'throw', this.x[i], this.y[i]);
    if (this.ammo[i] === 0) this.think_(i, R.kind === D.K_ARROW ? (T.stakes ? 'Last arrow gone. Out with the mallet.' : 'Quiver empty.') : R.kind === D.K_BOLT ? 'No bolts left.' : 'Out of javelins.');
  }

  // A musket or rifle shot, resolved at once: the ball is too fast to see. The chance to hit falls
  // with distance, smoke, fear and fatigue. A deep column, a square or a horse is hard to miss.
  private fireMusket(i: number, u: Unit, T: UType) {
    const R = T.ranged!;
    if (!u.atWill && u.volleyNow <= 0 && u.leaderless <= 0) return;      // wait for the word of command
    const tu = this.units[u.targetUnit];
    if (!tu || tu.alive === 0) return;
    let best = -1, bd = 1e9;
    for (let k = 0; k < 4; k++) {
      const j = tu.members[this.rng.int(tu.members.length)];
      if (!this.alive(j) || this.act[j] === D.A_SURRENDER) continue;
      const d = (this.x[j] - this.x[i]) ** 2 + (this.y[j] - this.y[i]) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    if (best < 0) return;
    const d = Math.sqrt(bd);
    if (d > R.range) return;
    const x = this.x[i], y = this.y[i], tx = this.x[best], ty = this.y[best];
    const Tt = TYPES[this.type[best]];
    const stressN = Math.min(1.2, this.stress[i] / Math.max(0.1, this.ceff[i]));
    const smoke = this.smokeLine(x, y, tx, ty);
    let p = R.acc! * Math.exp(-d / R.falloff!) * (0.55 + 0.8 * this.skill[i]) * (1 - 0.45 * Math.min(1, stressN)) * (1 - 0.3 * this.fatigue[i]) * (1 - 0.5 * Math.min(1, smoke));
    if (tu.form === D.F_SQUARE || tu.form === D.F_COLUMN || Tt.cls === 'pike') p *= 1.35;
    else if (Tt.mounted) p *= 1.25;
    else if (D.lightTroops(Tt.cls)) p *= 0.55;
    if (tu.prone && this.act[best] === D.A_FORM) p *= 0.35;
    if (this.rules2) p *= this.terrain.cover(tx, ty);
    else if (this.terrain.ground(tx, ty) === D.G_FOREST) p *= 0.6;
    const W = this.wx;
    if (W.powder < 1) p *= W.powder;
    const lt = this.light(); if (lt < 1) p *= 0.35 + 0.65 * lt;
    if (W.misfire > 0 && this.rng.next() < W.misfire) {
      // a flash in the pan: damp powder, the shot never leaves the barrel
      this.ammo[i]--; this.rcd[i] = R.interval * this.rng.range(0.9, 1.3); this.pose[i] = D.P_RELOAD; this.poseT[i] = 0;
      if (this.rng.chance(0.3)) this.think_(i, 'Misfire! The powder is wet.');
      return;
    }
    if (Tt.shield > 0 && this.act[best] !== D.A_FLEE) {
      const dot = ((x - tx) * Math.cos(this.face[best]) + (y - ty) * Math.sin(this.face[best])) / (d || 1);
      if (dot > 0.3) p *= 1 - 0.3 * Tt.shield * this.shieldMul[best];
    }
    this.ammo[i]--;
    this.rcd[i] = R.interval * this.rng.range(0.85, 1.2) * (1 + 0.35 * this.fatigue[i]) * (1 + 0.35 * Math.min(1, stressN));
    this.pose[i] = D.P_SHOOT; this.poseT[i] = 0;
    this.face[i] = Math.atan2(ty - y, tx - x);
    const fx = Math.cos(this.face[i]), fy = Math.sin(this.face[i]);
    if (this.events.length < 1500) this.events.push({ k: 'fire', x: x + fx * 1.1, y: y + fy * 1.1, f: this.face[i] });
    this.addSmoke(x + fx * 3, y + fy * 3, 0.035);
    this.sound(R.kind === D.K_RIFLE ? 'rifle' : 'musket', x, y);
    if (u.volleyNow > 0) u.volleyShots++;
    this.missileT[best] = this.t;
    this.addStress(best, 0.004, D.C_MUSKETRY);
    this.strange(best, 0.03);
    if (this.rng.next() < p) {
      if (u.volleyNow > 0) u.volleyHits++;
      this.hurt(best, R.dmg * this.rng.range(0.75, 1.25) * (1 - Tt.armor * 0.5), i, 'ball');
    }
    if (this.ammo[i] === 0) this.think_(i, 'Cartridge box empty.');
  }

  // Classical and Medieval soldiers have never heard a gun. The first volleys are terrifying; men get used to it.
  strange(j: number, v: number) {
    if (!D.preGunpowder(this.eras[this.side[j]])) return;
    const u = this.units[this.unit[j]];
    if (u.exposure === 0) {
      this.addLog(u.side, `${u.name} has never seen firearms. Thunder, smoke and men falling with no arrow in them: the ranks are terrified.`, true);
      if (u.leader >= 0 && this.alive(u.leader)) this.think_(u.leader, 'Thunder from their line and my men fall dead. What sorcery is this?');
    }
    u.exposure += v * 10;
    this.addStress(j, v / (1 + u.exposure * 0.04) * (TYPES[this.type[j]].mounted ? 1.6 : 1), D.C_STRANGE);
  }

  // ---------------- artillery ----------------
  private stepGuns() {
    for (const u of this.units) {
      const G = u.t.gun; if (!G || u.state === D.U_GONE) continue;
      this.placeGuns(u);
      // count the crew still serving each gun
      for (const gn of u.guns) gn.crew = 0;
      for (const i of u.members) {
        if (this.slot[i] < 0 || !this.fighting(i) || this.act[i] === D.A_FIGHT) continue;
        const gn = u.guns[(this.slot[i] / G.crew) | 0];
        if (gn && Math.hypot(this.x[i] - gn.x, this.y[i] - gn.y) < 7) gn.crew++;
      }
      if (u.broken || u.limbered || u.limberT > 0) continue;
      const tgt = u.gunTarget >= 0 ? this.units[u.gunTarget] : null;
      for (const gn of u.guns) {
        if (!gn.ok || gn.crew < 2) continue;
        if (gn.reload > 0) { gn.reload -= DT * Math.pow(gn.crew / G.crew, 0.8); continue; }
        if (!tgt || tgt.alive === 0 || tgt.state === D.U_GONE) continue;
        this.fireGun(u, gn, tgt);
        gn.reload = G.reload * this.rng.range(0.9, 1.15);
      }
    }
  }

  private fireGun(u: Unit, gn: Gun, e: Unit) {
    const G = u.t.gun!;
    let ax = e.mx, ay = e.my;
    for (let k = 0; k < 3; k++) { const j = e.members[this.rng.int(e.members.length)]; if (this.alive(j) && this.act[j] !== D.A_SURRENDER) { ax = this.x[j]; ay = this.y[j]; break; } }
    const D0 = Math.hypot(ax - gn.x, ay - gn.y) || 1, ang = Math.atan2(ay - gn.y, ax - gn.x);
    gn.face = ang; gn.fired = this.t;
    const canister = D0 < G.canister;
    const fx = Math.cos(ang), fy = Math.sin(ang);
    this.events.push({ k: 'boom', x: gn.x + fx * 2.2, y: gn.y + fy * 2.2, f: ang, c: canister ? 1 : 0 });
    this.addSmoke(gn.x + fx * 6, gn.y + fy * 6, 0.45);
    this.sound(canister ? 'canister' : 'cannon', gn.x, gn.y);
    const shooter = u.leader >= 0 && this.alive(u.leader) ? u.leader : -1;
    if (canister) { this.fireCanister(u, gn, ang, G.canister, shooter); return; }
    // round shot: the first graze lands short or long of the aim point, then the ball bounds on
    const sk = 1.4 - u.t.skill;
    const along = this.rng.gauss() * (0.05 * D0 + 3) * sk, across = this.rng.gauss() * (0.012 * D0 + 0.6) * sk;
    const gx = ax + fx * along - fy * across, gy = ay + fy * along + fx * across;
    const dir = Math.atan2(gy - gn.y, gx - gn.x), dx = Math.cos(dir), dy = Math.sin(dir);
    const graze = Math.hypot(gx - gn.x, gy - gn.y) - 2;
    const L = graze + 50 + this.rng.next() * 70;
    this.proj.push({ x0: gn.x + dx * 2, y0: gn.y + dy * 2, x1: gn.x + dx * (L + 2), y1: gn.y + dy * (L + 2), t: 0, T: L / BALL_SPEED, kind: D.K_BALL,
      side: u.side, dmg: G.dmg, shooter, peak: graze, s: 0, e: 1, g: graze });
    if (shooter >= 0 && this.rng.chance(0.2)) this.think_(shooter, `Round shot at ${e.name}, ${Math.round(D0)} m. ${along < -9 ? 'Short! Add elevation.' : along > 9 ? 'Over. Down a turn of the screw.' : 'Good line, right into them.'}`);
  }

  // Canister: a tin of musket balls that bursts at the muzzle. Each ball stops in the first man it meets.
  private fireCanister(u: Unit, gn: Gun, ang: number, reach: number, shooter: number) {
    const range = reach * 1.3, cand: number[] = [];
    for (const e of this.units) {
      if (e.side === u.side || e.state === D.U_GONE || e.alive === 0) continue;
      if (Math.hypot(e.mx - gn.x, e.my - gn.y) > range + 30) continue;
      for (const j of e.members) if (this.alive(j) && this.act[j] !== D.A_SURRENDER) cand.push(j);
    }
    for (let b = 0; b < 22; b++) {
      const a = ang + this.rng.gauss() * 0.075, bx = Math.cos(a), by = Math.sin(a);
      let hit = -1, ht = range;
      for (const j of cand) {
        const rx = this.x[j] - gn.x, ry = this.y[j] - gn.y, t = rx * bx + ry * by;
        if (t < 3 || t >= ht) continue;
        if (Math.abs(rx * by - ry * bx) < TYPES[this.type[j]].radius + 0.25) { ht = t; hit = j; }
      }
      if (hit >= 0 && this.alive(hit) && this.rng.next() < 0.6 * Math.exp(-ht / 85)) this.hurt(hit, 120 * this.rng.range(0.7, 1.2), shooter, 'canister');
    }
    const fx = Math.cos(ang), fy = Math.sin(ang);
    for (const j of cand) {
      if (!this.alive(j)) continue;
      const rx = this.x[j] - gn.x, ry = this.y[j] - gn.y, t = rx * fx + ry * fy;
      if (t < 3 || t > range || Math.abs(rx * fy - ry * fx) > 4 + t * 0.15) continue;
      this.addStress(j, 0.03, D.C_GUNS); this.strange(j, 0.08);
      this.missileT[j] = this.t; this.units[this.unit[j]].gunFireT = this.t;
    }
  }

  // A cannonball rolls through everything in its path: each man it strikes slows it a little.
  private stepBall(p: Projectile): boolean {
    const L = Math.hypot(p.x1 - p.x0, p.y1 - p.y0), ux = (p.x1 - p.x0) / L, uy = (p.y1 - p.y0) / L;
    const s0 = p.s!, s1 = Math.min(L, s0 + BALL_SPEED * DT), g = p.g!;
    p.t += DT;
    // a ball that meets a stone wall stops there, and enough of them open a breach
    if (this.rules2) for (let s = s0; s < s1; s += 1.5) {
      const bx = p.x0 + ux * s, by = p.y0 + uy * s;
      if (s > 8 && this.terrain.ground(bx, by) === D.G_WALL) {
        this.events.push({ k: 'graze', x: bx, y: by, b: 1 });
        if (this.rng.chance(0.07)) {
          const cells: number[] = [];
          for (let dy = -3; dy <= 3; dy += CELL) for (let dx = -3; dx <= 3; dx += CELL) { const i = this.terrain.idx(bx + dx, by + dy); if (this.terrain.g[i] === D.G_WALL) cells.push(i); }
          const rc = this.terrain.setCells(cells, D.G_ROUGH);
          if (rc) { this.patches.push(rc); this.addLog(p.side, 'Round shot has knocked a breach in the wall!', true); for (const u of this.units) { u.path = []; u.pathI = 0; u.pathT = 0; } }
        }
        return false;
      }
    }
    const mx = p.x0 + ux * (s0 + s1) / 2, my = p.y0 + uy * (s0 + s1) / 2;
    const n = this.query(mx, my, (s1 - s0) / 2 + 5);
    for (let k = 0; k < n && p.e! > 0.12; k++) {
      const j = this.qb[k];
      const rx = this.x[j] - p.x0, ry = this.y[j] - p.y0, t = rx * ux + ry * uy;
      if (t < s0 || t >= s1 || !this.alive(j)) continue;
      const perp = Math.abs(rx * uy - ry * ux), Tj = TYPES[this.type[j]];
      if (perp < 5) {
        this.addStress(j, 0.012, D.C_GUNS); this.strange(j, 0.06);
        this.missileT[j] = this.t; this.units[this.unit[j]].gunFireT = this.t;
      }
      if (perp < Tj.radius + 0.3 && t > 6 && this.act[j] !== D.A_SURRENDER) {
        const uj = this.units[this.unit[j]];
        let ph = t < g ? 0.92 : 0.6;                       // after the graze it may bound over a man
        if (this.rules2) ph *= Math.min(1, this.terrain.cover(this.x[j], this.y[j]) * 1.3);
        if (uj.prone && this.act[j] === D.A_FORM) ph *= t < g ? 0.2 : 0.6;
        if (this.rng.next() < ph) {
          this.hurt(j, p.dmg * p.e! * this.rng.range(0.8, 1.2), p.shooter, 'shot');
          p.e! -= Tj.mounted ? 0.32 : 0.2;
          if (this.rng.chance(0.3)) this.spark(this.x[j], this.y[j], 0);
        }
      }
    }
    // a ball passing through a battery can smash a gun carriage
    if (this.tick % 2 === 0) for (const u of this.units) {
      if (!u.t.gun || u.side === p.side) continue;
      for (const gn of u.guns) {
        if (!gn.ok) continue;
        const rx = gn.x - p.x0, ry = gn.y - p.y0, t = rx * ux + ry * uy;
        if (t > s0 - BALL_SPEED * DT && t < s1 && Math.abs(rx * uy - ry * ux) < 1.3 && this.rng.chance(0.12)) {
          gn.ok = false;
          this.addLog(u.side, `A round shot smashes a gun of ${u.name}.`);
          if (u.leader >= 0 && this.alive(u.leader)) this.think_(u.leader, 'A ball hit the carriage. That gun is out of the fight.');
        }
      }
    }
    if (s0 < g && s1 >= g) this.events.push({ k: 'graze', x: p.x0 + ux * g, y: p.y0 + uy * g, b: 1 });
    else if (s1 > g && Math.floor((s0 - g) / 26) !== Math.floor((s1 - g) / 26)) this.events.push({ k: 'graze', x: p.x0 + ux * s1, y: p.y0 + uy * s1, b: 0 });
    if (s1 > g) p.e! *= Math.exp(-(s1 - Math.max(s0, g)) / 75);
    p.s = s1;
    return s1 < L && p.e! > 0.12 && p.x0 + ux * s1 > -5 && p.x0 + ux * s1 < MAP_W + 5 && p.y0 + uy * s1 > -5 && p.y0 + uy * s1 < MAP_H + 5;
  }

  // ---------------- powder smoke ----------------
  smokeOn = false;
  addSmoke(x: number, y: number, v: number) {
    const cx = (x / SC) | 0, cy = (y / SC) | 0;
    if (cx < 0 || cy < 0 || cx >= SW || cy >= SH) return;
    const k = cy * SW + cx; this.smoke[k] = Math.min(4, this.smoke[k] + v); this.smokeOn = true;
  }
  smokeAt(x: number, y: number): number {
    const cx = (x / SC) | 0, cy = (y / SC) | 0;
    return cx < 0 || cy < 0 || cx >= SW || cy >= SH ? 0 : this.smoke[cy * SW + cx];
  }
  // average density along a line of fire, skipping the shooter's own cell
  smokeLine(x0: number, y0: number, x1: number, y1: number): number {
    if (!this.smokeOn) return 0;
    return (this.smokeAt(x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3) + this.smokeAt(x0 + (x1 - x0) * 0.55, y0 + (y1 - y0) * 0.55) + this.smokeAt(x0 + (x1 - x0) * 0.8, y0 + (y1 - y0) * 0.8)) / 3;
  }
  // total smoke a line of sight passes through, in cell-widths of density
  smokeSum(x0: number, y0: number, x1: number, y1: number): number {
    if (!this.smokeOn) return 0;
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L / SC);
    let sum = 0;
    for (let k = 1; k < n; k++) sum += this.smokeAt(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n);
    return sum;
  }
  // Smoke hangs for half a minute, drifts with the wind and spreads out
  private stepSmoke() {
    if (!this.smokeOn || this.tick % 5) return;
    const a = this.smoke, b = this.smoke2, ox = this.wind.x * 0.5 / SC, oy = this.wind.y * 0.5 / SC;
    const at = (cx: number, cy: number) => cx < 0 || cy < 0 || cx >= SW || cy >= SH ? 0 : a[cy * SW + cx];
    let tot = 0;
    for (let cy = 0; cy < SH; cy++) for (let cx = 0; cx < SW; cx++) {
      const sx = cx - ox, sy = cy - oy, ix = Math.floor(sx), iy = Math.floor(sy), tx = sx - ix, ty = sy - iy;
      const v = at(ix, iy) * (1 - tx) * (1 - ty) + at(ix + 1, iy) * tx * (1 - ty) + at(ix, iy + 1) * (1 - tx) * ty + at(ix + 1, iy + 1) * tx * ty;
      const nb = at(cx - 1, cy) + at(cx + 1, cy) + at(cx, cy - 1) + at(cx, cy + 1);
      const r = (v * 0.9 + nb * 0.025) * 0.976;
      b[cy * SW + cx] = r < 0.004 ? 0 : r; tot += r;
    }
    this.smoke.set(b);
    if (tot < 0.05) { this.smoke.fill(0); this.smokeOn = false; }
  }

  private stepProjectiles() {
    const keep: Projectile[] = [];
    for (const p of this.proj) {
      if (p.kind === D.K_BALL) { if (this.stepBall(p)) keep.push(p); continue; }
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
      if (hit >= 0 && this.rules2 && this.rng.next() > this.terrain.cover(this.x[hit], this.y[hit])) hit = -1;   // it struck the wall, the trench lip, a tree
      if (hit >= 0) {
        const Tj = TYPES[this.type[hit]];
        const ix = p.x0 - p.x1, iy = p.y0 - p.y1, il = Math.hypot(ix, iy) || 1;
        const dot = (ix * Math.cos(this.face[hit]) + iy * Math.sin(this.face[hit])) / il;
        let block = 0;
        if (dot > 0.3 && this.act[hit] !== D.A_FLEE) block = Math.min(0.92, Tj.shield * this.shieldMul[hit] * (this.act[hit] === D.A_COVER ? 1.5 : 1));
        if (p.kind === D.K_ARROW) block *= 0.95;
        else if (p.kind === D.K_BOLT) block *= 0.8;
        if (this.rng.next() < block) {
          if (p.kind === D.K_PILUM && this.shieldMul[hit] > 0.4) {
            this.shieldMul[hit] *= 0.45;
            this.think_(hit, 'A pilum stuck in my shield and bent. The shield is dead weight now.');
          }
          this.sound('shield', p.x1, p.y1);
          this.spark(this.x[hit], this.y[hit], 1);
        } else {
          this.hurt(hit, p.dmg * this.rng.range(0.75, 1.25) * (1 - Tj.armor * (p.kind === D.K_ARROW ? 0.85 : p.kind === D.K_BOLT ? 0.5 : 0.65)), p.shooter);
          if (this.side[hit] === p.side) this.think_(hit, 'Hit by our own side\'s missile!');
        }
      }
    }
    this.proj = keep;
  }

  hurt(j: number, dmg: number, by: number, how = '') {
    if (!this.alive(j)) return;
    this.hp[j] -= dmg;
    if (this.hp[j] <= 0) { this.die(j, by, how); return; }
    this.pose[j] = D.P_HIT; this.poseT[j] = 0;
    this.addStress(j, this.hp[j] < this.maxhp[j] * 0.4 ? 0.16 : 0.08, D.C_LOSSES);
    this.think_(j, this.hp[j] < this.maxhp[j] * 0.4 ? 'Badly wounded. Everything is going grey.' : how === 'ball' ? 'A musket ball hit me. Still on my feet.'
      : how === 'shot' || how === 'canister' ? 'Something tore past and knocked me down. I am hurt.' : by >= 0 ? `Wounded by ${shortName(this.names[by])}.` : 'Wounded.');
  }

  die(j: number, by: number, how = '') {
    const u = this.units[this.unit[j]];
    this.act[j] = D.A_DEAD; this.pose[j] = D.P_DEAD; this.poseT[j] = 0; this.hp[j] = 0;
    this.vx[j] = this.vy[j] = 0;
    if (this.slot[j] >= 0) { u.grid[this.slot[j]] = -1; this.slot[j] = -1; }
    this.events.push({ k: 'die', i: j });
    if (by >= 0) {
      this.kills[by]++;
      if (this.alive(by) && !how) this.think_(by, this.kills[by] === 1 ? `Killed ${shortName(this.names[j])}. My first.` : `Cut down ${shortName(this.names[j])}.`);
      else if (this.alive(by) && how === 'ball' && this.rng.chance(0.5)) this.think_(by, `Fired into ${u.name}. A man dropped.`);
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
        this.think_(q, how === 'shot' ? `A cannonball took ${shortName(this.bare[j])} beside me. We shared a tent.` : `Saw ${shortName(this.bare[j])} go down. We shared a tent.`);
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
      for (const q of u.members) if (this.alive(q)) { this.addStress(q, 0.12, D.C_LEADER); this.think_(q, `${shortName(this.bare[j])} is down! Who commands?`); }
    } else if (j === u.standard) {
      u.standard = -1;
      for (const q of u.members) if (this.alive(q)) { this.addStress(q, 0.07, D.C_LEADER); }
      if (this.eras[u.side] === 1 && u.t.cls === 'line') this.addLog(u.side, `${this.names[j]} of ${u.name} falls. Someone catches the ${D.CULTURES[u.t.culture].key === 'france' ? 'eagle' : 'colours'}.`);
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
    const c0 = D.CULTURES[this.cultures[0]], c1 = D.CULTURES[this.cultures[1]];
    if (e0 < 0.12 && e1 < 0.12) { /* handled above */ }
    else if (e0 < 0.12) { w = 1; why = `The ${c0.adj} army is broken.`; }
    else if (e1 < 0.12) { w = 0; why = `The ${c1.adj} army is broken.`; }
    else if (g[0].withdrawing && e0 < e1 && this.t - g[0].withdrawT > 40) { w = 1; why = `${c0.name} has withdrawn from the field.`; }
    else if (g[1].withdrawing && e1 < e0 && this.t - g[1].withdrawT > 40) { w = 0; why = `${c1.name} has withdrawn from the field.`; }
    else if (this.t > 20 * 60 && !this.dayCycle) { w = e0 >= e1 ? 0 : 1; why = 'Night falls on an undecided field.'; }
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
      seed: this.seed, map: this.terrain.kind, cultures: this.cultures, day: this.day, hour: this.hour,
      units: this.units.map(u => {
        let killed = 0, fled = 0, surrendered = 0, standing = 0;
        for (const i of u.members) { const a = this.act[i]; if (a === D.A_DEAD) killed++; else if (a === D.A_GONE || a === D.A_FLEE) fled++; else if (a === D.A_SURRENDER) surrendered++; else standing++; }
        return { id: u.id, ref: u.ref, name: u.name, side: u.side, k: u.t.key, initial: u.initial, killed, fled, surrendered, standing, broken: u.broken, kills: u.members.reduce((a, i) => a + this.kills[i], 0) };
      }),
    };
  }
}

export function orderText(w: World, o: Order, u?: Unit): string {
  const tn = o.target !== undefined && w.units[o.target] ? w.units[o.target].name : 'the enemy';
  switch (o.kind) {
    case 'attack':
      if (u && u.t.gun) return `Orders: bombard ${tn}.`;
      if (u && u.t.cls === 'line' && !o.charge) return `Orders: engage ${tn} with musketry.`;
      return `Orders: ${o.charge && u && u.t.cls === 'line' ? 'charge' : 'attack'} ${tn}${o.approach === 'flank' ? ' in the flank' : o.approach === 'rear' ? ' from behind' : ''}${o.charge && u && u.t.cls === 'line' ? ' with the bayonet' : ''}.`;
    case 'skirmish': return `Orders: harass ${tn} with missiles.`;
    case 'move': return o.run ? 'Orders: double time to a new position.' : 'Orders: march to a new position.';
    case 'withdraw': return 'Orders: fall back.';
    case 'pursue': return `Orders: run down ${tn}.`;
    default: return 'Orders: hold here.';
  }
}

export function roman(n: number) {
  const r: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let o = ''; for (const [v, c] of r) while (n >= v) { o += c; n -= v; } return o;
}
export function clockText(h: number) { const hh = Math.floor(((h % 24) + 24) % 24), mm = Math.floor((h % 1) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; }
