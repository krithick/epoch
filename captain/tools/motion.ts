// Plays blows with the real fight and the real rig, without drawing anything, and measures what the eye would complain about:
// does the man who is hit give way in the first frozen frame, does the blade stop in him, do planted feet slide, can a wrist do that?
// Usage: node dist/motion.cjs [weapon]
import * as THREE from 'three';
import { Body, Kit, Rest, restOf } from '../src/client/rig';
import { Battle } from '../src/sim/battle';
import { WEAPONS, Zone } from '../src/sim/core';
import { readFileSync } from 'node:fs';
import { load } from '../src/sim/brain';
import joints from '../blender/joints.json';
const net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net);
const J = joints as { parent: Record<string, string | null>; at: Record<string, number[]> }, RAD = Math.PI / 180;
function doll() {
  const g = new THREE.Group(), b: Record<string, THREE.Bone> = {}, list: THREE.Bone[] = []; for (const [n, p] of Object.entries(J.parent)) { const q = (b[n] = new THREE.Bone()), a = J.at[n], o = p ? J.at[p] : [0, 0, 0]; q.name = n; q.position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); (p ? b[p] : g).add(q); list.push(q); }
  const m = new THREE.SkinnedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); g.add(m); g.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); return g;
}
const model = doll(), rest: Rest = restOf(model), TIP: Record<string, number> = { sword: 0.92, long: 1.08, spear: 1.55, axe: 1.14 }, kit = (key: string): Kit => ({ weapon: new THREE.Group(), shield: WEAPONS[key].shield ? new THREE.Group() : undefined, tip: TIP[key] || 0.85, key });
const key = process.argv[2] || 'sword', S = 1 / 60, a = new THREE.Vector3(), c = new THREE.Vector3();
function spot(V: Body, at: number, o: THREE.Vector3) { if (at === 0) { V.at('head', o); o.y += 0.10; } else if (at === 3) { V.at('spine', o); o.y -= 0.02; } else { V.at(at === 1 ? 'upperR' : 'upperL', o); V.at('chest', c); o.lerp(c, 0.32); o.y -= 0.1; } return o; }
function run(zone: Zone, power: boolean, hit: boolean) {
  const B = new Battle({ seed: 5, mode: 'duel', rung: 0, weapon: key, net }), w = B.world, m = B.cap, f = w.fighters[1], bm = new Body(model, rest, kit(key)), bf = new Body(model, rest, kit('sword')); f.deathless = true; f.maxHp = f.hp = 9999; m.x = m.px = 0; m.z = m.pz = -18; f.x = f.px = hit ? 0 : 6; f.z = f.pz = -16.2; m.yaw = 0; f.yaw = Math.PI; m.target = f.id;
  let t = 0, at = -1, peak = 0, first = 0, wrist = 0, twist = 0, skateA = 0, skateV = 0, miss = 9, jump = 0, moved = 0, x0 = 0, z0 = 0, held = 0, best: number[] = []; const last = new THREE.Vector3(), v0 = new THREE.Vector3(), tip = new THREE.Vector3(), tips: number[] = [], g = new THREE.Vector3(); const hist: number[] = [], wr: number[] = []; let slip = 0; let slow = 0; let tw: [number, string, number] = [0, '', 0];
  for (let i = 0; i < 150; i++) {
    const n = m.intent; n.block = false; n.mx = n.mz = 0; n.zone = zone; n.power = power && i > 30 && i < 34 && m.phase !== 'act'; n.strike = i === 30 && !power; n.yaw = 0; const q = f.intent; q.strike = q.power = q.shove = q.dodge = q.block = false; q.mx = q.mz = 0; q.yaw = Math.PI; B.script = () => {}; const sd = slow > 0 ? S * 0.015 : S; if (slow > 0) slow -= S; else { w.events.length = 0; w.step(S); }
    if (slow <= 0 || i === 0) for (const e of w.events) if (e.k === 'hit' && at < 0) { at = i; bf.jolt([0, 2, 1, 3][e.zone], e.heavy ? 1.75 : 1.1); bm.bite = 1; slow = e.heavy ? 0.17 : 0.105; x0 = f.x; z0 = f.z; } w.events.length = 0;
    const goal = hit && (m.phase === 'wind' || m.phase === 'act') ? spot(bf, [0, 2, 1, 3][zone], g) : null; bm.update(m, m.x, m.z, m.yaw, sd, 2, i * S, goal, S); bf.update(f, f.x, f.z, f.yaw, sd, 2, i * S, null, S); t += S; if (i < 28) { bm.gauge.skate = bf.gauge.skate = 0; continue; }
    if (['wind', 'act', 'rec'].includes(m.phase)) { wrist = Math.max(wrist, bm.gauge.wrist); twist = Math.max(twist, bm.gauge.twist); if (m.phase === 'act') miss = Math.min(miss, bm.gauge.miss || 9); } skateA = Math.max(skateA, bm.gauge.skate); if (at >= 0) { peak = Math.max(peak, bf.gauge.chest); if (i === at + 2) first = bf.gauge.chest; skateV = Math.max(skateV, bf.gauge.skate); moved = Math.hypot(f.x - x0, f.z - z0); if (i <= at + 1) tip.copy(bm.tipWorld); if (bm.tipWorld.distanceTo(tip) < 0.05) held++; }
    if (process.env.TRACE === zone + (power ? 'p' : '')) console.log(i, m.phase, m.t.toFixed(3), 'wrist', bm.gauge.wrist.toFixed(0), 'twist', bm.gauge.twist.toFixed(0), 'tip', bm.tipWorld.toArray().map(q => q.toFixed(2)).join(' '), 'grip->', bm.bladeDir.toArray().map(q => q.toFixed(2)).join(' '), 'pole', (bm as any).arms.R.pole.toArray().map((q: number) => q.toFixed(1)).join(' '), 'fore', bm.P.handR.clone().sub(bm.P.foreR).normalize().toArray().map(q => q.toFixed(2)).join(' '), 'palm', new THREE.Vector3(0, -1, 0).applyQuaternion(bm.D.handR).toArray().map(q => q.toFixed(1)).join(' '), 'want', bm.palm.toArray().map(q => q.toFixed(1)).join(' '));
    if (['wind', 'act', 'rec'].includes(m.phase)) { const g2 = bm.gauge.twist; hist.push(g2); wr.push(bm.gauge.wrist); slip = Math.max(slip, bm.gauge.slip); } if (['wind', 'act', 'rec'].includes(m.phase) && bm.gauge.twist > tw[0]) tw = [bm.gauge.twist, m.phase, m.t]; a.copy(bm.tipWorld); if (i > 29) { const vel = a.clone().sub(last); if (i > 30) { const j = vel.clone().sub(v0).length() * 3600; if (j > jump && m.phase !== 'act') { jump = j; best = [i, m.t]; } } v0.copy(vel); } last.copy(a); tips.push(a.x, a.y, a.z);
  } return { at, first, peak, wrist, twist, skateA, skateV, miss, held, moved, tips, jump, best, tw, slip, over: hist.filter(q => q > 95).length / Math.max(1, hist.length), bent: wr.filter(q => q > 80).length / Math.max(1, wr.length) };
}
console.log(`${WEAPONS[key].name}\n                 chest at 2nd frozen frame   at most   blade holds   he moves back   feet slide him/you   wrist bend  twist   tip from mark   hit and miss apart`);
for (const [n, z] of [['from above', 0], ['from the right', 1], ['from the left', 2], ['thrust', 3]] as const) for (const p of [false, true]) {
  const h = run(z as Zone, p, true), m = run(z as Zone, p, false), k = (h.at - 28 + 9 + 6) * 3, far = Math.hypot(h.tips[k] - m.tips[k], h.tips[k + 1] - m.tips[k + 1], h.tips[k + 2] - m.tips[k + 2]);
  console.log(`${(n + (p ? ', power' : '')).padEnd(24)} ${h.at < 0 ? 'NO HIT' : ''}${h.first.toFixed(0).padStart(6)}°${h.peak.toFixed(0).padStart(13)}°${(h.held / 60 * 1000).toFixed(0).padStart(10)} ms${h.moved.toFixed(2).padStart(13)} m${(h.skateV * 100).toFixed(1).padStart(11)} / ${(Math.max(h.skateA, m.skateA) * 100).toFixed(1)} cm${h.wrist.toFixed(0).padStart(14)}°${Math.max(h.twist, m.twist).toFixed(0).padStart(7)}°${(h.miss * 100).toFixed(1).padStart(11)} cm${(far * 100).toFixed(0).padStart(14)} cm   twist most in ${h.tw[1]} ${h.tw[2].toFixed(2)}, over 95° ${(h.over * 100).toFixed(0)}%, wrist over 80° ${(h.bent * 100).toFixed(0)}%, hilt slides ${h.slip.toFixed(0)}°`);
} void RAD;
