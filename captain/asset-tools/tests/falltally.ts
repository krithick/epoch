// @ts-nocheck
// Counts which way men go down in whole battles at the ford, by the same choice as `this.way` in rig.ts. in captain/:
// npx esbuild asset-tools/tests/falltally.ts --bundle --platform=node --format=cjs --outfile=dist/falltally.cjs && node dist/falltally.cjs 60 sword
import { readFileSync } from 'node:fs';
import { Battle } from '../../src/sim/battle';
import { Fighter, MIRROR, WHIRL_COST, Zone, idle } from '../../src/sim/core';
import { load } from '../../src/sim/brain';
const process2: any = { env: {} }, skill = 0.6;
function play(b: Battle, m: any, dt: number) {
  const w = b.world, c = b.cap, r = b.rng, i = (c.intent = idle()); i.guard = c.guardTo; if (!c.up) return; const foes = w.fighters.filter(f => f.side === 1 && f.up && !f.fleeing); let t: Fighter | null = null, bd = 99; for (const f of foes) { const d = w.dist(f, c) - (f.id === c.target ? 1 : 0); if (d < bd) { bd = d; t = f; } } if (!t) return; const d = w.dist(t, c), ux = (t.x - c.x) / d, uz = (t.z - c.z) / d; if (d > 5.5) { if (w.time > 2) b.squads[0].go(c, t.x, t.z, true); return; } c.target = t.id; if (!process2.env.CALM && d < 2.7 && (c.fury >= 100 || (c.furyT > WHIRL_COST && foes.filter(f => w.dist(f, c) < 2.9).length > 1 && r.chance(0.02)))) i.fury = true; i.yaw = Math.atan2(ux, uz); i.zone = m.z ?? 1; m.rest = (m.rest ?? 0.4) - dt;
  const th = foes.find(f => f.target === c.id && (f.phase === 'wind' || (f.phase === 'act' && !f.done)) && f.move !== 'shot' && w.dist(f, c) < 3.6 && w.time - f.t0 > 0.3); if (th) { if (m.saw !== th.t0) { m.saw = th.t0; m.does = r.chance(0.35 + skill * 0.5); m.at = r.chance(skill * 0.7) ? 0.15 : 9; } const left = th.phase === 'wind' ? th.dur - th.t + th.w.act / 2 : th.w.act / 2 - th.t; if (m.does) { i.yaw = Math.atan2(th.x - c.x, th.z - c.z); i.block = left < m.at; return; } }
  if (d > c.w.reach * 1.05) { i.mx = ux; i.mz = uz; } if ((c.phase === 'free' || c.phase === 'rec') && (m.rest <= 0 || w.time < c.riposte) && d < c.w.reach + 1 && c.st > 22) { const n = c.next(w.time); m.z = r.int(4) as Zone; if (n && r.chance(skill)) m.z = n.zone; else if (t.blocking && r.chance(skill + 0.2)) { let q = 0; while (m.z === MIRROR[t.guard] && q++ < 5) m.z = r.int(4) as Zone; } i.zone = m.z; if (r.chance(0.12)) i.power = true; else i.strike = true; m.rest = r.range(0.25, 1.2 - skill * 0.5); }
}
const net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net), N = +(process.argv[2] || 20), arm: any = process.argv[3] || 'sword', out: Record<string, number> = {}; let won = 0;
const add = (k: string) => { out[k] = (out[k] || 0) + 1; };
for (let g = 0; g < N; g++) {
  const b = new Battle({ seed: 9000 + g * 131, net, level: 0, weapon: arm } as any), w = b.world, m = {}, last = new Map<number, { side: number; heavy: boolean; t: number }>(), was = new Map<number, string>(); let st = 0;
  while (!b.over && w.time < 240) {
    play(b, m, 1 / 60); if (!st && w.time > 9) { st = 1; b.order(null, { do: g % 3 === 0 ? 'charge' : 'follow' } as any); } b.tick(1 / 60);
    for (const e of w.events as any[]) {
      if (e.k === 'hit') last.set(e.id, { side: e.rear ? 4 : e.zone === undefined ? 3 : MIRROR[e.zone as Zone], heavy: !!e.heavy, t: w.time });
      else if (e.k === 'thrownHit') last.set(e.id, { side: e.head ? 0 : 3, heavy: true, t: w.time });
      else if (e.k === 'arrow' || e.k === 'pierced' || e.k === 'shot') last.set(e.id, { side: 3, heavy: false, t: w.time });
    } w.events.length = 0;
    for (const f of w.fighters) {
      const flat = f.phase === 'dead' || f.phase === 'down' || (f.phase === 'stagger' && f.floored && !f.rising), p = was.get(f.id) || 'free'; was.set(f.id, flat ? 'flat' : f.phase); if (!flat || p === 'flat') continue;
      const h = last.get(f.id), side = !h || w.time - h.t >= 0.25 ? -1 : h.side, leg = f.lost.some(q => /^leg/.test(q)), who = f.phase === 'stagger' ? 'knocked down' : 'gone down';
      const way = f.floored ? 'Down_back' : p === 'held' || p === 'yield' ? 'Death01 (held or kneeling)' : f.lost.includes('waist' as any) ? 'Die_waist' : f.lost.includes('head' as any) ? 'Die_beheaded' : leg ? 'Die_leg' : side === 1 || side === 2 ? 'Die_side' : side === 0 ? 'Die_head' : side === 3 && !h!.heavy ? 'Die_belly' : side === 4 ? 'Die_beheaded, second part (from behind)' : side === 3 ? 'Die_thrown (heavy blow to the body)' : 'Die_thrown (no fresh blow)';
      add(`${who} | ${way}`);
    }
  } if (b.over === 1) won++;
}
console.log(JSON.stringify({ arm, N, won, out }));
