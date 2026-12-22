// What a blade takes off: the part itself, cut free from the body as it stood at that moment and thrown with its own weight; the stump it leaves; and the blood.
import * as THREE from 'three';
import type { Part } from '../sim/core';
import { floor } from '../sim/map';
import type { Body } from './rig';
import type { Scene3 } from './scene';
import { BIT, type Hide } from './skin';
type V3 = THREE.Vector3; const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rr = (a: number, b: number) => a + Math.random() * (b - a), clamp = (t: number, a = 0, b = 1) => Math.max(a, Math.min(b, t));
/** Cut meat: muscle in bundles, a rim of fat, bone in the middle. */
function meat(bone: number, seed: number) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#4a0806'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 112, r = 8 + R() * 17, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; g.fillStyle = `hsl(${352 + R() * 10} ${62 + R() * 22}% ${12 + R() * 16}%)`; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + R() * 0.4), a, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(150,60,48,.35)'; g.lineWidth = 1; g.stroke(); }
  g.strokeStyle = 'rgba(178,120,82,.75)'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 120, 0, 6.3); g.stroke(); g.strokeStyle = 'rgba(110,14,10,.8)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 113, 0, 6.3); g.stroke();
  const b = 118 * bone; g.fillStyle = '#c9b497'; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, r = b * (0.86 + R() * 0.3); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill(); g.fillStyle = '#5e130d'; g.beginPath(); g.arc(128, 128, b * 0.46, 0, 6.3); g.fill(); g.fillStyle = 'rgba(90,6,5,.35)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(R() * 256, R() * 256, 2 + R() * 12, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Where each cut lies in the rest pose: the bone it rides on, the middle of the wound, which way the open end faces, and how wide it is. */
interface Cut { bone: string; at: V3; out: V3; rx: number; ry: number; bone2: number; far: string; r: number }
function cutOf(part: Part, at: THREE.Vector4): Cut {
  if (part === 'head') return { bone: 'neck', at: v(0, 1.512, -0.012), out: v(0, 0.97, 0.24).normalize(), rx: 0.060, ry: 0.066, bone2: 0.30, far: 'head', r: 0.115 };
  if (part === 'waist') return { bone: 'spine', at: v(0, at.w - 0.004, 0.006), out: v(0, 1, 0), rx: 0.152, ry: 0.112, bone2: 0.17, far: 'head', r: 0.14 };
  const s = part.endsWith('L') ? 1 : -1; if (part.startsWith('arm')) { const x = s > 0 ? at.y : at.x, low = x > 0.466; return { bone: (low ? 'fore' : 'upper') + (s > 0 ? 'L' : 'R'), at: v(s * (x - 0.004), 1.441, -0.066), out: v(s, 0, 0), rx: low ? 0.044 : 0.052, ry: low ? 0.044 : 0.054, bone2: 0.30, far: 'hand' + (s > 0 ? 'L' : 'R'), r: 0.055 }; }
  return { bone: 'shin' + (s > 0 ? 'L' : 'R'), at: v(s * 0.089, at.z + 0.004, -0.012), out: v(0, -1, 0), rx: 0.056, ry: 0.060, bone2: 0.34, far: 'toe' + (s > 0 ? 'L' : 'R'), r: 0.06 };
}
interface Piece { root: THREE.Group; a: V3; b: V3; va: V3; vb: V3; L: number; r: number; roll: number; q: THREE.Quaternion; ax: V3; still: number; drip: number; age: number; hard: boolean; done: boolean; thud: number }
interface Spurt { o: THREE.Object3D; t: number; T: number; k: number; beat: number; pool: number }
export class Gore {
  pieces: Piece[] = []; private stumps: { cap: THREE.Object3D; hide: Hide; bits: number }[] = []; private spurts: Spurt[] = []; private limb: THREE.Material; private trunk: THREE.Material; private bone = new THREE.MeshStandardMaterial({ color: 0xcdb99a, roughness: 0.6 }); private disc: THREE.BufferGeometry; private stub: THREE.BufferGeometry; private X = v(0, 0, 1); private t1 = v(); private t2 = v(); private t3 = v(); private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  /** 2: everything. 1: blood, but nothing comes off. 0: no blood at all. */
  level = 2;
  constructor(private S: Scene3, private snd: (k: string, x: number, z: number, g: number) => void) {
    const M = (b: number, s: number) => new THREE.MeshStandardMaterial({ map: meat(b, s), roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 0.8 }); this.limb = M(0.30, 77); this.trunk = M(0.17, 1234);
    const g = (this.disc = new THREE.CircleGeometry(1, 28, 0)), p = g.attributes.position; void p; const d = new THREE.RingGeometry(0.0001, 1, 28, 5), q = d.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), k = 1 + (0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 11)) * r * r; q.setXYZ(i, x * k, y * k, 0.10 * (1 - r * r) + 0.07 * Math.sin(a * 3 + r * 7) * r * (1 - r * 0.6)); } const uv = d.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + q.getX(i) * 0.46, 0.5 + q.getY(i) * 0.46); d.computeVertexNormals(); this.disc = d; g.dispose(); this.stub = new THREE.CylinderGeometry(0.8, 1, 1, 9, 1);
  }
  clear() { for (const p of this.pieces) this.S.scene.remove(p.root); this.pieces.length = 0; this.spurts.length = 0; this.stumps.length = 0; }
  /** The wound itself: a disc of cut meat with the bone standing out of it, riding on the bone it belongs to. */
  private cap(c: Cut, part: Part, flip: boolean) { const g = new THREE.Group(), m = new THREE.Mesh(this.disc, part === 'waist' ? this.trunk : this.limb); m.scale.set(c.rx, c.ry, Math.min(c.rx, 0.06) * 1.2); m.receiveShadow = true; const b = new THREE.Mesh(this.stub, this.bone), w = Math.min(c.rx, c.ry) * c.bone2; b.scale.set(w, 0.03 + Math.random() * 0.02, w); b.rotation.x = Math.PI / 2; b.position.z = 0.012; g.add(m, b); g.userData.cap = true; g.quaternion.setFromUnitVectors(this.X, flip ? this.t1.copy(c.out).negate() : c.out); g.position.copy(c.at).addScaledVector(c.out, flip ? 0.006 : -0.006); return g; }
  /** Cut `part` off this body. `dir` is the way the blade was going. Returns whether anything came off. */
  sever(b: Body, part: Part, dir: V3, force = 1): boolean {
    const H = b.hide; if (!H || this.level < 2 || (H.u.iLost.value & (BIT[part] | (part === 'head' || part.startsWith('arm') ? 32 : 0)))) return false; const at = H.u.cutAt.value as THREE.Vector4;
    if (part === 'armR') at.x = Math.random() < 0.6 ? rr(0.28, 0.40) : rr(0.52, 0.60); if (part === 'armL') at.y = Math.random() < 0.6 ? rr(0.28, 0.40) : rr(0.52, 0.60); if (part.startsWith('leg') && !(H.u.iLost.value & 24)) at.z = rr(0.40, 0.50); if (part === 'waist') at.w = rr(1.08, 1.13);
    const c = cutOf(part, at), bit = BIT[part]; b.root.updateMatrixWorld(true); const P = this.free(b, part, bit, c); H.u.iLost.value |= bit;
    const stump = this.cap(c, part, false); b.pinRest(stump, c.bone); this.stumps.push({ cap: stump, hide: H, bits: H.u.iLost.value }); if (part === 'head' || part === 'waist') { if (b.hairs) b.hairs.visible = false; } if (part === 'waist' && b.cape) b.cape.gone = true;
    const S = this.S, w = stump.getWorldPosition(v()), out = v(0, 0, 1).applyQuaternion(stump.getWorldQuaternion(this.q1)), big = part === 'waist'; this.spurts.push({ o: stump, t: 0, T: big ? 3.2 : part === 'head' ? 6 : 4.5, k: big ? 0.7 : part === 'head' ? 1.25 : 0.85, beat: Math.random(), pool: 0 });
    S.spray(w, this.t1.copy(dir).multiplyScalar(1.1).addScaledVector(out, 0.7).setY(0.5), big ? 170 : 110, big ? 0.9 : 0.6, 5.2 * force); S.mist2(w, big ? 9 : 6); if (!P) return true;
    // it leaves the way the blade went, turning over as it goes
    const up = part === 'head' ? rr(2.7, 3.7) : big ? rr(0.5, 0.9) : rr(1.8, 2.8), sp = (part === 'head' ? rr(1.7, 2.6) : big ? rr(1.3, 1.9) : rr(2.0, 3.0)) * force, tw = big ? 1.1 : rr(2.4, 4.6); for (const [e, k] of [[P.va, 1], [P.vb, -1]] as const) { e.copy(dir).setY(0).normalize().multiplyScalar(sp); e.y = up; e.addScaledVector(out, big ? 0.12 : 0.8); e.add(this.t2.set(rr(-1, 1), rr(-0.4, 1), rr(-1, 1)).normalize().multiplyScalar(tw * 0.5 * k * (part === 'head' ? 0.7 : 1))); } P.roll = rr(-9, 9) * (big ? 0.15 : 1); return true;
  }
  /** Lift the triangles of one part out of the body, just as they are posed now, into a mesh of their own. */
  private free(b: Body, part: Part, bit: number, c: Cut): Piece | null {
    const H = b.hide!, U = H.u, at = U.cutAt.value as THREE.Vector4, S = b.scale, wa = b.restWorld(c.bone, c.at, v()), far = b.at(c.far, v()), root = new THREE.Group(); if (part === 'head' || part === 'waist') far.addScaledVector(this.t1.copy(far).sub(b.at('neck', this.t2)).normalize(), 0.14 * S); const mid = wa.clone().lerp(far, 0.5); root.position.copy(mid);
    // a little more than the part itself: the shader makes the clean cut
    const slack = 0.03, inside = (x: number, y: number, z: number, sw: number) => bit === 1 ? y + z * 0.25 > 1.518 - slack && Math.abs(x) < 0.2 : bit === 2 ? -x > at.x - slack && y > 1.18 : bit === 4 ? x > at.y - slack && y > 1.18 : bit === 32 ? y > at.w - slack : sw < 0.01 && y < at.z + slack && z > -0.21 && Math.abs(x) < 0.21 && (bit === 8 ? x > 0 : x < 0);
    const m4 = new THREE.Matrix4(), n4 = new THREE.Matrix4(), p = v(), q = v(), n = v(), o = v(); let any = false;
    for (const sk of [...b.skins, ...(b.hairs && (bit === 1 || bit === 32) ? [b.hairs] : [])]) {
      if (sk === b.face && bit !== 1 && bit !== 32) continue; const g = sk.geometry, A = g.attributes, ix = g.index!, si = A.skinIndex, sw = A.skinWeight, hair = sk === b.hairs, i0 = hair ? 0 : b.skins.indexOf(sk), dq = hair ? null : H.surfs[i0].dq, rest = new Float32Array(A.position.count * 3), keep = new Uint8Array(A.position.count); sk.skeleton.update(); const B = sk.skeleton.boneMatrices!;
      for (let i = 0; i < A.position.count; i++) { if (hair) { keep[i] = 1; continue; } p.fromBufferAttribute(A.position, i).applyMatrix4(dq!); rest[i * 3] = p.x; rest[i * 3 + 1] = p.y; rest[i * 3 + 2] = p.z; if (inside(p.x, p.y, p.z, A.color ? A.color.getX(i) : 0)) keep[i] = 1; }
      const map = new Int32Array(A.position.count).fill(-1), P: number[] = [], N: number[] = [], RP: number[] = [], RN: number[] = [], UV: number[] = [], C: number[] = [], I: number[] = [], M = sk.morphTargetInfluences, mp = g.morphAttributes.position, rn = hair ? null : H.surfs[i0].nor;
      const put = (i: number) => {
        if (map[i] >= 0) return map[i]; q.fromBufferAttribute(A.position, i); n.fromBufferAttribute(A.normal, i); if (M && mp) for (let k = 0; k < M.length; k++) if (M[k] > 0.01) q.addScaledVector(o.fromBufferAttribute(mp[k], i), M[k]); q.applyMatrix4(sk.bindMatrix); n.transformDirection(sk.bindMatrix); m4.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w <= 0) continue; const j = si.getComponent(i, k) * 16; for (let e = 0; e < 16; e++) m4.elements[e] += B[j + e] * w; } q.applyMatrix4(m4).sub(mid); n.transformDirection(m4); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); if (rn) { RP.push(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); RN.push(rn[i * 3], rn[i * 3 + 1], rn[i * 3 + 2]); } if (A.uv) UV.push(A.uv.getX(i), A.uv.getY(i)); if (A.color) C.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i), A.color.itemSize > 3 ? A.color.getW(i) : 1); return (map[i] = P.length / 3 - 1);
      };
      for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), d = ix.getX(i + 1), e = ix.getX(i + 2); if (keep[a] || keep[d] || keep[e]) I.push(put(a), put(d), put(e)); } if (!I.length) continue; any = true;
      const G = new THREE.BufferGeometry(); const F = (k: string, a: number[], s: number) => { if (a.length) G.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); }; F('position', P, 3); F('normal', N, 3); F('uv', UV, 2); F('color', C, 4); F('aRest', RP, 3); F('aRestN', RN, 3); G.setIndex(I);
      const src = sk.material as THREE.MeshStandardMaterial, me = new THREE.Mesh(G, hair ? src : H.wear(src.clone(), i0, bit)); if (!hair) { (me.material as THREE.Material).side = THREE.DoubleSide; me.customDepthMaterial = H.shade(i0, bit); } me.castShadow = me.receiveShadow = true; root.add(me);
    } void n4; if (!any) return null;
    this.S.scene.add(root); root.updateMatrixWorld(true); const cap = this.cap(c, part, true), hold = new THREE.Group(); b.pinRest(cap, c.bone); cap.updateWorldMatrix(true, false); root.attach(cap); void hold;
    // what the hand held goes with the hand
    for (const h of part === 'armR' ? ['R'] : part === 'armL' ? ['L'] : part === 'waist' ? ['L', 'R'] : []) { if (h === 'R' && U.iLost.value & 2 || h === 'L' && U.iLost.value & 4) continue; const it = b.release(h as 'L' | 'R'); if (it) root.attach(it); }
    return this.toss(root, wa, far, c.r * S, false);
  }
  private toss(root: THREE.Group, a: V3, b: V3, r: number, hard: boolean): Piece { while (this.pieces.length > 17) { const o = this.pieces.shift()!; this.S.scene.remove(o.root); o.root.traverse(m => { const g = (m as THREE.Mesh).geometry; if (g && g.attributes.aRest) g.dispose(); }); } const P: Piece = { root, a: a.clone(), b: b.clone(), va: v(), vb: v(), L: Math.max(0.05, a.distanceTo(b)), r, roll: 0, q: new THREE.Quaternion(), ax: b.clone().sub(a).normalize(), still: 0, drip: 0, age: 0, hard, done: false, thud: 0 }; this.pieces.push(P); return P; }
  /** A shield beaten to pieces: two halves of it fly apart. */
  shatter(b: Body, dir: V3) {
    const s = b.kit.shield, h = b.kit.shieldHide; if (!s || !h) return; s.updateWorldMatrix(true, true); const c = s.getWorldPosition(v()), ax = v(0, 1, 0).applyQuaternion(s.getWorldQuaternion(this.q1)), sx = v(1, 0, 0).applyQuaternion(this.q1); b.release('L');
    for (const k of [1, -1]) { const root = new THREE.Group(); root.position.copy(c); this.S.scene.add(root); root.updateMatrixWorld(true); const o = s.clone(true); o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && (m.material as any).defines?.WOOD !== undefined) m.material = h.wear((m.material as THREE.MeshStandardMaterial).clone(), 0, 0, k); }); o.matrix.copy(s.matrixWorld); root.updateMatrixWorld(true); o.matrix.premultiply(this.m.copy(root.matrixWorld).invert()); o.matrix.decompose(o.position, o.quaternion, o.scale); root.add(o); const P = this.toss(root, c.clone().addScaledVector(ax, -0.24), c.clone().addScaledVector(ax, 0.24), 0.05, true); for (const e of [P.va, P.vb]) e.copy(dir).setY(0).multiplyScalar(rr(1.6, 2.6)).addScaledVector(sx, k * rr(1.2, 2.2)).add(this.t1.set(rr(-1.4, 1.4), rr(1.4, 3), rr(-1.4, 1.4))); P.roll = rr(-10, 10); }
    s.removeFromParent();
  } private m = new THREE.Matrix4();
  /** Where everything lies, for the timeline of the animation room: how much had come off, and the place and turn of each piece. */
  snap() { const o = new Float32Array(1 + this.pieces.length * 7); o[0] = this.pieces.length; this.pieces.forEach((p, i) => { p.root.position.toArray(o, 1 + i * 7); p.root.quaternion.toArray(o, 4 + i * 7); }); return o; }
  recall(s: Float32Array) { this.pieces.forEach((p, i) => { p.root.visible = i < s[0]; if (i < s[0]) { p.root.position.fromArray(s, 1 + i * 7); p.root.quaternion.fromArray(s, 4 + i * 7); } }); for (const k of this.stumps) { const on = s[0] > 0; k.cap.visible = on; k.hide.u.iLost.value = on ? k.bits : 0; } }
  update(dt: number) {
    if (dt <= 0) return; const S = this.S, h = Math.min(dt, 0.033);
    for (const p of this.pieces) {
      p.age += dt; if (p.done) continue; let low = false; for (const [e, w] of [[p.a, p.va], [p.b, p.vb]] as const) { w.y -= 9.8 * h; e.addScaledVector(w, h); const g = floor(e.x, e.z) + p.r; if (e.y < g) { low = true; const hit = -w.y; e.y = g; if (hit > 1.1 && p.thud <= 0) { p.thud = 0.18; this.snd(p.hard ? 'thunk' : 'hit', e.x, e.z, clamp(hit * 0.2, 0.2, 0.8)); if (!p.hard) { S.stain(e.x, e.z, 0.25 + Math.random() * 0.3); S.burst('blood', e.x, e.y, e.z, 6); } } w.y = hit > 0.5 ? hit * 0.26 : 0; const f = Math.exp(-(p.hard ? 6 : 7) * h); w.x *= f; w.z *= f; } } p.thud -= dt;
      // the two ends stay as far apart as they were
      const d = this.t1.copy(p.b).sub(p.a), l = d.length() || 1e-5, k = (l - p.L) / l * 0.5; d.multiplyScalar(k); p.a.add(d); p.b.sub(d); const u = 1 / Math.max(h, 1 / 240); d.multiplyScalar(u * 0.9); p.va.add(d); p.vb.sub(d); this.t2.copy(p.b).sub(p.a).normalize(); this.q1.setFromUnitVectors(p.ax, this.t2); p.q.premultiply(this.q1); p.ax.copy(this.t2); if (low) p.roll *= Math.exp(-5 * h); p.q.premultiply(this.q2.setFromAxisAngle(p.ax, p.roll * h)); p.root.quaternion.copy(p.q); p.root.position.copy(p.a).lerp(p.b, 0.5);
      if (!p.hard && p.age < 4) { p.drip -= dt; if (p.drip <= 0) { p.drip = low ? 0.16 : 0.03; S.spray(p.a, this.t3.copy(p.va).multiplyScalar(0.25), low ? 2 : 3, 0.5, 0.7); } } if (low && p.va.lengthSq() + p.vb.lengthSq() < 0.02) { p.still += dt; if (p.still > 0.5) { p.done = true; if (!p.hard) S.pool(p.a.x, p.a.z, rr(0.3, 0.5), 3); } } else p.still = 0;
    }
    // stumps pump in time with a heart that is giving out
    for (const s of this.spurts) { s.t += dt; if (s.t > s.T) continue; const left = 1 - s.t / s.T, beat = Math.pow(Math.max(0, Math.sin((s.beat + s.t * (2.1 - 0.9 * (1 - left))) * 6.283)), 2), f = (0.25 + beat) * left * s.k; s.o.getWorldPosition(this.t1); const out = this.t2.set(0, 0, 1).applyQuaternion(s.o.getWorldQuaternion(this.q1)); const n = Math.floor(f * dt * 260 + Math.random()); if (n) S.spray(this.t1, out, n, 0.22, 1 + 2.6 * f); s.pool -= dt; if (s.pool <= 0) { s.pool = 0.7; S.pool(this.t1.x + rr(-0.15, 0.15), this.t1.z + rr(-0.15, 0.15), 0.35 + 0.5 * s.k * left, 2.5); } } this.spurts = this.spurts.filter(s => s.t <= s.T);
  }
}
