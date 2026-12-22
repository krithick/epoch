// Torn cloth in the air: small ragged pieces that flutter down and stay where they fall.
import * as THREE from 'three';
import { floor } from '../sim/map';
interface Scrap { p: THREE.Vector3; w: THREE.Vector3; q: THREE.Quaternion; ax: THREE.Vector3; sp: number; s: number; t: number; f: number; rest: boolean }
const rr = (a: number, b: number) => a + Math.random() * (b - a), N = 120;
export class Scraps {
  private m: THREE.InstancedMesh; private l: Scrap[] = []; private next = 0; private q1 = new THREE.Quaternion(); private M = new THREE.Matrix4(); private S = new THREE.Vector3(); private c = new THREE.Color(); private flat = new THREE.Quaternion();
  constructor(scene: THREE.Scene) {
    const n = 17, pos: number[] = [0, 0.12, 0], ix: number[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = 0.42 + 0.75 * Math.abs(Math.sin(i * 2.9 + 0.7)) * (0.6 + 0.4 * Math.sin(i * 1.3)); pos.push(Math.cos(a) * r * 2.1, 0.42 * Math.sin(a * 2 + 0.6) * r + 0.25 * Math.cos(a) ** 2, Math.sin(a) * r * 0.85); ix.push(0, 1 + (i + 1) % n, 1 + i); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95, emissive: 0x111111 }), N); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = true; this.m.setColorAt(0, this.c.set('#fff')); scene.add(this.m);
  }
  clear() { this.l.length = 0; this.m.count = 0; }
  throw(at: THREE.Vector3, dir: THREE.Vector3, n: number, color: string) { for (let i = 0; i < n; i++) { const k = this.l.length < N ? this.l.length : this.next++ % N; this.l[k] = { p: at.clone().add(new THREE.Vector3(rr(-0.1, 0.1), rr(-0.1, 0.1), rr(-0.1, 0.1))), w: dir.clone().multiplyScalar(rr(0.8, 3)).add(new THREE.Vector3(rr(-0.8, 0.8), rr(0.6, 2.4), rr(-0.8, 0.8))), q: new THREE.Quaternion().random(), ax: new THREE.Vector3(rr(-1, 1), rr(-0.4, 0.4), rr(-1, 1)).normalize(), sp: rr(3, 9), s: rr(0.010, 0.034), t: rr(0, 6), f: rr(3, 6), rest: false }; this.m.setColorAt(k, this.c.set(color).offsetHSL(0, 0, rr(-0.05, 0.05))); } this.m.count = this.l.length; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
  update(dt: number) {
    if (dt <= 0 || !this.l.length) return; const h = Math.min(dt, 0.033), drag = Math.exp(-3.4 * h); this.l.forEach((s, i) => { if (!s.rest) { s.t += h; s.w.multiplyScalar(drag); s.w.y -= 3.6 * h; s.p.addScaledVector(s.w, h); s.p.x += Math.sin(s.t * s.f) * 0.5 * h; s.p.z += Math.cos(s.t * s.f * 0.8) * 0.5 * h; s.q.premultiply(this.q1.setFromAxisAngle(s.ax, s.sp * h * (0.5 + 0.5 * Math.sin(s.t * s.f)))); const g = floor(s.p.x, s.p.z) + 0.018; if (s.p.y < g) { s.p.y = g; s.rest = true; s.q.slerp(this.flat.setFromAxisAngle(this.S.set(0, 1, 0), s.t), 0.85); } } this.m.setMatrixAt(i, this.M.compose(s.p, s.q, this.S.setScalar(s.s))); }); this.m.instanceMatrix.needsUpdate = true;
  }
}
