// Rides through the whole valley with a stand-in captain, without graphics: can every place be won, how long does it take, who dies, does anyone get stuck?
// Usage: node dist/ride.cjs [rides] [skill 0..1] [round] [v]
import { Crowd } from './crowd';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/sim/battle';
import { Fighter, MIRROR, WHIRL_COST, Zone, idle } from '../src/sim/core';
import { load } from '../src/sim/brain';
import { SITES } from '../src/sim/map';
import { FIRES, GOODS, HIRE, HOLDS, Up, newValley, price } from '../src/sim/valley';
const net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net), N = +(process.argv[2] || 3), skill = +(process.argv[3] || 0.5), round = +(process.argv[4] || 0), v = process.argv[5] === 'v';
/** A person of middling skill: sees late, blocks most blows, usually strikes an open side. */
function play(b: Battle, m: any, dt: number) {
  const w = b.world, c = b.cap, r = b.rng, i = (c.intent = idle()); i.guard = c.guardTo; if (!c.up) return 1; const foes = w.fighters.filter(f => f.side === 1 && f.up && !f.fleeing && w.dist(f, c) < (b.valley!.bands.some(k => k.squad.alarmed && k.squad.group === f.group) ? 26 : 9)); let t: Fighter | null = null, bd = 99; for (const f of foes) { const d = w.dist(f, c) - (f.id === c.target ? 1 : 0); if (d < bd) { bd = d; t = f; } } if (!t) return 0; const d = w.dist(t, c), ux = (t.x - c.x) / d, uz = (t.z - c.z) / d; if (d > 5.5) { if (w.time > 2) b.squads[0].go(c, t.x, t.z, true); return 1; } c.target = t.id; if (!process.env.CALM && d < 2.7 && (c.fury >= 100 || (c.furyT > WHIRL_COST && foes.filter(f => w.dist(f, c) < 2.9).length > 1 && r.chance(0.02)))) i.fury = true; i.yaw = Math.atan2(ux, uz); i.zone = m.z ?? 1; m.rest = (m.rest ?? 0.4) - dt;
  const th = foes.find(f => f.target === c.id && (f.phase === 'wind' || (f.phase === 'act' && !f.done)) && f.move !== 'shot' && w.dist(f, c) < 3.6 && w.time - f.t0 > 0.3); if (th) { if (m.saw !== th.t0) { m.saw = th.t0; m.does = r.chance(0.35 + skill * 0.5); m.at = r.chance(skill * 0.7) ? 0.15 : 9; } const left = th.phase === 'wind' ? th.dur - th.t + th.w.act / 2 : th.w.act / 2 - th.t; if (m.does) { i.yaw = Math.atan2(th.x - c.x, th.z - c.z); i.block = left < m.at; return 1; } }
  if (d > c.w.reach * 1.05) { i.mx = ux; i.mz = uz; } if ((c.phase === 'free' || c.phase === 'rec') && (m.rest <= 0 || w.time < c.riposte) && d < c.w.reach + 1 && c.st > 22) { const n = c.next(w.time); m.z = r.int(4) as Zone; if (n && r.chance(skill)) m.z = n.zone; else if (t.blocking && r.chance(skill + 0.2)) { let q = 0; while (m.z === MIRROR[t.guard] && q++ < 5) m.z = r.int(4) as Zone; } i.zone = m.z; if (r.chance(0.12)) i.power = true; else i.strike = true; m.rest = r.range(0.25, 1.2 - skill * 0.5); }
  return 1;
}
const ORDER = ['village', 'road', 'ford', 'tower', 'pens', 'keep']; let tt = 0, won = 0; const crowd = new Crowd();
for (let r = +(process.env.FROM || 0); r < N; r++) {
  let S = newValley(round), b = new Battle({ seed: 90 + r * 17, net, mode: 'valley', valley: S }), clock = 0, falls = 0, worst = 0, stuck = 0, most = 0, ms = 0, ticks = 0; const line: string[] = [], m: any = {}, T0 = performance.now(); let last = { x: 0, z: 0, t: 0 }, leg = 0, legT = 0;
  while (clock < 1500) {
    const w = b.world, c = b.cap, V = b.valley!, dt = 1 / 60; clock += dt; ticks++; V.asking = false; const id = ORDER.find(k => !S.free.includes(k)), fighting = play(b, m, dt);
    if (!fighting && c.up) {
      const hurt = c.hp < c.maxHp * 0.75 || w.fighters.filter(f => f.side === 0).length < Math.min(4, S.men.length) + 1, F = V.near ? FIRES[V.near] : null; const calm = !V.bands.some(k => k.squad.alarmed);
      if (F && calm && hurt) { V.asking = true; c.intent.mx = c.intent.mz = 0; for (const k of ['mail', 'edge', 'rage', 'wind', 'men'] as Up[]) if (S.silver >= price(S.up[k]) + 20) V.buy(k); if (S.men.length < 5) V.hire('sword'); }
      else if (hurt && calm && S.free.length && Math.hypot(FIRES[S.fire].x - c.x, FIRES[S.fire].z - c.z) < 30) b.squads[0].go(c, FIRES[S.fire].x, FIRES[S.fire].z, true); else if (id) { const s = SITES[id]; b.squads[0].go(c, s.x, s.z - (id === 'keep' ? 2 : 0), true); }
      if (Math.hypot(c.x - last.x, c.z - last.z) > 1.5) last = { x: c.x, z: c.z, t: clock }; else if (clock - last.t > 6 && !V.asking && !V.rest) { stuck++; if (v) console.log('  stuck at', c.x.toFixed(1), c.z.toFixed(1), 'going to', id, 'phase', c.phase, V.bands.map(k => k.id + ':' + (k.squad.alarmed ? 'alarmed ' : 'calm ') + k.squad.tactic + ' ' + w.fighters.filter(f => f.side === 1 && f.group === k.squad.group && f.up).map(f => `${f.name}(${f.kind}${f.fleeing ? ' fleeing' : ''} ${f.x.toFixed(0)},${f.z.toFixed(0)} ${f.phase} ${f.why})`).join(' ')).join(' | ')); last.t = clock; }
    } else last = { x: c.x, z: c.z, t: clock };
    crowd.look(b); const q = performance.now(); b.tick(dt); const e1 = performance.now() - q; ms += e1; worst = Math.max(worst, e1); most = Math.max(most, w.fighters.length);
    for (const e of w.events) { if (e.k === 'free') { line.push(`${e.place} ${Math.round(clock - legT)}s (${S.men.length} men, ${S.silver} silver)`); legT = clock; } if (v && ['found', 'beaten', 'gate', 'rest', 'recruit'].includes(e.k)) console.log(clock.toFixed(0), e.k, e.id && e.name || e.place || e.id); } w.events.length = 0; void leg;
    if (b.over === 1) { won++; break; } if (b.over === 2) { falls++; if (v) console.log(clock.toFixed(0), 'fell going for', id); if (falls > 12) break; b = new Battle({ seed: 90 + r * 17 + falls * 1000, net, mode: 'valley', valley: S }); last.t = clock; }
  }
  tt += clock; console.log(`ride ${r}: ${b.over === 1 ? 'WON' : 'not won'} in ${(clock / 60).toFixed(1)} min, fell ${falls} times, ${S.kills} put down, stuck ${stuck} times | ${line.join(', ')} | up ${JSON.stringify(S.up).replace(/["{}]/g, '')} | most fighters at once ${most}, ${(ms / ticks).toFixed(2)} ms a tick, worst ${worst.toFixed(0)} ms`);
} console.log(`won ${won}/${N}, ${(tt / N / 60).toFixed(1)} min on average`); void HIRE; void GOODS; void HOLDS;
console.log('crowd:', crowd.toString());
