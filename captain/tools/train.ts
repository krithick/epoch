// Self-play training by evolution strategies. Every generation tries small random changes to the brain,
// plays them against earlier versions of itself, the hand-written brain and scripted players with habits,
// and moves the weights towards what won.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PARAMS, handWritten, load } from '../src/sim/brain';
import { Rng } from '../src/sim/rng';
import { Brain, match, predictable, randomHuman } from './match';

function games(net: Float32Array, league: Float32Array[], seed: number, n: number) {
  const r = new Rng(seed); let sum = 0; const me: Brain = { net };
  for (let g = 0; g < n; g++) {
    const k = r.next(), foe: Brain = r.chance(0.2) ? { net: league[0] } : { net: r.pick(league) }, s = r.int(1e9), dude: Brain = { human: randomHuman(r) };
    const pred = r.chance(0.6), hum = pred ? predictable(r) : null, told = pred && r.chance(0.75) ? hum : null; if (hum) (dude as any).human = hum;
    let q; if (k < 0.24) q = match([me], [foe], s); else if (k < 0.36) q = match([me, me], [foe, foe], s); else if (k < 0.8) q = match([me], [dude], s, true, 30, told); else if (k < 0.94) q = match([me, me], [dude], s, true, 30, told); else q = match([me], [foe, foe], s);
    sum += q.win * 0.6 + (q.dealt - q.taken) + (q.win === 0 ? -0.7 : 0) - (q.win > 0 ? q.time * 0.008 : 0);
  }
  return sum / n;
}
if (!isMainThread) {
  parentPort!.on('message', (m: any) => {
    const { theta, league, jobs, sigma, n } = m; const out: [number, number, number][] = [], p = new Float32Array(PARAMS);
    for (const j of jobs as { id: number; noise: number; seed: number }[]) {
      const r = new Rng(j.noise), eps = new Float32Array(PARAMS); for (let k = 0; k < PARAMS; k++) eps[k] = r.gauss();
      for (let k = 0; k < PARAMS; k++) p[k] = theta[k] + sigma * eps[k]; const a = games(p, league, j.seed, n);
      for (let k = 0; k < PARAMS; k++) p[k] = theta[k] - sigma * eps[k]; const b = games(p, league, j.seed, n); out.push([j.id, a, b]);
    }
    parentPort!.postMessage(out);
  });
} else {
  const secs = +(process.argv[2] || 60), file = process.argv[3] || 'assets/brain.json', W = 4;
  let theta: Float32Array = existsSync(file) && process.argv[4] !== 'fresh' ? load(JSON.parse(readFileSync(file, 'utf8')).net) : handWritten();
  const workers = Array.from({ length: W }, () => new Worker(__filename, { workerData: 0 })); void workerData;
  const league: Float32Array[] = [handWritten(), theta.slice()], m = new Float32Array(PARAMS), v = new Float32Array(PARAMS), PAIRS = 40, n = 10, sigma = 0.09; let gen = 0, played = 0; const start = Date.now(); const rr = new Rng(Date.now());
  const ask = (w: Worker, msg: any) => new Promise<[number, number, number][]>(res => { w.once('message', res); w.postMessage(msg); });
  (async () => {
    while ((Date.now() - start) / 1000 < secs) {
      gen++; const jobs = Array.from({ length: PAIRS }, (_, id) => ({ id, noise: rr.int(2 ** 31), seed: rr.int(2 ** 31) }));
      const res = (await Promise.all(workers.map((w, k) => ask(w, { theta, league, sigma, n, jobs: jobs.filter((_, q) => q % W === k) })))).flat(); played += PAIRS * 2 * n;
      const all = res.flatMap(([id, a, b]) => [[a, id, 1], [b, id, -1]]).sort((x, y) => x[0] - y[0]), grad = new Float32Array(PARAMS), wt = new Float32Array(PAIRS);
      all.forEach(([, id, s], rank) => { wt[id] += s * (rank / (all.length - 1) - 0.5); });
      for (let q = 0; q < PAIRS; q++) { const r = new Rng(jobs[q].noise); for (let k = 0; k < PARAMS; k++) grad[k] += wt[q] * r.gauss(); }
      const lr = 0.035 * Math.max(0.25, 1 - (Date.now() - start) / 1000 / secs * 0.75); for (let k = 0; k < PARAMS; k++) { const g = grad[k] / (PAIRS * sigma) - theta[k] * 0.0006; m[k] = 0.9 * m[k] + 0.1 * g; v[k] = 0.99 * v[k] + 0.01 * g * g; theta[k] += lr * (m[k] / (1 - 0.9 ** gen)) / (Math.sqrt(v[k] / (1 - 0.99 ** gen)) + 1e-8); }
      if (gen % 12 === 0) { league.push(theta.slice()); if (league.length > 9) league.splice(1 + rr.int(league.length - 3), 1); }
      if (gen % 15 === 0) { const mean = all.reduce((s, x) => s + x[0], 0) / all.length; console.log(`gen ${gen}  ${played} fights  score ${mean.toFixed(3)}  ${((Date.now() - start) / 1000).toFixed(0)}s`); writeFileSync(file, JSON.stringify({ fights: played, net: Array.from(theta, x => +x.toFixed(4)) })); }
    }
    writeFileSync(file, JSON.stringify({ fights: played, net: Array.from(theta, x => +x.toFixed(4)) })); console.log(`done: ${gen} generations, ${played} fights`); process.exit(0);
  })();
}
