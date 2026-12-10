// The campaign: a war of months and years on a hex map. Armies march day by day through the
// seasons, eat what they carry or what the land gives, besiege towns, recruit, and meet in battles
// that are fought on the tactical table or decided by the dice. The rival is an AI that plans only
// from what its scouts have seen. Pure data and rules: no drawing, so it can run headless.
import * as D from '../sim/data';
import { TYPES, CULTURES } from '../sim/data';
import { Rng } from '../sim/rng';
import { armyFor } from '../sim/armies';
import { surname, greekCommander } from '../sim/names';
import type { Scenario, ScenUnit } from '../sim/world';

// ---------------- terrain ----------------
export const T_PLAIN = 0, T_FARM = 1, T_FOREST = 2, T_HILLS = 3, T_MOUNT = 4, T_MARSH = 5, T_SEA = 6, T_LAKE = 7;
export const TER_NAMES = ['Open plain', 'Farmland', 'Forest', 'Hills', 'Mountains', 'Marsh', 'Sea', 'Lake'];
const MOVE_H = [8, 8, 14, 13, 26, 20, 999, 999];           // hours of marching to cross a hex (about 10 km)
const FORAGE_T = [1, 1.6, 0.5, 0.6, 0.15, 0.35, 0, 0];
const DEF_T = [1, 1, 1.15, 1.25, 1.45, 1.1, 1, 1];          // how much the ground helps a defender
export const water = (t: number) => t === T_SEA || t === T_LAKE;

export interface Hex { t: number; h: number; river: boolean; road: boolean; town: number; owner: number; forage: number; coast: boolean }
export interface CUnit { id: string; k: string; name: string; str: number; exp: number }
export interface General { name: string; trait: string; skill: number }
export interface Army {
  id: number; side: number; name: string; hex: number; prog: number; path: number[]; units: CUnit[]; gen: General;
  food: number; morale: number; fatigue: number; forced: boolean; resting: boolean; siege: number; intent: string; dest: number;
}
export interface Town {
  id: number; name: string; hex: number; owner: number; size: number; walls: number; garrison: number; capital: boolean;
  food: number; siegeDays: number; queue: { k: string; days: number; side: number }[]; founder: number;
}
export interface Intel { hex: number; men: number; day: number; name: string }
export interface Faction { side: number; culture: number; gold: number; manpower: number; ai: boolean; intel: Record<string, Intel>; boldness: number; towns0: number }
export interface LogE { day: number; side: number; s: string; key: boolean }
export interface Pending { hex: number; att: number[]; def: number[]; town: number; attSide: number; defSide: number; kind: 'field' | 'assault' }
export interface BattleResult { winner: number; title: string; lines: string[]; losses: number[]; men: number[]; tactical: boolean; sides: number[] }
export interface Campaign {
  v: 1; seed: number; rs: number; W: number; H: number; hexes: Hex[]; towns: Town[]; armies: Army[]; factions: Faction[];
  day: number; hour: number; startYear: number; bc: boolean; weather: string; frozen: boolean; log: LogE[];
  pending: Pending | null; over: { winner: number; reason: string } | null; nextArmy: number; nextUnit: number; player: number;
  rivers: number[][]; roads: number[][]; autoBattles: boolean; fog: boolean; match: string; lastResult: BattleResult | null; version: number;
}

// ---------------- random numbers that save with the campaign ----------------
function rnd(c: Campaign) {
  let t = (c.rs = (c.rs + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (c: Campaign, a: number, b: number) => a + (b - a) * rnd(c);
const pick = <T>(c: Campaign, a: readonly T[]) => a[Math.floor(rnd(c) * a.length)];
const subRng = (c: Campaign) => new Rng((rnd(c) * 4294967296) >>> 0);

// ---------------- hex geometry (pointy-top, odd rows shifted right) ----------------
const NB_EVEN = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const NB_ODD = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];
export function neighbors(c: { W: number; H: number }, i: number): number[] {
  const q = i % c.W, r = (i / c.W) | 0, d = r & 1 ? NB_ODD : NB_EVEN, out: number[] = [];
  for (const [dq, dr] of d) { const nq = q + dq, nr = r + dr; if (nq >= 0 && nq < c.W && nr >= 0 && nr < c.H) out.push(nr * c.W + nq); }
  return out;
}
function cube(c: { W: number }, i: number) { const q = i % c.W, r = (i / c.W) | 0; const x = q - (r - (r & 1)) / 2; return [x, r, -x - r]; }
export function hexDist(c: { W: number }, a: number, b: number) { const A = cube(c, a), B = cube(c, b); return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2])); }
export const SQ3 = Math.sqrt(3);
export function hexCenter(c: { W: number }, i: number, s: number) { const q = i % c.W, r = (i / c.W) | 0; return { x: s * SQ3 * (q + 0.5 * (r & 1)) + s * SQ3 / 2, y: s * 1.5 * r + s }; }

// ---------------- calendar ----------------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const START_DOY = 90;                                     // the war starts on 1 April
export function dateOf(c: Campaign, day = c.day) {
  let doy = (START_DOY + day) % 365, m = 0;
  const years = Math.floor((START_DOY + day) / 365);
  while (doy >= MDAYS[m]) { doy -= MDAYS[m]; m++; }
  return { d: doy + 1, m, year: c.bc ? c.startYear - years : c.startYear + years, years };
}
export function dateText(c: Campaign, day = c.day) {
  const t = dateOf(c, day);
  return c.startYear === 0 ? `${t.d} ${MONTHS[t.m]}, year ${t.years + 1} of the war` : `${t.d} ${MONTHS[t.m]} ${t.year}${c.bc ? ' BC' : ''}`;
}
export function season(c: Campaign) { const m = dateOf(c).m; return m === 11 || m < 2 ? 3 : m < 5 ? 0 : m < 8 ? 1 : 2; }
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// ---------------- names ----------------
const TOWN_PARTS: [string[], string[]][] = [
  [['Aquil', 'Brund', 'Capu', 'Ver', 'Arim', 'Faven', 'Tarrac', 'Luc', 'Mutin', 'Placent', 'Cremon', 'Ancon', 'Spolet', 'Aesern', 'Venus', 'Sor', 'Allif', 'Calat', 'Fregell', 'Nucer', 'Teat', 'Lavin', 'Ardea', 'Cora'], ['ia', 'um', 'a', 'inum', 'entia', 'ona', 'ium', 'ae']],
  [['Pel', 'Aig', 'Ther', 'Amph', 'Edess', 'Beroi', 'Pyd', 'Olynth', 'Stag', 'Apoll', 'Herakl', 'Kassandr', 'Let', 'Miez', 'Alor', 'Akanth', 'Toron', 'Mend', 'Skion', 'Arg', 'Kyrrh', 'Gortyn'], ['a', 'os', 'ia', 'opolis', 'eia', 'on', 'ai', 'e']],
  [['Ash', 'Brad', 'Wick', 'Brom', 'Dun', 'Elm', 'Fen', 'Grant', 'Hart', 'King', 'Lang', 'Marl', 'Nor', 'Oak', 'Penn', 'Ross', 'Stam', 'Thorn', 'Wal', 'Wyn', 'Bel', 'Car', 'Mil', 'Sel', 'Hal', 'Bar'], ['ford', 'ham', 'ton', 'bury', 'wick', 'ley', 'field', 'by', 'minster', 'worth', 'stead', 'bridge', 'mouth', 'dale']],
  [['Beau', 'Mont', 'Roche', 'Val', 'Belle', 'Clair', 'Bourg', 'Ville', 'Fon', 'Mar', 'Bois', 'Pierre', 'Chau', 'Lan', 'Ver', 'Sau'], ['mont', 'fort', 'court', 'lieu', 'champ', 'val', 'ville', 'fleur', 'bois', 'pierre', 'roche', 'mur']],
];
const SAINTS = ['Denis', 'Martin', 'Rémy', 'Omer', 'Malo', 'Quentin', 'Avold', 'Florent', 'Junien', 'Gilles'];
const RIVERS_FR = ['Loire', 'Marne', 'Meuse', 'Somme', 'Oise', 'Aube', 'Saône', 'Yonne'];
function townName(c: Campaign, culture: number, used: Set<string>) {
  for (let k = 0; k < 40; k++) {
    let n: string;
    if (culture === 3 && rnd(c) < 0.25) n = rnd(c) < 0.5 ? `Saint-${pick(c, SAINTS)}` : `${pick(c, TOWN_PARTS[3][0])}${pick(c, TOWN_PARTS[3][1])}-sur-${pick(c, RIVERS_FR)}`;
    else n = pick(c, TOWN_PARTS[culture][0]) + pick(c, TOWN_PARTS[culture][1]);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return `Town ${used.size + 1}`;
}
const TRAITS = ['Bold', 'Cautious', 'Quartermaster', 'Inspiring', 'Cavalryman', 'Engineer'];
export const TRAIT_TIPS: Record<string, string> = {
  Bold: 'Attacks harder and takes risks.', Cautious: 'Fights well on the defence and rarely blunders.', Quartermaster: 'His army eats less and forages better.',
  Inspiring: 'His men recover their nerve quickly.', Cavalryman: 'His scouts see further.', Engineer: 'Takes towns by siege in half the time.',
};
function newGeneral(c: Campaign, culture: number): General {
  const r = subRng(c);
  const name = culture === 0 ? `${pick(c, ['Gaius', 'Lucius', 'Marcus', 'Publius', 'Quintus', 'Titus', 'Gnaeus'])} ${pick(c, ['Fabius', 'Cornelius', 'Claudius', 'Aemilius', 'Sempronius', 'Valerius', 'Junius', 'Licinius'])}`
    : culture === 1 ? greekCommander(r) : culture === 2 ? `General ${surname(r, 2)}` : `Maréchal ${surname(r, 3)}`;
  return { name, trait: pick(c, TRAITS), skill: 1 + Math.floor(rnd(c) * 5) };
}
function armyName(c: Campaign, side: number) {
  const cu = c.factions[side].culture, n = c.armies.filter(a => a.side === side).length + 1 + Math.floor(rnd(c) * 0);
  const ord = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][Math.min(9, n - 1)];
  return cu === 0 ? `${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Math.min(9, n - 1)]} Legion` : cu === 1 ? `${ord} Taxis` : cu === 2 ? `${ord} Division` : `${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Math.min(9, n - 1)]}e Corps`;
}

// ---------------- units and strength ----------------
export const unitMen = (u: { k: string; str: number }) => { const T = TYPES[D.TYPE_INDEX[u.k]]; return Math.round(T.files * T.ranks * u.str); };
export const armyMen = (a: Army) => a.units.reduce((s, u) => s + unitMen(u), 0);
export function unitCost(k: string) {
  const T = TYPES[D.TYPE_INDEX[k]];
  const gold = T.cls === 'cav' ? 110 : T.cls === 'art' ? 130 : T.cls === 'skirm' || T.cls === 'light' || T.cls === 'archer' ? 50 : T.cls === 'cmd' ? 999 : 70;
  const days = T.cls === 'cav' ? 18 : T.cls === 'art' ? 20 : 12;
  return { gold, men: T.files * T.ranks, days };
}
export const recruitable = (culture: number) => TYPES.filter(t => t.culture === culture && t.cls !== 'cmd');
function cls(k: string) { return TYPES[D.TYPE_INDEX[k]].cls; }
// fighting value of one man of this kind; guns count for their whole battery
function value(k: string) {
  const T = TYPES[D.TYPE_INDEX[k]];
  const v = T.cls === 'art' ? 9 : T.cls === 'cav' ? 1.6 : T.cls === 'heavy' || T.cls === 'pike' ? 1.15 : T.cls === 'line' ? 1.1 : T.cls === 'spear' ? 0.95 : T.cls === 'cmd' ? 0.5 : 0.8;
  return v * (CULTURES[T.culture].era === 1 ? 2.2 : 1);
}
export function power(c: Campaign, armies: Army[], garrison = 0, culture = -1) {
  let p = 0;
  for (const a of armies) {
    let s = 0;
    for (const u of a.units) s += unitMen(u) * value(u.k) * (1 + 0.25 * u.exp);
    const g = a.gen;
    p += s * (0.55 + 0.45 * a.morale) * (1 - 0.3 * a.fatigue) * (1 + 0.06 * g.skill) * (a.food <= 0 ? 0.75 : 1);
  }
  if (garrison > 0 && culture >= 0) p += garrison * 1.0 * (CULTURES[culture].era === 1 ? 2.2 : 1);
  return p;
}

// ---------------- making a campaign ----------------
export interface NewOpts { seed: number; cultures: number[]; player: number; size: 's' | 'm' | 'l'; match: string }
export function newCampaign(o: NewOpts): Campaign {
  const [W, H] = o.size === 's' ? [18, 13] : o.size === 'm' ? [24, 17] : [32, 22];
  const eras = o.cultures.map(k => CULTURES[k].era);
  const c: Campaign = {
    v: 1, seed: o.seed, rs: o.seed || 1, W, H, hexes: [], towns: [], armies: [], factions: [], day: 0, hour: 6,
    startYear: eras[0] !== eras[1] ? 0 : eras[0] === 0 ? 200 : 1812, bc: eras[0] === 0 && eras[1] === 0, weather: 'clear', frozen: false, log: [],
    pending: null, over: null, nextArmy: 1, nextUnit: 1, player: o.player, rivers: [], roads: [], autoBattles: false, fog: o.player >= 0, match: o.match, lastResult: null, version: 0,
  };
  for (let s = 0; s < 2; s++) c.factions.push({ side: s, culture: o.cultures[s], gold: 500, manpower: 2500, ai: o.player !== s, intel: {}, boldness: [0.55, 0.7, 0.4, 0.75][o.cultures[s]] ?? 0.5, towns0: 0 });
  genMap(c);
  genTowns(c);
  genRoads(c);
  genArmies(c);
  updateOwnership(c);
  c.factions.forEach(f => { f.towns0 = c.towns.filter(t => t.owner === f.side).length; });
  rollWeather(c);
  addLog(c, -1, `War is declared between ${CULTURES[o.cultures[0]].name} and ${CULTURES[o.cultures[1]].name}.`, true);
  return c;
}

// value noise for the land
function noise(c: Campaign, W: number, H: number, scale: number) {
  const gw = Math.ceil(W / scale) + 2, gh = Math.ceil(H / scale) + 2, g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rnd(c);
  return (x: number, y: number) => {
    const fx = x / scale, fy = y / scale, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], cc = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1];
    return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy;
  };
}
function genMap(c: Campaign) {
  const { W, H } = c;
  const n1 = noise(c, W, H, 5), n2 = noise(c, W, H, 2.5), m1 = noise(c, W, H, 4), f1 = noise(c, W, H, 3);
  // a coast on the west or east for some wars, mountains along one flank
  const coast = rnd(c) < 0.55 ? (rnd(c) < 0.5 ? -1 : 1) : 0;
  const ridge = rnd(c) < 0.5 ? -coast || 1 : 0;
  for (let i = 0; i < W * H; i++) {
    const q = i % W, r = (i / W) | 0;
    const ex = q / (W - 1);
    let h = 0.6 * n1(q, r) + 0.4 * n2(q, r);
    if (ridge) h += 0.28 * Math.max(0, ridge > 0 ? ex - 0.72 : 0.28 - ex) / 0.28;
    if (coast) { const d = coast < 0 ? ex : 1 - ex; h -= Math.max(0, 0.16 - d) * 3.2; }
    const m = m1(q, r), f = f1(q, r);
    let t = T_PLAIN;
    if (h < 0.18) t = coast ? T_SEA : T_LAKE;
    else if (h > 0.8) t = T_MOUNT;
    else if (h > 0.64) t = T_HILLS;
    else if (m > 0.68 && h < 0.42) t = T_MARSH;
    else if (f > 0.6) t = T_FOREST;
    c.hexes.push({ t, h, river: false, road: false, town: -1, owner: -1, forage: 1, coast: false });
  }
  // lakes inland stay small
  for (let i = 0; i < W * H; i++) if (c.hexes[i].t === T_LAKE && neighbors(c, i).filter(j => water(c.hexes[j].t)).length < 2) c.hexes[i].t = T_MARSH;
  for (let i = 0; i < W * H; i++) c.hexes[i].coast = !water(c.hexes[i].t) && neighbors(c, i).some(j => c.hexes[j].t === T_SEA);
  // rivers run downhill from the high ground to the sea, a lake or the edge of the map
  const sources = c.hexes.map((h, i) => ({ h, i })).filter(o => o.h.t === T_HILLS || o.h.t === T_MOUNT).sort(() => rnd(c) - 0.5);
  const nRivers = Math.max(1, Math.round(W * H / 160));
  for (const s of sources) {
    if (c.rivers.length >= nRivers) break;
    if (c.rivers.some(p => p.some(j => hexDist(c, j, s.i) < 4))) continue;
    const path = [s.i]; let cur = s.i;
    for (let k = 0; k < 60; k++) {
      const nb = neighbors(c, cur).filter(j => !path.includes(j));
      if (!nb.length) break;
      nb.sort((a, b) => (c.hexes[a].h + rnd(c) * 0.12) - (c.hexes[b].h + rnd(c) * 0.12));
      const nx = nb[0];
      path.push(nx); cur = nx;
      if (water(c.hexes[nx].t)) break;
      const q = nx % W, r = (nx / W) | 0;
      if (q === 0 || r === 0 || q === W - 1 || r === H - 1) break;
      if (c.hexes[nx].river) break;
    }
    if (path.length < 5) continue;
    c.rivers.push(path);
    for (const j of path) if (!water(c.hexes[j].t)) { c.hexes[j].river = true; if (c.hexes[j].t === T_MOUNT) c.hexes[j].t = T_HILLS; }
  }
}
function genTowns(c: Campaign) {
  const { W, H } = c;
  const used = new Set<string>();
  const per = Math.round(W * H / 60);
  for (let s = 0; s < 2; s++) {
    const cu = c.factions[s].culture;
    // side 0 holds the south, side 1 the north
    const rowOk = (r: number) => s === 0 ? r >= H * 0.55 : r <= H * 0.45;
    const land = (i: number) => { const h = c.hexes[i]; return !water(h.t) && h.t !== T_MOUNT && h.t !== T_MARSH && rowOk((i / W) | 0); };
    // the capital deep in the homeland, near the middle
    let best = -1, bs = -1e9;
    for (let i = 0; i < W * H; i++) {
      if (!land(i)) continue;
      const q = i % W, r = (i / W) | 0;
      const sc = -Math.abs(q - W / 2) * 0.7 - (s === 0 ? H - 2 - r : r - 1) * 1.2 + (c.hexes[i].river ? 1.5 : 0) + rnd(c);
      if (sc > bs) { bs = sc; best = i; }
    }
    const placed = [best];
    for (let k = 0; k < 400 && placed.length < per; k++) {
      const i = Math.floor(rnd(c) * W * H);
      if (!land(i) || placed.some(j => hexDist(c, i, j) < 3)) continue;
      placed.push(i);
    }
    placed.forEach((i, k) => {
      const size = k === 0 ? 3 : rnd(c) < 0.3 ? 2 : 1;
      const t: Town = { id: c.towns.length, name: townName(c, cu, used), hex: i, owner: s, size, walls: k === 0 ? 2 : size === 2 && rnd(c) < 0.6 ? 1 : 0,
        garrison: size * 220, capital: k === 0, food: 30 + size * 15, siegeDays: 0, queue: [], founder: s };
      c.towns.push(t); c.hexes[i].town = t.id;
      if (c.hexes[i].t === T_FOREST) c.hexes[i].t = T_PLAIN;
      for (const j of neighbors(c, i)) if (c.hexes[j].t === T_PLAIN && rnd(c) < 0.75) c.hexes[j].t = T_FARM;
    });
  }
}
// cost in hours for an army to enter hex b from hex a
export function moveCost(c: Campaign, a: number, b: number, cavOnly = false, ignoreSeason = false) {
  const hb = c.hexes[b], ha = c.hexes[a];
  if (water(hb.t)) return 1e9;
  let h = hb.road && ha.road ? 5 : MOVE_H[hb.t];
  if (hb.river && !ha.river && !(hb.road && ha.road) && !c.frozen) h += 6;
  if (!ignoreSeason) {
    const se = season(c);
    if (se === 3 && !(hb.road && ha.road)) h *= 1.3;
    if (c.weather === 'rain' || c.weather === 'storm') h *= 1.2;
    if (c.weather === 'snow') h *= 1.4;
  }
  return cavOnly ? h * 0.75 : h;
}
export function findPath(c: Campaign, from: number, to: number, cavOnly = false, avoid?: Set<number>): number[] | null {
  if (from === to) return [];
  if (water(c.hexes[to].t)) return null;
  const N = c.W * c.H, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  g[from] = 0;
  const open: number[] = [from];
  while (open.length) {
    let bi = 0, bf = Infinity;
    for (let k = 0; k < open.length; k++) { const f = g[open[k]] + hexDist(c, open[k], to) * 5; if (f < bf) { bf = f; bi = k; } }
    const cur = open[bi]; open.splice(bi, 1);
    if (cur === to) break;
    if (done[cur]) continue; done[cur] = 1;
    for (const nb of neighbors(c, cur)) {
      if (done[nb]) continue;
      let cost = moveCost(c, cur, nb, cavOnly, true);
      if (cost >= 1e8) continue;
      if (avoid && avoid.has(nb) && nb !== to) cost += 60;
      const ng = g[cur] + cost;
      if (ng < g[nb]) { g[nb] = ng; prev[nb] = cur; open.push(nb); }
    }
  }
  if (prev[to] < 0) return null;
  const path: number[] = [];
  for (let k = to; k !== from; k = prev[k]) path.push(k);
  return path.reverse();
}
function genRoads(c: Campaign) {
  const T = c.towns, done = new Set<string>();
  const link = (a: Town, b: Town) => {
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`; if (done.has(key)) return; done.add(key);
    const p = findPath(c, a.hex, b.hex); if (!p) return;
    const full = [a.hex, ...p];
    c.roads.push(full);
    for (const j of full) c.hexes[j].road = true;
  };
  for (const a of T) {
    const near = T.filter(b => b !== a).sort((x, y) => hexDist(c, a.hex, x.hex) - hexDist(c, a.hex, y.hex));
    near.slice(0, 2).forEach(b => link(a, b));
  }
  // a great road joins the two capitals
  const caps = T.filter(t => t.capital); if (caps.length === 2) link(caps[0], caps[1]);
}
function makeUnit(c: Campaign, k: string, name: string, str = 1, exp = 0): CUnit { return { id: `u${c.nextUnit++}`, k, name, str, exp }; }
export function newArmy(c: Campaign, side: number, hex: number, units: CUnit[], name?: string): Army {
  const a: Army = { id: c.nextArmy++, side, name: name || armyName(c, side), hex, prog: 0, path: [], units, gen: newGeneral(c, c.factions[side].culture),
    food: 15, morale: 0.85, fatigue: 0, forced: false, resting: false, siege: -1, intent: '', dest: -1 };
  c.armies.push(a);
  return a;
}
// the nation's standard order of battle, as a campaign army
export function standardUnits(c: Campaign, culture: number, half = false): CUnit[] {
  const list = armyFor(culture, subRng(c)).filter(d => TYPES[D.TYPE_INDEX[d.k]].cls !== 'cmd');
  const pickd = half ? list.filter((_, k) => k % 2 === 0) : list;
  return pickd.map(d => makeUnit(c, d.k, d.name, 1, half ? -0.2 : 0));
}
function genArmies(c: Campaign) {
  for (let s = 0; s < 2; s++) {
    const cu = c.factions[s].culture;
    const mine = c.towns.filter(t => t.owner === s);
    const cap = mine.find(t => t.capital)!;
    newArmy(c, s, cap.hex, standardUnits(c, cu));
    // a second, smaller corps at the town nearest the enemy
    const front = mine.filter(t => !t.capital).sort((a, b) => (s === 0 ? ((a.hex / c.W) | 0) - ((b.hex / c.W) | 0) : ((b.hex / c.W) | 0) - ((a.hex / c.W) | 0)))[0];
    if (front) newArmy(c, s, front.hex, standardUnits(c, cu, true));
  }
}
// every hex belongs to whoever holds the nearest town
export function updateOwnership(c: Campaign) {
  for (let i = 0; i < c.hexes.length; i++) {
    const h = c.hexes[i]; if (water(h.t)) { h.owner = -1; continue; }
    let best = -1, bd = 1e9;
    for (const t of c.towns) { const d = hexDist(c, i, t.hex) - t.size * 0.3; if (d < bd) { bd = d; best = t.owner; } }
    h.owner = best;
  }
  c.version++;
}

// ---------------- the log ----------------
export function addLog(c: Campaign, side: number, s: string, key = false) {
  c.log.push({ day: c.day, side, s, key });
  if (c.log.length > 400) c.log.splice(0, c.log.length - 400);
}

// ---------------- weather ----------------
function rollWeather(c: Campaign) {
  const se = season(c), m = dateOf(c).m, r = rnd(c);
  const table: [string, number][] = se === 3 ? [['snow', 0.32], ['overcast', 0.3], ['clear', 0.28], ['storm', 0.05], ['fog', 0.05]]
    : se === 1 ? [['clear', 0.52], ['heat', 0.2], ['storm', 0.1], ['overcast', 0.18]]
      : [['rain', 0.28], ['overcast', 0.3], ['clear', 0.32], ['fog', 0.1]];
  let acc = 0; c.weather = 'clear';
  for (const [k, p] of table) { acc += p; if (r < acc) { c.weather = k; break; } }
  const wasFrozen = c.frozen;
  c.frozen = (m === 0 || m === 1) ? (c.frozen ? rnd(c) < 0.9 : rnd(c) < 0.35) : false;
  if (c.frozen && !wasFrozen) addLog(c, -1, 'Hard frost: the rivers have frozen and can be crossed anywhere.');
  if (!c.frozen && wasFrozen) addLog(c, -1, 'The thaw: the rivers run again.');
}

// ---------------- what each side can see ----------------
export function visibility(c: Campaign, side: number): Uint8Array {
  const v = new Uint8Array(c.W * c.H);
  const mark = (i: number, r: number) => { for (let j = 0; j < v.length; j++) if (!v[j] && hexDist(c, i, j) <= r) v[j] = 1; };
  for (const a of c.armies) if (a.side === side) {
    const cav = a.units.filter(u => cls(u.k) === 'cav').length;
    mark(a.hex, 2 + (cav >= 2 ? 1 : 0) + (a.gen.trait === 'Cavalryman' ? 1 : 0) - (c.weather === 'fog' ? 1 : 0));
  }
  for (const t of c.towns) if (t.owner === side) mark(t.hex, 1);
  return v;
}
function updateIntel(c: Campaign) {
  for (const f of c.factions) {
    const v = visibility(c, f.side);
    for (const a of c.armies) if (a.side !== f.side && v[a.hex]) f.intel[a.id] = { hex: a.hex, men: armyMen(a), day: c.day + c.hour / 24, name: a.name };
    for (const id of Object.keys(f.intel)) {
      const it = f.intel[id], a = c.armies.find(x => x.id === +id);
      if (!a) { delete f.intel[id]; continue; }
      if (v[it.hex] && a.hex !== it.hex && !v[a.hex]) delete f.intel[id];       // we look and they have gone
      else if (c.day - it.day > 20) delete f.intel[id];
    }
  }
}

// ---------------- time ----------------
const marching = (c: Campaign, a: Army) => a.forced ? c.hour >= 5 && c.hour < 21 : c.hour >= 7 && c.hour < 18;
export const marchHours = (a: Army) => a.forced ? 16 : 11;
export function armyAt(c: Campaign, hex: number, side?: number) { return c.armies.filter(a => a.hex === hex && (side === undefined || a.side === side)); }
export const cavOnly = (a: Army) => a.units.length > 0 && a.units.every(u => cls(u.k) === 'cav');

/** One hour of the war. Stops (returns false) when a battle needs deciding or the war is over. */
export function stepHour(c: Campaign): boolean {
  if (c.pending || c.over) return false;
  c.hour++;
  if (c.hour >= 24) { c.hour = 0; c.day++; daily(c); if (c.over) return false; }
  if (c.hour === 6) for (const f of c.factions) if (f.ai) aiPlan(c, f.side);
  for (const a of c.armies.slice()) {
    if (c.pending) break;
    if (a.siege >= 0 || a.resting || !a.path.length) { a.fatigue = Math.max(0, a.fatigue - 0.006); continue; }
    if (!marching(c, a)) { a.fatigue = Math.max(0, a.fatigue - 0.008); continue; }
    const next = a.path[0];
    const cost = moveCost(c, a.hex, next, cavOnly(a));
    if (cost >= 1e8) { a.path = []; continue; }
    a.prog += 1 / cost;
    a.fatigue = Math.min(1, a.fatigue + (a.forced ? 0.012 : 0.0035));
    if (a.prog >= 1) enterHex(c, a, next);
  }
  if (c.hour % 3 === 0) updateIntel(c);
  return !c.pending;
}

function enterHex(c: Campaign, a: Army, next: number) {
  const foes = armyAt(c, next).filter(e => e.side !== a.side);
  if (foes.length) {
    // the enemy stands in the way: they may slip away if they are weak, otherwise battle
    a.prog = 0.95;
    if (tryEvade(c, foes, a)) { enterHex(c, a, next); return; }
    c.pending = { hex: next, att: [a.id, ...armyAt(c, a.hex, a.side).filter(x => x !== a && x.path[0] === next).map(x => x.id)], def: foes.map(f => f.id), town: c.hexes[next].town, attSide: a.side, defSide: foes[0].side, kind: 'field' };
    return;
  }
  a.hex = next; a.path.shift(); a.prog = 0;
  const ti = c.hexes[next].town;
  if (ti >= 0) {
    const t = c.towns[ti];
    if (t.owner !== a.side) {
      if (t.garrison < 30 && t.walls === 0) capture(c, t, a.side, `${a.name} marches into ${t.name} unopposed.`);
      else { a.path = []; a.siege = t.id; t.siegeDays = 0; addLog(c, a.side, `${a.name} lays siege to ${t.name}.`, true); }
    }
  }
  if (!a.path.length) a.dest = -1;
}
// an outmatched AI army avoids battle in the open if it can step aside
function tryEvade(c: Campaign, foes: Army[], att: Army): boolean {
  const f = c.factions[foes[0].side];
  if (!f.ai) return false;
  if (c.hexes[foes[0].hex].town >= 0 && c.towns[c.hexes[foes[0].hex].town].owner === foes[0].side) return false;
  const odds = power(c, foes) / Math.max(1, power(c, [att]));
  if (odds > 0.6) return false;
  const away = neighbors(c, foes[0].hex).filter(j => !water(c.hexes[j].t) && j !== att.hex && !c.armies.some(x => x.hex === j && x.side !== f.side))
    .sort((p, q) => hexDist(c, q, att.hex) - hexDist(c, p, att.hex) + (c.hexes[q].owner === f.side ? 1 : 0) - (c.hexes[p].owner === f.side ? 1 : 0));
  if (!away.length || rnd(c) < 0.25) return false;
  for (const e of foes) { e.hex = away[0]; e.path = []; e.siege = -1; e.morale = Math.max(0.1, e.morale - 0.05); for (const u of e.units) u.str *= 0.98; }
  addLog(c, f.side, `${foes.map(e => e.name).join(' and ')} slip away rather than fight.`);
  return true;
}

export function capture(c: Campaign, t: Town, side: number, why: string) {
  const was = t.owner;
  t.owner = side; t.garrison = 40; t.siegeDays = 0; t.queue = []; t.food = 20 + t.size * 10;
  for (const a of c.armies) if (a.siege === t.id) a.siege = -1;
  addLog(c, side, why + (t.capital ? ` The ${CULTURES[c.factions[was].culture].adj} capital has fallen!` : ''), true);
  updateOwnership(c);
  checkVictory(c);
}
function checkVictory(c: Campaign) {
  if (c.over) return;
  for (let s = 0; s < 2; s++) {
    const o = 1 - s;
    const capLost = c.towns.some(t => t.capital && t.founder === o && t.owner === s);
    const noTowns = !c.towns.some(t => t.owner === o);
    if (capLost || noTowns) {
      c.over = { winner: s, reason: capLost ? `${CULTURES[c.factions[s].culture].name} has taken the enemy capital. ${CULTURES[c.factions[o].culture].name} sues for peace.` : `${CULTURES[c.factions[o].culture].name} has no towns left.` };
      addLog(c, s, c.over.reason, true);
      return;
    }
  }
}

function daily(c: Campaign) {
  const dt = dateOf(c), se = season(c);
  rollWeather(c);
  if (dt.d === 1) monthly(c);
  if (dt.d === 1 && dt.m === 11) addLog(c, -1, 'Winter sets in. Armies in the field will suffer; the roads turn to mud.', true);
  if (dt.d === 1 && dt.m === 2) addLog(c, -1, 'Spring: the campaigning season begins.', true);
  // armies: food, foraging, the weather, morale and rest
  for (const a of c.armies.slice()) {
    const h = c.hexes[a.hex], men = armyMen(a);
    const home = h.owner === a.side && !c.towns.some(t => t.owner !== a.side && hexDist(c, t.hex, a.hex) === 0);
    const inTown = h.town >= 0 && c.towns[h.town].owner === a.side;
    const qm = a.gen.trait === 'Quartermaster' ? 1.4 : 1;
    if (home) a.food = Math.min(20, a.food + 5);
    else {
      const sf = [0.6, 1, 1.2, 0.1][se];
      const got = h.forage * FORAGE_T[h.t] * sf * qm * 4000 / Math.max(500, men);
      if (got >= 1) { h.forage = Math.max(0, h.forage - 0.3); a.food = Math.min(20, a.food + 0.3); }
      else { a.food = Math.max(0, a.food - (1 - got) / qm); h.forage = Math.max(0, h.forage - 0.15); }
    }
    let loss = 0;
    if (a.food <= 0) { loss += 0.025; a.morale = Math.max(0.05, a.morale - 0.06); if (dt.d % 5 === 0) addLog(c, a.side, `${a.name} is starving. Men are deserting to find food.`, true); }
    if (se === 3 && !inTown) loss += h.t === T_MOUNT ? 0.015 : c.weather === 'snow' ? 0.008 : 0.004;
    if (a.morale < 0.25) loss += 0.008;
    if (loss) for (const u of a.units) u.str = Math.max(0, u.str * (1 - loss * rr(c, 0.6, 1.4)));
    // the wounded come back and drafts arrive while the army rests at home
    if (inTown && a.resting) {
      const f = c.factions[a.side];
      for (const u of a.units) if (u.str < 1 && f.manpower > 20) { const add = Math.min(1 - u.str, 0.02); const m = Math.round(add * unitMen({ k: u.k, str: 1 })); if (f.manpower >= m) { u.str += add; f.manpower -= m; } }
    }
    const rest = a.resting || !a.path.length;
    a.morale = Math.min(1, a.morale + (a.food > 0 ? (a.gen.trait === 'Inspiring' ? 0.03 : 0.015) + (rest ? 0.01 : 0) : 0));
    if (rest) a.fatigue = Math.max(0, a.fatigue - 0.15);
    a.units = mergeWeak(a.units);
    if (!a.units.length || armyMen(a) < 40) { removeArmy(c, a, `${a.name} has melted away.`); continue; }
    // sieges
    if (a.siege >= 0) {
      const t = c.towns[a.siege];
      if (!t || t.hex !== a.hex || t.owner === a.side) { a.siege = -1; continue; }
      t.siegeDays += a.gen.trait === 'Engineer' ? 2 : 1;
      t.food -= 1 + (men > 3000 ? 0.5 : 0);
      t.garrison = Math.max(0, Math.round(t.garrison * 0.99));
      const holds = 6 + t.walls * 12 + t.size * 3;
      if (t.food <= 0 || t.siegeDays >= holds) capture(c, t, a.side, `${t.name} surrenders to ${a.name} after ${t.siegeDays} days of siege.`);
    }
  }
  // towns: militia, food, recruits
  for (const t of c.towns) {
    const besieged = c.armies.some(a => a.siege === t.id);
    if (!besieged) { t.garrison = Math.min(t.size * 300 + t.walls * 100, t.garrison + t.size * 4); t.food = Math.min(30 + t.size * 15, t.food + 2); t.siegeDays = 0; }
    for (const q of t.queue) if (!besieged) q.days--;
    const ready = t.queue.filter(q => q.days <= 0);
    t.queue = t.queue.filter(q => q.days > 0);
    for (const q of ready) {
      if (q.side !== t.owner) continue;
      const T = TYPES[D.TYPE_INDEX[q.k]];
      const u = makeUnit(c, q.k, `${T.plural} of ${t.name}`, 1, -0.3);
      const here = armyAt(c, t.hex, t.owner)[0];
      if (here) here.units.push(u); else newArmy(c, t.owner, t.hex, [u]);
      addLog(c, t.owner, `New ${T.plural.toLowerCase()} are ready at ${t.name}.`);
    }
  }
  // the land recovers slowly
  if (dt.d % 10 === 0) for (const h of c.hexes) h.forage = Math.min(1, h.forage + 0.12);
  checkVictory(c);
}
function monthly(c: Campaign) {
  for (const f of c.factions) {
    const towns = c.towns.filter(t => t.owner === f.side);
    const income = towns.reduce((s, t) => s + t.size * 40 + (c.hexes[t.hex].road ? 10 : 0), 0);
    const men = c.armies.filter(a => a.side === f.side).reduce((s, a) => s + armyMen(a), 0);
    const upkeep = Math.round(men * 0.05);
    f.gold += income - upkeep;
    f.manpower += towns.reduce((s, t) => s + t.size * 220, 0);
    if (f.gold < 0) { f.gold = 0; for (const a of c.armies) if (a.side === f.side) a.morale = Math.max(0.1, a.morale - 0.12); addLog(c, f.side, `The ${CULTURES[f.culture].adj} treasury is empty. The men go unpaid.`, true); }
  }
  if (c.factions.some(f => f.ai)) for (const f of c.factions) if (f.ai) aiRecruit(c, f.side);
}
function mergeWeak(units: CUnit[]) {
  const out: CUnit[] = [];
  for (const u of units) {
    if (u.str < 0.04) continue;
    if (u.str < 0.3) { const m = out.find(o => o.k === u.k && o.str + u.str <= 1.02); if (m) { m.exp = (m.exp * m.str + u.exp * u.str) / (m.str + u.str); m.str = Math.min(1, m.str + u.str); continue; } }
    out.push(u);
  }
  return out;
}
function removeArmy(c: Campaign, a: Army, why: string) {
  c.armies = c.armies.filter(x => x !== a);
  for (const f of c.factions) delete f.intel[a.id];
  addLog(c, a.side, why, true);
}

// ---------------- orders ----------------
export function orderMarch(c: Campaign, a: Army, to: number): boolean {
  const p = findPath(c, a.hex, to, cavOnly(a));
  if (!p) return false;
  a.path = p; a.dest = to; a.resting = false; a.prog = 0;
  if (a.siege >= 0 && p.length) { addLog(c, a.side, `${a.name} lifts the siege of ${c.towns[a.siege].name}.`); a.siege = -1; }
  return true;
}
export function etaDays(c: Campaign, a: Army, path: number[]) {
  let h = 0, from = a.hex;
  for (const j of path) { h += moveCost(c, from, j, cavOnly(a)); from = j; }
  return h / marchHours(a);
}
export function splitArmy(c: Campaign, a: Army): Army | null {
  if (a.units.length < 2) return null;
  const give = a.units.filter((_, k) => k % 2 === 1);
  a.units = a.units.filter((_, k) => k % 2 === 0);
  const b = newArmy(c, a.side, a.hex, give);
  b.food = a.food; b.morale = a.morale; b.fatigue = a.fatigue;
  return b;
}
export function mergeArmies(c: Campaign, into: Army, other: Army) {
  if (into.hex !== other.hex || into.side !== other.side) return;
  into.units.push(...other.units);
  into.food = Math.min(into.food, other.food); into.morale = (into.morale + other.morale) / 2;
  c.armies = c.armies.filter(x => x !== other);
}
export function recruit(c: Campaign, t: Town, k: string): string | null {
  const f = c.factions[t.owner], cost = unitCost(k);
  if (c.armies.some(a => a.siege === t.id)) return 'The town is under siege.';
  if (f.gold < cost.gold) return 'Not enough gold.';
  if (f.manpower < cost.men) return 'Not enough men to recruit.';
  if (t.queue.length >= t.size + 2) return 'This town is already training as many regiments as it can.';
  f.gold -= cost.gold; f.manpower -= cost.men;
  t.queue.push({ k, days: cost.days, side: t.owner });
  return null;
}
export function buildWalls(c: Campaign, t: Town): string | null {
  const f = c.factions[t.owner], cost = 220 * (t.walls + 1);
  if (t.walls >= 2) return 'The walls are as strong as they can be.';
  if (f.gold < cost) return `Walls cost ${cost} gold.`;
  f.gold -= cost; t.walls++; addLog(c, t.owner, `${t.name} is fortified.`);
  return null;
}
export function assault(c: Campaign, a: Army): boolean {
  if (a.siege < 0) return false;
  const t = c.towns[a.siege];
  c.pending = { hex: t.hex, att: armyAt(c, t.hex, a.side).map(x => x.id), def: [], town: t.id, attSide: a.side, defSide: t.owner, kind: 'assault' };
  return true;
}

// ---------------- the rival general ----------------
function aiPlan(c: Campaign, side: number) {
  const f = c.factions[side], o = 1 - side;
  const mine = c.armies.filter(a => a.side === side);
  const known = Object.entries(f.intel).map(([id, it]) => ({ id: +id, ...it })).filter(k => c.day - k.day < 6);
  const myTowns = c.towns.filter(t => t.owner === side), theirTowns = c.towns.filter(t => t.owner === o);
  const winter = season(c) === 3;
  const used = new Set<number>();
  // 1. threats to our towns: send the nearest army strong enough to meet them
  for (const e of known) {
    const threatened = myTowns.filter(t => hexDist(c, t.hex, e.hex) <= 3 && e.men > t.garrison * 1.5).sort((p, q) => q.size - p.size)[0];
    if (!threatened) continue;
    const cand = mine.filter(a => !used.has(a.id) && armyMen(a) > e.men * (0.9 - f.boldness * 0.3)).sort((p, q) => hexDist(c, p.hex, e.hex) - hexDist(c, q.hex, e.hex))[0];
    if (cand) { used.add(cand.id); if (cand.dest !== e.hex) orderMarch(c, cand, e.hex); cand.intent = `Marching to meet ${e.name} before it reaches ${threatened.name}.`; }
  }
  for (const a of mine) {
    if (used.has(a.id)) continue;
    const men = armyMen(a);
    const near = (h: number) => hexDist(c, a.hex, h);
    // a siege goes on unless a stronger enemy is coming
    if (a.siege >= 0) {
      const t = c.towns[a.siege];
      const danger = known.find(e => near(e.hex) <= 3 && e.men > men * 1.1);
      if (danger) { const home = myTowns.sort((p, q) => near(p.hex) - near(q.hex))[0]; if (home) orderMarch(c, a, home.hex); a.intent = `Abandoning the siege of ${t.name}: ${danger.name} is too strong.`; continue; }
      if (men > t.garrison * (2.6 - f.boldness) * (1 + 0.6 * t.walls) && t.siegeDays >= 3 && !c.pending) { assault(c, a); a.intent = `Storming ${t.name}.`; if (c.pending) return; }
      a.intent = `Besieging ${t.name}, day ${t.siegeDays}.`;
      continue;
    }
    // hungry in enemy country: go home
    if (a.food < 4 && c.hexes[a.hex].owner !== side) {
      const home = myTowns.slice().sort((p, q) => near(p.hex) - near(q.hex))[0];
      if (home && a.dest !== home.hex) orderMarch(c, a, home.hex); a.intent = 'Falling back to find food.'; continue;
    }
    // small armies join the main army
    const bigger = mine.filter(b => b !== a && armyMen(b) > men && near(b.hex) <= 14).sort((p, q) => near(p.hex) - near(q.hex))[0];
    if (bigger && men < 1600 && near(bigger.hex) <= (men < 1000 ? 14 : 5) && !(winter && f.boldness < 0.7)) {
      if (a.hex === bigger.hex) { mergeArmies(c, bigger, a); continue; }
      if (a.dest !== bigger.hex) orderMarch(c, a, bigger.hex); a.intent = `Joining ${bigger.name}.`; continue;
    }
    // tired, small or winter: rest in a town
    const weak = men < 900 || a.morale < 0.4;
    if ((winter && f.boldness < 0.7) || weak) {
      const home = myTowns.slice().sort((p, q) => near(p.hex) - near(q.hex))[0];
      if (home) {
        if (a.hex === home.hex) { a.resting = true; a.path = []; a.intent = winter ? `In winter quarters at ${home.name}.` : `Resting and refitting at ${home.name}.`; }
        else if (a.dest !== home.hex) { orderMarch(c, a, home.hex); a.intent = winter ? 'Going into winter quarters.' : 'Going back to refit.'; }
        continue;
      }
    }
    // a known enemy army we can beat
    const prey = known.filter(e => near(e.hex) <= 9 && men > e.men * (1.35 - f.boldness * 0.4)).sort((p, q) => near(p.hex) - near(q.hex))[0];
    if (prey) { if (a.dest !== prey.hex) orderMarch(c, a, prey.hex); a.intent = `Hunting ${prey.name}, last seen ${Math.max(0, Math.round(c.day - prey.day))} days ago.`; a.resting = false; continue; }
    // otherwise take the most valuable town we can reach and hold
    const target = theirTowns.map(t => ({ t, sc: (t.size * 3 + (t.capital ? 6 : 0)) / (1 + near(t.hex)) - t.walls * 0.4 - t.garrison / 800 + (known.some(e => hexDist(c, e.hex, t.hex) <= 2 && e.men > men) ? -5 : 0) }))
      .sort((p, q) => q.sc - p.sc)[0];
    if (target && (men > 1500 || target.t.garrison < men / 2)) {
      if (a.dest !== target.t.hex) orderMarch(c, a, target.t.hex);
      a.intent = `Marching on ${target.t.name}.`; a.resting = false; continue;
    }
    a.intent = 'Holding and waiting for news from the scouts.';
  }
}
function aiRecruit(c: Campaign, side: number) {
  const f = c.factions[side];
  const towns = c.towns.filter(t => t.owner === side && !c.armies.some(a => a.siege === t.id)).sort((a, b) => b.size - a.size);
  const tmpl = armyFor(f.culture, subRng(c)).filter(d => TYPES[D.TYPE_INDEX[d.k]].cls !== 'cmd').map(d => d.k);
  // recruit where the main army can collect them: the capital and the big towns first
  for (let k = 0; k < 16 && towns.length; k++) {
    const t = towns[k % Math.min(3, towns.length)], key = pick(c, tmpl);
    if (f.gold < unitCost(key).gold + 100) break;
    recruit(c, t, key);
  }
}

// ---------------- battles ----------------
export function battleSides(c: Campaign, p: Pending) {
  const att = p.att.map(id => c.armies.find(a => a.id === id)!).filter(Boolean);
  const def = p.def.map(id => c.armies.find(a => a.id === id)!).filter(Boolean);
  const town = p.town >= 0 ? c.towns[p.town] : null;
  const garrison = town && town.owner === p.defSide ? town.garrison : 0;
  return { att, def, town, garrison };
}
export function placeName(c: Campaign, hex: number) {
  const t = c.hexes[hex].town;
  if (t >= 0) return c.towns[t].name;
  const near = c.towns.slice().sort((a, b) => hexDist(c, a.hex, hex) - hexDist(c, b.hex, hex))[0];
  const h = c.hexes[hex];
  const what = h.river ? 'the river' : h.t === T_FOREST ? 'the woods' : h.t === T_HILLS ? 'the hills' : h.t === T_MARSH ? 'the marshes' : h.t === T_MOUNT ? 'the mountains' : 'the fields';
  return near ? `${what} near ${near.name}` : what;
}
export function odds(c: Campaign, p: Pending) {
  const s = battleSides(c, p), h = c.hexes[p.hex];
  const pa = power(c, s.att);
  let pd = power(c, s.def, s.garrison, c.factions[p.defSide].culture) * DEF_T[h.t] * (h.river && !c.frozen ? 1.15 : 1);
  if (s.town && s.town.owner === p.defSide) pd *= 1 + 0.35 * s.town.walls;
  return pa / Math.max(1, pa + pd);
}
// the dice decide: strength, quality, ground, walls, generals and luck
export function autoResolve(c: Campaign): BattleResult {
  const p = c.pending!; const s = battleSides(c, p);
  const o = odds(c, p);
  const luck = rr(c, -0.17, 0.17);
  const attWins = o + luck > 0.5;
  const margin = Math.min(1, Math.abs(o + luck - 0.5) * 3);
  const lossW = 0.04 + 0.1 * (1 - margin), lossL = 0.14 + 0.24 * margin;
  const men0 = [s.att.reduce((a, x) => a + armyMen(x), 0), s.def.reduce((a, x) => a + armyMen(x), 0) + s.garrison];
  const hit = (arr: Army[], f: number) => { for (const a of arr) for (const u of a.units) u.str = Math.max(0, u.str * (1 - f * rr(c, 0.6, 1.4))); };
  hit(s.att, attWins ? lossW : lossL); hit(s.def, attWins ? lossL : lossW);
  if (s.town && s.town.owner === p.defSide) s.town.garrison = Math.round(s.town.garrison * (1 - (attWins ? 0.7 : lossW)));
  const men1 = [s.att.reduce((a, x) => a + armyMen(x), 0), s.def.reduce((a, x) => a + armyMen(x), 0) + (s.town && s.town.owner === p.defSide ? s.town.garrison : 0)];
  return finishBattle(c, p, attWins ? p.attSide : p.defSide, men0, men1, false);
}
// after a battle on the table: each regiment's losses come back by its reference
export function applyTactical(c: Campaign, rep: any, tside: number[], startHour = 9): BattleResult {
  const p = c.pending!; const s = battleSides(c, p);
  const men0 = [s.att.reduce((a, x) => a + armyMen(x), 0), s.def.reduce((a, x) => a + armyMen(x), 0) + s.garrison];
  const byRef = new Map<string, any>(); for (const u of rep.units || []) if (u.ref) byRef.set(u.ref, u);
  for (const a of [...s.att, ...s.def]) for (const u of a.units) {
    const r = byRef.get(u.id); if (!r || !r.initial) continue;
    const keep = (r.standing + r.fled * 0.55) / r.initial;
    u.str = Math.max(0, u.str * Math.min(1, keep));
    u.exp = Math.min(1.4, u.exp + 0.08 + Math.min(0.2, r.kills / Math.max(1, r.initial) * 0.3));
  }
  if (s.town && s.town.owner === p.defSide) {
    let g0 = 0, g1 = 0;
    for (const [ref, r] of byRef) if (ref.startsWith('g')) { g0 += r.initial; g1 += r.standing + r.fled * 0.3; }
    if (g0) s.town.garrison = Math.round(s.garrison * g1 / g0);
  }
  // generals who fell
  for (const r of rep.units || []) {
    const T = TYPES[D.TYPE_INDEX[r.k]];
    if (T && T.cls === 'cmd' && r.killed + r.surrendered >= r.initial) {
      const side = tside[r.side], arr = side === p.attSide ? s.att : s.def;
      if (arr[0]) { addLog(c, side, `${arr[0].gen.name} has fallen at the head of ${arr[0].name}.`, true); arr[0].gen = newGeneral(c, c.factions[side].culture); }
    }
  }
  const tw = rep.winner === 0 || rep.winner === 1 ? tside[rep.winner] : p.defSide;      // a drawn battle leaves the defender in place
  const men1 = [s.att.reduce((a, x) => a + armyMen(x), 0), s.def.reduce((a, x) => a + armyMen(x), 0) + (s.town && s.town.owner === p.defSide ? s.town.garrison : 0)];
  // a battle that lasted days moves the calendar on
  // the battle clock keeps counting past midnight in a night fight, and a new day restarts it at dawn
  const hours = rep.hour !== undefined ? Math.max(1, Math.round(((rep.day || 1) - 1) * 24 + rep.hour - startHour)) : 6;
  for (let k = 0; k < hours; k++) { c.hour++; if (c.hour >= 24) { c.hour = 0; c.day++; daily(c); } }
  return finishBattle(c, p, tw, men0, men1, true);
}
function finishBattle(c: Campaign, p: Pending, winner: number, men0: number[], men1: number[], tactical: boolean): BattleResult {
  const s = battleSides(c, p);
  const loser = winner === p.attSide ? p.defSide : p.attSide;
  const W = winner === p.attSide ? s.att : s.def, L = winner === p.attSide ? s.def : s.att;
  for (const a of W) { a.morale = Math.min(1, a.morale + 0.12); a.fatigue = Math.min(1, a.fatigue + 0.25); a.units = mergeWeak(a.units); }
  const lines: string[] = [];
  const where = placeName(c, p.hex);
  const near = c.towns.slice().sort((a, b) => hexDist(c, a.hex, p.hex) - hexDist(c, b.hex, p.hex))[0];
  const title = p.kind === 'assault' ? (winner === p.attSide ? `${s.town!.name} is stormed` : `The assault on ${s.town!.name} fails`) : s.town ? `Battle of ${s.town.name}` : `Battle near ${near ? near.name : where}`;
  for (const a of L) {
    a.morale = Math.max(0.05, a.morale - 0.25); a.fatigue = Math.min(1, a.fatigue + 0.3); a.units = mergeWeak(a.units); a.path = []; a.siege = -1; a.resting = false;
    if (!a.units.length || armyMen(a) < 60) { removeArmy(c, a, `${a.name} is destroyed.`); lines.push(`${a.name} was destroyed.`); continue; }
    // retreat one hex away from the victors, towards home if possible
    const enemyHex = W[0] ? W[0].hex : p.hex;
    const away = neighbors(c, a.hex === p.hex ? p.hex : a.hex).filter(j => !water(c.hexes[j].t) && j !== enemyHex && j !== p.hex && !c.armies.some(x => x.hex === j && x.side !== a.side))
      .sort((x, y) => (hexDist(c, y, enemyHex) - hexDist(c, x, enemyHex)) * 2 + (c.hexes[y].owner === a.side ? 1 : 0) - (c.hexes[x].owner === a.side ? 1 : 0));
    if (a.hex === p.hex || a.hex === enemyHex) {
      if (away.length) { a.hex = away[0]; lines.push(`${a.name} retreats to ${placeName(c, a.hex)}.`); }
      else { removeArmy(c, a, `${a.name}, surrounded, lays down its arms.`); lines.push(`${a.name}, cut off, surrendered.`); }
    } else lines.push(`${a.name} falls back.`);
  }
  // the winners hold the field; attackers who win walk in, and a stormed town changes hands
  if (winner === p.attSide) {
    for (const a of W) { if (a.hex !== p.hex && !c.armies.some(x => x.hex === p.hex && x.side !== a.side)) { a.hex = p.hex; a.prog = 0; if (a.path[0] === p.hex) a.path.shift(); } }
    if (s.town && s.town.owner !== winner) {
      if (p.kind === 'assault' || s.town.garrison < 60) capture(c, s.town, winner, `${s.town.name} falls to ${W[0] ? W[0].name : 'the enemy'}.`);
      else if (W[0]) { W[0].siege = s.town.id; W[0].path = []; lines.push(`${W[0].name} lays siege to ${s.town.name}.`); }
    }
  } else {
    for (const a of L) if (a.hex === p.hex) a.hex = a.hex;    // (already moved)
    for (const a of s.att) { a.prog = 0; a.path = []; }
  }
  const losses = [Math.max(0, men0[0] - men1[0]), Math.max(0, men0[1] - men1[1])];
  const wn = CULTURES[c.factions[winner].culture].name;
  addLog(c, winner, `${title}: ${wn} wins. ${CULTURES[c.factions[p.attSide].culture].adj} losses ${losses[0]}, ${CULTURES[c.factions[p.defSide].culture].adj} losses ${losses[1]}.`, true);
  c.pending = null;
  const res: BattleResult = { winner, title, lines, losses, men: men0, tactical, sides: [p.attSide, p.defSide] };
  c.lastResult = res;
  checkVictory(c);
  updateIntel(c);
  void loser;
  return res;
}
// a side that will not fight steps back at a cost
export function retreatFrom(c: Campaign, side: number): boolean {
  const p = c.pending!; const s = battleSides(c, p);
  const arr = side === p.attSide ? s.att : s.def;
  if (side === p.defSide && s.town && s.town.owner === side && !arr.length) return false;
  if (side === p.attSide) { for (const a of arr) { a.path = []; a.prog = 0; a.morale = Math.max(0.05, a.morale - 0.05); } addLog(c, side, `${arr.map(a => a.name).join(' and ')} decline battle and halt.`); c.pending = null; return true; }
  const enemy = s.att[0] ? s.att[0].hex : -1;
  for (const a of arr) {
    const away = neighbors(c, a.hex).filter(j => !water(c.hexes[j].t) && j !== enemy && !c.armies.some(x => x.hex === j && x.side !== side))
      .sort((x, y) => hexDist(c, y, enemy) - hexDist(c, x, enemy));
    if (!away.length) return false;
    a.hex = away[0]; a.path = []; a.siege = -1; a.morale = Math.max(0.05, a.morale - 0.12);
    for (const u of a.units) u.str *= 0.96;
  }
  addLog(c, side, `${arr.map(a => a.name).join(' and ')} retreat before the enemy, leaving stragglers behind.`);
  for (const a of s.att) { a.prog = 0.9; }
  c.pending = null;
  return true;
}

// ---------------- from the campaign to the tactical table ----------------
// the ground of the hex becomes the kind of battlefield
export function battleKind(c: Campaign, p: Pending) {
  const h = c.hexes[p.hex], t = p.town >= 0 ? c.towns[p.town] : null;
  if (t && p.kind === 'assault') return t.walls > 0 ? 'fortress' : 'town';
  if (t) return 'town';
  if (h.river && !c.frozen) return 'crossing';
  if (h.coast) return 'coast';
  return ['plain', 'farmland', 'forest', 'hills', 'pass', 'riverflank', 'plain', 'plain'][h.t];
}
interface Placed { u: CUnit; morale: number }
// a standard deployment for whatever units an army brings: skirmishers ahead, guns in front of the
// centre, infantry in two lines, cavalry on the wings, the general behind
function layout(list: Placed[], side: number, W: number, H: number): ScenUnit[] {
  const sy = H / 320, face = side === 0 ? -Math.PI / 2 : Math.PI / 2, back = side === 0 ? 1 : -1;
  const frontY = side === 0 ? H - 92 * sy : 92 * sy;
  const g = { screen: [] as Placed[], guns: [] as Placed[], inf: [] as Placed[], cav: [] as Placed[] };
  for (const p of list) {
    const c = cls(p.u.k);
    if (c === 'art') g.guns.push(p); else if (c === 'cav') g.cav.push(p); else if (c === 'skirm' || c === 'light' || c === 'archer') g.screen.push(p); else if (c !== 'cmd') g.inf.push(p);
  }
  const n1 = Math.ceil(g.inf.length * 0.68);
  const out: ScenUnit[] = [];
  const width = (p: Placed) => { const T = TYPES[D.TYPE_INDEX[p.u.k]]; return T.gun ? (T.gun.n - 1) * T.gun.spacing + 10 : Math.min(T.files, Math.round(T.files * T.ranks * p.u.str)) * T.spacing + 10; };
  // left of the army in its own eyes is -x for the south side, +x for the north side
  const lx = (lat: number) => side === 0 ? W / 2 + lat : W / 2 - lat;
  const row = (items: Placed[], dep: number, role: number, maxW = W - 80) => {
    let rows: Placed[][] = [[]], acc = 0;
    for (const p of items) { const w = width(p); if (acc + w > maxW && rows[rows.length - 1].length) { rows.push([]); acc = 0; } rows[rows.length - 1].push(p); acc += w; }
    rows.forEach((r, ri) => {
      const tot = r.reduce((s, p) => s + width(p), 0); let x = -tot / 2;
      for (const p of r) { const w = width(p); out.push({ side, k: p.u.k, x: lx(x + w / 2), y: frontY + back * (dep + ri * 30), face, name: p.u.name, role, strength: p.u.str, exp: p.u.exp, morale: p.morale, ref: p.u.id }); x += w; }
    });
    return rows.length;
  };
  const line1W = g.inf.slice(0, n1).reduce((s, p) => s + width(p), 0);
  row(g.screen, -28, D.ROLE_SCREEN);
  row(g.guns, -6, D.ROLE_GUNS);
  const r1 = row(g.inf.slice(0, n1), 0, D.ROLE_LINE1);
  row(g.inf.slice(n1), 34 + (r1 - 1) * 30, D.ROLE_RESERVE);
  // cavalry on the wings, just behind the ends of the first line
  const half = Math.min(W / 2 - 30, line1W / 2 + 26);
  g.cav.forEach((p, k) => {
    const left = k % 2 === 0, j = Math.floor(k / 2), w = width(p);
    const lat = (left ? -1 : 1) * Math.min(W / 2 - w / 2 - 8, half + w / 2 + j * (w + 4));
    out.push({ side, k: p.u.k, x: lx(lat), y: frontY + back * (18 + j * 8), face, name: p.u.name, role: left ? D.ROLE_WING_L : D.ROLE_WING_R, strength: p.u.str, exp: p.u.exp, morale: p.morale, ref: p.u.id });
  });
  return out;
}
// a town's garrison takes the field as its nation's line infantry, with guns behind walls
function garrisonUnits(c: Campaign, t: Town): CUnit[] {
  const cu = c.factions[t.owner].culture;
  const inf = TYPES.find(T => T.culture === cu && (T.cls === 'line' || T.cls === 'heavy' || T.cls === 'spear' || T.cls === 'pike'))!;
  const per = inf.files * inf.ranks, out: CUnit[] = [];
  let left = t.garrison, k = 1;
  while (left > per * 0.25 && out.length < 8) { const str = Math.min(1, left / per); out.push({ id: `g${t.id}_${k}`, k: inf.key, name: `Garrison of ${t.name}${k > 1 ? ' ' + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][k] : ''}`, str, exp: -0.2 }); left -= per * str; k++; }
  const gun = TYPES.find(T => T.culture === cu && T.cls === 'art');
  if (t.walls > 0 && gun) out.push({ id: `g${t.id}_guns`, k: gun.key, name: `Guns of ${t.name}`, str: 1, exp: 0 });
  return out;
}
export function battleScenario(c: Campaign, p: Pending) {
  const s = battleSides(c, p);
  const pick = (arr: Army[], extra: CUnit[] = []) => {
    const all: Placed[] = [];
    for (const a of arr) for (const u of a.units) all.push({ u, morale: a.morale });
    for (const u of extra) all.push({ u, morale: 0.8 });
    // the strongest 24 regiments take the field; the rest are held back
    return all.sort((x, y) => unitMen(y.u) * value(y.u.k) - unitMen(x.u) * value(x.u.k)).slice(0, 24);
  };
  const A = pick(s.att), Dd = pick(s.def, s.town && s.town.owner === p.defSide ? garrisonUnits(c, s.town) : []);
  const n = A.length + Dd.length;
  const size = n <= 36 ? D.MAP_SIZES[0] : n <= 46 ? D.MAP_SIZES[1] : D.MAP_SIZES[2];
  const kind = battleKind(c, p);
  const units = [...layout(A, 0, size.w, size.h), ...layout(Dd, 1, size.w, size.h)];
  const hour = c.hour >= 6 && c.hour <= 16 ? c.hour : 8;
  const scen: Scenario = { w: size.w, h: size.h, kind, units, weather: c.weather, hour, dayCycle: true, frozen: c.frozen, name: placeName(c, p.hex) };
  const cultures = [c.factions[p.attSide].culture, c.factions[p.defSide].culture];
  const tside = [p.attSide, p.defSide];                      // tactical side -> campaign side
  const seed = ((c.seed ^ (c.day * 7919) ^ (p.hex * 104729)) >>> 0) || 1;
  return { scen, cultures, tside, seed, held: [s.att.reduce((a, x) => a + x.units.length, 0) - A.length, s.def.reduce((a, x) => a + x.units.length, 0) - Dd.length] };
}

// ---------------- campaign war powers ----------------
export function plague(c: Campaign, a: Army) { for (const u of a.units) u.str *= 0.75; a.morale = Math.max(0.05, a.morale - 0.15); addLog(c, a.side, `Sickness sweeps through ${a.name}.`, true); }
export function inspireArmy(c: Campaign, a: Army) { a.morale = 1; a.fatigue = 0; a.food = 20; addLog(c, a.side, `${a.name} is fed, rested and eager to fight.`); }
export function starve(c: Campaign, a: Army) { a.food = 0; addLog(c, a.side, `${a.name}'s supply wagons are lost.`, true); }
export function killGeneral(c: Campaign, a: Army) { const old = a.gen.name; a.gen = newGeneral(c, c.factions[a.side].culture); a.morale = Math.max(0.05, a.morale - 0.2); addLog(c, a.side, `${old} is dead. ${a.gen.name} takes command of ${a.name}.`, true); }
export function raiseArmy(c: Campaign, side: number, hex: number) {
  if (water(c.hexes[hex].t)) return null;
  const a = newArmy(c, side, hex, standardUnits(c, c.factions[side].culture, rnd(c) < 0.5));
  addLog(c, side, `A new army, ${a.name}, takes the field at ${placeName(c, hex)}.`, true);
  return a;
}
export function seizeTown(c: Campaign, t: Town, side: number) { if (t.owner !== side) capture(c, t, side, `${t.name} rises and declares for ${CULTURES[c.factions[side].culture].name}.`); }
export function setWeather(c: Campaign, w: string) { c.weather = w; if (w === 'snow') c.frozen = true; addLog(c, -1, `The weather turns: ${w}.`); }
