// What moves on a crossbow: the string, drawn back to the nut or lying loose in front of it, and the bolt in its groove.
import * as THREE from 'three';
const TIP = [0.332, 0.292, 0.012], REST = 0.262, NUT = 0.076, TOP = 0.030;
export class Lock {
  group = new THREE.Group(); private line: THREE.Mesh[] = []; private bolt: THREE.Object3D; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private d = new THREE.Vector3();
  constructor(stock: THREE.Object3D, bolt: THREE.Object3D) { this.group.add(stock); const g = new THREE.CylinderGeometry(0.0032, 0.0032, 1, 5), m = new THREE.MeshStandardMaterial({ color: 0xb9a98a, roughness: 0.9 }); for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(g, m); s.castShadow = true; this.line.push(s); this.group.add(s); } this.bolt = bolt.clone(true); this.bolt.position.set(0, NUT + 0.175, TOP + 0.006); this.group.add(this.bolt); this.set(1, true); }
  /** `string`: 0 at rest, 1 behind the nut; a little below 0 while it still shakes. */
  set(string: number, bolt: boolean) { const y = REST + (NUT - REST) * string; this.line.forEach((l, i) => { const s = i ? -1 : 1, k = Math.max(0, string); this.a.set(s * (TIP[0] - 0.026 * k), TIP[1] - 0.052 * k, TIP[2]); this.b.set(0, y, TOP); this.d.copy(this.b).sub(this.a); const n = this.d.length(); l.position.copy(this.a).add(this.b).multiplyScalar(0.5); l.scale.set(1, n, 1); l.quaternion.setFromUnitVectors(UP, this.d.divideScalar(n)); }); this.bolt.visible = bolt; }
}
const UP = new THREE.Vector3(0, 1, 0);
