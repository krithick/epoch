// AI arena: runs many full AI-vs-AI battles headless and reports how they went.
declare const process: { argv: string[] };
// Usage: node dist/arena.cjs [battles] [mapKind] [mode] [matchup]
//   mode: v (print every log line) or units; matchup: musket, classical, clash-rf, clash-bm
import { World } from '../src/sim/world';
import * as D from '../src/sim/data';

const N = Number(process.argv[2] || 12);
const kindArg = process.argv[3] || 'all';
const verbose = process.argv[4] === 'v';
const kinds = kindArg === 'all' ? ['plain', 'hills', 'riverflank', 'crossing', 'forest'] : [kindArg];
const match = D.MATCHUPS.find(m => m.key === (process.argv[5] || 'musket')) || D.MATCHUPS[0];
const cults = match.cultures, nm = cults.map(c => D.CULTURES[c].name), ab = nm.map(n => n.slice(0, 2).toUpperCase());
console.log(`${match.title}: ${nm[0]} (south) against ${nm[1]} (north)`);

let wins = [0, 0], totalT = 0, totalMs = 0, ticks = 0, timeouts = 0;
const keyCounts = new Map<string, number>();
for (let b = 0; b < N; b++) {
  const kind = kinds[b % kinds.length];
  const seed = 1000 + b * 7919;
  const w = new World(seed, kind, -1, cults);
  const t0 = performance.now();
  let lastLog = 0, maxTick = 0;
  while (!w.ended && w.t < 20 * 60 + 1) {
    const s = performance.now();
    w.step();
    const dt = performance.now() - s; if (dt > maxTick) maxTick = dt;
    w.events.length = 0;
    if (verbose && w.log.length > lastLog) { for (const l of w.log.slice(lastLog)) console.log(`  ${fmt(l.t)} [${l.side < 0 ? '--' : l.side === 0 ? ab[0] : ab[1]}] ${l.s}`); lastLog = w.log.length; }
  }
  const ms = performance.now() - t0;
  totalMs += ms; ticks += w.tick; totalT += w.t;
  if (w.winner >= 0) wins[w.winner]++;
  if (w.t > 20 * 60) timeouts++;
  const r = w.report();
  for (const l of w.log) {
    const k = /relieve/.test(l.s) ? 'line relief' : /Hammer and anvil/.test(l.s) ? 'cavalry into rear' : /into its flank/.test(l.s) ? 'flank attack' : /balk/.test(l.s) ? 'horses balk' :
      /breaks and runs/.test(l.s) ? 'unit routs' : /shattered/.test(l.s) ? 'unit shattered' : /rallied/.test(l.s) ? 'unit rallies' : /triarii/.test(l.s) ? 'triarii committed' :
      /refuses battle/.test(l.s) ? 'cavalry refuses battle' : /gives ground/.test(l.s) ? 'gives ground to pikes' : /pushes in/.test(l.s) ? 'pushes inside the pikes' : /courier/i.test(l.s) ? 'courier lost' : /turns to meet/.test(l.s) ? 'wheel to flank' : /takes command/.test(l.s) ? 'officer promoted' : /high ground|Broken ground|broken\./.test(l.s) ? 'terrain hold' :
      /forms square/.test(l.s) ? 'forms square' : /fires a volley/.test(l.s) ? 'killing volley' : /with the bayonet/.test(l.s) ? 'bayonet charge' : /falters/.test(l.s) ? 'charge falters' :
      /smashes a gun/.test(l.s) ? 'gun smashed' : /La Garde/.test(l.s) ? 'Guard committed' : /now is your time|Their Guard is coming/.test(l.s) ? 'British Guards counter' : /Recall/.test(l.s) ? 'recall from pursuit' :
      /never seen firearms/.test(l.s) ? 'first sight of guns' : /fire-engines/.test(l.s) ? 'ancients stop waiting' : /deploys from column/.test(l.s) ? 'column deploys' : '';
    if (k) keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
  }
  const [a, c] = r.sides;
  console.log(`#${b + 1} ${kind.padEnd(10)} seed ${seed}  ${fmt(w.t)}  winner ${(w.winner >= 0 ? nm[w.winner] : 'none').padEnd(8)}  ` +
    `${ab[0]} k${a.killed}/f${a.fled}/s${a.surrendered}/ok${a.standing}  ${ab[1]} k${c.killed}/f${c.fled}/s${c.surrendered}/ok${c.standing}  ` +
    `${(ms / w.tick).toFixed(2)} ms/tick (max ${maxTick.toFixed(1)})  ${r.reason}`);
}
console.log(`\n${nm[0]} ${wins[0]} : ${wins[1]} ${nm[1]}   timeouts ${timeouts}   avg battle ${fmt(totalT / N)}   avg ${(totalMs / ticks).toFixed(2)} ms per tick (${(1000 / (totalMs / ticks) / 10).toFixed(0)}x real time)`);
console.log('Events across all battles:', [...keyCounts].map(([k, v]) => `${k} ${v}`).join(', '));

function fmt(t: number) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; }

// Per-unit breakdown of one battle: node dist/arena.cjs 1 plain units
if (process.argv[4] === 'units') {
  const w = new World(1000, kinds[0], -1, cults);
  const marks: string[] = [];
  let next = 20;
  while (!w.ended && w.t < 1200) {
    w.step(); w.events.length = 0;
    if (w.t >= next) {
      next += 20;
      marks.push(`${fmt(w.t)} ` + w.units.filter(u => u.t.cls !== 'cmd').map(u => `${u.name.split(' ')[0].slice(0, 4)}${u.name.includes('of ') ? u.name.split('of ')[1].slice(0, 3) : (u.name.split(' ')[1] || '').slice(0, 3)}:${D.UNIT_STATE_NAMES[u.state][0]}${Math.round(u.strength * 100)}/c${Math.round(u.cohesion * 100)}/s${Math.round(u.avgStress * 100)}/f${Math.round(u.avgFatigue * 100)}`).join(' '));
    }
  }
  for (const m of marks) console.log(m);
  console.log('\nunit                         side  men  dead kills  state');
  for (const u of w.units) {
    let dead = 0, kills = 0;
    for (const i of u.members) { if (w.act[i] === D.A_DEAD) dead++; kills += w.kills[i]; }
    console.log(`${u.name.padEnd(28)} ${ab[u.side]}   ${String(u.initial).padStart(3)}  ${String(dead).padStart(4)} ${String(kills).padStart(5)}  ${D.UNIT_STATE_NAMES[u.state]} ${u.brokeCauses.join('; ')}`);
  }
}
