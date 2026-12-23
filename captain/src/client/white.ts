// A small white flag above every enemy who has surrendered, so that he can be found in a crowd and from far away.
import * as THREE from 'three';

const MOST = 200, POLE = 0.92, NEAR = 11;
/** It turns to whoever looks, and grows with the distance, so that it stays readable; the fog leaves it alone. */
export class White {
  private pole: THREE.InstancedMesh; private cloth: THREE.InstancedMesh; private time = { value: 0 }; private n = 0; private up = new WeakMap<object, number>(); private M = new THREE.Matrix4(); private P = new THREE.Vector3(); private Q = new THREE.Quaternion(); private S = new THREE.Vector3(); private dt = 0; private static Y = new THREE.Vector3(0, 1, 0);
  constructor(scene: THREE.Scene) {
    const stick = new THREE.CylinderGeometry(0.014, 0.018, POLE, 6).translate(0, POLE / 2, 0), rag = new THREE.PlaneGeometry(0.62, 0.42, 10, 4).translate(0.31, POLE - 0.23, 0);
    const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.47, 1.4), side: THREE.DoubleSide, fog: false }), pm = new THREE.MeshBasicMaterial({ color: 0x3a2a1a, fog: false });
    cm.onBeforeCompile = s => {
      s.uniforms.uT = this.time;
      s.vertexShader = 'uniform float uT;\nvarying float vFold;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float along = position.x / 0.62, beat = uT * 6.0 + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;
        transformed.z += sin(along * 7.0 - beat) * 0.075 * along; transformed.y += sin(along * 5.0 - beat * 0.8) * 0.035 * along - along * along * 0.07; vFold = cos(along * 7.0 - beat) * along;`);
      s.fragmentShader = 'varying float vFold;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.84 + 0.16 * vFold;');
    };
    this.pole = new THREE.InstancedMesh(stick, pm, MOST); this.cloth = new THREE.InstancedMesh(rag, cm, MOST); for (const m of [this.pole, this.cloth]) { m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  }
  get count() { return this.n; }
  /** How far the nearest of them is from the eye. */ close = 99;
  begin(dt: number) { this.n = 0; this.close = 99; this.dt = dt; this.time.value = (this.time.value + dt) % 1000; }
  /** `who` is only there to remember how far his flag has come up. */
  put(who: object, x: number, y: number, z: number, cam: THREE.Vector3) {
    if (this.n >= MOST) return; const u = Math.min(1, (this.up.get(who) || 0) + this.dt * 2.6); this.up.set(who, u); const d = Math.hypot(x - cam.x, z - cam.z); this.close = Math.min(this.close, d); const k = Math.min(3.4, Math.max(1, d / NEAR)) * u * u * (3 - 2 * u); if (k < 0.01) return;
    this.M.compose(this.P.set(x, y + 1.42, z), this.Q.setFromAxisAngle(White.Y, Math.atan2(cam.x - x, cam.z - z)), this.S.setScalar(k)); this.pole.setMatrixAt(this.n, this.M); this.cloth.setMatrixAt(this.n, this.M); this.n++;
  }
  end() { for (const m of [this.pole, this.cloth]) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; } }
}
