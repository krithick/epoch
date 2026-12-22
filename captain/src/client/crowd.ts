// Hundreds of soldiers. Each is a light copy of a real one; how he moves is recorded once from a real body (the same poses, clips and cloth as
// everybody else has), kept as bone matrices in a picture, and played back by the graphics card.
import * as THREE from 'three';
import { Fighter, World, idle } from '../sim/core';
import { GameMap, floor } from '../sim/map';
import { Rng } from '../sim/rng';
import type { Body, Rest } from './rig';

export type Arm = 'sword' | 'spear' | 'axe' | 'bow';
export interface Clip { row: number; n: number; loop: boolean; /** Seconds until the blow lands or the arrow leaves. */ hit: number; dur: number }
const FPS = 30, HAND = 53, OFF = 54, BONES = 56, W = BONES * 3;
interface Part { p: Float32Array; n: Float32Array; c: Uint8Array; b: Uint8Array; w: Float32Array; i: Uint16Array }
const POSE = `
uniform sampler2D uPose; attribute vec4 aAnim; attribute vec4 aTint; attribute vec4 aC; attribute vec2 aB; attribute vec2 aW; varying vec4 vC; varying vec4 vT; varying vec3 vR;
mat4 rowM(float b,float r){ int x=int(b+.5)*3,y=int(r+.01); vec4 p=texelFetch(uPose,ivec2(x,y),0),q=texelFetch(uPose,ivec2(x+1,y),0),s=texelFetch(uPose,ivec2(x+2,y),0); return mat4(p.x,q.x,s.x,0.,p.y,q.y,s.y,0.,p.z,q.z,s.z,0.,p.w,q.w,s.w,1.); }
mat4 poseM(float b){ float r=floor(aAnim.x),f=aAnim.x-r; mat4 m=rowM(b,r);
#ifdef NEAR
 m=m*(1.-f)+rowM(b,r+1.)*f; if(aAnim.z>.01){ float r2=floor(aAnim.y); m=m*(1.-aAnim.z)+rowM(b,r2)*aAnim.z; }
#endif
 return m; }
mat4 crowdM(){
#ifdef NEAR
 return aW.x>.98?poseM(aB.x):poseM(aB.x)*aW.x+poseM(aB.y)*(1.-aW.x);
#else
 return poseM(aB.x);
#endif
}`;
const GONE = 'if(aW.y>.5&&abs(aW.y-1.-aAnim.w)>.5) transformed=vec3(0.,-60.,0.);';

export class Crowd {
  clips: Record<string, Record<string, Clip>> = {}; ready = false; private pose!: THREE.DataTexture; private sets: Record<string, THREE.InstancedMesh[]> = {}; private parts: Record<string, Part> = {}; private bones: string[] = []; helms: Record<string, number[]> = {}; private uP = { value: null as THREE.Texture | null }; private n: Record<string, number[]> = {}; private anim: Record<string, THREE.InstancedBufferAttribute[]> = {}; private tint: Record<string, THREE.InstancedBufferAttribute[]> = {}; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); drawn = [0, 0];
  constructor(private scene: THREE.Scene, data: ArrayBuffer) {
    const D = new DataView(data), L = D.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, L))) as { bones: string[]; parts: [string, number, number, number][] }, at = 4 + L; this.bones = head.bones;
    for (const [name, off, n, ni] of head.parts) { const o = at + off, q: Part = { p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: new Uint8Array(n * 4), b: new Uint8Array(n * 2), w: new Float32Array(n), i: new Uint16Array(ni) }; for (let i = 0; i < n; i++) { const a = o + i * 16; for (let k = 0; k < 3; k++) { q.p[i * 3 + k] = D.getInt16(a + k * 2, true) / 8192; q.n[i * 3 + k] = D.getInt8(a + 6 + k) / 127; } for (let k = 0; k < 4; k++) q.c[i * 4 + k] = D.getUint8(a + 9 + k); q.b[i * 2] = D.getUint8(a + 13); q.b[i * 2 + 1] = D.getUint8(a + 14); q.w[i] = D.getUint8(a + 15) / 255; } for (let i = 0; i < ni; i++) q.i[i] = D.getUint16(o + n * 16 + i * 2, true); this.parts[name] = q; const h = /^(.*)\.helm#(\d+):0$/.exec(name); if (h) (this.helms[h[1]] ||= []).push(+h[2]); }
  }
  /** Which of the helmets a man of this look wears, by the number of points his real one has; 9 is none. */
  variant(look: string, points: number) { const i = (this.helms[look] || []).indexOf(points); return i < 0 ? 9 : i; }

  // ---------- recording ----------
  /** `lend` gives a real body with this weapon, and takes it back. */
  async record(lend: (k: Arm) => { f: Fighter; V: Body; done: () => void }, pause: (p: number) => Promise<void>) {
    const rows: Float32Array[] = [], kits: Arm[] = ['sword', 'spear', 'axe', 'bow'];
    for (const [ki, kit] of kits.entries()) { await pause(ki / 4); const { f, V, done } = lend(kit); this.clips[kit] = this.film(kit, f, V, rows); done(); }
    const H = rows.length, half = new Uint16Array(W * 4 * H); for (let y = 0; y < H; y++) { const r = rows[y]; for (let i = 0; i < r.length; i++) half[y * W * 4 + i] = THREE.DataUtils.toHalfFloat(r[i]); }
    this.pose = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); this.pose.minFilter = this.pose.magFilter = THREE.NearestFilter; this.pose.generateMipmaps = false; this.pose.needsUpdate = true; this.uP.value = this.pose; this.ready = true;
  }
  private film(kit: Arm, f: Fighter, V: Body, rows: Float32Array[]) {
    const out: Record<string, Clip> = {}, X = -4, Z = -111, dt = 1 / 60, rest: Rest = V.rest, inv: Record<string, THREE.Matrix4> = {}, start = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), bones: Record<string, THREE.Object3D> = {}; V.root.traverse(o => { if ((o as THREE.Bone).isBone) bones[o.name] = o; });
    for (const b of this.bones) inv[b] = new THREE.Matrix4().compose(rest.p[b] ?? new THREE.Vector3(), rest.q[b] ?? new THREE.Quaternion(), one).invert(); let w!: World, foe!: Fighter, now = 100, near = 99, back = new THREE.Vector3();
    const reset = (gap: number) => { const G = new GameMap(true); G.resolve = () => { /* an endless flat field */ }; w = new World(G, new Rng(5)); f.x = X; f.z = Z; f.vx = f.vz = f.kx = f.kz = 0; f.yaw = 0; f.hp = f.maxHp = 1e5; f.st = 100; f.blocking = false; f.fleeing = false; f.floored = false; f.phase = 'free'; f.wounds.fill(0); f.lost.length = 0; f.intent = idle(); w.fighters.push(f); foe = new Fighter(9999, (1 - f.side) as 0 | 1, 'sword', 'x', f.w, 1e6, 4); foe.x = X; foe.z = Z + gap; foe.yaw = Math.PI; foe.grace = 1e9; w.fighters.push(foe); w.time = now; f.target = 9999; V.idle = null; V.thrown = 0; V.hits.length = 0; V.placed(); };
    const step = (sim: boolean) => { if (sim) { f.intent.yaw = 0; w.step(dt); now = w.time; } else { now += dt; w.time = now; f.t += dt; if (f.phase !== 'free' && f.phase !== 'dead' && f.t >= f.dur) f.set('free', 0, now); f.x += f.vx * dt; f.z += f.vz * dt; } f.st = 100; f.hp = Math.max(f.hp, f.phase === 'dead' ? 0 : 1); V.update(f, f.x, f.z, f.yaw, dt, near, now); };
    const mark = (moving: boolean) => { const x = moving ? f.x : X, z = moving ? f.z : Z; back.set(x, floor(x, z), z); start.compose(back, this.q.setFromAxisAngle(up, 0), one).invert(); };
    const snap = (moving: boolean) => { mark(moving); const r = new Float32Array(W * 4), put = (i: number, m: THREE.Matrix4) => { const e = m.elements; for (let k = 0; k < 3; k++) { r[(i * 3 + k) * 4] = e[k]; r[(i * 3 + k) * 4 + 1] = e[4 + k]; r[(i * 3 + k) * 4 + 2] = e[8 + k]; r[(i * 3 + k) * 4 + 3] = e[12 + k]; } }; this.bones.forEach((b, i) => { const B = bones[b]; if (!B) return; B.updateWorldMatrix(false, false); put(i, M.multiplyMatrices(start, B.matrixWorld).multiply(inv[b])); }); for (const [i, o] of [[HAND, V.kit.weapon], [OFF, V.kit.shield || V.kit.bow]] as const) if (o) { o.updateWorldMatrix(true, false); put(i, M.multiplyMatrices(start, o.matrixWorld)); } return r; };
    const add = (name: string, fr: Float32Array[], loop: boolean, hit = 0) => { if (loop) { const k = Math.min(7, fr.length >> 2), L = fr.length - k; for (let i = 0; i < k; i++) { const u = (i + 1) / (k + 1), a = fr[i], b = fr[L + i]; fr[i] = a.map((v, j) => b[j] * (1 - u) + v * u); } fr.length = L; } out[name] = { row: rows.length, n: fr.length, loop, hit, dur: fr.length / FPS }; rows.push(...fr, loop ? fr[0] : fr[fr.length - 1]); };
    const take = (n: number, sim: boolean, moving: boolean, each?: () => void) => { const fr: Float32Array[] = []; for (let i = 0; i < n; i++) { each?.(); step(sim); each?.(); step(sim); fr.push(snap(moving)); } return fr; }, settle = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { each?.(); step(false); } };
    // standing
    reset(50); near = 99; settle(90); add('idle', take(97, false, false), true); reset(50); near = 3; settle(60); add('guard', take(54, false, false), true); if (kit !== 'bow') { reset(50); near = 3; f.blocking = true; settle(40, () => { f.blocking = true; }); add('wall', take(46, false, false, () => { f.blocking = true; }), true); }
    // on the move: one whole stride, from one foot to the same foot again
    const gait = (name: string, v: number, nr: number, flee = false) => { reset(50); near = nr; const mv = () => { f.vz = v; f.vx = 0; f.fleeing = flee; f.intent.sprint = v > 3; if (f.z > Z + 4) { f.z -= 8; V.placed(); } }; settle(110, mv); const ph = () => (V as any).walk % 1; let a = ph(), n = 0; while (n++ < 90) { mv(); step(false); const b = ph(); if (b < a - 0.4) break; a = b; } const fr: Float32Array[] = []; a = ph(); let half = false; while (fr.length < 60) { mv(); step(false); mv(); step(false); fr.push(snap(true)); const b = ph(); if (b > 0.5) half = true; if (half && b < 0.3) break; a = b; } for (let i = 0; i < 4; i++) { mv(); step(false); mv(); step(false); fr.push(snap(true)); } add(name, fr, true); };
    gait('walk', 1.45, 99); gait('run', 3.9, 99); gait('flee', 4.4, 99, true); if (kit !== 'bow') { reset(50); near = 3; const mv = () => { f.vz = 1.1; if (f.z > Z + 4) { f.z -= 8; V.placed(); } }; settle(60, mv); add('press', take(46, false, true, mv), true); }
    // blows
    const zones: Record<Arm, [string, number, string][]> = { sword: [['strike', 0, ''], ['strike', 1, ''], ['strike', 2, ''], ['strike', 3, '']], spear: [['strike', 3, ''], ['strike', 0, ''], ['strike', 3, 'low']], axe: [['strike', 0, ''], ['strike', 1, ''], ['strike', 2, '']], bow: [['strike', 1, ''], ['strike', 0, '']] };
    zones[kit].forEach(([mv, z, tr], i) => { reset(f.w.reach * 0.83); near = 2; settle(30); let hit = 0, k = 0; w.start(f, mv as any, z as any, now, false, tr as any); const fr: Float32Array[] = []; while (fr.length < 48) { step(true); step(true); if (!hit && f.phase === 'act') hit = (fr.length + 1) / FPS + f.w.act * 0.45; fr.push(snap(false)); if (f.phase === 'free' && ++k > 6) break; } add('atk' + i, fr, false, hit); });
    if (kit === 'bow') { reset(40); near = 99; settle(30); f.set('wind', 0.95, now); f.move = 'shot'; let hit = 0; const fr: Float32Array[] = []; for (let i = 0; i < 52; i++) { for (let s = 0; s < 2; s++) { now += dt; w.time = now; f.t += dt; f.pull = 1; if (f.phase === 'wind' && f.t >= f.dur) { f.set('act', 0.14, now); hit = (i + 1) / FPS; } else if (f.phase === 'act' && f.t >= f.dur) f.set('rec', 0.3, now); else if (f.phase === 'rec' && f.t >= f.dur) f.set('free', 0, now); V.update(f, f.x, f.z, f.yaw, dt, near, now); } fr.push(snap(false)); } add('shoot', fr, false, hit); }
    // struck, killed, glad
    for (const [i, side] of [1, 2].entries()) { reset(2); near = 3; settle(30); V.jolt(side, 1.5); f.set('stagger', 0.55, now); add('hit' + i, take(20, false, false), false); }
    for (let i = 0; i < 3; i++) { reset(2); near = 3; settle(24); f.hp = 0; V.jolt([3, 1, 0][i], 1.9); V.thrown = i === 2 ? 1 : 0; (V as any).seed = [0.15, 0.55, 0.85][i]; f.set('dead', 9, now); if (i === 2) { f.vz = 0; } const slide = i === 2 ? 1.5 : 0.5; let v = slide * 3; add('die' + i, take(48, false, false, () => { f.vz = -v; v *= 0.955; if (v < 0.05) v = 0; }), false); }
    reset(50); near = 99; settle(40); V.idle = { clip: 'cheer', t: 0, dur: 2.3, free: false, legs: false }; add('cheer', take(66, false, false), true); V.idle = null; return out;
  }

  // ---------- drawing ----------
  /** One mesh for everybody of one look with one weapon, near and far. */
  prepare(look: string, kit: Arm, max: number) {
    const id = look + kit; if (this.sets[id]) for (const m of this.sets[id]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } const side = look.startsWith('theirs') ? 1 : 0; this.sets[id] = []; this.anim[id] = []; this.tint[id] = []; this.n[id] = [0, 0];
    for (const lod of [0, 1]) {
      const list: [Part, number, number][] = [[this.parts[`${look}:${lod}`], -1, 0], [this.parts[`${look}.face:${lod}`], -1, 0]]; this.helms[look].forEach((h, i) => list.push([this.parts[`${look}.helm#${h}:${lod}`], -1, i + 1])); list.push([this.parts[`${kit === 'bow' ? 'knife' : kit}:${lod}`], HAND, 0]); if (kit === 'bow') list.push([this.parts[`bow:${lod}`], OFF, 0]); if (kit === 'sword' || kit === 'spear') list.push([this.parts[`shield${side}:${lod}`], OFF, 0]);
      let nv = 0, ni = 0; for (const [q] of list) { nv += q.p.length / 3; ni += q.i.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Uint8Array(nv * 4), B = new Float32Array(nv * 2), Wt = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, k = 0; for (const [q, bone, vr] of list) { const n = q.p.length / 3; P.set(q.p, v * 3); N.set(q.n, v * 3); C.set(q.c, v * 4); for (let i = 0; i < n; i++) { B[(v + i) * 2] = bone < 0 ? q.b[i * 2] : bone; B[(v + i) * 2 + 1] = bone < 0 ? q.b[i * 2 + 1] : bone; Wt[(v + i) * 2] = bone < 0 ? q.w[i] : 1; Wt[(v + i) * 2 + 1] = vr; } for (let i = 0; i < q.i.length; i++) I[k++] = q.i[i] + v; v += n; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(B, 2)); g.setAttribute('aW', new THREE.BufferAttribute(Wt, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), T = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); A.setUsage(THREE.DynamicDrawUsage); T.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAnim', A); g.setAttribute('aTint', T);
      const mt = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 1, roughness: 1 }), dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); if (!lod) { mt.defines = { ...(mt.defines || {}), NEAR: '' }; dm.defines = { ...(dm.defines || {}), NEAR: '' }; }
      mt.onBeforeCompile = s => { s.uniforms.uPose = this.uP; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + POSE).replace('#include <beginnormal_vertex>', 'mat4 cM=crowdM(); vec3 objectNormal=mat3(cM)*normal; vC=aC; vT=aTint; vR=position;').replace('#include <begin_vertex>', 'vec3 transformed=(cM*vec4(position,1.)).xyz; ' + GONE); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying vec4 vT; varying vec3 vR; float hs(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); } float ns(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }').replace('#include <color_fragment>', 'diffuseColor.rgb=vC.rgb*vC.rgb*vT.rgb; float nz=ns(vR*26.)*.6+ns(vR*61.)*.4; diffuseColor.rgb*=.80+.40*nz; float bl=smoothstep(1.06-vT.w*.62,1.16-vT.w*.62,ns(vR*vec3(13.,6.,13.))*.62+nz*.42); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.008,.006),bl*.85);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.93,.40+.25*nz,vC.a)-bl*.3;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vC.a*.9*(1.-bl);'); };
      dm.onBeforeCompile = s => { s.uniforms.uPose = this.uP; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + POSE).replace('#include <begin_vertex>', 'mat4 cM=crowdM(); vec3 transformed=(cM*vec4(position,1.)).xyz; ' + GONE); }; mt.customProgramCacheKey = () => 'crowd' + lod; dm.customProgramCacheKey = () => 'crowdD' + lod;
      const m = new THREE.InstancedMesh(g, mt, max); m.customDepthMaterial = dm; m.frustumCulled = false; m.castShadow = lod === 0; m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); this.sets[id].push(m); this.anim[id].push(A); this.tint[id].push(T);
    }
  }
  begin() { for (const k in this.n) this.n[k][0] = this.n[k][1] = 0; this.drawn[0] = this.drawn[1] = 0; }
  /** Show one man. `t`: seconds into the clip. `from`, `mix`: the moment he comes from, while one movement melts into the next. */
  put(id: string, kit: Arm, lod: number, x: number, y: number, z: number, yaw: number, size: number, clip: string, t: number, from: number, mix: number, variant: number, r: number, g: number, b: number, blood: number) {
    const S = this.sets[id], i = this.n[id][lod]; if (!S || i >= S[lod].instanceMatrix.count) return 0; const c = this.clips[kit][clip] || this.clips[kit].guard; let fr = t * FPS; fr = c.loop ? ((fr % c.n) + c.n) % c.n : Math.max(0, Math.min(c.n - 1, fr)); const row = c.row + fr; this.n[id][lod]++; this.drawn[lod]++;
    this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(UP, yaw), this.s.setScalar(size)); this.m.toArray(S[lod].instanceMatrix.array as Float32Array, i * 16); const A = this.anim[id][lod].array as Float32Array, T = this.tint[id][lod].array as Float32Array, k = i * 4; A[k] = row; A[k + 1] = from; A[k + 2] = mix; A[k + 3] = variant; T[k] = r; T[k + 1] = g; T[k + 2] = b; T[k + 3] = blood; return row;
  }
  end() { for (const id in this.sets) this.sets[id].forEach((m, l) => { const n = this.n[id][l]; m.count = n; m.visible = n > 0; if (!n) return; for (const [a, w] of [[m.instanceMatrix, 16], [this.anim[id][l], 4], [this.tint[id][l], 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }); }
  clear() { for (const id in this.sets) for (const m of this.sets[id]) { m.count = 0; m.visible = false; } }
}
const UP = new THREE.Vector3(0, 1, 0);
