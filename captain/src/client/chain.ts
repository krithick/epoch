// The flail: a ball on a chain at the end of a short haft. It hangs, swings round with the arm, runs on when the arm stops, and never goes through the man who swings it.
import * as THREE from 'three';
const N = 8, LEN = 0.27, END = 0.478, G = -11, V = THREE.Vector3;
export class Chain {
  group = new THREE.Group(); private links: THREE.Object3D[] = []; private ball: THREE.Object3D; readonly at = new V(); private was = new V(); private from = new V(); private live = false; private t = new V(); private d = new V(); private p = new V(); private q = new THREE.Quaternion(); private inv = new THREE.Matrix4();
  constructor(ball: THREE.Object3D, link: THREE.Object3D) { this.ball = ball.clone(true); for (let i = 0; i < N; i++) { const l = link.clone(true); this.links.push(l); this.group.add(l); } this.group.add(this.ball); this.group.traverse(o => { o.castShadow = o.receiveShadow = true; }); this.group.matrixAutoUpdate = true; }
  /** `out`: how strongly the swing throws the ball outward, 0 to 1. `low`: the height of the ground under him. */
  step(weapon: THREE.Object3D, root: THREE.Object3D, dt: number, out: number, low: number) {
    const T = this.t.set(0, END, 0).applyMatrix4(weapon.matrixWorld), D = this.d.set(0, 1, 0).transformDirection(weapon.matrixWorld);
    if (!this.live || this.from.distanceToSquared(T) > 4) { this.at.copy(T).y -= LEN; this.was.copy(this.at); this.from.copy(T); this.live = true; }
    const n = Math.max(1, Math.min(8, Math.ceil(dt * 120))), h = dt / n, x0 = this.from.x, y0 = this.from.y, z0 = this.from.z, cx = root.position.x, cz = root.position.z; if (dt > 0) for (let i = 1; i <= n; i++) {
      const u = i / n, tx = x0 + (T.x - x0) * u, ty = y0 + (T.y - y0) * u, tz = z0 + (T.z - z0) * u, a = this.at, w = this.was, vx = (a.x - w.x) * 0.988, vy = (a.y - w.y) * 0.988, vz = (a.z - w.z) * 0.988; w.copy(a); a.x += vx; a.y += vy + G * h * h; a.z += vz; if (out > 0) { a.x += (tx + D.x * LEN - a.x) * out; a.y += (ty + D.y * LEN - a.y) * out; a.z += (tz + D.z * LEN - a.z) * out; }
      const bx = a.x - cx, bz = a.z - cz, r = Math.hypot(bx, bz); if (r < 0.27 && a.y - low > 0.3 && a.y - low < 1.78) { const k = 0.27 / Math.max(0.02, r); a.x = cx + bx * k; a.z = cz + bz * k; } if (a.y < low + 0.05) a.y = low + 0.05;
      const ex = a.x - tx, ey = a.y - ty, ez = a.z - tz, l = Math.hypot(ex, ey, ez) || 1e-4; if (l > LEN) { a.x = tx + ex / l * LEN; a.y = ty + ey / l * LEN; a.z = tz + ez / l * LEN; }
    }
    this.from.copy(T); this.show(root);
  }
  private show(root: THREE.Object3D) {
    this.inv.copy(root.matrixWorld).invert(); const A = this.p.copy(this.from).applyMatrix4(this.inv), B = this.d.copy(this.at).applyMatrix4(this.inv), e = B.clone().sub(A), l = e.length() || 1e-4; e.multiplyScalar(1 / l); this.q.setFromUnitVectors(new V(0, 1, 0), e); const slack = Math.sqrt(Math.max(0, LEN * LEN - l * l)) * 0.45;
    this.links.forEach((o, i) => { const u = (i + 0.5) / N; o.position.copy(A).addScaledVector(e, l * u); o.position.y -= Math.sin(u * Math.PI) * slack; o.quaternion.copy(this.q); if (i % 2) o.rotateY(Math.PI / 2); }); this.ball.position.copy(B); this.ball.quaternion.setFromUnitVectors(new V(0, -1, 0), e);
  }
  /** The middle of the ball. */ tip(o: THREE.Vector3) { return o.copy(this.at).sub(this.from).setLength(0.06).add(this.at); }
  /** The same thing lying still in one piece, for a flail in nobody's hand. */
  static whole(haft: THREE.Object3D, ball: THREE.Object3D, link: THREE.Object3D) { const g = new THREE.Group(); g.add(haft.clone(true)); for (let i = 0; i < N; i++) { const l = link.clone(true), u = (i + 0.5) / N; l.position.set(0, END + LEN * 0.9 * u, Math.sin(u * Math.PI) * 0.03); if (i % 2) l.rotateY(Math.PI / 2); g.add(l); } const b = ball.clone(true); b.position.set(0, END + LEN * 0.9, 0); b.rotateX(Math.PI); g.add(b); return g; }
}
