// The army builder: what a regiment costs in points, an army the AI picks to a budget in its own
// nation's style, and the general's way of laying any list of regiments out on the table.
import * as D from './data';
import { TYPES, CULTURES } from './data';
import { Rng } from './rng';
import { armyFor } from './armies';
import type { ScenUnit } from './world';

// a musket-era man is worth about two ancient ones in a fight; plate armour and the longbow count for something too
const ERA_VALUE = [1, 2, 1.2];
const PER_MAN: Record<string, number> = { cav: 1.6, art: 6, heavy: 1.15, pike: 1, spear: 1, line: 1, light: 0.95, skirm: 0.7, archer: 0.95, cmd: 0 };
export const QUALITY = [
  { v: -0.6, name: 'Raw recruits', mul: 0.7 },
  { v: 0, name: 'Trained', mul: 1 },
  { v: 0.6, name: 'Veterans', mul: 1.3 },
  { v: 1.2, name: 'Elite', mul: 1.6 },
];
export const BUDGETS = [
  { v: 600, name: 'Skirmish, 600 points' },
  { v: 1200, name: 'Battle, 1200 points' },
  { v: 2000, name: 'Great battle, 2000 points' },
  { v: 0, name: 'No limit' },
];
export function unitPoints(k: string, str = 1, exp = 0): number {
  const T = TYPES[D.TYPE_INDEX[k]];
  if (T.cls === 'cmd') return 0;
  const men = T.gun ? T.files : T.files * T.ranks;
  const q = QUALITY.find(x => x.v === exp)?.mul ?? 1 + exp * 0.5;
  // better soldiers cost more: courage, skill and armour
  const grade = 0.7 + 0.25 * T.courage + 0.25 * T.skill + 0.3 * T.armor;
  return Math.max(5, Math.round(men * PER_MAN[T.cls] * ERA_VALUE[CULTURES[T.culture].era] * grade * q * str / 5) * 5);
}

// the AI picks regiments to a points budget, in the proportions its nation's standard army uses
export function aiArmy(culture: number, budget: number, side: number, W: number, H: number, seed: number): ScenUnit[] {
  const rng = new Rng(seed || 1);
  const std = armyFor(culture, new Rng(seed + 11)).filter(d => TYPES[D.TYPE_INDEX[d.k]].cls !== 'cmd');
  const want = new Map<string, number>(); let tot = 0;
  for (const d of std) { const p = unitPoints(d.k); want.set(d.k, (want.get(d.k) || 0) + p); tot += p; }
  for (const [k, v] of want) want.set(k, v / tot * rng.range(0.85, 1.15));
  const names = new Map<string, string[]>(); for (const d of std) { if (!names.has(d.k)) names.set(d.k, []); names.get(d.k)!.push(d.name); }
  const have = new Map<string, number>(), count = new Map<string, number>();
  const out: Placed[] = [];
  let spent = 0;
  const cap = budget > 0 ? budget : tot;
  for (let guard = 0; guard < 80; guard++) {
    let best = '', bv = -1e9;
    for (const [k, share] of want) {
      const p = unitPoints(k); if (spent + p > cap) continue;
      const v = share * (spent + p) - (have.get(k) || 0) + rng.range(0, 8);
      if (v > bv) { bv = v; best = k; }
    }
    if (!best) break;
    const p = unitPoints(best); spent += p; have.set(best, (have.get(best) || 0) + p);
    const n = (count.get(best) || 0) + 1; count.set(best, n);
    const pool = names.get(best)!, T = TYPES[D.TYPE_INDEX[best]];
    const name = n <= pool.length ? pool[n - 1] : `${T.plural} ${ROMAN[n - 1] || n}`;
    out.push({ u: { id: `ai${side}_${out.length}`, k: best, name, str: 1, exp: 0 }, morale: 0.8 });
  }
  return layout(out, side, W, H).map(u => ({ ...u, ref: undefined, morale: undefined }));
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export interface BUnit { id: string; k: string; name: string; str: number; exp: number }
export interface Placed { u: BUnit; morale: number }
// a standard deployment for whatever units an army brings: skirmishers ahead, guns in front of the
// centre, infantry in two lines, cavalry on the wings, the general behind
export function layout(list: Placed[], side: number, W: number, H: number): ScenUnit[] {
  const sy = H / 320, face = side === 0 ? -Math.PI / 2 : Math.PI / 2, back = side === 0 ? 1 : -1;
  const frontY = side === 0 ? H - 92 * sy : 92 * sy;
  const g = { screen: [] as Placed[], guns: [] as Placed[], inf: [] as Placed[], cav: [] as Placed[] };
  for (const p of list) {
    const c = TYPES[D.TYPE_INDEX[p.u.k]].cls;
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
