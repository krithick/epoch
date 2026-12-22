// How good is the trained brain? Win rates over many fights with fresh seeds.
import { readFileSync } from 'node:fs';
import { handWritten, load } from '../src/sim/brain';
import { Rng } from '../src/sim/rng';
import { Brain, match, predictable, randomHuman } from './match';
const net = load(JSON.parse(readFileSync(process.argv[2] || 'assets/brain.json', 'utf8')).net), T: Brain = { net }, H: Brain = { net: handWritten() }, N = +(process.argv[3] || 1500);
const show = (name: string, f: (r: Rng, s: number) => number) => { let w = 0, l = 0; const r = new Rng(777); for (let k = 0; k < N; k++) { const q = f(r, 5e6 + k * 13); if (q > 0) w++; else if (q < 0) l++; } console.log(`${name.padEnd(58)} win ${(w / N * 100).toFixed(1)}%  lose ${(l / N * 100).toFixed(1)}%  draw ${((N - w - l) / N * 100).toFixed(1)}%`); };
show('trained vs hand-written, one on one', (_r, s) => match([T], [H], s).win);
show('hand-written vs scripted captain, one on one', (r, s) => match([H], [{ human: randomHuman(r) }], s).win);
show('trained vs scripted captain, one on one', (r, s) => match([T], [{ human: randomHuman(r) }], s).win);
show('trained vs predictable captain: habits already known', (r, s) => { const h = predictable(r); return match([T], [{ human: h }], s, true, 30, h).win; });
show('trained vs predictable captain: learns during the fight', (r, s) => match([T], [{ human: predictable(r) }], s, true).win);
show('trained vs predictable captain: never learns', (r, s) => match([T], [{ human: predictable(r) }], s, false).win);
show('two trained vs scripted captain', (r, s) => match([T, T], [{ human: randomHuman(r) }], s).win);
const st: any = {}; let tm = 0; { const r = new Rng(9); for (let k = 0; k < 200; k++) tm += match([T], [{ human: randomHuman(r) }], 7e6 + k, true, 30, null, st).time; } console.log('per duel:', (tm / 200).toFixed(1), 's ', Object.entries(st).map(([k, v]) => `${k} ${((v as number) / 200).toFixed(1)}`).join('  '));
