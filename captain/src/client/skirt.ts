// Skirts as hanging cloth: ten chains of three links round the hips. Each link falls, swings, keeps its length, and is pushed out by the legs,
// so a knee lifts the cloth instead of coming through it. The models are weighted to these chains (blender/army.py).
import * as THREE from 'three';
export const RING = 10, LINKS = 3, CHAINS: string[] = []; for (let i = 0; i < RING; i++) for (let j = 0; j < LINKS; j++) CHAINS.push(`sk${i}${j}`);
type V3 = THREE.Vector3; const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (t: number, a = 0, b = 1) => Math.max(a, Math.min(b, t));
/** A leg to keep out of the cloth: from, to, and how thick it is at both ends, clothes and plate included. */
export interface Rod { a: V3; b: V3; ra: number; rb: number }
export class Skirt {
  p: V3[] = []; private o: V3[] = []; private home: V3[] = []; private out: V3[] = []; private len: number[] = []; private gapLen: number[] = []; private on = false; private a = v(); private b = v(); private c = v(); private d = v(); private t = Math.random() * 9; private fresh = 0; /** Between which chains the cloth has been ripped. */ ripped: boolean[] = new Array(RING).fill(false);
  /** `rest`: where each link starts in the rest pose, and the hips' own place there. */
  constructor(private rest: Record<string, V3>, private hips: V3) {
    for (let i = 0; i < RING; i++) for (let j = 0; j < LINKS; j++) { const s = rest[`sk${i}${j}`], e = j < LINKS - 1 ? rest[`sk${i}${j + 1}`] : s.clone().add(s.clone().sub(rest[`sk${i}${j - 1}`]).multiplyScalar(1.12)); this.home.push(e.clone().sub(hips)); this.len.push(s.distanceTo(e)); this.p.push(v()); this.o.push(v()); this.out.push(v()); }
    for (let i = 0; i < RING; i++) for (let j = 0; j < LINKS; j++) this.gapLen.push(this.home[i * LINKS + j].distanceTo(this.home[((i + 1) % RING) * LINKS + j]));
  }
  /** Rip it at this angle round him (rest pose): the two chains beside the tear let go of each other. Returns the angle in the middle between them. */
  rip(angle: number) { const at = (i: number) => Math.atan2(this.home[i * LINKS].x, this.home[i * LINKS].z), gap = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b)); let b = 0, bd = 9; for (let i = 0; i < RING; i++) { const p = at(i), q = at((i + 1) % RING), m = p + gap(q, p) / 2, d = Math.abs(gap(m, angle)) + (this.ripped[i] ? 0.5 : 0); if (d < bd) { bd = d; b = i; } } this.ripped[b] = true; const p = at(b); return p + gap(at((b + 1) % RING), p) / 2; }
  root(i: number, H: V3, Q: THREE.Quaternion, S: number, o: V3) { return o.copy(this.rest[`sk${i}0`]).sub(this.hips).multiplyScalar(S).applyQuaternion(Q).add(H); }
  /** H and Q: the hips in the world. */
  step(dt: number, H: V3, Q: THREE.Quaternion, S: number, rods: Rod[], ground: number, wind: number, far = false) {
    const { p, o, a, b, c, d } = this, n = far ? 1 : Math.max(1, Math.min(3, Math.ceil(dt / 0.0125))), rounds = far ? 1 : 3, h = Math.min(0.04, dt) / n; this.t += dt; const target = (k: number, out: V3) => out.copy(this.home[k]).multiplyScalar(S).applyQuaternion(Q).add(H);
    if (!this.on || p[1].distanceTo(H) > 1.6) { for (let k = 0; k < p.length; k++) { target(k, p[k]); o[k].copy(p[k]); } this.on = true; this.fresh = 0.3; } if (h <= 0) return; this.fresh = Math.max(0, this.fresh - dt);
    for (let k = 0; k < p.length; k++) this.out[k].copy(this.home[k]).setY(0).normalize().applyQuaternion(Q);
    for (let s = 0; s < n; s++) {
      for (let k = 0; k < p.length; k++) { const q = p[k], j = k % LINKS; a.copy(q).sub(o[k]).multiplyScalar(0.965); const l = a.length(); if (l > 0.09) a.multiplyScalar(0.09 / l); o[k].copy(q); q.add(a); q.y -= 9.8 * h * h; const g = wind * (0.5 + 0.5 * Math.sin(this.t * 2.1 + q.x * 2.3 + q.z * 1.7)) * (j + 1) * 0.12; q.x += g * h * h * 4; target(k, b); q.lerp(b, (j === 0 ? 0.11 : j === 1 ? 0.05 : 0.028) * (this.fresh > 0 ? 3 : this.ripped[Math.floor(k / LINKS)] || this.ripped[(Math.floor(k / LINKS) + RING - 1) % RING] ? 0.45 : 1)); }
      for (let it = 0; it < rounds; it++) {
        for (let i = 0; i < RING; i++) for (let j = 0; j < LINKS; j++) {                                   // links keep their length; neighbours neither tear apart nor cross
          const k = i * LINKS + j, q = p[k], up = j ? p[k - 1] : this.root(i, H, Q, S, c); a.copy(q).sub(up); const l = a.length() || 1e-5; q.copy(up).addScaledVector(a, this.len[k] * S / l); if (i === 7 || (this.ripped[i] && j > 0)) continue; const m = ((i + 1) % RING) * LINKS + j, r = p[m]; a.copy(r).sub(q); const g = a.length() || 1e-5, G = this.gapLen[k] * S, w = g > G * 1.35 ? (g - G * 1.35) / g : g < G * 0.55 ? (g - G * 0.55) / g : 0; if (w) { q.addScaledVector(a, w * 0.5); r.addScaledVector(a, -w * 0.5); }
        }
        for (let ri = 0; ri < rods.length; ri++) { const R = rods[ri]; d.copy(R.b).sub(R.a); const L = d.lengthSq() || 1e-6, hi = Math.max(R.a.y, R.b.y) + 0.16 * S, lo = Math.min(R.a.y, R.b.y) - 0.16 * S; for (let k = 0; k < p.length; k++) if (p[k].y < hi && (p[k].y > lo || (k % LINKS && p[k - 1].y > lo))) for (let f = k % LINKS ? 0.5 : 1; f <= 1; f += 0.5) { const q = p[k]; if (f < 1) b.copy(p[k - 1]).lerp(q, f); else b.copy(q); const u = clamp(a.copy(b).sub(R.a).dot(d) / L), rad = (R.ra + (R.rb - R.ra) * u) * S; c.copy(R.a).addScaledVector(d, u); a.copy(b).sub(c); let dist = a.length(); const away = this.out[k]; if (a.dot(away) < 0 && dist < rad * 1.6) { a.addScaledVector(away, -a.dot(away) + rad * 0.4); dist = 0; a.normalize().multiplyScalar(1e-3); } if (dist < rad) { const m = a.length() || 1e-5; b.copy(c).addScaledVector(a, rad / m); if (f < 1) { b.sub(c.copy(p[k - 1]).lerp(q, f)); q.add(b); p[k - 1].addScaledVector(b, 0.6); } else q.copy(b); } } }
        for (const q of p) if (q.y < ground + 0.02) q.y = ground + 0.02;
      }
    }
  }
}
