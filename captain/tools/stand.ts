// Writes the poses the character pictures are taken in, straight from the game's own rig. Usage: node dist/stand.cjs > blender/stands.json
import * as THREE from 'three';
import { Body, Kit, Rest, restOf } from '../src/client/rig';
import { Battle } from '../src/sim/battle';
import { WEAPONS } from '../src/sim/core';
import { readFileSync } from 'node:fs';
import { load } from '../src/sim/brain';
import joints from '../blender/joints.json';
const J = joints as { parent: Record<string, string | null>; at: Record<string, number[]> }, net = load(JSON.parse(readFileSync('assets/brain.json', 'utf8')).net), g = new THREE.Group(), b: Record<string, THREE.Bone> = {}, list: THREE.Bone[] = [];
for (const [n, p] of Object.entries(J.parent)) { const q = (b[n] = new THREE.Bone()), a = J.at[n], o = p ? J.at[p] : [0, 0, 0]; q.name = n; q.position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); (p ? b[p] : g).add(q); list.push(q); } const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); g.add(mesh); g.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list)); const rest: Rest = restOf(g), out: Record<string, any> = {};
/** key, weapon, what he does, how long, look */
for (const [name, key, what, frames, look] of [['proud', 'sword', 'calm', 200, 0.35], ['guard', 'sword', 'free', 90, 0.1], ['block', 'sword', 'block1', 60, 0.1], ['high', 'sword', 'blow0', 14, 0.1], ['right', 'sword', 'blow1', 14, 0.1], ['pole', 'axe', 'free', 90, 0.1], ['two', 'long', 'free', 90, 0.1], ['spear', 'spear', 'block2', 60, 0.1]] as [string, string, string, number, number][]) {
  const B = new Battle({ seed: 5, mode: 'duel', rung: 0, weapon: key, net }), w = B.world, m = B.cap, kit: Kit = { weapon: new THREE.Group(), shield: WEAPONS[key].shield ? new THREE.Group() : undefined, tip: 0.9, key }, q = new Body(g, rest, kit); m.x = m.px = 0; m.z = m.pz = -18; m.yaw = 0; q.look = look;
  for (let i = 0; i < 100 + frames; i++) { const n = m.intent; n.mx = n.mz = 0; n.yaw = 0; n.strike = n.power = n.shove = false; n.block = what.startsWith('block'); n.guard = +what.slice(-1) as any || 1; if (what.startsWith('blow')) { n.zone = +what.slice(-1) as any; n.strike = i === 100; } w.fighters[1].x = 20; w.step(1 / 60); m.x = m.px = 0; m.z = m.pz = -18; q.update(m, 0, -18, 0, 1 / 60, what === 'calm' ? 20 : 2, i / 60); }
  const D: any = {}; for (const [k, d] of Object.entries(q.D)) D[k] = d.toArray().map(v => +(v as number).toFixed(5)); const put = (o?: THREE.Object3D) => o ? { p: o.position.toArray().map(v => +v.toFixed(4)), q: o.quaternion.toArray().map(v => +(v as number).toFixed(5)) } : null; const P = q.P.hips.clone().sub(rest.p.hips); out[name] = { D, hip: P.toArray().map(v => +v.toFixed(4)), weapon: put(kit.weapon), shield: put(kit.shield), key };
} console.log(JSON.stringify(out));
