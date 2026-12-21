// Bodies. There are no recorded animations: each frame the pose is worked out from what the fighter is doing,
// and the arms and legs reach for it (two-bone inverse kinematics). The feet walk on the real ground.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Fighter } from '../sim/core';
import { floor } from '../sim/map';

type V3 = THREE.Vector3; type Q = THREE.Quaternion;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PARENT: Record<string, string | null> = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const n of ['L', 'R']) Object.assign(PARENT, { ['shoulder' + n]: 'chest', ['upper' + n]: 'shoulder' + n, ['fore' + n]: 'upper' + n, ['hand' + n]: 'fore' + n, ['thigh' + n]: 'hips', ['shin' + n]: 'thigh' + n, ['foot' + n]: 'shin' + n });
const NAMES = Object.keys(PARENT);
export interface Rest { q: Record<string, Q>; p: Record<string, V3>; rootInv: THREE.Matrix4; rootQ: Q }
export function restOf(scene: THREE.Object3D): Rest {
  scene.updateMatrixWorld(true); const q: any = {}, p: any = {}; let hips!: THREE.Object3D;
  scene.traverse(o => { if (NAMES.includes(o.name) && (o as any).isBone) { q[o.name] = o.getWorldQuaternion(new THREE.Quaternion()); p[o.name] = o.getWorldPosition(v()); if (o.name === 'hips') hips = o; } });
  for (const n of NAMES) if (!p[n]) throw new Error('model has no bone ' + n);
  return { q, p, rootInv: hips.parent!.matrixWorld.clone().invert(), rootQ: hips.parent!.getWorldQuaternion(new THREE.Quaternion()) };
}

// a pose is a flat list of numbers so that poses can be mixed
const HX = 0, HY = 1, HZ = 2, PITCH = 3, ROLL = 4, TWIST = 5, HYAW = 6, NYAW = 7, NPITCH = 8, HR = 9, WR = 12, HL = 15, SN = 18, LEN = 21;
type Pose = number[];
const pose = (hip: number[], pitch: number, roll: number, twist: number, hr: number[], wr: number[], hl: number[], sn: number[] = [0.35, 0.05, 1]): Pose => [...hip, pitch, roll, twist, 0, 0, 0, ...hr, ...wr, ...hl, ...sn];
const mix = (a: Pose, b: Pose, t: number, o: Pose) => { for (let k = 0; k < LEN; k++) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
const ease = (t: number) => t * t * (3 - 2 * t), clamp = (t: number, a = 0, b = 1) => Math.max(a, Math.min(b, t));

const SH_READY = [0.22, 1.27, 0.34], SH_LOW = [0.42, 1.02, 0.12];
interface Cut { wind: Pose; mid: Pose; end: Pose }
const CALM: Record<string, Pose> = {
  sword: pose([0, 0, 0], 0.02, 0, 0, [-0.40, 0.98, 0.10], [-0.12, -0.62, 0.78], SH_LOW, [0.92, 0, 0.35]), spear: pose([0, 0, 0], 0.02, 0, 0, [-0.38, 1.12, 0.22], [0.02, 1, 0.06], SH_LOW, [0.92, 0, 0.35]),
  axe: pose([0, 0, 0], 0.03, 0, -0.1, [-0.26, 1.20, 0.26], [-0.42, 0.88, 0.2], [0, 0, 0]), knife: pose([0, 0, 0], 0.02, 0, 0, [-0.36, 0.98, 0.10], [0, -0.5, 0.85], [0.40, 1.05, 0.22], [0, 0, 1]),
};
const READY: Record<string, Pose> = {
  sword: pose([0, -0.08, 0], 0.10, 0, -0.18, [-0.40, 1.34, 0.14], [-0.10, 0.90, 0.42], SH_READY, [0.18, 0.03, 1]), spear: pose([0, -0.08, 0], 0.10, 0, -0.35, [-0.34, 1.20, 0.10], [0.10, 0.10, 1], SH_READY, [0.18, 0.03, 1]),
  axe: pose([0, -0.08, 0], 0.12, 0, -0.32, [-0.22, 1.24, 0.34], [0.05, 0.78, 0.62], [0, 0, 0]), knife: pose([0, -0.10, 0], 0.14, 0, -0.1, [-0.26, 1.16, 0.36], [0.05, 0.35, 0.93], [0.34, 1.14, 0.30], [0, 0, 1]),
};
const GUARD: Record<string, Pose> = {
  shield: pose([0, -0.14, 0.02], 0.16, 0, -0.12, [-0.42, 1.24, 0.02], [-0.15, 0.8, 0.55], [0.07, 1.36, 0.45], [0.02, 0.08, 1]), axe: pose([0, -0.13, 0], 0.08, 0, 0, [-0.30, 1.52, 0.44], [0.90, 0.36, 0.12], [0, 0, 0]), knife: pose([0, -0.12, -0.03], -0.02, 0, 0, [-0.12, 1.42, 0.38], [0.6, 0.75, 0.2], [0.22, 1.40, 0.34], [0, 0, 1]),
};
const c = (wind: Pose, mid: Pose, end: Pose): Cut => ({ wind, mid, end });
const S1 = [0.36, 1.16, 0.26], S2 = [0.40, 1.12, 0.08];
const CUTS: Record<string, Cut[]> = {
  sword: [
    c(pose([-0.03, -0.07, -0.05], 0.03, 0.03, -0.70, [-0.50, 1.52, -0.10], [-0.42, 0.72, -0.55], S1), pose([0, -0.10, 0.08], 0.18, 0, 0.0, [-0.12, 1.32, 0.62], [-0.10, 0.12, 1], S2), pose([0.03, -0.12, 0.12], 0.26, -0.05, 0.75, [0.34, 1.08, 0.36], [0.86, -0.30, 0.42], [0.46, 1.08, -0.06], [0.8, 0, 0.6])),
    c(pose([0.03, -0.08, 0.02], 0.12, -0.03, 0.72, [0.32, 1.40, 0.16], [0.72, 0.60, -0.35], S2), pose([0, -0.10, 0.08], 0.18, 0, 0.05, [-0.02, 1.30, 0.62], [0.08, 0.08, 1], S2), pose([-0.03, -0.10, 0.10], 0.16, 0.05, -0.62, [-0.54, 1.22, 0.26], [-0.92, -0.05, 0.38], S1)),
    c(pose([0, -0.02, -0.08], -0.16, 0, -0.42, [-0.24, 1.82, -0.10], [-0.05, 0.42, -0.90], S1), pose([0, -0.12, 0.12], 0.22, 0, 0.05, [-0.12, 1.62, 0.52], [0.02, 0.52, 0.85], S2), pose([0.02, -0.24, 0.20], 0.62, 0, 0.42, [0.04, 0.88, 0.62], [0.12, -0.62, 0.78], [0.44, 0.98, 0.0], [0.7, 0, 0.7]))],
  spear: [
    c(pose([0, -0.09, -0.08], 0.06, 0, -0.62, [-0.34, 1.22, -0.26], [0.12, 0.05, 1], S1), pose([0, -0.12, 0.10], 0.20, 0, 0.1, [-0.20, 1.30, 0.40], [0.02, 0.0, 1], S2), pose([0, -0.14, 0.18], 0.30, 0, 0.52, [-0.06, 1.32, 0.74], [0, -0.02, 1], S2)),
    c(pose([0, -0.09, -0.08], 0.04, 0, -0.55, [-0.36, 1.50, -0.18], [0.10, -0.06, 1], S1), pose([0, -0.12, 0.10], 0.20, 0, 0.1, [-0.22, 1.48, 0.42], [0.02, -0.12, 1], S2), pose([0, -0.14, 0.18], 0.30, 0, 0.5, [-0.08, 1.38, 0.74], [0, -0.18, 1], S2)),
    c(pose([0, -0.10, -0.16], 0.0, 0, -0.85, [-0.40, 1.30, -0.42], [0.18, 0.03, 1], S1), pose([0, -0.18, 0.16], 0.28, 0, 0.1, [-0.18, 1.28, 0.42], [0, 0, 1], S2), pose([0, -0.26, 0.34], 0.50, 0, 0.70, [0, 1.24, 0.82], [0, -0.04, 1], S2))],
  axe: [
    c(pose([-0.03, -0.07, -0.04], 0.02, 0.03, -0.85, [-0.42, 1.44, 0.02], [-0.62, 0.58, -0.52], [0, 0, 0]), pose([0, -0.11, 0.08], 0.20, 0, 0.0, [-0.12, 1.30, 0.52], [-0.10, 0.10, 1], [0, 0, 0]), pose([0.03, -0.13, 0.12], 0.28, -0.05, 0.80, [0.24, 1.10, 0.40], [0.90, -0.18, 0.38], [0, 0, 0])),
    c(pose([0.03, -0.08, 0.02], 0.10, -0.03, 0.80, [0.20, 1.40, 0.24], [0.80, 0.55, -0.20], [0, 0, 0]), pose([0, -0.11, 0.08], 0.20, 0, 0.0, [-0.06, 1.28, 0.54], [0.08, 0.08, 1], [0, 0, 0]), pose([-0.03, -0.12, 0.10], 0.22, 0.05, -0.65, [-0.40, 1.16, 0.36], [-0.92, -0.05, 0.38], [0, 0, 0])),
    c(pose([0, 0.0, -0.10], -0.20, 0, -0.38, [-0.16, 1.74, 0.0], [-0.06, 0.48, -0.88], [0, 0, 0]), pose([0, -0.13, 0.12], 0.25, 0, 0.0, [-0.10, 1.58, 0.52], [0, 0.45, 0.90], [0, 0, 0]), pose([0, -0.30, 0.22], 0.74, 0, 0.25, [-0.04, 0.88, 0.62], [0.04, -0.58, 0.82], [0, 0, 0]))],
};
CUTS.knife = [c(READY.knife, pose([0, -0.12, 0.1], 0.2, 0, 0.2, [-0.12, 1.28, 0.55], [0, 0.05, 1], [0.38, 1.12, 0.2]), pose([0, -0.13, 0.14], 0.25, 0, 0.55, [0.08, 1.25, 0.66], [0.3, -0.1, 0.95], [0.40, 1.1, 0.1])), CUTS.sword[1], CUTS.sword[2]];
const SHOVE: Record<string, Cut> = {
  shield: c(pose([0, -0.10, -0.08], 0.02, 0, 0.5, [-0.42, 1.24, 0.0], [-0.15, 0.8, 0.5], [0.24, 1.26, 0.16], [0.1, 0, 1]), pose([0, -0.13, 0.14], 0.24, 0, 0, [-0.44, 1.2, -0.02], [-0.2, 0.7, 0.5], [0.12, 1.32, 0.52], [0, 0.05, 1]), pose([0, -0.15, 0.24], 0.34, 0, -0.45, [-0.46, 1.16, -0.06], [-0.3, 0.6, 0.5], [0.04, 1.34, 0.70], [0, 0.1, 1])),
  other: c(pose([0, -0.10, -0.08], 0.0, 0, -0.2, [-0.26, 1.28, 0.18], [0.85, 0.45, 0.1], [0.26, 1.32, 0.16]), pose([0, -0.13, 0.14], 0.24, 0, 0, [-0.24, 1.32, 0.46], [0.9, 0.35, 0.1], [0.22, 1.36, 0.46]), pose([0, -0.15, 0.24], 0.34, 0, 0.1, [-0.22, 1.34, 0.64], [0.92, 0.3, 0.1], [0.20, 1.38, 0.64])),
};
const HURT = pose([0, -0.12, -0.14], -0.34, 0.1, -0.25, [-0.52, 1.18, 0.12], [-0.5, 0.35, 0.75], [0.50, 1.20, 0.08], [0.8, 0.1, 0.5]);
const DODGE = pose([0, -0.30, 0], 0.34, 0, -0.1, [-0.40, 1.10, 0.10], [-0.3, 0.3, 0.8], [0.30, 1.18, 0.28], [0.4, 0, 1]);
const KNEEL = pose([0, -0.46, -0.05], 0.46, 0, 0, [-0.22, 0.86, 0.52], [0, -0.2, 1], [0.22, 0.84, 0.54], [0.8, 0, 0.5]), YIELD = pose([0, -0.47, 0], 0.10, 0, 0, [-0.44, 1.58, 0.22], [0, 1, 0], [0.44, 1.58, 0.22], [0, 0, 1]);
const DRAW0 = pose([0, -0.05, 0], 0.03, 0, -0.95, [0.02, 1.36, 0.46], [0, 0, 1], [0.12, 1.42, 0.62], [0, 0, 1]), DRAW1 = pose([0, -0.06, -0.02], 0.0, 0, -1.25, [-0.10, 1.50, -0.10], [0, 0, 1], [0.12, 1.47, 0.66], [0, 0, 1]);
const LIE_BACK = pose([0, -0.83, -0.35], -1.46, 0, 0, [-0.46, 1.10, 0.10], [-0.6, 0.2, 0.7], [0.52, 1.14, 0.12], [0.6, 0.6, 0.4]), LIE_FRONT = pose([0, -0.83, 0.35], 1.46, 0, 0.2, [-0.34, 1.62, 0.20], [-0.1, 0.9, 0.2], [0.40, 1.50, 0.16], [0.4, 0.2, 0.6]);

const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1), m4 = new THREE.Matrix4(), ta = v(), tb = v(), tc = v();
/** The rotation that takes one pair of directions to another. */
function basis(a: V3, b: V3, out: Q) { ta.copy(a).normalize(); tc.crossVectors(ta, b); if (tc.lengthSq() < 1e-8) tc.crossVectors(ta, Math.abs(ta.y) < 0.9 ? Y : X); tc.normalize(); tb.crossVectors(tc, ta); m4.makeBasis(ta, tb, tc); return out.setFromRotationMatrix(m4); }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e1 = new THREE.Euler();
const aim = (restDir: V3, restPole: V3, dir: V3, pole: V3, out: Q) => { basis(restDir, restPole, qa); basis(dir, pole, qb); return out.copy(qb).multiply(qa.invert()); };

export interface Kit { weapon: THREE.Object3D; shield?: THREE.Object3D; bow?: THREE.Object3D; tip: number }
export class Body {
  root = new THREE.Group(); mesh!: THREE.SkinnedMesh; private b: Record<string, THREE.Bone> = {}; private D: Record<string, Q> = {}; private P: Record<string, V3> = {};
  private cur: Pose = CALM.sword.slice(); private to: Pose = CALM.sword.slice(); private from: Pose = CALM.sword.slice(); private gait = Math.random(); private yaw = 0; private foot = { L: v(0.13, 0, 0.05), R: v(-0.13, 0, -0.05) }; private lift = { L: 0, R: 0 }; private act = ''; private fallT = 0; private fallBack = true; private seed = Math.random() * 10; private calm = 1; private dropped = 0; private breath = Math.random() * 6;
  tipWorld = v(); baseWorld = v(); string: THREE.Line | null = null; nock: THREE.Object3D | null = null; look = 0; stepped = 0; scale = 1; kneel = false; stuck: THREE.Object3D[] = [];
  constructor(model: THREE.Object3D, private rest: Rest, public kit: Kit, scale = 1) {
    const s = clone(model); this.scale = scale; this.root.add(s); this.root.scale.setScalar(scale); s.traverse(o => { if ((o as any).isBone) this.b[o.name] = o as THREE.Bone; if ((o as any).isSkinnedMesh) { this.mesh = o as THREE.SkinnedMesh; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    for (const n of NAMES) { this.D[n] = new THREE.Quaternion(); this.P[n] = rest.p[n].clone(); }
    for (const o of [kit.weapon, kit.shield, kit.bow]) if (o) { this.root.add(o); o.traverse(q => { q.castShadow = true; q.receiveShadow = true; }); }
    if (kit.bow) { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); this.string = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xb8aa88 })); this.string.frustumCulled = false; this.root.add(this.string); }
  }
  private place(n: string) { const p = PARENT[n]!; return this.P[n].copy(this.rest.p[n]).sub(this.rest.p[p]).applyQuaternion(this.D[p]).add(this.P[p]); }
  private limb(up: string, low: string, end: string, target: V3, pole: V3, restPole: V3) {
    const S = this.P[up], r = this.rest.p, l1 = r[up].distanceTo(r[low]), l2 = r[low].distanceTo(r[end]), d = this.t1.copy(target).sub(S), len = clamp(d.length(), 0.12, (l1 + l2) * 0.995); d.normalize();
    const a = Math.acos(clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1)), side = this.t2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), e = this.P[low].copy(S).addScaledVector(d, Math.cos(a) * l1).addScaledVector(side, Math.sin(a) * l1), h = this.P[end].copy(S).addScaledVector(d, len);
    aim(this.t3.copy(r[low]).sub(r[up]), restPole, this.t4.copy(e).sub(S), side, this.D[up]); aim(this.t3.copy(r[end]).sub(r[low]), restPole, this.t4.copy(h).sub(e), side, this.D[low]);
  }
  private t1 = v(); private t2 = v(); private t3 = v(); private t4 = v(); private t5 = v(); private t6 = v(); private qh = new THREE.Quaternion(); private qo = new THREE.Quaternion();
  /** Work out the pose for this moment. `near` is how close the nearest enemy is: men relax when nobody is about. */
  update(f: Fighter, x: number, z: number, yaw: number, dt: number, near: number, now: number) {
    const w = f.w.key, y = floor(x, z), cut = f.move === 'shove' ? (f.w.shield ? SHOVE.shield : SHOVE.other) : (CUTS[w] || CUTS.sword)[f.move === 'heavy' ? 2 : f.combo === 1 ? 1 : 0], to = this.to; let rate = 11, key = f.phase as string, down = 0;
    this.calm += ((near > 9 && f.phase === 'free' && !f.blocking ? 1 : 0) - this.calm) * Math.min(1, dt * 3); mix(READY[w], CALM[w], this.calm, to); this.breath += dt * (1.5 + (1 - f.st / 100) * 3.5);
    if (f.archer && !(near < 2.8) && this.calm < 0.5) mix(DRAW0, DRAW0, 0, to);
    const p = clamp(f.t / Math.max(0.01, f.dur)); this.kneel = false;
    if (f.phase === 'wind') { if (f.move === 'shot') { mix(DRAW0, DRAW1, ease(clamp((p - 0.15) / 0.6)), to); rate = 14; } else { for (let k = 0; k < LEN; k++) to[k] = cut.wind[k]; rate = f.move === 'heavy' ? 11 : 17; if (f.move === 'heavy' && p > 0.6) to[HR + 1] += Math.sin(now * 46) * 0.006; } }
    else if (f.phase === 'act') {
      if (f.move === 'shot') { mix(DRAW1, DRAW0, 0.15, to); to[HR + 2] -= 0.16; rate = 30; }
      else { if (this.act !== 'act') this.from = this.cur.slice(); const q = clamp(p * 1.04), A = this.from, M = cut.mid, E = cut.end; for (let k = 0; k < LEN; k++) { const C = 2 * M[k] - (A[k] + E[k]) / 2; to[k] = (1 - q) * (1 - q) * A[k] + 2 * q * (1 - q) * C + q * q * E[k]; } rate = 400; }
    } else if (f.phase === 'rec') { if (f.move !== 'shot') mix(cut.end, READY[w], ease(clamp((p - 0.25) / 0.75)), to); rate = 16; }
    else if (f.phase === 'stagger') { mix(READY[w], HURT, 1 - ease(clamp((p - 0.45) / 0.55)) * 0.9, to); to[ROLL] += Math.sin(this.seed * 7) * 0.2; rate = 24; }
    else if (f.phase === 'dodge') { for (let k = 0; k < LEN; k++) to[k] = DODGE[k]; const a = Math.atan2(f.dodgeX, f.dodgeZ) - yaw; to[ROLL] = -Math.sin(a) * 0.42; to[PITCH] = Math.cos(a) * 0.42; to[HY] = -0.34 * Math.sin(Math.min(1, p * 1.3) * Math.PI); rate = 26; }
    else if (f.phase === 'out') { for (let k = 0; k < LEN; k++) to[k] = KNEEL[k]; to[HR] = -0.1; to[HR + 1] = 1.02; to[HR + 2] = 0.22; to[PITCH] = 0.34 + Math.sin(this.breath * 0.6) * 0.03; this.kneel = true; rate = 5; }
    else if (f.phase === 'yield') { for (let k = 0; k < LEN; k++) to[k] = YIELD[k]; this.kneel = true; rate = 7; }
    else if (f.phase === 'down' || f.phase === 'dead') {
      if (this.act !== 'down' && this.act !== 'dead') { this.fallT = 0; const a = Math.atan2(f.kx, f.kz) - yaw; this.fallBack = Math.hypot(f.kx, f.kz) < 0.5 ? this.seed > 5 : Math.cos(a) < 0; }
      this.fallT = Math.min(1, this.fallT + dt / 0.62); const L = this.fallBack ? LIE_BACK : LIE_FRONT, q = this.fallT, s = ease(q); mix(READY[w], L, s, to); to[HY] = -0.08 + (-0.83 + 0.08) * (q * q) - Math.sin(q * Math.PI) * 0.10; to[ROLL] += Math.sin(q * 3.1) * 0.16; if (f.phase === 'down') { const b = Math.sin(this.breath * 0.7); to[HR] = -0.05 + 0.03 * b; to[HR + 1] = 1.2; to[HR + 2] = 0.2; to[PITCH] *= 0.97 + 0.02 * b; } rate = 22; down = s;
    } else if (f.blocking) { const g = f.w.shield ? GUARD.shield : GUARD[w === 'axe' ? 'axe' : 'knife']; for (let k = 0; k < LEN; k++) to[k] = g[k]; const kick = Math.exp(-(now - f.lastHurt) * 9); to[HL + 2] -= kick * 0.05; rate = 24; }
    else if ((f as any).kneel > now - 0.25) { for (let k = 0; k < LEN; k++) to[k] = KNEEL[k]; to[HR] += Math.sin(now * 7) * 0.05; to[HL + 1] += Math.cos(now * 6) * 0.03; this.kneel = true; rate = 8; }
    this.act = key;
    // walking, running and the lean that goes with it
    const cy = Math.cos(yaw), sy = Math.sin(yaw), gone = f.phase === 'yield' || f.phase === 'out' || down > 0, lx = gone ? 0 : f.vx * cy - f.vz * sy, lz = gone ? 0 : f.vx * sy + f.vz * cy, sp = Math.hypot(lx, lz), run = clamp((sp - 2) / 3), turn = Math.abs(yaw - this.yaw) > 3 ? 0 : Math.abs(yaw - this.yaw) / Math.max(dt, 0.001); this.yaw = yaw;
    if (f.phase === 'free' || f.phase === 'wind') { to[PITCH] += clamp(lz * 0.035, -0.08, 0.2); to[ROLL] -= clamp(lx * 0.03, -0.1, 0.1); if (sp > 3 && f.phase === 'free' && !f.blocking) { const s = Math.sin(this.gait * 6.283); to[HR + 2] += s * 0.14; to[HL + 2] -= s * 0.08; to[HR + 1] -= 0.08; } }
    const br = Math.sin(this.breath) * (0.006 + (1 - f.st / 100) * 0.016); to[HR + 1] += br; to[HL + 1] += br; to[PITCH] += br * 1.2; to[NYAW] = clamp(this.look, -1, 1); to[NPITCH] = f.phase === 'down' ? 0.2 : 0;
    const k = 1 - Math.exp(-rate * dt); for (let i = 0; i < LEN; i++) this.cur[i] += (to[i] - this.cur[i]) * k;
    const c = this.cur, stride = 0.95 + 1.55 * run, st = 0.6 - 0.2 * run, g0 = this.gait; this.gait = (this.gait + (sp * dt) / stride + (sp < 0.3 && turn > 1.2 ? dt * 1.2 : 0)) % 1; this.stepped = Math.floor(g0 * 2) !== Math.floor(this.gait * 2) && sp > 0.8 ? 1 : 0;
    const wlk = clamp(sp / 0.9), dx = sp > 0.05 ? lx / sp : 0, dz = sp > 0.05 ? lz / sp : 0; let bob = 0;
    for (const [n, s, o] of [['L', 1, 0], ['R', -1, 0.5]] as const) {
      const u = (this.gait + o) % 1, F = this.foot[n], base = this.calm > 0.6 ? 0.06 * s : 0.2 * s; let off: number, up = 0; if (u < st) off = (0.5 - u / st) * stride * st; else { const q = (u - st) / (1 - st); off = (-0.5 + ease(q)) * stride * st; up = Math.sin(q * Math.PI) * (0.07 + 0.2 * run); }
      let tx = (0.135 + (1 - this.calm) * 0.03) * s + dx * off * wlk, tz = base * (1 - wlk * 0.8) + dz * off * wlk + c[HZ] * 0.35, ty = up * wlk; if (turn > 1.2 && sp < 0.3) ty = Math.max(0, Math.sin(u * 6.283)) * 0.06;
      if (this.kneel) { tx = 0.15 * s; tz = s > 0 ? 0.16 : -0.42; ty = s > 0 ? 0 : 0.08; if (f.phase === 'yield') { tz = -0.40; ty = 0.08; } } if (f.phase === 'act' || f.phase === 'wind') { if (s > 0) tz += c[HZ] * 1.2; }
      if (down) { const B = this.fallBack ? 1 : -1; tx = 0.17 * s * (1 + 0.4 * (s > 0 ? 1 : 0)); tz = tz * (1 - down) + (B * (s > 0 ? 0.42 : 0.62) + c[HZ]) * down; ty = (this.fallBack ? 0.05 : 0.10) * down; }
      const e = 1 - Math.exp(-(wlk > 0.4 ? 40 : 13) * dt); F.x += (tx - F.x) * e; F.z += (tz - F.z) * e; this.lift[n] += (ty - this.lift[n]) * e; const gx = x + (F.x * cy + F.z * sy) * this.scale, gz = z + (-F.x * sy + F.z * cy) * this.scale; F.y = floor(gx, gz) - y + this.lift[n]; bob = Math.min(bob, F.y);
    }
    // trunk
    const R = this.rest.p, D = this.D, P = this.P, hy = -Math.abs(Math.sin(this.gait * 6.283)) * 0.035 * wlk - 0.015 * wlk + Math.max(-0.25, bob * 0.8);
    P.hips.set(R.hips.x + c[HX], Math.max(0.14, R.hips.y + c[HY] + hy), R.hips.z + c[HZ]); const lie = Math.abs(c[PITCH]) > 0.9 ? 1 : clamp((Math.abs(c[PITCH]) - 0.5) / 0.4);
    D.hips.setFromEuler(e1.set(c[PITCH] * (0.35 + 0.65 * lie), c[TWIST] * 0.3 + (sp > 0.6 && !lie ? Math.atan2(dx, Math.abs(dz) + 0.6) * 0.35 * Math.sign(dz || 1) : 0), c[ROLL] * 0.5, 'YXZ')); this.place('spine'); D.spine.setFromEuler(e1.set(c[PITCH] * (0.7 + 0.3 * lie), c[TWIST] * 0.6, c[ROLL] * 0.8, 'YXZ')); this.place('chest'); D.chest.setFromEuler(e1.set(c[PITCH], c[TWIST], c[ROLL], 'YXZ'));
    this.place('neck'); D.neck.setFromEuler(e1.set(c[PITCH] * (0.5 + 0.5 * lie) + c[NPITCH] * 0.5, c[TWIST] * 0.4 * (1 - lie) + c[NYAW] * 0.5, c[ROLL] * 0.5, 'YXZ')); this.place('head'); D.head.setFromEuler(e1.set(c[PITCH] * (0.12 + 0.88 * lie) + c[NPITCH], c[NYAW] * 0.9 + c[TWIST] * 0.1, c[ROLL] * 0.3, 'YXZ'));
    // where the hands want to be, carried along by the lean of the body
    const lean = this.qo.setFromEuler(e1.set(c[PITCH], 0, c[ROLL], 'YXZ')), base = R.hips, carry = (o: V3, k: number) => o.set(c[k] - base.x, c[k + 1] - base.y, c[k + 2] - base.z).applyQuaternion(lean).add(P.hips), turnv = (o: V3, k: number) => o.set(c[k], c[k + 1], c[k + 2]).applyQuaternion(lean).normalize();
    const hr = carry(this.t5, HR).clone(), wr = turnv(this.t6, WR).clone(), hl = carry(this.t5, HL).clone(), sn = turnv(this.t6, SN).clone();
    for (const [n, s] of [['R', -1], ['L', 1]] as const) {
      this.place('shoulder' + n); D['shoulder' + n].copy(D.chest); this.place('upper' + n); const S = P['upper' + n], two = n === 'L' && f.w.two, grip = n === 'R' || two, tgt = n === 'R' ? hr : two ? hr.clone().addScaledVector(wr, -0.40) : hl; const off = this.t1.set(0.022 * s, -0.036, 0.004), pole = v(s * 0.75, -0.62, -0.42);
      if (grip) { aim(Z, v(0.5 * s, -0.85, 0), wr, this.t2.copy(tgt).sub(S).normalize(), this.qh); off.applyQuaternion(this.qh); this.limb('upper' + n, 'fore' + n, 'hand' + n, this.t5.copy(tgt).sub(off), pole, v(0.1 * s, 0, -1)); D['hand' + n].copy(this.qh); if (n === 'R') { basis(Y, Z, qa); aim(Y, Z, wr, this.t2.set(0.5 * s, -0.85, 0).applyQuaternion(this.qh), this.kit.weapon.quaternion); this.kit.weapon.position.copy(P.handR).add(this.t1.set(0.022 * s, -0.036, 0.004).applyQuaternion(this.qh)); } }
      else { this.limb('upper' + n, 'fore' + n, 'hand' + n, tgt, pole, v(0.1 * s, 0, -1)); D['hand' + n].copy(D['fore' + n]); }
    }
    // a man who is down or has yielded lets go of what he held
    const let_go = f.phase === 'yield' || f.phase === 'out' ? 1 : down > 0 && !f.archer ? clamp((this.fallT - 0.35) * 2.2) : 0; this.dropped += ((let_go ? 1 : 0) - this.dropped) * Math.min(1, dt * 7);
    if (this.dropped > 0.02) { const W = this.kit.weapon, k = ease(this.dropped); W.position.lerp(this.t1.set(-0.62, 0.05, 0.25), k); W.quaternion.slerp(qb.setFromEuler(e1.set(Math.PI / 2, 0.7 + this.seed * 0.1, 0, 'YXZ')), k); }
    if (this.kit.shield) { const s = this.kit.shield, up = this.t1.set(0, 1, 0.0).applyQuaternion(lean); basis(sn, up, s.quaternion); s.quaternion.multiply(qa.setFromEuler(e1.set(0, Math.PI / 2, 0))); s.position.copy(P.handL).addScaledVector(sn, 0.055).addScaledVector(up, 0.02); if (this.dropped > 0.02) { const k = ease(this.dropped); s.position.lerp(this.t1.set(0.72, 0.10, 0.30), k); s.quaternion.slerp(qb.setFromEuler(e1.set(-Math.PI / 2 + 0.06, 0.4 + this.seed * 0.2, 0, 'YXZ')), k); } }
    if (this.kit.bow) {
      const b = this.kit.bow, aimd = this.t1.copy(P.handL).sub(P.upperL).normalize(), drawn = f.phase === 'wind' && f.move === 'shot'; basis(Y, Z, qa); aim(Y, Z, Y, aimd, b.quaternion); b.position.copy(P.handL).addScaledVector(aimd, 0.05); this.kit.weapon.visible = near < 3.2 && !drawn; const a = this.string!.geometry.attributes.position as THREE.BufferAttribute, back = this.t2.set(0, 0, -0.16).applyQuaternion(b.quaternion);
      for (const [i, h] of [[0, 0.82], [2, -0.82]] as const) { const q = this.t3.set(0, h, 0).applyQuaternion(b.quaternion).add(b.position).add(back); a.setXYZ(i, q.x, q.y, q.z); } const mid = drawn && f.t > 0.12 ? P.handR : this.t3.copy(b.position).add(back); a.setXYZ(1, mid.x, mid.y, mid.z); a.needsUpdate = true;
      if (this.nock) { this.nock.visible = drawn && f.t > 0.12; if (this.nock.visible) { const d = this.t4.copy(b.position).sub(P.handR).normalize(); aim(Y, Z, d, X, this.nock.quaternion); this.nock.position.copy(P.handR).addScaledVector(d, 0.38); } }
    }
    for (const n of ['L', 'R'] as const) { const s = n === 'L' ? 1 : -1; this.place('thigh' + n); const F = this.foot[n], ank = this.t5.set(F.x, F.y + 0.095, F.z - 0.03); const kneePole = down ? v(0.25 * s, 1, this.fallBack ? 0.6 : -0.2) : v(0.22 * s, 0, 1); this.limb('thigh' + n, 'shin' + n, 'foot' + n, ank, kneePole, v(0, 0, 1)); D['foot' + n].setFromEuler(e1.set(down ? (this.fallBack ? -1.1 : 1.3) * down : this.kneel && (s < 0 || f.phase === 'yield') ? 1.1 : clamp(this.lift[n] * 3.2, 0, 0.8), 0.12 * s, 0, 'YXZ')); }
    // write it back to the skeleton
    for (const n of NAMES) { const par = PARENT[n], B = this.b[n]; this.qh.copy(D[n]).multiply(this.rest.q[n]); if (par) qa.copy(D[par]).multiply(this.rest.q[par]); else { qa.copy(this.rest.rootQ); B.position.copy(P.hips).applyMatrix4(this.rest.rootInv); } B.quaternion.copy(qa.invert()).multiply(this.qh); }
    this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.root.updateMatrixWorld(true);
    this.tipWorld.set(0, this.kit.tip, 0).applyMatrix4(this.kit.weapon.matrixWorld); this.baseWorld.set(0, this.kit.tip * 0.35, 0).applyMatrix4(this.kit.weapon.matrixWorld);
  }
  headWorld(o: V3) { return o.copy(this.P.head).setY(this.P.head.y + 0.42).applyMatrix4(this.root.matrixWorld); }
}
