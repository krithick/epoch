// What does each weapon really do? Every blow is struck in the real rules at a man who stands still, without graphics.
// Usage: node dist/power.cjs [tries] [save]      `save` writes the figures the rack shows
import { writeFileSync } from 'node:fs';
import { SHOOTS, Fighter, MIRROR, WEAPONS, World, idle, type Zone } from '../src/sim/core';
import { Rng } from '../src/sim/rng';
import { GameMap } from '../src/sim/map';
const flat = new GameMap(true), MAN: Record<string, { hp: number; w: string }> = { archer: { hp: 70, w: 'knife' }, spear: { hp: 92, w: 'spear' }, sword: { hp: 100, w: 'sword' }, leader: { hp: 150, w: 'sword' } };
const N = +(process.argv[2] || 60), FOES: [string, string][] = [['archer', 'cloth'], ['spear', 'light'], ['sword', 'mail'], ['leader', 'plate']], keys = Object.keys(WEAPONS);
/** `guard`: he holds his shield on the side that is struck, and we count the blows until it is gone. */
function duel(key: string, kind: string, seed: number, power: boolean, guard: boolean, behind = false) {
  const far = SHOOTS(key) ? 8 : 0;
  const w = new World(flat, new Rng(seed)), m = MAN[kind], c = new Fighter(0, 0, 'captain', 'C', WEAPONS[key], 130, 4.2), v = new Fighter(1, 1, kind, 'V', { ...WEAPONS[m.w === 'knife' ? 'knife' : 'sword'] }, m.hp, 4); w.cuts = new Rng(seed * 31 + 5); w.add(c, 0, 0, 0); w.add(v, 0, 1.7, Math.PI); w.captain = c; let blows = 0, t = 0, floor = 0, cut = 0, first = 0, gone = false; const ev = (w as any).ev.bind(w);
  (w as any).ev = (k: string, f: any, x?: any) => { if (f === v) { if (k === 'hit') { blows++; first ||= x.dmg; } if (k === 'arrowHit' || k === 'pierced') blows++; if (k === 'floored') floor++; if (k === 'sever') cut++; if (k === 'block' && guard) blows++; if (k === 'shatter' && !gone) { gone = true; if (guard && !far) blows++; } } return ev(k, f, x); };
  while (t < 60 && v.up && !(guard && gone)) {
    const i = (c.intent = idle()), z = (guard ? 1 : 1 + (blows % 2)) as Zone; v.intent = idle(); v.x = v.px = c.x; v.z = v.pz = c.z + (far || Math.min(c.w.reach * 0.8, 1.7)); v.kx = v.kz = c.kx = c.kz = 0; v.yaw = behind ? 0 : Math.PI; c.st = 100; if (far) { v.floored = false; v.darts = 0; } c.chain.length = 0; c.fury = 0; v.st = 100; if (guard) { v.intent.block = true; v.intent.guard = far ? 0 : MIRROR[z]; v.hp = v.maxHp; }
    i.yaw = 0; i.zone = z; if (far) { i.at = { x: v.x, y: guard ? 1.42 : 1.22, z: v.z }; i.hold = c.t < 0.86; if (c.phase === 'free') i.strike = true; } else if (c.phase === 'free' && !(guard && !v.blocking)) { if (power) i.power = true; else i.strike = true; } if (!far && c.phase === 'wind' && power) i.hold = c.t < 0.05; w.step(1 / 60); t += 1 / 60; w.events.length = 0;
  }
  return { blows, t, floor, cut, first, dead: !v.up };
}
const avg = (f: (s: number) => number) => { let a = 0; for (let s = 1; s <= N; s++) a += f(s); return a / N; };
const save: Record<string, object> = {};
console.log('weapon'.padEnd(26) + FOES.map(f => ('against ' + f[1]).padEnd(17)).join('') + 'shield gone   thrown down   limb off');
for (const k of keys) { const got: Record<string, number> = {}, rows = FOES.map(([kind, coat]) => { const D = Array.from({ length: N }, (_, s) => duel(k, kind, s + 1, false, false)); got[coat] = Math.round(D.reduce((a, d) => a + d.blows, 0) / N); return `${(D.reduce((a, d) => a + d.first, 0) / N).toFixed(0).padStart(3)}  ${(D.reduce((a, d) => a + d.blows, 0) / N).toFixed(1)}x ${(D.reduce((a, d) => a + d.t, 0) / N).toFixed(1)}s`.padEnd(17); }); const P = Array.from({ length: N }, (_, s) => duel(k, 'leader', s + 1, true, false)), hits = P.reduce((a, d) => a + d.blows, 0), G = avg(s => duel(k, 'sword', s, false, true).blows), all = [...P, ...Array.from({ length: N }, (_, s) => duel(k, 'sword', s + 1, false, false))]; console.log(WEAPONS[k].name.padEnd(26) + rows.join('') + `${G.toFixed(1)} blows`.padEnd(14) + `${(P.reduce((a, d) => a + d.floor, 0) / Math.max(1, hits) * 100).toFixed(0)}% power`.padEnd(14) + `${(all.filter(d => d.cut).length / all.length * 100).toFixed(0)}% of men`); save[k] = { ...(WEAPONS[k].back ? { behind: Math.round(avg(s => duel(k, 'sword', s, false, false, true).blows)) } : {}), cloth: got.cloth, mail: got.mail, plate: got.plate, shield: Math.round(G), down: Math.round(P.reduce((a, d) => a + d.floor, 0) / Math.max(1, hits) * 100) }; }
if (process.argv[3] === 'save') { writeFileSync('assets/measured.json', JSON.stringify(save).replace(/\},/g, '},\n ') + '\n'); console.log('written to assets/measured.json'); }
