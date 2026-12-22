// Is what the training ground shows what really happens? The same fight with and without somebody listening, chances against counts, and the switches.
import { readFileSync } from 'node:fs';
import { Battle } from '../src/sim/battle';
import { ACTIONS, Thought, load } from '../src/sim/brain';
import { Zone, idle } from '../src/sim/core';
const net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net);
/** A simple captain with his own dice, so that he plays the same whoever listens. */
function fight(seed: number, secs: number, set: (b: Battle) => void) {
  const b = new Battle({ seed, net, mode: 'ring', rung: seed % 5, weapon: 'sword' }), w = b.world, c = b.cap, f = w.fighters[1]; c.deathless = f.deathless = true; set(b); let s = seed * 7919 + 1; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, n: Record<string, number> = {}; let next = 0.5, up = 0, trail = 0;
  while (w.time < secs) {
    const i = (c.intent = idle()), d = w.dist(c, f), a = Math.atan2(f.x - c.x, f.z - c.z); i.yaw = a; if (d > 2) { i.mx = Math.sin(a); i.mz = Math.cos(a); } if (w.time > next) { next = w.time + 0.5 + R() * 1.4; i.zone = (R() * 4 | 0) as Zone; if (R() < 0.2) i.power = true; else i.strike = true; if (R() < 0.4) up = w.time + 0.7; } i.block = w.time < up;
    b.tick(1 / 60); for (const q of [c, f]) if (q.hp < q.maxHp * 0.3) q.hp = q.maxHp; for (const e of w.events) if (e.id === 1) n[e.k] = (n[e.k] || 0) + 1; w.events.length = 0; trail = (trail * 31 + c.x * 1e4 + f.z * 1e4 + f.hp * 100 + f.st * 10 + f.plan) % 1e9;
  } return { b, n, trail };
}
let same = 0; for (let k = 1; k <= 6; k++) { const A1 = fight(k, 60, () => 0), B1 = fight(k, 60, b => { b.world.fighters[1].tap = () => 0; }); if (A1.trail === B1.trail) same++; } console.log(`the same fight with and without a listener: ${same} of 6 identical`);
const want = new Array(11).fill(0), got = new Array(11).fill(0), side = [0, 0, 0, 0], sgot = [0, 0, 0, 0], g = [0, 0, 0, 0], ggot = [0, 0, 0, 0]; let n = 0, bad = 0, tip = 0; for (let k = 1; k <= 10; k++) fight(k + 50, 60, b => { b.world.fighters[1].tap = (t: Thought) => { if (t.kind === 'guard') { t.guard.forEach((p, z) => (g[z] += p)); ggot[t.guess]++; return; } n++; t.p.forEach((p, a) => { want[a] += p; if (p > 0 && t.no[a]) bad++; }); got[t.pick]++; if (t.no[t.pick]) bad++; if (t.why.length) tip++; if (t.pick >= 5 && t.pick <= 8 && !t.combo) { t.side.forEach((p, z) => (side[z] += p)); sgot[t.zone]++; } }; });
console.log(`${n} decisions, forbidden ones chosen or given a chance: ${bad}, with a reason found: ${(tip / n * 100).toFixed(0)}%`); console.log('move'.padEnd(14), 'shown  happened'); ACTIONS.forEach((a, i) => console.log(a.padEnd(14), want[i].toFixed(0).padStart(5), String(got[i]).padStart(7))); console.log('strike sides  shown', side.map(v => v.toFixed(0)).join(' '), ' happened', sgot.join(' ')); console.log('guard sides   shown', g.map(v => v.toFixed(0)).join(' '), ' happened', ggot.join(' '));
for (const l of ['still', 'block', 'attack', ''] as const) { const { n } = fight(3, 60, b => { b.world.fighters[1].leash = l; }); console.log((l || 'full brain').padEnd(12), 'raised a weapon', n.wind || 0, ' raised a guard', n.guard || 0, ' blocked', (n.block || 0) + (n.parry || 0)); }
{ const { n } = fight(3, 20, b => { const f = b.world.fighters[1]; f.leash = 'still'; const old = b.tick.bind(b); let t = 0; b.tick = (dt: number) => { t += dt; if (t > 2) { t = 0; f.told = { a: 5, z: 2 }; } old(dt); }; }); console.log('told to strike every two seconds while standing still: raised', n.wind || 0, 'swung', n.swing || 0); }
