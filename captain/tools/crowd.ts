// How much room has the captain? Sampled ten times a second while an enemy is within four metres.
import type { Battle } from '../src/sim/battle';
export class Crowd {
  n = 0; close = 0; ring = 0; onMe = 0; veil = 0; friends = 0; worst = 0; private k = 0;
  look(b: Battle) {
    if (this.k++ % 6) return; const w = b.world, c = b.cap, t = w.by(c.target); if (!c.up) return; const up = w.fighters.filter(f => f !== c && f.up); if (!up.some(f => f.side === 1 && w.dist(f, c) < 4)) return;
    this.n++; let a = 0; for (const f of up) { const d = w.dist(f, c); if (d < 3.2) { a++; if (f.side === 0) this.friends++; } if (d < 5) this.ring++; if (f.side === 1 && f.target === c.id && d < 4) this.onMe++; } this.close += a; this.worst = Math.max(this.worst, a);
    if (t && t.up && w.dist(t, c) < 5) { const h = Math.atan2(t.x - c.x, t.z - c.z), s = Math.sin(h), o = Math.cos(h), x = c.x - s * 1.5 - o * 1.72, z = c.z - o * 1.5 + s * 1.72, dx = t.x - x, dz = t.z - z, L = Math.hypot(dx, dz); for (const f of up) { if (f === t) continue; const u = ((f.x - x) * dx + (f.z - z) * dz) / L; if (u > 0 && u < L && Math.abs((f.x - x) * dz - (f.z - z) * dx) / L < 0.45) { this.veil++; break; } } }
  }
  toString() { const q = (v: number) => (v / Math.max(1, this.n)).toFixed(1); return `within 3 m ${q(this.close)} (${q(this.friends)} ours, worst ${this.worst}), within 5 m ${q(this.ring)}, enemies on you ${q(this.onMe)}, view blocked ${(this.veil / Math.max(1, this.n) * 100).toFixed(0)}% of the time`; }
}
