// Scenario smoke test: new battlefields, bigger tables, weather, war powers and multi-day battles.
// Usage: node dist/scen.cjs
import { World, Scenario, ScenUnit } from '../src/sim/world';
import * as D from '../src/sim/data';
import { armyFor } from '../src/sim/armies';
import { Rng } from '../src/sim/rng';

function armies(cults: number[], w: number, h: number): ScenUnit[] {
  const out: ScenUnit[] = [];
  for (let s = 0; s < 2; s++) {
    const face = s === 0 ? -Math.PI / 2 : Math.PI / 2, fx = Math.cos(face), fy = Math.sin(face), rx = -fy, ry = fx;
    const frontY = s === 0 ? h - 88 * h / 320 : 88 * h / 320;
    for (const d of armyFor(cults[s], new Rng(5))) {
      if (D.TYPES[D.TYPE_INDEX[d.k]].cls === 'cmd' && s === 1) continue;     // let the engine add one
      out.push({ side: s, k: d.k, x: w / 2 + rx * d.lat - fx * d.dep, y: frontY + ry * d.lat - fy * d.dep, face, strength: 0.6 + 0.4 * ((d.lat + 200) % 7) / 7, form: d.form });
    }
  }
  return out;
}
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const tests: { kind: string; size: number; cults: number[]; weather: string; hour: number; powers?: boolean }[] = [
  { kind: 'pass', size: 0, cults: [2, 3], weather: 'clear', hour: 9 },
  { kind: 'coast', size: 1, cults: [0, 1], weather: 'rain', hour: 9 },
  { kind: 'town', size: 0, cults: [2, 3], weather: 'fog', hour: 9, powers: true },
  { kind: 'fortress', size: 1, cults: [3, 2], weather: 'clear', hour: 9 },
  { kind: 'trenches', size: 0, cults: [2, 3], weather: 'storm', hour: 9 },
  { kind: 'farmland', size: 2, cults: [0, 3], weather: 'snow', hour: 16 },
  { kind: 'desert', size: 0, cults: [0, 1], weather: 'heat', hour: 18 },
];
for (const T of tests) {
  const S = D.MAP_SIZES[T.size];
  const scen: Scenario = { w: S.w, h: S.h, kind: T.kind, units: armies(T.cults, S.w, S.h), weather: T.weather, hour: T.hour, timeScale: 60, dayCycle: true };
  const t0 = performance.now();
  const w = new World(4242, T.kind, -1, T.cults, scen);
  let days = 0, maxTick = 0, events = 0;
  const did: string[] = [];
  while (!w.ended && w.t < 40 * 60) {
    const s = performance.now(); w.step(); const dt = performance.now() - s; if (dt > maxTick) maxTick = dt;
    events += w.events.length; w.events.length = 0; w.patches.length = 0; w.added.length = 0;
    if (w.dusk) { if (days < 1) { w.nextDay(); days++; did.push('night'); } else w.forceEnd('Both armies are spent after two days.'); }
    if (T.powers) {
      if (w.tick === 300) { w.ignite(S.w / 2, S.h / 2, 16); did.push('fire'); }
      if (w.tick === 400) { const u = w.spawnLive({ side: 0, k: D.TYPES.find(t => t.culture === T.cults[0] && t.cls === 'cav')!.key, x: 40, y: S.h / 2 }); did.push(u ? 'spawn' : 'spawn-failed'); }
      if (w.tick === 500) { w.shell(S.w / 2, S.h * 0.3); w.setWeather('rain'); w.paintGround(S.w / 2, S.h / 2, 20, 'trench'); did.push('shell+rain+trench'); }
      if (w.tick === 600) { w.inspire(0); w.panic(5); w.supply(1, false); w.killGeneral(1); did.push('morale'); }
      if (w.tick === 700) { w.removeUnit(3); w.freeze(true); w.setHour(22); did.push('remove+freeze+night'); }
    }
  }
  const r = w.report();
  console.log(`${T.kind.padEnd(9)} ${S.key} ${w.units.length} units ${w.n} men  ${T.weather.padEnd(6)} day ${w.day} ${fmt(w.t)}  winner ${w.winner >= 0 ? D.CULTURES[w.cultures[w.winner]].name : 'none'}  ` +
    `${(performance.now() - t0) / w.tick > 0 ? ((performance.now() - t0) / w.tick).toFixed(2) : '?'} ms/tick (max ${maxTick.toFixed(1)})  ${r.reason}  ${did.join(',')}  fire:${w.burning.length}`);
}
