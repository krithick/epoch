// A stand-in captain with an army: does he win, how long does it take, how much does he do himself? node dist/lead.cjs [battles] [men a side] [skill 0..1] [way: led|still|charge]
import { readFileSync } from 'node:fs';
import { Battle } from '../src/sim/battle';
import { load } from '../src/sim/brain';
import { type Fighter, MIRROR, type Zone, idle } from '../src/sim/core';
const N = +(process.argv[2] || 6), size = +(process.argv[3] || 90), skill = +(process.argv[4] || 0.5), way = process.argv[5] || 'led', net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net); let won = 0, time = 0, ms = 0, ticks = 0, own = 0; const why: Record<string, number> = {};
for (let k = +(process.env.FROM || 0); k < N; k++) {
  const b = new Battle({ seed: 500 + k * 131, net, mode: 'field', size, level: +(process.env.LVL || 0) }), h = b.host!, w = b.world, c = b.cap, r = b.rng, m: any = { rest: 0, saw: -1, z: 1 }; let t = 0, stage = 0, most = 0, T = performance.now(), low = 130, routs = 0; const dt = 1 / 60;
  while (t < 480 && !b.over) {
    const i = (c.intent = idle()); i.guard = c.guardTo; m.rest -= dt; low = Math.min(low, c.hp); most = Math.max(most, w.fighters.length);
    if (c.up) {
      const foes = w.fighters.filter(f => f.side === 1 && f.up && !f.fleeing); let v: Fighter | null = null, bd = 99; for (const f of foes) { const d = w.dist(f, c) - (f.id === c.target ? 1.5 : 0); if (d < bd) { bd = d; v = f; } } if (v) bd = w.dist(v, c); c.target = v && bd < 8 ? v.id : -1;
      const th = foes.find(f => f.target === c.id && (f.phase === 'wind' || (f.phase === 'act' && !f.done)) && f.move !== 'shot' && w.dist(f, c) < 3.6 && w.time - f.t0 > 0.3); if (th) { if (m.saw !== th.t0) { m.saw = th.t0; m.does = r.chance(0.35 + skill * 0.5); } if (m.does) { i.block = true; i.guard = MIRROR[th.zone]; } }
      if (v && bd < 6) { const a = Math.atan2(v.x - c.x, v.z - c.z); i.yaw = a; if (bd > c.w.reach * 1.02) { i.mx = Math.sin(a); i.mz = Math.cos(a); } if (!i.block && m.rest <= 0 && bd < c.w.reach + 0.9 && c.st > 22 && (c.phase === 'free' || c.phase === 'rec')) { m.z = r.int(4) as Zone; if (v.blocking && r.chance(skill)) m.z = ((MIRROR[v.guard] + 1 + r.int(3)) % 4) as Zone; i.zone = m.z; i.strike = true; m.rest = 0.7 + r.next() * (1.4 - skill); } else i.zone = m.z; if (c.fury >= 100) i.fury = true; }
      else { const mine = h.ours().filter(q => q.fit && q.kind !== 'bow'), q = mine.sort((x, y) => y.engaged - x.engaged)[0]; if (q) { const p = q.middle(), dx = p.x + Math.sin(q.face) * (way === 'still' ? -4 : 1.5) - c.x, dz = p.z + Math.cos(q.face) * (way === 'still' ? -4 : 1.5) - c.z, d = Math.hypot(dx, dz); if (d > 2) { i.mx = dx / d; i.mz = dz / d; i.yaw = Math.atan2(dx, dz); i.sprint = d > 6; } } }
      if (h.ours().some(q => q.broken && q.alive > 3)) i.cry = true;
    }
    if (way === 'led') { const E = h.cos.filter(q => q.side && q.fit), hit = E.filter(q => q.kind !== 'bow' && q.engaged > 0.22).sort((x, y) => y.engaged - x.engaged)[0]; if (stage === 0 && hit) { stage = 1; h.order([3], 'move', { prey: hit }, true); if (h.cos[1].engaged < 0.2) h.order([1], 'move', { prey: hit }, true); } if (stage === 1 && (E.filter(q => q.kind !== 'bow').length < 2 || t > 95)) { stage = 2; h.order([0, 1, 3], 'charge', {}, true); } }
    if (way === 'charge' && stage === 0 && t > 4) { stage = 1; h.order(null, 'charge', {}, true); } if (way === 'still' && t > 200 && !stage) { stage = 1; h.order([0, 1, 3], 'charge', {}, true); }
    b.tick(dt); t += dt; ticks++; for (const e of w.events) if ((e as any).what === 'rout') routs++; w.events.length = 0;
  }
  ms += performance.now() - T; if (b.over === 1) won++; time += t; own += h.captainKills; const s = b.over === 1 ? 'won' : c.phase === 'dead' ? 'fell' : b.over ? 'broken' : 'open'; why[s] = (why[s] || 0) + 1;
  console.log(`#${k} ${h.mind.plan.padEnd(4)} ${s.padEnd(6)} ${t.toFixed(0)}s ours ${h.count(0)} theirs ${h.count(1)} own kills ${h.captainKills}, lowest health ${low.toFixed(0)}, full fighters at most ${most}, routs ${routs}`);
}
const n = N - +(process.env.FROM || 0); console.log(`${way} ${size}: won ${won}/${n} ${JSON.stringify(why)}, ${(time / n).toFixed(0)} s, own kills ${(own / n).toFixed(1)}, ${(ms / ticks).toFixed(3)} ms a tick`);
