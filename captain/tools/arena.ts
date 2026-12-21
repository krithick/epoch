// Whole fights at the ford with a stand-in captain, to see that the squad behaviour really happens.
import { readFileSync } from 'node:fs';
import { Battle } from '../src/sim/battle';
import { idle, ANGLE, Fighter } from '../src/sim/core';
import { A, duel, load } from '../src/sim/brain';
const net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net), N = +(process.argv[2] || 10), v = process.argv[3] === 'v', style = process.argv[4] || 'smart';
const ev: Record<string, number> = {}, tac: Record<string, number> = {}; let wins = 0, tm = 0, stuck = 0; const t0 = performance.now(); let ticks = 0;
for (let g = 0; g < N; g++) {
  const b = new Battle({ seed: 1000 + g * 77, net }), w = b.world, c = b.cap; let stage = 0, still = 0; const last = new Map<number, [number, number]>(); let alt = 0;
  while (!b.over && w.time < 240) {
    const foes = w.fighters.filter(f => f.side === 1 && f.up && !f.fleeing), i = (c.intent = idle()); let t: Fighter | null = null, bd = 99; for (const f of foes) { const d = w.dist(f, c); if (d < bd) { bd = d; t = f; } }
    if (c.up && t) { if (bd < 4.5) { if (style === 'smart') duel(net, c, t, w, 1 / 60); else { i.yaw = Math.atan2(t.x - c.x, t.z - c.z); if (bd > 1.6) { i.mx = Math.sin(i.yaw); i.mz = Math.cos(i.yaw); } else if (c.phase === 'free' && c.st > 30) { i.heavy = alt++ % 3 > 0; i.light = !i.heavy; } } } else if (stage || w.time > 3) b.squads[0].go(c, t.x, t.z, true); }
    if (!stage && w.time > 9) { stage = 1; b.order(null, { do: g % 3 === 0 ? 'charge' : 'follow' }); if (g % 3 === 1) b.order(w.fighters.filter(f => f.side === 0 && f.kind === 'sword').slice(0, 3).map(f => f.id), { do: 'flank', side: 1 }); }
    b.tick(1 / 60); ticks++;
    if (Math.floor(w.time * 60) % 180 === 0) for (const f of w.fighters) if (f.up) { const q = last.get(f.id), m = Math.hypot(f.intent.mx, f.intent.mz); if (q && m > 0.5 && Math.hypot(q[0] - f.x, q[1] - f.z) < 0.15 && f.phase === 'free' && w.fighters.every(o => o.side === f.side || !o.up || w.dist(o, f) > 5)) { stuck++; if (v) console.log('   STUCK', f.name, f.side, f.role, f.why, f.x.toFixed(1), f.z.toFixed(1)); } last.set(f.id, [f.x, f.z]); }
    for (const e of w.events) { ev[e.k] = (ev[e.k] || 0) + 1; if (e.k === 'tactic') tac[e.tactic] = (tac[e.tactic] || 0) + 1; if (v && (e.k === 'bark' || ['tactic', 'down', 'die', 'up', 'yield', 'flee', 'rally', 'gone', 'lesson', 'lessonLost', 'murder'].includes(e.k))) { const f = w.by(e.id); console.log(`${w.time.toFixed(1).padStart(6)} ${f ? (f.side ? 'THEM ' : 'us   ') + f.name.padEnd(9) : ''} ${e.k === 'bark' ? '"' + e.text + '"' : '* ' + e.k + ' ' + (e.tactic || (e.k === 'lesson' ? e.ctx + '/' + e.choice : ''))}`); } }
    w.events.length = 0; void still; void ANGLE; void A;
  }
  const r = b.report(), n = (s: number, f: string) => r.men.filter(m => m.side === s && m.fate === f).length; if (r.won) wins++; tm += r.time;
  console.log(`#${g} ${r.won ? 'WON ' : b.over ? 'lost' : 'TIME'} ${r.time.toFixed(0)}s  ours: ${n(0, 'standing')} up ${n(0, 'wounded')} wounded ${n(0, 'dead')} dead  theirs: ${n(1, 'dead')} dead ${n(1, 'wounded')} wounded ${n(1, 'prisoner')} yielded ${n(1, 'escaped')} escaped ${n(1, 'standing')} up   captain kills ${c.kills} lessons ${r.lessons.length}`);
}
console.log(`won ${wins}/${N}, average ${(tm / N).toFixed(0)} s, stuck checks failed ${stuck}, ${((performance.now() - t0) / ticks).toFixed(3)} ms per tick`); console.log('tactics', JSON.stringify(tac)); console.log('events', JSON.stringify(ev));
