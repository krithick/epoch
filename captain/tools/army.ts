// Two armies without a captain, both led by the same general: how long it lasts, who wins, how many fall, what it costs. node dist/army.cjs [battles] [men a side]
import { readFileSync } from 'node:fs';
import { Battle } from '../src/sim/battle';
const N = +(process.argv[2] || 6), size = +(process.argv[3] || 90), net = new Float32Array(1), wins = [0, 0, 0]; void readFileSync; let ms = 0, ticks = 0;
for (let k = 0; k < N; k++) {
  const b = new Battle({ seed: 1000 + k * 77, net, mode: 'field', size }), h = b.host!; h.auto = true; if (process.env.EVEN) { h.general!.head = false; h.general!.hp = 100; h.general = null; h.cos[4].morale = 0.85; } b.cap.x = -60; b.cap.z = -120; b.cap.deathless = true; let t = 0; const n: Record<string, number> = {}, first: Record<string, number> = {}; const T = performance.now();
  while (t < 420 && !h.over) { b.tick(1 / 60); t += 1 / 60; ticks++; for (const e of b.world.events) { const q = e.k === 'crowd' ? e.what : e.k; n[q] = (n[q] || 0) + 1; first[q] ??= Math.round(t); if (e.k === 'crowd' && e.what === 'rout') first['rout' + n[q]] = Math.round(t); } b.world.events.length = 0; for (const m of h.men) if (!isFinite(m.x + m.z + m.yaw)) throw new Error('lost a man'); }
  ms += performance.now() - T; wins[h.over]++; const s = (i: 0 | 1) => { const l = h.cos.filter(c => c.side === i); return l.map(c => `${c.kind[0]}${c.kind[1]} ${c.alive}/${c.start}${c.broken ? '!' : ''}`).join(' '); };
  console.log(`#${k} ${h.mind.plan.padEnd(4)} ${['draw', 'WE', 'THEY'][h.over]} ${t.toFixed(0)}s contact ${first.clash}s | ours ${s(0)} | theirs ${s(1)} | ${Object.entries(first).filter(([q]) => /^rout\d/.test(q)).map(([, v]) => v + 's').join(',')} | cut ${n.cut} clash ${n.clash} shield ${n.shield} arrows ${n.arrow}/${n.thunk}/${n.stuck}`);
}
console.log(`ours ${wins[1]} theirs ${wins[2]} open ${wins[0]}; ${(ms / ticks).toFixed(3)} ms a tick`);
