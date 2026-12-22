// Motion clips (Universal Animation Library by Quaternius, CC0), played on the skeleton they were made for, see anim/extract.py.
import * as THREE from 'three';
import lib from '../../assets/moves.json';
const raw = new Int16Array(Uint8Array.from(atob(lib.data), c => c.charCodeAt(0)).buffer), N = lib.bones.length, W = N * 4 + 3; export const CLIP_BONES: string[] = lib.bones; const clips = lib.clips as Record<string, { at: number; n: number; dur: number }>;
/** A whole-body pose: one rotation per bone, and where the hips are. */
export class Frame { q = Array.from({ length: N }, () => new THREE.Quaternion()); hip = new THREE.Vector3(); copy(o: Frame) { for (let i = 0; i < N; i++) this.q[i].copy(o.q[i]); this.hip.copy(o.hip); return this; } mix(o: Frame, t: number) { if (t <= 0) return this; for (let i = 0; i < N; i++) this.q[i].slerp(o.q[i], t); this.hip.lerp(o.hip, t); return this; } }
export const length = (name: string) => clips[name].dur; const a = new THREE.Quaternion(), b = new THREE.Quaternion();
/** Read a clip at u in 0..1. `drift` keeps that much of the sideways and forward travel; the fight itself moves the man. */
export function read(name: string, u: number, out: Frame, drift = 0, loop = false) {
  const c = clips[name]; if (!c) throw new Error('no clip ' + name); const f = (loop ? u - Math.floor(u) : Math.max(0, Math.min(1, u))) * (c.n - 1), i = Math.min(c.n - 1, Math.floor(f)), j = Math.min(c.n - 1, i + 1), k = f - i, A = c.at + i * W, B = c.at + j * W;
  for (let n = 0; n < N; n++) { const p = A + n * 4, q = B + n * 4; a.set(raw[p], raw[p + 1], raw[p + 2], raw[p + 3]).normalize(); b.set(raw[q], raw[q + 1], raw[q + 2], raw[q + 3]).normalize(); out.q[n].slerpQuaternions(a, b, k); } const h = A + N * 4, g = B + N * 4; out.hip.set((raw[h] + (raw[g] - raw[h]) * k) / 8000 * drift, (raw[h + 1] + (raw[g + 1] - raw[h + 1]) * k) / 8000, (raw[h + 2] + (raw[g + 2] - raw[h + 2]) * k) / 8000 * drift); return out;
}
