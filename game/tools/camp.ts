// Headless campaign test: AI against AI for up to three years, battles decided by the dice, and
// a few battles fought on the real tactical simulation to check results flow back.
declare const process: { argv: string[] };
import * as M from '../src/campaign/model';
import { World } from '../src/sim/world';
import { MATCHUPS, CULTURES } from '../src/sim/data';

const args = process.argv.slice(2);
const runs = +(args[0] || 4);
for (let r = 0; r < runs; r++) {
  const m = MATCHUPS[r % MATCHUPS.length];
  const size = (['s', 'm', 'l'] as const)[r % 3];
  const c = M.newCampaign({ seed: 1000 + r * 77, cultures: m.cultures, player: -1, size, match: m.key });
  const t0 = Date.now();
  let battles = 0, tactical = 0, maxStep = 0;
  const towns0 = c.towns.map(t => t.owner);
  for (let h = 0; h < 24 * 365 * 3 && !c.over; h++) {
    const s0 = Date.now();
    if (!M.stepHour(c)) {
      if (c.pending) {
        battles++;
        if (tactical < 1 && r === 0) {
          const b = M.battleScenario(c, c.pending);
          const w = new World(b.seed, b.scen.kind!, -1, b.cultures, b.scen);
          let steps = 0;
          while (!w.ended && steps < 20000) { w.step(); if (w.dusk) w.nextDay(); steps++; }
          if (!w.ended) w.forceEnd('Test timeout.');
          const rep = w.report();
          const res = M.applyTactical(c, rep, b.tside, b.scen.hour);
          tactical++;
          console.log(`   tactical: ${b.scen.kind} ${b.scen.w}x${b.scen.h}, ${b.scen.units!.length} units, ${steps} steps, day ${rep.day}: ${res.title}, winner ${CULTURES[c.factions[res.winner].culture].name}, losses ${res.losses.join('/')}, refs matched ${rep.units.filter((u: any) => u.ref).length}`);
        } else M.autoResolve(c);
      }
    }
    maxStep = Math.max(maxStep, Date.now() - s0);
  }
  const caps = c.towns.filter((t, k) => t.owner !== towns0[k]).length;
  const men = [0, 1].map(s => c.armies.filter(a => a.side === s).reduce((a, x) => a + M.armyMen(x), 0));
  console.log(`${m.key} ${size} ${c.W}x${c.H}: ${c.over ? `${CULTURES[c.factions[c.over.winner].culture].name} won on day ${c.day}` : `no winner after ${c.day} days`} · ${battles} battles · ${caps} towns changed hands · armies ${c.armies.filter(a => a.side === 0).length}/${c.armies.filter(a => a.side === 1).length} men ${men.join('/')} · gold ${c.factions.map(f => f.gold).join('/')} · ${(Date.now() - t0) / 1000}s, slowest step ${maxStep}ms · json ${(JSON.stringify(c).length / 1024).toFixed(0)}KB`);
  const key = c.log.filter(l => l.key).slice(-6);
  for (const l of key) console.log(`     ${M.dateText(c, l.day)}: ${l.s}`);
}
