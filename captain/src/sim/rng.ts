// A small seeded random generator, so a fight can be replayed exactly.
export class Rng {
  constructor(public s: number) { this.s >>>= 0; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]; }
  chance(p: number) { return this.next() < p; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185 * this.next()); }
}
