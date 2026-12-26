// The ford below the ruined chapel. Shared by the simulation (walking, sight) and the 3D scene (ground, props).
export interface Circle { x: number; z: number; r: number; h: number; kind: string; s?: number }
export interface Box { x: number; z: number; hx: number; hz: number; rot: number; h: number; kind: string; /** A roof that hangs over the walls. */ eaves?: boolean; /** For what stands on the castle wall: how high it reaches, in the world. */ top?: number }

/** The valley that can be walked: west to east, and from our camp in the south to the castle in the north. */
export const WORLD = { x: 104, z0: -132, z1: 156 };
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RIVER_W = 3.5;
export const riverZ = (x: number) => { const a = Math.abs(x); return 2.1 * Math.sin(x * 0.11 + 0.6) - 1 + (a > 30 ? smooth(30, 66, a) * (7 * Math.sin(x * 0.045 + 0.9) - 4) : 0); };
export const BRIDGE = { x: 17.6, hw: 1.45, y: 0.42 };
const FORDS = [{ x: 0, r: 5.2 }, { x: -23.5, r: 2.6 }, { x: 66, r: 3.4 }];
export const fordness = (x: number) => { let f = 0; for (const q of FORDS) f = Math.max(f, 1 - smooth(q.r - 0.8, q.r + 1.6, Math.abs(x - q.x))); return f; };
export const onBridge = (x: number, z: number) => Math.abs(x - BRIDGE.x) < BRIDGE.hw && Math.abs(z - riverZ(BRIDGE.x)) < RIVER_W + 1.9;

/** The places of the valley. `r` is how far the place reaches, `y` the height its ground is levelled to. */
export interface Site { id: string; name: string; x: number; z: number; r: number; y: number }
export const SITES: Record<string, Site> = {
  camp: { id: 'camp', name: 'Our camp', x: -4, z: -112, r: 13, y: 2.2 }, village: { id: 'village', name: 'Millbrook', x: -72, z: -62, r: 19, y: 1.9 }, road: { id: 'road', name: 'The old road', x: 58, z: -70, r: 12, y: 2.0 },
  ford: { id: 'ford', name: 'The ford', x: 1, z: 6, r: 24, y: 0 }, tower: { id: 'tower', name: 'The watchtower', x: 70, z: 52, r: 14, y: 6.2 }, pens: { id: 'pens', name: 'The captives', x: -62, z: 62, r: 14, y: 3.4 }, keep: { id: 'keep', name: 'Ranulf’s keep', x: 2, z: 118, r: 27, y: 5.4 },
};
const PADS = [SITES.camp, SITES.village, SITES.road, SITES.tower, SITES.pens, SITES.keep];
/** The roads, as lines of points. */
export const ROADS: [number, number][][] = [
  [[-4, -112], [-1, -96], [4, -76], [2, -54], [-3, -34], [0, -20], [0, -8], [0, 6], [2, 13]], [[2, -54], [-18, -56], [-40, -64], [-72, -62]], [[4, -76], [24, -78], [42, -72], [58, -70], [76, -56], [82, -34], [70, -16], [66, -4], [66, 12], [72, 32], [70, 52]],
  [[10, 13], [14, 30], [8, 48], [6, 70], [3, 88], [2, 104]], [[2, 13], [6, 13], [10, 13]], [[8, 48], [-14, 54], [-38, 58], [-62, 62]], [[6, 70], [30, 64], [50, 58], [70, 52]], [[-72, -62], [-66, -40], [-46, -22], [-27, -14], [-23.5, -4], [-23.5, 8], [-36, 26], [-52, 44], [-62, 62]],
];
const SEG: [number, number, number, number][] = []; for (const r of ROADS) for (let i = 1; i < r.length; i++) SEG.push([r[i - 1][0], r[i - 1][1], r[i][0], r[i][1]]);
/** How far a point is from the nearest road. */
export function roadD(x: number, z: number) { let m = 1e9; for (let i = 0; i < SEG.length; i++) { const s = SEG[i], ax = s[0], az = s[1], bx = s[2], bz = s[3], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), u = ax + dx * t - x, w = az + dz * t - z, d = u * u + w * w; if (d < m) m = d; } return Math.sqrt(m); }
/** How deep the water is: 0 on dry land, 1 in mid stream. */
export function depth(x: number, z: number) {
  const d = Math.abs(z - riverZ(x)); if (d > RIVER_W) return 0;
  return (1 - (d / RIVER_W) ** 2) * (1 - 0.68 * fordness(x));
}
/** How far outside the valley a point lies. */
const beyond = (x: number, z: number) => { const a = Math.max(0, Math.abs(x) - WORLD.x), b = Math.max(0, WORLD.z0 - z, z - WORLD.z1); return Math.hypot(a, b); };
export function ground(x: number, z: number) {
  const d = Math.abs(z - riverZ(x)), cut = 1 - smooth(RIVER_W * 0.35, RIVER_W + 2.6, d);
  let y = 0.3 * Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.12) + 0.14 * Math.sin(x * 0.37 + z * 0.21) + 0.05 * Math.sin(x * 1.1 - z * 0.9);
  y += smooth(4, 19, z) * 2.1 + smooth(5, 26, -z) * 1.2;
  // away from the ford the land rolls, and climbs towards the castle
  const far = smooth(26, 50, Math.max(Math.abs(x), Math.abs(z) * 0.92)); if (far > 0) { const dry = smooth(5, 20, d); y += far * dry * (1.5 * Math.sin(x * 0.047 + 1.1) * Math.cos(z * 0.041 - 0.4) + 1.0 * Math.sin(x * 0.021 - z * 0.033 + 2.2) + 0.45 * Math.sin(x * 0.11 + z * 0.083) + smooth(40, 118, z) * 2.2 + smooth(46, 84, Math.abs(x)) * 1.7); }
  for (const p of PADS) { const q = (x - p.x) ** 2 + (z - p.z) ** 2, R = p.r * 1.55; if (q < R * R) { const k = 1 - smooth(p.r * 0.82, R, Math.sqrt(q)); y += (p.y + 0.06 * Math.sin(x * 0.7) * Math.cos(z * 0.6) - y) * k; } }
  y = y * (1 - cut * 0.85) - cut * (1.35 - 0.72 * fordness(x));
  const out = beyond(x, z); if (out > 0) y += (21 * (1 - Math.exp(-out / 21)) + 1.6 * Math.sin(x * 0.09 + z * 0.05) * smooth(8, 30, out)) * (0.25 + 0.75 * smooth(5, 34, d));
  return y;
}
export const WATER_Y = -0.42;
/** The south wall of the castle can be walked on: a gallery on each side of the gate, behind the battlements, with a stair down into the yard. `y` is the height of its boards, `z0` the outer face, `z1` the rail over the yard. */
export const WALK = { y: SITES.keep.y + 4.3, z0: 96.25, z1: 100.7, sides: [{ x0: -15.9, x1: -2.4, s0: -11, s1: -9 }, { x0: 6.4, x1: 19.9, s0: 15, s1: 17 }], foot: 107.2 };
/** Which gallery a point lies on, stairs and all: 0 west, 1 east, -1 neither. */
export const gallery = (x: number, z: number) => { if (z < WALK.z0 || z > WALK.foot || x < -16 || x > 20) return -1; const i = x < 2 ? 0 : 1, s = WALK.sides[i]; return z <= WALK.z1 ? x >= s.x0 && x <= s.x1 ? i : -1 : x >= s.s0 && x <= s.s1 ? i : -1; };
/** How far above the ground the gallery or its stair is here; 0 where there is none. */
export const raised = (x: number, z: number) => { if (gallery(x, z) < 0) return 0; const g = ground(x, z); return z <= WALK.z1 ? WALK.y - g : Math.max(0, (WALK.y - g) * (WALK.foot - z) / (WALK.foot - WALK.z1)); };
/** Two who stand on different levels cannot reach each other, however near they are seen from above: this much is added to the distance. */
export const gap = (ax: number, az: number, bx: number, bz: number) => (az > 94 && az < 108 || bz > 94 && bz < 108) && Math.abs(raised(ax, az) - raised(bx, bz)) > 1.5 ? 7 : 0;
/** Inside the castle walls, galleries included. */
export const within = (x: number, z: number) => z > WALK.z0 && z < SITES.keep.z + 21 && Math.abs(x - SITES.keep.x) < 21;
/** What feet stand on: the ground, the planks of the bridge, or the gallery on the castle wall. */
/** How steep it is where a man lies: how much the ground rises per metre along x and along z. Where it breaks off (a wall, a ledge) the gentler side counts. */
export const grade = (x: number, z: number, s = 0.55): [number, number] => { const y = floor(x, z), g = (u: number, v: number) => Math.max(-0.9, Math.min(0.9, Math.abs(u) < 0.9 && Math.abs(v) < 0.9 ? (u + v) / 2 : Math.abs(u) < Math.abs(v) ? u : v)); return [g((floor(x + s, z) - y) / s, (y - floor(x - s, z)) / s), g((floor(x, z + s) - y) / s, (y - floor(x, z - s)) / s)]; };
export const floor = (x: number, z: number) => onBridge(x, z) ? Math.max(BRIDGE.y, ground(x, z)) : z > WALK.z0 && z < WALK.foot && gallery(x, z) >= 0 ? ground(x, z) + raised(x, z) : ground(x, z);

export const BOXES: Box[] = [
  { x: -3, z: 16.4, hx: 0.45, hz: 2.4, rot: 0, h: 3.6, kind: 'wall' }, { x: -3, z: 24, hx: 0.45, hz: 3, rot: 0, h: 2.4, kind: 'wall' },
  { x: 7, z: 17, hx: 0.45, hz: 3, rot: 0, h: 2.6, kind: 'wall' }, { x: 7, z: 25, hx: 0.45, hz: 2, rot: 0, h: 4.2, kind: 'wall' },
  { x: 2, z: 27, hx: 5.45, hz: 0.45, rot: 0, h: 5.4, kind: 'apse' },
  { x: -1.9, z: 14, hx: 1.5, hz: 0.45, rot: 0, h: 4.4, kind: 'wall' }, { x: 5.7, z: 14, hx: 1.7, hz: 0.45, rot: 0, h: 3.2, kind: 'wall' },
  { x: -9.5, z: 8.6, hx: 1.5, hz: 0.8, rot: 0.45, h: 1.25, kind: 'cart' },
  { x: -8.5, z: -10, hx: 2.7, hz: 0.35, rot: 0.12, h: 0.95, kind: 'lowwall' }, { x: 9.5, z: -11, hx: 2.4, hz: 0.35, rot: -0.2, h: 0.95, kind: 'lowwall' },
  { x: 12.4, z: 10.5, hx: 2.2, hz: 0.35, rot: 0.9, h: 0.95, kind: 'lowwall' },
];
const T = (x: number, z: number, s = 1): Circle => ({ x, z, r: 0.42 * s, h: 9, kind: 'tree', s });
export const CIRCLES: Circle[] = [
  { x: 0, z: 18, r: 0.42, h: 3.2, kind: 'column' }, { x: 4, z: 18, r: 0.42, h: 1.3, kind: 'column' }, { x: 0, z: 22.4, r: 0.42, h: 2.2, kind: 'column' }, { x: 4, z: 22.4, r: 0.42, h: 3.6, kind: 'column' },
  { x: -6.8, z: 5.4, r: 0.85, h: 1.1, kind: 'rock' }, { x: 6.9, z: -4.9, r: 0.95, h: 1.2, kind: 'rock' }, { x: 13.4, z: 5.9, r: 0.8, h: 1, kind: 'rock' }, { x: -18.4, z: -5.9, r: 0.9, h: 1.1, kind: 'rock' },
  { x: -7.6, z: 9.9, r: 0.38, h: 0.95, kind: 'barrel' }, { x: -7, z: 9.1, r: 0.38, h: 0.95, kind: 'barrel' }, { x: 9, z: 13.2, r: 0.38, h: 0.95, kind: 'barrel' },
  T(-15, -8.5, 1.5), T(-12, 14, 1.1), T(-17, 18, 1.3), T(-21, 11), T(-24, 21, 1.4), T(-14, 25, 1.2), T(-26, 7, 1.1), T(14, 17, 1.2), T(19, 22, 1.4), T(24, 12, 1.1), T(22, 27, 1.2), T(27, 19), T(12, 26),
  T(16, -9, 1.1), T(22, -7, 1.3), T(26, -15, 1.2), T(19, -18, 1.4), T(13, -24, 1.1), T(-22, -13, 1.2), T(-26, -20, 1.3), T(-17, -20, 1.1), T(-10, -25, 1.2), T(27, -25, 1.2), T(-28, -7, 1.1), T(28, 4, 1.1),
];

/** Buildings and other things made in Blender: what stands where, for the picture, and what of it is solid. */
export interface Thing { m: string; x: number; z: number; r?: number; s?: number; y?: number }
export const THINGS: Thing[] = [];
const box = (x: number, z: number, hx: number, hz: number, rot: number, h: number, kind = 'thing') => BOXES.push({ x, z, hx, hz, rot, h, kind }), round = (x: number, z: number, r: number, h: number, kind = 'thing') => CIRCLES.push({ x, z, r, h, kind });
/** Put a thing down. The solid part is given in its own axes; r turns it. */
const rail = (x: number, z: number, hx: number, hz: number, h: number, top?: number) => BOXES.push({ x, z, hx, hz, rot: 0, h, kind: 'rail', top });
const put = (m: string, x: number, z: number, r = 0, solid: [number, number, number] | null = null, s = 1) => { THINGS.push({ m, x, z, r, s }); if (solid) box(x, z, solid[0] * s, solid[1] * s, -r, solid[2] * s); };
{
  const house = (x: number, z: number, r: number, burnt = false, s = 1) => { put(burnt ? 'burnt' : 'cottage', x, z, r, [3.35, 2.45, burnt ? 1.6 : 4], s); if (!burnt) BOXES[BOXES.length - 1].eaves = true; }, tent = (x: number, z: number, r: number) => put('tent', x, z, r, [1.5, 0.75, 1.9]), wall = (m: string, x: number, z: number, r: number, hx: number, hz: number, h: number) => put(m, x, z, r, [hx, hz, h]);
  const c = SITES.camp; put('pavilion', c.x + 5.5, c.z - 6, 0.6); round(c.x + 5.5, c.z - 6, 2.35, 3.6); tent(c.x - 7.5, c.z - 4, -0.5); tent(c.x - 8.6, c.z + 1.8, -0.1); tent(c.x - 5.2, c.z - 8.6, -1.1); tent(c.x + 9.4, c.z + 1.6, 2.9); put('rack', c.x - 3.4, c.z + 5.4, 0.4, [0.9, 0.25, 1.2]); put('anvil', c.x + 4.6, c.z + 4.6, 0.7); round(c.x + 4.6, c.z + 4.6, 0.5, 1); put('crate', c.x + 6.2, c.z + 5.2, 0.3, [0.45, 0.35, 0.7]); put('crate', c.x + 6.9, c.z + 4.3, 1.1, [0.45, 0.35, 0.7]); put('logs', c.x - 1.4, c.z - 5.8, 0.1, [1.15, 0.5, 0.8]); for (const [x, z, r] of [[-12.5, 5, 1.2], [-11, 8.6, 0.8], [11.6, 7.4, -0.9], [13, 4, -1.3], [-13.4, 0.6, 1.5], [13.6, -0.6, -1.55]] as [number, number, number][]) wall('palisade', c.x + x, c.z + z, r, 2, 0.18, 2.6);
  const v = SITES.village; house(v.x - 9, v.z - 8, 0.35); house(v.x + 6, v.z - 11, -0.2, true); house(v.x + 16, v.z - 8.5, -1.1); house(v.x - 12.5, v.z + 4, 1.5, true); house(v.x - 3, v.z + 11.5, 3.0); house(v.x + 9, v.z + 10.5, 2.5, true, 0.9); put('well', v.x + 0.5, v.z - 0.6, 0.3); round(v.x + 0.5, v.z - 0.6, 1.1, 2.4); put('hay', v.x + 17, v.z + 6.5); round(v.x + 17, v.z + 6.5, 1.4, 2.2); put('hay', v.x - 17.5, v.z - 3.5, 1, null, 0.85); round(v.x - 17.5, v.z - 3.5, 1.2, 2); for (let i = 0; i < 6; i++) put('fence', v.x - 18.5 + i * 0.7, v.z - 14 - i * 0.2 + i * i * 0.02, 0.1, i % 2 ? null : [1.6, 0.1, 1]); put('cart', v.x + 5.4, v.z + 3.4, 0.9, [1.5, 0.8, 1.25]); put('crate', v.x - 5.6, v.z + 6.4, 0.5, [0.45, 0.35, 0.7]); put('barrel', v.x - 6.4, v.z + 7.2, 0); round(v.x - 6.4, v.z + 7.2, 0.38, 0.95);
  const o = SITES.road; put('cart', o.x + 1.5, o.z - 0.5, 0.5, [1.5, 0.8, 1.25]); put('crate', o.x - 1.4, o.z + 1.3, 0.8, [0.45, 0.35, 0.7]); put('crate', o.x + 0.3, o.z + 2.2, 0.2, [0.45, 0.35, 0.7]); put('barrel', o.x + 3.6, o.z + 1.4, 0); round(o.x + 3.6, o.z + 1.4, 0.38, 0.95); put('logs', o.x - 6, o.z - 5, 0.9, [1.15, 0.5, 0.8]); put('logs', o.x + 8.4, o.z + 5.2, 2.2, [1.15, 0.5, 0.8]); put('rock1', o.x - 7.5, o.z + 6.5, 1, null, 1.3); round(o.x - 7.5, o.z + 6.5, 1.25, 1.3); put('rock0', o.x + 8.5, o.z - 6, 2, null, 1.5); round(o.x + 8.5, o.z - 6, 1.4, 1.6);
  const t = SITES.tower; put('watch', t.x + 2, t.z + 5, 0.15); for (const x of [-1, 1]) for (const z of [-1, 1]) round(t.x + 2 + x * 2, t.z + 5 + z * 2, 0.24, 6); tent(t.x - 6.5, t.z + 3.6, -0.6); tent(t.x + 8.4, t.z - 0.6, 2.7); put('crate', t.x - 2.6, t.z + 7, 0.4, [0.45, 0.35, 0.7]); put('rack', t.x + 5.6, t.z + 6.6, 2.6, [0.9, 0.25, 1.2]); put('logs', t.x - 5, t.z - 2.6, 0.4, [1.15, 0.5, 0.8]); for (let i = 0; i < 9; i++) { const a = -2.5 + i * 0.41 + (i > 4 ? 0.5 : 0); wall('palisade', t.x + Math.sin(a + Math.PI) * 12.4 * (i > 4 ? 1 : 1), t.z - Math.cos(a) * 12.4 * -1, -a, 2, 0.18, 2.6); }
  const p = SITES.pens; for (const [x, z, r] of [[-4.5, 4.2, 0.1], [0.4, 5.6, -0.1], [5.2, 4, -0.25]] as [number, number, number][]) wall('cage', p.x + x, p.z + z, r, 1.4, 1.4, 2.1); tent(p.x - 8.8, p.z - 2.8, 0.2); tent(p.x + 9.2, p.z - 3.4, 2.8); put('rack', p.x + 6.6, p.z - 6.4, 0.2, [0.9, 0.25, 1.2]); put('hay', p.x - 9.6, p.z + 6, 0, null, 0.7); round(p.x - 9.6, p.z + 6, 1, 1.6); put('cart', p.x + 2.8, p.z - 8.4, 0.2, [1.5, 0.8, 1.25]); for (const [x, z] of [[-6, -9], [-2.6, -10], [9.8, 5.6], [10.6, 2.6]] as [number, number][]) put('fence', p.x + x, p.z + z, x > 5 ? 1.5 : 0.1, [1.6, 0.1, 1]);
  // the castle: a square of walls with a tower at each corner, the gate to the south, the keep against the north wall
  const k = SITES.keep, W = 21, D = 21; put('kgate', k.x, k.z - D, 0); box(k.x - 3.1, k.z - D, 1.35, 1.65, 0, 7); box(k.x + 3.1, k.z - D, 1.35, 1.65, 0, 7); for (const s of [-1, 1]) { const q = WALK.sides[s < 0 ? 0 : 1], T = WALK.y; THINGS.push({ m: 'kwalk', x: (q.x0 + q.x1) / 2, z: k.z - D, r: 0, s: 1, y: SITES.keep.y }); rail((q.x0 + q.x1) / 2, WALK.z0 + 0.25, (q.x1 - q.x0) / 2 + 0.3, 0.25, 4.6, T + 0.45);
    for (const [a, b] of [[q.x0, q.s0], [q.s1, q.x1]]) rail((a + b) / 2, WALK.z1 + 0.05, (b - a) / 2, 0.07, 4.4, T); rail(s < 0 ? q.x1 : q.x0, 99.6, 0.07, 1.1, 4.4, T); rail(s < 0 ? q.x0 : q.x1, 98.6, 0.07, 2.1, 4.4, T); for (const x of [q.s0, q.s1]) rail(x, (WALK.z1 + WALK.foot) / 2, 0.07, (WALK.foot - WALK.z1) / 2 - 0.1, 1); for (let i = 0; i < 5; i++) wall('kwall', k.x + s * W, k.z - D + 4.6 + i * 7.95, Math.PI / 2, 4, 0.8, 4.6); } for (let i = 0; i < 5; i++) wall('kwall', k.x - 16 + i * 8, k.z + D, 0, 4, 0.8, 4.6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { put('ktower', k.x + x * W, k.z + z * D, x * z); put('ktdark', k.x + x * W, k.z + z * D, x * z); round(k.x + x * W, k.z + z * D, 3.05, 9); } put('keep', k.x, k.z + 13.6, Math.PI, [5.6, 4.6, 13]); put('kpdark', k.x, k.z + 13.6, Math.PI); for (const x of [-1, 1]) for (const z of [-1, 1]) round(k.x + x * 5.5, k.z + 13.6 + z * 4.5, 1.5, 13);
  put('well', k.x - 11, k.z - 6, 0.6); round(k.x - 11, k.z - 6, 1.1, 2.4); put('rack', k.x + 12.6, k.z - 9, -1.4, [0.9, 0.25, 1.2]); put('pavilionb', k.x + 13, k.z + 3, 2.2); round(k.x + 13, k.z + 3, 2.5, 3.8); put('cart', k.x - 13.5, k.z + 5, 1.3, [1.5, 0.8, 1.25]); put('hay', k.x - 14, k.z + 11.5, 0, null, 0.9); round(k.x - 14, k.z + 11.5, 1.3, 2); put('crate', k.x + 9, k.z - 14.5, 0.2, [0.45, 0.35, 0.7]); put('crate', k.x + 9.9, k.z - 14, 1, [0.45, 0.35, 0.7]); put('barrel', k.x + 8, k.z - 15, 0); round(k.x + 8, k.z - 15, 0.38, 0.95);
  for (const [x, z, r] of [[3.2, -57, 0.5], [6, -78.4, 1.8], [11.6, 46, -0.6], [-1.4, 63, 2.4], [-1.6, -30, 0.2]] as [number, number, number][]) put('sign', x, z, r, null);
}
/** The ground before a castle is kept clear, so that nobody can come near unseen. */
export const cleared = (x: number, z: number) => z < SITES.keep.z - 20 && ((x - SITES.keep.x) / 36) ** 2 + ((z - SITES.keep.z + 22) / 48) ** 2 < 1;
/** Trees and rocks over the whole valley: the same ones every time. Thicker where the wood is, none on roads, in the water or where people live. */
export const wooded = (x: number, z: number) => 0.5 + 0.34 * Math.sin(x * 0.052 + z * 0.021 + 0.7) + 0.30 * Math.sin(z * 0.061 - x * 0.018 + 2.4) + smooth(70, 104, Math.abs(x)) * 0.35 + smooth(-96, -130, z) * 0.3;
{ let s = 4242; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const put2: number[][] = []; for (let i = 0; i < 5200 && put2.length < 430; i++) { const x = (rnd() * 2 - 1) * (WORLD.x + 1), z = WORLD.z0 + rnd() * (WORLD.z1 - WORLD.z0), w = wooded(x, z), q = rnd(), sz = 0.95 + rnd() * 0.65; if (q > w * w * 1.25 || (Math.abs(x) < 31 && Math.abs(z) < 31) || Math.abs(z - riverZ(x)) < 7 || roadD(x, z) < 4.4) continue; let bad = false; for (const p of PADS) if (Math.hypot(x - p.x, z - p.z) < p.r * 1.18) { bad = true; break; } if (bad) continue; const near = 3.1 + 2.4 * (1 - Math.min(1, w)); for (const t of put2) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < near * near) { bad = true; break; } if (bad) continue; put2.push([x, z]); if (!cleared(x, z)) CIRCLES.push(T(x, z, sz)); }
  for (let i = 0, n = 0; i < 700 && n < 46; i++) { const x = (rnd() * 2 - 1) * WORLD.x, z = WORLD.z0 + rnd() * (WORLD.z1 - WORLD.z0), r = 0.7 + rnd() * 0.7; if ((Math.abs(x) < 31 && Math.abs(z) < 31) || roadD(x, z) < 3.6 || Math.abs(z - riverZ(x)) < 5 || PADS.some(p => Math.hypot(x - p.x, z - p.z) < p.r)) continue; n++; CIRCLES.push({ x, z, r, h: 1.2 * r, kind: 'rock' }); } }

// everything solid, sorted into squares of eight metres, so that nobody has to ask about the whole valley
const HC = 8, hk = (i: number, j: number) => (i + 64) * 256 + (j + 64), CH = new Map<number, Circle[]>(), BH = new Map<number, Box[]>(), into = <V>(m: Map<number, V[]>, k: number, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
for (const c of CIRCLES) for (let i = Math.floor((c.x - c.r - 1) / HC); i <= Math.floor((c.x + c.r + 1) / HC); i++) for (let j = Math.floor((c.z - c.r - 1) / HC); j <= Math.floor((c.z + c.r + 1) / HC); j++) into(CH, hk(i, j), c);
for (const b of BOXES) { const e = Math.hypot(b.hx, b.hz) + 1; for (let i = Math.floor((b.x - e) / HC); i <= Math.floor((b.x + e) / HC); i++) for (let j = Math.floor((b.z - e) / HC); j <= Math.floor((b.z + e) / HC); j++) into(BH, hk(i, j), b); }
const none: never[] = [], circlesAt = (x: number, z: number): Circle[] => CH.get(hk(Math.floor(x / HC), Math.floor(z / HC))) || none, boxesAt = (x: number, z: number): Box[] => BH.get(hk(Math.floor(x / HC), Math.floor(z / HC))) || none;
/** Whether anything solid stands within `pad` of a point. */
export const near = (x: number, z: number, pad: number) => { for (const c of circlesAt(x, z)) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true; for (const b of boxesAt(x, z)) { const c = Math.cos(b.rot), q = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c + dz * q) < b.hx + pad && Math.abs(-dx * q + dz * c) < b.hz + pad) return true; } return false; };
/** The gate of the castle: shut until enough of the valley is free. */
/** The ram, wherever it stands: nobody walks through it, and its roof stops arrows. */
export const RAM = { x: 0, z: 0, yaw: 0, on: false };
const inRam = (x: number, z: number, pad: number) => { if (!RAM.on || Math.abs(x - RAM.x) > 5 || Math.abs(z - RAM.z) > 5) return false; const s = Math.sin(RAM.yaw), o = Math.cos(RAM.yaw), dx = x - RAM.x, dz = z - RAM.z; return Math.abs(dx * o - dz * s) < 1.15 + pad && Math.abs(dx * s + dz * o) < 2.6 + pad; };
export const GATE = { x: SITES.keep.x, z: SITES.keep.z - 21, hw: 1.85, open: true };

const OX = WORLD.x + 2, OZ = -WORLD.z0 + 2, N = OX * 2, NZ = WORLD.z1 - WORLD.z0 + 4;           // one metre cells
let grid: Uint8Array | null = null;
/** The battlements over the gallery: teeth of 0.85 m with gaps of 0.75 m. Ladders are set against the gaps. */
export const merlon = (x: number) => { const q = WALK.sides[x < 2 ? 0 : 1], u = (x - q.x0 - 0.4) % 1.6; return u >= 0 && u < 0.85; };
export const gaps = (side: 0 | 1) => { const q = WALK.sides[side], o: number[] = []; for (let x = q.x0 + 0.4 + 0.85 + 0.375; x < q.x1 - 0.5; x += 1.6) o.push(x); return o; };
export class GameMap {
  blocked!: Uint8Array;
  constructor(public flat = false) { this.blocked = flat ? new Uint8Array(1) : grid || (grid = this.survey()); if (!flat) { this.gate(true); this.wreck(); RAM.on = false; } }
  private static left: number[] = [];
  /** The ram has come to rest in the yard: from now on it is part of the ground. Without a place: it is gone again. */
  wreck(x?: number, z?: number) { for (const c of GameMap.left) this.blocked[c] = 0; GameMap.left = []; if (x === undefined || z === undefined) return; for (let i = x - 1.5; i <= x + 1.5; i++) for (let j = z - 3; j <= z + 3; j++) { const c = this.cell(i, j); if (!this.blocked[c]) { this.blocked[c] = 1; GameMap.left.push(c); } } }
  private survey() { const b = new Uint8Array(N * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < N; i++) { const x = i - OX + 0.5, z = j - OZ + 0.5; if (Math.abs(x) > WORLD.x || z < WORLD.z0 || z > WORLD.z1 || this.deep(x, z) || this.solid(x, z, 0.42) || this.thin(x, z)) b[j * N + i] = 1; } return b; }
  /** Fences and the like are thinner than a cell: routes keep a little further from them, or walkers snag on the end post. */
  private thin(x: number, z: number) { if (z > WALK.z1 && z < WALK.foot - 0.1 && gallery(x, z) < 0) for (const q of WALK.sides) if (x > q.s0 - 0.95 && x < q.s1 + 0.95) return true; for (const b of boxesAt(x, z)) { if (b.kind !== 'thing' || Math.min(b.hx, b.hz) > 0.3) continue; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c + dz * s) < b.hx + 0.8 && Math.abs(-dx * s + dz * c) < b.hz + 0.8) return true; } return false; }
  /** Open or shut the castle gate. */
  gate(open: boolean) { GATE.open = open; for (let x = Math.ceil(GATE.x - GATE.hw); x <= GATE.x + GATE.hw; x++) for (let z = GATE.z - 1; z <= GATE.z + 1; z++) this.blocked[this.cell(x, z)] = open ? 0 : 1; }
  deep(x: number, z: number) { return !this.flat && depth(x, z) > 0.4 && !onBridge(x, z); }
  solid(x: number, z: number, pad: number) {
    if (inRam(x, z, pad)) return true;
    if (!GATE.open && Math.abs(x - GATE.x) < GATE.hw + pad && Math.abs(z - GATE.z) < 0.3 + pad) return true;
    for (const c of circlesAt(x, z)) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true;
    for (const b of boxesAt(x, z)) { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c + dz * s) < b.hx + pad && Math.abs(-dx * s + dz * c) < b.hz + pad) return true; }
    return false;
  }
  /** Is this place, seen from the camera, inside the edge of a roof? The roofs of the cottages hang 0.75 m over their walls, from 1.6 m above the ground. */
  eaves(x: number, y: number, z: number, pad = 0) { if (this.flat) return false; for (const b of boxesAt(x, z)) { if (!b.eaves) continue; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z, u = y - ground(b.x, b.z); if (u > 1.6 - pad && u < 6 && Math.abs(dx * c + dz * s) < b.hx + 0.52 + pad && Math.abs(-dx * s + dz * c) < b.hz + 0.77 + pad) return true; } return false; }
  /** Does something solid stand here at this height? Arrows and the camera ask; whoever walks asks `solid`. */
  bars(x: number, y: number, z: number, pad = 0) {
    if (this.flat) return false; if (inRam(x, z, pad)) { const u = y - ground(RAM.x, RAM.z); if (u > 1.7 && u < 2.7) return true; } if (Math.abs(z - GATE.z) < 1.6 && Math.abs(x - GATE.x) < GATE.hw + pad) { const u = y - SITES.keep.y; if (u > 3.6 && u < 6.6 || !GATE.open && u <= 3.6 && Math.abs(z - GATE.z) < 0.3 + pad) return true; }
    for (const c of circlesAt(x, z)) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2 && y < ground(c.x, c.z) + (c.kind === 'tree' ? 3 : Math.max(c.h, 0.5))) return true;
    for (const b of boxesAt(x, z)) { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c + dz * s) >= b.hx + pad || Math.abs(-dx * s + dz * c) >= b.hz + pad) continue; if (b.kind === 'rail') { if (b.top === undefined) { if (y < floor(x, z) + 0.2) return true; } else if (y < b.top || b.top > WALK.y && y < WALK.y + 1.2 && merlon(x)) return true; } else if (y < ground(b.x, b.z) + b.h) return true; }
    return false;
  }
  slow(x: number, z: number) { return !this.flat && !onBridge(x, z) && depth(x, z) > 0.08 ? 0.66 : 1; }
  /** Push a body out of anything solid. */
  resolve(p: { x: number; z: number }, r: number) {
    if (this.flat) { const d = Math.hypot(p.x, p.z); if (d > 9) { p.x *= 9 / d; p.z *= 9 / d; } return; }
    if (inRam(p.x, p.z, r)) { const s = Math.sin(RAM.yaw), o = Math.cos(RAM.yaw), dx = p.x - RAM.x, dz = p.z - RAM.z; let u = dx * o - dz * s, v = dx * s + dz * o; if (1.15 + r - Math.abs(u) < 2.6 + r - Math.abs(v)) u = Math.sign(u || 1) * (1.15 + r); else v = Math.sign(v || 1) * (2.6 + r); p.x = RAM.x + u * o + v * s; p.z = RAM.z - u * s + v * o; }
    if (!GATE.open && Math.abs(p.x - GATE.x) < GATE.hw && Math.abs(p.z - GATE.z) < 0.35 + r) p.z = GATE.z + Math.sign(p.z - GATE.z || -1) * (0.35 + r);
    for (const c of circlesAt(p.x, p.z)) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
    for (const b of boxesAt(p.x, p.z)) {
      const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; let u = dx * c + dz * s, v = -dx * s + dz * c;
      const pu = b.hx + r - Math.abs(u), pv = b.hz + r - Math.abs(v); if (pu <= 0 || pv <= 0) continue;
      if (pu < pv) u += Math.sign(u || 1) * pu; else v += Math.sign(v || 1) * pv;
      p.x = b.x + u * c - v * s; p.z = b.z + u * s + v * c;
    }
    p.x = Math.max(-WORLD.x, Math.min(WORLD.x, p.x)); p.z = Math.max(WORLD.z0, Math.min(WORLD.z1, p.z));
  }
  cell(x: number, z: number) { return Math.floor(z + OZ) * N + Math.floor(x + OX); }
  open(x: number, z: number) { const i = Math.floor(x + OX), j = Math.floor(z + OZ); return i >= 0 && j >= 0 && i < N && j < NZ && !this.blocked[j * N + i]; }
  clear(ax: number, az: number, bx: number, bz: number) {
    if (this.flat) return true;
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
    for (let k = 1; k < n; k++) if (!this.open(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false;
    return true;
  }
  /** Can someone at A see (or shoot) someone at B? Low walls do not hide a man. */
  sight(ax: number, az: number, bx: number, bz: number) {
    if (this.flat) return true;
    if (!GATE.open && (az < GATE.z) !== (bz < GATE.z) && Math.min(raised(ax, az), raised(bx, bz)) < 3 && Math.max(raised(ax, az), raised(bx, bz)) < 3) { const t = (GATE.z - az) / (bz - az); if (Math.abs(ax + (bx - ax) * t - GATE.x) < 2) return false; }
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, len = Math.sqrt(L), steps = Math.max(1, Math.ceil(len / 5)); let last = -1; const seen: Box[] = [];
    for (let q = 0; q <= steps; q++) {
      const sx = ax + dx * q / steps, sz = az + dz * q / steps, key = hk(Math.floor(sx / HC), Math.floor(sz / HC)); if (key === last) continue; last = key;
      for (const c of CH.get(key) || none as Circle[]) { if (c.h < 1.5) continue; const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / L)); if ((ax + dx * t - c.x) ** 2 + (az + dz * t - c.z) ** 2 < c.r * c.r) return false; }
      for (const b of BH.get(key) || none as Box[]) if (!seen.includes(b)) seen.push(b);
    }
    const ya = floor(ax, az) + 1.6, yb = floor(bx, bz) + 1.5; for (const b of seen) {
      if (b.h < 1.5) continue;
      const c = Math.cos(b.rot), s = Math.sin(b.rot), ox = (ax - b.x) * c + (az - b.z) * s, oz = -(ax - b.x) * s + (az - b.z) * c, ux = dx * c + dz * s, uz = -dx * s + dz * c;
      let t0 = 0, t1 = 1;
      for (const [o, u, h] of [[ox, ux, b.hx], [oz, uz, b.hz]] as const) { if (Math.abs(u) < 1e-6) { if (Math.abs(o) > h) { t0 = 2; break; } } else { const a = (-h - o) / u, e = (h - o) / u; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); } }
      if (t0 <= t1 && !(b.top !== undefined && Math.min(ya + (yb - ya) * t0, ya + (yb - ya) * t1) > b.top)) return false;
    }
    return true;
  }
  /** The nearest walkable spot to a point. */
  nearest(x: number, z: number) {
    if (this.flat || this.open(x, z)) return { x, z };
    for (let r = 1; r < 9; r++) for (let k = 0; k < 8 * r; k++) { const a = k / (8 * r) * 6.2832, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (this.open(u, v)) return { x: u, z: v }; }
    return { x, z };
  }
  /** The nearest walkable spot that can be stepped to from here without going through anything. */
  private beside(x: number, z: number) {
    if (this.open(x, z)) return { x, z }; for (const r of [0.7, 1.1, 1.6, 2.2, 3]) { let best: { x: number; z: number } | null = null; for (let k = 0; k < 20; k++) { const a = k / 20 * 6.2832, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (!this.open(u, v)) continue; let ok = true; for (let q = 1; q <= 6 && ok; q++) if (this.solid(x + (u - x) * q / 6, z + (v - z) * q / 6, q < 3 ? 0.18 : 0.28)) ok = false; if (ok) { best = { x: u, z: v }; break; } } if (best) return best; } return this.nearest(x, z);
  }
  private static G: { g: Float32Array; from: Int32Array; seen: Int32Array; run: number; hf: Float64Array; hc: Int32Array; wet: Uint8Array } | null = null;
  /** A* over the grid, then the corners are pulled straight. */
  path(ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
    if (this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }]; if (!this.flat && !GATE.open && within(ax, az) !== within(bx, bz)) { const o = { x: GATE.x, z: GATE.z + (within(ax, az) ? 3.5 : -4.5) }; return Math.hypot(ax - o.x, az - o.z) < 2 ? [o] : this.path(ax, az, o.x, o.z); }
    const b = this.nearest(bx, bz), a = this.beside(ax, az), goal = this.cell(b.x, b.z), start = this.cell(a.x, a.z), gi = goal % N, gj = (goal / N) | 0;
    const S = GameMap.G || (GameMap.G = { g: new Float32Array(N * NZ), from: new Int32Array(N * NZ), seen: new Int32Array(N * NZ), run: 0, hf: new Float64Array(150000), hc: new Int32Array(150000), wet: new Uint8Array(N * NZ) }), { g, from, seen } = S; const run = ++S.run;
    const HF = S.hf, HC = S.hc, wet = S.wet; let hn = 0;
    const push = (f: number, c: number) => { let k = hn++; while (k > 0) { const p = (k - 1) >> 1; if (HF[p] <= f) break; HF[k] = HF[p]; HC[k] = HC[p]; k = p; } HF[k] = f; HC[k] = c; };
    const drop = () => { const f = HF[--hn], c = HC[hn]; if (!hn) return; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; if (l >= hn) break; let m = HF[l] < f ? l : k; if (r < hn && HF[r] < (m === k ? f : HF[l])) m = r; if (m === k) break; HF[k] = HF[m]; HC[k] = HC[m]; k = m; } HF[k] = f; HC[k] = c; };
    const inside = !this.open(ax, az); let sown = 0;
    // standing in a cell that is only partly free (hard by a fence): every cell that can be stepped into is a way to begin, and the shortest whole path decides
    if (inside) { const i0 = Math.floor(ax + OX), j0 = Math.floor(az + OZ); for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= N || j >= NZ || this.blocked[j * N + i]) continue; const u = i - OX + 0.5, v = j - OZ + 0.5, d = Math.hypot(u - ax, v - az), q = Math.max(3, Math.ceil(d / 0.2)); let free = true; for (let k = 1; k <= q && free; k++) if (this.solid(ax + (u - ax) * k / q, az + (v - az) * k / q, 0.3)) free = false; if (!free) continue; const c = j * N + i; g[c] = d; seen[c] = run; from[c] = -1; push(d + Math.hypot(i - gi, j - gj), c); sown++; } }
    if (!sown) { g[start] = 0; seen[start] = run; from[start] = -1; push(0, start); }
    let ok = false, guard = 0;
    while (hn && guard++ < 14000) {
      const f = HF[0], c = HC[0]; drop(); if (c === goal) { ok = true; break; }
      const i = c % N, j = (c / N) | 0; if (f > g[c] + Math.hypot(i - gi, j - gj) + 0.01) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= NZ) continue; const n = nj * N + ni;
        if (this.blocked[n] || (di && dj && (this.blocked[j * N + ni] || this.blocked[nj * N + i]))) continue;
        const cost = g[c] + (di && dj ? 1.414 : 1) * ((wet[n] || (wet[n] = this.slow(ni - OX + 0.5, nj - OZ + 0.5) < 1 ? 2 : 1)) === 2 ? 1.5 : 1);
        if (seen[n] !== run || cost < g[n] - 1e-4) { seen[n] = run; g[n] = cost; from[n] = c; push(cost + Math.hypot(ni - gi, nj - gj), n); }
      }
    }
    if (!ok) return [{ x: b.x, z: b.z }];
    const raw: { x: number; z: number }[] = []; for (let c = goal; c !== -1; c = from[c]) raw.push({ x: c % N - OX + 0.5, z: ((c / N) | 0) - OZ + 0.5 }); raw.reverse(); raw[raw.length - 1] = { x: b.x, z: b.z };
    const out: { x: number; z: number }[] = []; let px = ax, pz = az, k = 0; if (inside) { const p = sown ? raw[0] : a; out.push(p); px = p.x; pz = p.z; if (sown) k = 1; }
    while (k < raw.length) { let m = raw.length - 1; while (m > k && !this.clear(px, pz, raw[m].x, raw[m].z)) m--; out.push(raw[m]); px = raw[m].x; pz = raw[m].z; k = m + 1; }
    return out;
  }
}
export const PLACES: Record<string, { x: number; z: number; name: string }> = {
  ford: { x: 0, z: 3.4, name: 'the ford' }, bridge: { x: BRIDGE.x, z: 5, name: 'the plank bridge' }, chapel: { x: 2, z: 12, name: 'the chapel' },
  cart: { x: -9.5, z: 6.8, name: 'the cart' }, oak: { x: -15, z: -6.6, name: 'the old oak' }, shallows: { x: -23.5, z: 3, name: 'the east shallows' }, start: { x: 0, z: -20, name: 'our own bank' },
  camp: { x: SITES.camp.x, z: SITES.camp.z, name: 'the camp' }, village: { x: SITES.village.x, z: SITES.village.z, name: 'the village' }, road: { x: SITES.road.x, z: SITES.road.z, name: 'the old road' }, tower: { x: SITES.tower.x, z: SITES.tower.z, name: 'the watchtower' }, pens: { x: SITES.pens.x, z: SITES.pens.z, name: 'the pens' }, keep: { x: SITES.keep.x, z: SITES.keep.z - 8, name: 'the castle' },
};
