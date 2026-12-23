// Weapons that are in nobody's hand: turning over in the air, stuck in the ground, or lying in the grass.
import * as THREE from 'three';
import type { World } from '../sim/core';
import { floor } from '../sim/map';
const Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), LEN: Record<string, number> = { sword: 0.92, long: 1.08, spear: 1.55, axe: 1.16, knife: 0.3, falchion: 0.72, hatchet: 0.70, mace: 0.70, flail: 0.78, great: 1.42, hammer: 1.12, halberd: 1.52, daggers: 0.33 }, SPIN: Record<string, number> = { axe: 13, sword: 15, long: 11, knife: 24, falchion: 15, hatchet: 17, mace: 15, flail: 12, great: 9, hammer: 11, halberd: 10 };
export class Loose {
  private air = new Map<number, THREE.Object3D>(); private lie = new Map<number, THREE.Object3D>();
  constructor(private scene: THREE.Scene, private arms: Record<string, THREE.Object3D>) {}
  make(key: string) { const o = this.arms[key === 'flail' ? 'flailWhole' : key].clone(true), g = new THREE.Group(); g.add(o); g.traverse(m => { m.castShadow = m.receiveShadow = true; }); return g; }
  get all() { return [...this.air.values(), ...this.lie.values()]; }
  clear() { for (const m of [this.air, this.lie]) { for (const o of m.values()) this.scene.remove(o); m.clear(); } }
  update(w: World, alpha: number) {
    const seen = new Set<number>(); for (const a of w.arrows) { if (!a.key || a.life > 9) continue; seen.add(a.id); let o = this.air.get(a.id); if (!o) { o = this.make(a.key); this.air.set(a.id, o); this.scene.add(o); } const h = alpha / 60; o.position.set(a.x + a.vx * h, a.y + a.vy * h, a.z + a.vz * h); d.set(a.vx, a.vy, a.vz).normalize(); if (a.key === 'spear') { o.quaternion.setFromUnitVectors(Y, d); o.position.addScaledVector(d, -0.5); } else { s.crossVectors(Y, d).normalize(); o.quaternion.setFromUnitVectors(Y, d).premultiply(q.setFromAxisAngle(s, -(SPIN[a.key] || 13) * (a.life + h) * -1)); } }
    for (const [id, o] of this.air) if (!seen.has(id)) { this.scene.remove(o); this.air.delete(id); }
    const on = new Set<number>(); for (const i of w.items) { if (i.from >= 0) continue; on.add(i.id); if (this.lie.has(i.id)) continue; const o = this.make(i.key), g = floor(i.x, i.z), L = LEN[i.key] || 0.9, sx = Math.sin(i.yaw), sz = Math.cos(i.yaw); if (i.tilt > 0.5) { d.set(sx * (i.key === 'spear' ? 0.62 : 0.34), -1, sz * (i.key === 'spear' ? 0.62 : 0.34)).normalize(); o.quaternion.setFromUnitVectors(Y, d); o.position.set(i.x, g, i.z).addScaledVector(d, -(L - 0.13)); } else { d.set(sx, 0, sz); o.quaternion.setFromUnitVectors(Y, d); o.position.set(i.x, g + 0.045, i.z); const a = floor(i.x + sx * L * 0.8, i.z + sz * L * 0.8); d.set(sx, (a - g) / (L * 0.8), sz).normalize(); o.quaternion.setFromUnitVectors(Y, d); } this.lie.set(i.id, o); this.scene.add(o); }
    for (const [id, o] of this.lie) if (!on.has(id)) { this.scene.remove(o); this.lie.delete(id); }
  }
}
