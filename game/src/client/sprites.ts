// Procedurally painted tabletop miniatures, seen from above. Each unit type has its own figure,
// with poses for the animation system. Long weapons (pikes, spears, lances) are drawn live by the
// renderer. Classical figures use LOOK; musket-era figures (coats, shakos, muskets) use MLOOK.
import * as D from '../sim/data';
import { TYPES } from '../sim/data';

export const PX = 44;                      // sprite pixels per metre

type Ctx = CanvasRenderingContext2D;
interface Look {
  tunic: string; armour: string; helmet: string; crest: string; crestAlong: boolean;
  shield: 'scutum' | 'parma' | 'aspis' | 'pelte' | 'pelta' | 'heater' | 'pavise' | 'none'; shieldCol: string; shieldRim: string; emblem: string;
  horse?: string; cloak?: string; hat?: boolean; hand: 'javelin' | 'pilum' | 'bow' | 'longbow' | 'xbow' | 'none';
  // medieval: a badge on the surcoat (St George's cross, or gold lilies on blue), a caparisoned horse, a visored helm
  badge?: 'cross' | 'lis'; barding?: string; visor?: boolean;
}

const ROME = D.CULTURES[0], MAC = D.CULTURES[1];
const LOOK: Record<string, Look> = {
  velites: { tunic: '#b49a72', armour: '#b49a72', helmet: '#6b4a2b', crest: '#4a3320', crestAlong: true, shield: 'parma', shieldCol: '#8a3b22', shieldRim: '#d8b46a', emblem: '', hand: 'javelin' },
  hastati: { tunic: '#a83224', armour: '#7f868c', helmet: '#b08a3e', crest: '#2a1a2e', crestAlong: true, shield: 'scutum', shieldCol: ROME.color, shieldRim: '#e3c46a', emblem: '#e3c46a', hand: 'pilum' },
  principes: { tunic: '#a83224', armour: '#6f767c', helmet: '#a48033', crest: '#1d1520', crestAlong: true, shield: 'scutum', shieldCol: '#8a2416', shieldRim: '#e3c46a', emblem: '#f0dca0', hand: 'pilum' },
  triarii: { tunic: '#962c20', armour: '#666d73', helmet: '#9b7a32', crest: '#c9b27a', crestAlong: true, shield: 'scutum', shieldCol: '#7a2015', shieldRim: '#e3c46a', emblem: '#e3c46a', hand: 'none' },
  equites: { tunic: '#a83224', armour: '#80868b', helmet: '#b38f40', crest: '#e8e0cc', crestAlong: true, shield: 'parma', shieldCol: ROME.color, shieldRim: '#e3c46a', emblem: '', horse: '#7a4b2a', cloak: '#c2402e', hand: 'none' },
  socii: { tunic: '#8e5a3a', armour: '#7d7466', helmet: '#9c7a3a', crest: '#3a2a1a', crestAlong: true, shield: 'parma', shieldCol: '#b0563a', shieldRim: '#d8b46a', emblem: '', horse: '#5e3a22', cloak: '#9c4a2c', hand: 'none' },
  rgeneral: { tunic: '#b8382a', armour: '#c9a44f', helmet: '#d8b257', crest: '#c2281c', crestAlong: false, shield: 'parma', shieldCol: '#c2281c', shieldRim: '#f2d27a', emblem: '', horse: '#e6dfd0', cloak: '#c2281c', hand: 'none' },
  phalangites: { tunic: MAC.color, armour: '#d8cfae', helmet: '#b58a3a', crest: '#efe9da', crestAlong: true, shield: 'pelte', shieldCol: '#b98c3a', shieldRim: '#7a5a22', emblem: '#5a3e14', hand: 'none' },
  hypaspists: { tunic: '#2a4f8c', armour: '#d6cca8', helmet: '#c09440', crest: '#2a3f6c', crestAlong: true, shield: 'aspis', shieldCol: MAC.color, shieldRim: '#d9b45a', emblem: '#e6c46a', hand: 'none' },
  peltasts: { tunic: '#8a6a40', armour: '#8a6a40', helmet: '#a3342a', crest: '#a3342a', crestAlong: true, shield: 'pelta', shieldCol: '#9a7a46', shieldRim: '#5e4524', emblem: '', hat: false, hand: 'javelin' },
  archers: { tunic: '#7d8a5a', armour: '#7d8a5a', helmet: '#6b5a3a', crest: '#6b5a3a', crestAlong: true, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', hand: 'bow' },
  companions: { tunic: '#e9e1c8', armour: '#d9cfa8', helmet: '#c79a42', crest: '#efe9da', crestAlong: true, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', horse: '#3a2a20', cloak: '#6a2c6e', hand: 'none' },
  thessalians: { tunic: '#c9b48a', armour: '#c9b48a', helmet: '#b8a07a', crest: '#b8a07a', crestAlong: true, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', horse: '#8a5a32', cloak: '#3c5f9a', hat: true, hand: 'none' },
  mgeneral: { tunic: '#e9e1c8', armour: '#d9b45a', helmet: '#e0b858', crest: '#6a2c6e', crestAlong: false, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', horse: '#ece6d8', cloak: '#6a2c6e', hand: 'none' },
  // ---- Medieval: England (white surcoats with St George's cross) ----
  longbow: { tunic: '#d9d2bd', armour: '#9a8f72', helmet: '#7d7f80', crest: '', crestAlong: true, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', hat: true, hand: 'longbow', badge: 'cross' },
  emenatarms: { tunic: '#ece6d6', armour: '#b9bfc4', helmet: '#c3c9ce', crest: '', crestAlong: true, shield: 'heater', shieldCol: '#ece6d6', shieldRim: '#5a5a5a', emblem: '#b3261e', hand: 'none', badge: 'cross', visor: true },
  billmen: { tunic: '#c9bfa6', armour: '#8f8c84', helmet: '#8a8d90', crest: '', crestAlong: true, shield: 'none', shieldCol: '', shieldRim: '', emblem: '', hat: true, hand: 'none', badge: 'cross' },
  eknights: { tunic: '#ece6d6', armour: '#c3c9ce', helmet: '#cdd3d8', crest: '#b3261e', crestAlong: false, shield: 'heater', shieldCol: '#ece6d6', shieldRim: '#5a5a5a', emblem: '#b3261e', horse: '#4a3426', hand: 'none', badge: 'cross', barding: '#e9e2d0', visor: true },
  hobilars: { tunic: '#b8a984', armour: '#8f8a7a', helmet: '#7d8084', crest: '', crestAlong: true, shield: 'heater', shieldCol: '#b3261e', shieldRim: '#e9e2d0', emblem: '', horse: '#7a5232', hand: 'none', badge: 'cross' },
  eking: { tunic: '#b3261e', armour: '#d9b45a', helmet: '#e0b858', crest: '#f2d27a', crestAlong: false, shield: 'heater', shieldCol: '#b3261e', shieldRim: '#f2d27a', emblem: '#f2d27a', horse: '#ece6d8', hand: 'none', barding: '#b3261e', visor: true },
  // ---- Medieval: Valois France (blue with gold lilies) ----
  chevaliers: { tunic: '#2a4a9c', armour: '#c3c9ce', helmet: '#cdd3d8', crest: '#e0c060', crestAlong: false, shield: 'heater', shieldCol: '#2a4a9c', shieldRim: '#e0c060', emblem: '#e0c060', horse: '#d9d2c2', hand: 'none', badge: 'lis', barding: '#2a4a9c', visor: true },
  fmenatarms: { tunic: '#34539f', armour: '#b9bfc4', helmet: '#c3c9ce', crest: '', crestAlong: true, shield: 'heater', shieldCol: '#24439a', shieldRim: '#c7c9cc', emblem: '#e0c060', hand: 'none', badge: 'lis', visor: true },
  crossbows: { tunic: '#c8c2b0', armour: '#9a9a92', helmet: '#8d9094', crest: '', crestAlong: true, shield: 'pavise', shieldCol: '#c23a2e', shieldRim: '#e8e2d2', emblem: '#e8e2d2', hat: true, hand: 'xbow' },
  sergeants: { tunic: '#5a6fa6', armour: '#8f8c84', helmet: '#8a8d90', crest: '', crestAlong: true, shield: 'heater', shieldCol: '#3a5aa8', shieldRim: '#d9c48a', emblem: '', hat: true, hand: 'none' },
  fconstable: { tunic: '#24439a', armour: '#d9b45a', helmet: '#e0b858', crest: '#c2281c', crestAlong: false, shield: 'heater', shieldCol: '#24439a', shieldRim: '#f2d27a', emblem: '#f2d27a', horse: '#ece6d8', hand: 'none', badge: 'lis', barding: '#24439a', visor: true },
};

const cache = new Map<string, HTMLCanvasElement>();

export function sprite(ti: number, rank: number, pose: number): HTMLCanvasElement {
  // poses that look the same share a sprite
  let p = pose;
  if (p === D.P_WALK || p === D.P_HIT) p = D.P_IDLE;
  const T = TYPES[ti];
  if (T.mounted && (p === D.P_BRACE || p === D.P_COVER)) p = D.P_IDLE;
  const key = ti + ':' + rank + ':' + p;
  let c = cache.get(key);
  if (c) return c;
  const L = LOOK[T.key], M = MLOOK[T.key];
  const wM = T.mounted ? 3.4 : 2.4, hM = T.mounted ? 2.0 : 2.4;
  c = document.createElement('canvas');
  c.width = Math.ceil(wM * PX); c.height = Math.ceil(hM * PX);
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2); g.scale(PX, PX);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const side = T.culture, rim = rank === D.R_GENERAL ? '#e8c35a' : D.CULTURES[side].color;
  if (M) {
    if (p === D.P_DEAD) mFallen(g, T, M, rim);
    else if (T.mounted) mRider(g, T, M, rank, p, rim);
    else mFoot(g, T, M, rank, p, rim);
  } else if (p === D.P_DEAD) { drawFallen(g, T, L, rim); }
  else if (T.mounted) drawRider(g, T, L, rank, p, rim);
  else drawFoot(g, T, L, rank, p, rim);
  cache.set(key, c);
  return c;
}

// a picture of one figure of this type for cards and lists: a data URL, made once
const thumbs = new Map<string, string>();
export function thumb(ti: number, rank = 0): string {
  const key = ti + ':' + rank;
  let u = thumbs.get(key); if (u) return u;
  const s = sprite(ti, rank, D.P_IDLE), c = document.createElement('canvas');
  c.width = s.height; c.height = s.width;                 // stand the figure up: facing the top of the card
  const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.rotate(-Math.PI / 2); g.drawImage(s, -s.width / 2, -s.height / 2);
  // crop to the painted figure and scale it up to fill a square card picture
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  try {
    const px = g.getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  } catch { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
  if (x1 < x0) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
  const S = 112, pad = 6, bw = x1 - x0 + 1, bh = y1 - y0 + 1, k = (S - pad * 2) / Math.max(bw, bh);
  const out = document.createElement('canvas'); out.width = S; out.height = S;
  const o = out.getContext('2d')!; o.imageSmoothingQuality = 'high';
  o.drawImage(c, x0, y0, bw, bh, (S - bw * k) / 2, (S - bh * k) / 2, bw * k, bh * k);
  u = out.toDataURL(); thumbs.set(key, u); return u;
}

function base(g: Ctx, mounted: boolean, rim: string) {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.35)';
  if (mounted) { rr(g, -1.22, -0.58, 2.5, 1.22, 0.22); g.fill(); }
  else { g.beginPath(); g.ellipse(0.05, 0.06, 0.52, 0.52, 0, 0, 7); g.fill(); }
  const grd = g.createLinearGradient(-0.5, -0.5, 0.5, 0.5);
  grd.addColorStop(0, '#5b6b3e'); grd.addColorStop(1, '#3a4628');
  g.fillStyle = grd;
  if (mounted) { rr(g, -1.25, -0.6, 2.5, 1.2, 0.22); g.fill(); }
  else { g.beginPath(); g.arc(0, 0, 0.5, 0, 7); g.fill(); }
  // flock and a few painted stones
  g.fillStyle = 'rgba(160,170,110,0.35)';
  for (let k = 0; k < 6; k++) { const a = k * 2.4, r = mounted ? 0.9 : 0.36; g.beginPath(); g.arc(Math.cos(a) * r * (mounted ? 1 : 1), Math.sin(a) * r * (mounted ? 0.5 : 1), 0.05, 0, 7); g.fill(); }
  g.strokeStyle = rim; g.lineWidth = 0.09;
  if (mounted) { rr(g, -1.2, -0.56, 2.4, 1.12, 0.2); g.stroke(); }
  else { g.beginPath(); g.arc(0, 0, 0.46, 0, 7); g.stroke(); }
  g.restore();
}

function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

function ell(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke = 'rgba(20,14,8,0.7)', lw = 0.035, rot = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}

function helmet(g: Ctx, L: Look, x: number, y: number, rank: number, r = 0.135) {
  if (L.hat) {
    const steel = L.badge || L.hand === 'xbow' || L.hand === 'longbow';
    ell(g, x, y, 0.24, 0.24, L.helmet); ell(g, x, y, 0.12, 0.12, steel ? shade(L.helmet, 25) : '#8a7656');
    if (rank === D.R_OFFICER) { g.fillStyle = L.badge === 'lis' ? '#e0c060' : '#b3261e'; g.beginPath(); g.arc(x - 0.05, y, 0.05, 0, 7); g.fill(); }
    return;
  }
  ell(g, x, y, r, r, L.helmet);
  g.fillStyle = 'rgba(255,240,200,0.45)'; g.beginPath(); g.arc(x + 0.03, y - 0.04, r * 0.45, 0, 7); g.fill();
  if (L.visor) { g.strokeStyle = 'rgba(20,20,24,0.8)'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x + r * 0.55, y - r * 0.6); g.lineTo(x + r * 0.55, y + r * 0.6); g.stroke(); }
  if (!L.crest && rank !== D.R_OFFICER && rank !== D.R_GENERAL) return;
  g.strokeStyle = rank === D.R_OFFICER || rank === D.R_GENERAL ? (rank === D.R_GENERAL ? '#c2281c' : '#c2281c') : L.crest;
  const transverse = rank === D.R_OFFICER || !L.crestAlong;
  g.lineWidth = rank >= 1 ? 0.09 : 0.065;
  g.beginPath();
  if (transverse) { g.moveTo(x, y - r * 1.35); g.lineTo(x, y + r * 1.35); }
  else { g.moveTo(x - r * 1.25, y); g.lineTo(x + r * 0.7, y); }
  g.stroke();
}

function shieldIdle(g: Ctx, L: Look, raised: boolean, brace: boolean) {
  if (L.shield === 'none') return;
  g.save();
  if (raised) {
    // held overhead: you see its whole face from above
    g.globalAlpha = 0.97;
    if (L.shield === 'scutum') { rr(g, -0.36, -0.52, 0.72, 1.04, 0.12); g.fillStyle = L.shieldCol; g.fill(); g.strokeStyle = L.shieldRim; g.lineWidth = 0.05; g.stroke(); ell(g, 0, 0, 0.1, 0.1, '#d9c27a', '#6a5020', 0.03); g.strokeStyle = L.emblem; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.22, -0.3); g.lineTo(0.22, 0.3); g.moveTo(0.22, -0.3); g.lineTo(-0.22, 0.3); g.stroke(); }
    else { const r = L.shield === 'aspis' ? 0.46 : 0.36; ell(g, 0, 0, r, r, L.shieldCol, L.shieldRim, 0.06); if (L.emblem) star(g, 0, 0, r * 0.55, L.emblem); }
    g.restore(); return;
  }
  const fx = brace ? 0.26 : 0.18;
  if (L.shield === 'scutum') {
    g.translate(fx, -0.12); g.rotate(brace ? 0.05 : 0.18);
    rr(g, -0.07, -0.42, 0.16, 0.84, 0.07); g.fillStyle = L.shieldCol; g.fill();
    g.strokeStyle = L.shieldRim; g.lineWidth = 0.04; g.stroke();
    ell(g, 0.05, 0, 0.06, 0.07, '#d9c27a', '#6a5020', 0.02);
  } else if (L.shield === 'aspis') {
    g.translate(fx + 0.02, -0.1); g.rotate(0.2);
    ell(g, 0, 0, 0.13, 0.46, L.shieldCol, L.shieldRim, 0.05);
    g.fillStyle = L.emblem; g.fillRect(0.02, -0.06, 0.06, 0.12);
  } else if (L.shield === 'pelte') {
    // the small phalangite shield hangs from the neck and left shoulder
    g.translate(0.12, -0.08); g.rotate(0.25);
    ell(g, 0, 0, 0.1, 0.32, L.shieldCol, L.shieldRim, 0.04);
    ell(g, 0.04, 0, 0.035, 0.06, L.emblem, '');
  } else if (L.shield === 'pelta') {
    g.translate(fx, -0.14); g.rotate(0.25);
    g.beginPath(); g.ellipse(0, 0, 0.12, 0.34, 0, -Math.PI / 2, Math.PI / 2); g.ellipse(-0.03, 0, 0.05, 0.2, 0, Math.PI / 2, -Math.PI / 2, true);
    g.closePath(); g.fillStyle = L.shieldCol; g.fill(); g.strokeStyle = L.shieldRim; g.lineWidth = 0.035; g.stroke();
  } else if (L.shield === 'parma') {
    g.translate(fx, -0.16); ell(g, 0, 0, 0.12, 0.27, L.shieldCol, L.shieldRim, 0.04);
  } else if (L.shield === 'heater') {
    // a small flat-topped shield, point down, slung on the left arm
    g.translate(fx, -0.18); g.rotate(0.15);
    g.beginPath(); g.moveTo(-0.06, -0.2); g.lineTo(0.08, -0.2); g.quadraticCurveTo(0.09, 0.08, 0.01, 0.22); g.quadraticCurveTo(-0.07, 0.08, -0.06, -0.2); g.closePath();
    g.fillStyle = L.shieldCol; g.fill(); g.strokeStyle = L.shieldRim; g.lineWidth = 0.03; g.stroke();
    if (L.emblem) { g.strokeStyle = L.emblem; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0.01, -0.18); g.lineTo(0.01, 0.16); g.moveTo(-0.05, -0.06); g.lineTo(0.07, -0.06); g.stroke(); }
  } else if (L.shield === 'pavise') {
    // the crossbowman's tall shield, propped in front of him while he winds
    g.translate(0.34, 0); 
    rr(g, -0.07, -0.42, 0.14, 0.84, 0.05); g.fillStyle = L.shieldCol; g.fill(); g.strokeStyle = L.shieldRim; g.lineWidth = 0.035; g.stroke();
    g.strokeStyle = L.emblem; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -0.3); g.lineTo(0, 0.3); g.moveTo(-0.05, 0); g.lineTo(0.05, 0); g.stroke();
  }
  g.restore();
}

// a badge on the surcoat: St George's red cross, or gold lilies on blue
function badge(g: Ctx, L: Look) {
  if (L.badge === 'cross') {
    g.strokeStyle = '#b3261e'; g.lineWidth = 0.055;
    g.beginPath(); g.moveTo(-0.13, 0); g.lineTo(0.13, 0); g.moveTo(0.01, -0.2); g.lineTo(0.01, 0.2); g.stroke();
  } else if (L.badge === 'lis') {
    g.fillStyle = '#e0c060';
    for (const [x, y] of [[0.06, -0.08], [0.06, 0.08], [-0.06, 0]]) { g.beginPath(); g.arc(x, y, 0.035, 0, 7); g.fill(); }
  }
}

function star(g: Ctx, x: number, y: number, r: number, col: string) {
  g.save(); g.strokeStyle = col; g.lineWidth = r * 0.16;
  g.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.stroke(); ell(g, x, y, r * 0.3, r * 0.3, col, ''); g.restore();
}

function drawFoot(g: Ctx, T: D.UType, L: Look, rank: number, p: number, rim: string) {
  base(g, false, rim);
  const crouch = p === D.P_BRACE ? 0.88 : p === D.P_SURRENDER ? 0.78 : 1;
  g.save(); g.scale(crouch, crouch);
  const lean = p === D.P_ATTACK ? 0.08 : p === D.P_THROW ? -0.05 : 0;
  g.translate(lean, 0);
  // shadow
  ell(g, 0.06, 0.07, 0.24, 0.33, 'rgba(0,0,0,0.25)', '');
  if (p === D.P_FLEE) {
    // shield dropped, back turned, arms pumping
    ell(g, -0.02, 0, 0.2, 0.28, L.tunic); ell(g, 0, 0.27, 0.07, 0.07, '#c89a72'); ell(g, 0, -0.27, 0.07, 0.07, '#c89a72');
    helmet(g, L, -0.02, 0, rank);
    g.restore(); return;
  }
  if (p === D.P_SURRENDER) {
    ell(g, 0, 0, 0.2, 0.28, L.tunic); ell(g, 0.2, 0.12, 0.06, 0.06, '#c89a72'); ell(g, 0.2, -0.12, 0.06, 0.06, '#c89a72');
    helmet(g, L, 0, 0, rank);
    g.restore();
    g.globalAlpha = 0.9; g.save(); g.translate(-0.3, 0.32); g.rotate(1.2);
    if (L.shield !== 'none') ell(g, 0, 0, 0.18, 0.18, L.shieldCol || '#777', L.shieldRim, 0.03);
    g.restore(); return;
  }
  const raised = p === D.P_COVER;
  if (!raised) shieldIdle(g, L, false, p === D.P_BRACE);
  // body: armour over tunic
  ell(g, 0, 0, 0.2, 0.3, L.tunic);
  ell(g, 0.01, 0, 0.15, 0.24, L.armour, 'rgba(20,14,8,0.4)', 0.025);
  if (L.badge) { ell(g, 0.0, 0, 0.13, 0.21, L.tunic, '', 0); badge(g, L); }
  if (rank === D.R_OFFICER && T.culture === 0) { g.fillStyle = '#e0e0e0'; for (const yy of [-0.1, 0, 0.1]) { g.beginPath(); g.arc(0.08, yy, 0.03, 0, 7); g.fill(); } }
  // weapon arm
  const armX = p === D.P_ATTACK ? 0.3 : p === D.P_THROW ? -0.22 : 0.08;
  ell(g, armX, 0.26, 0.075, 0.075, '#c89a72');
  ell(g, 0.1, -0.26, 0.075, 0.075, '#c89a72');
  // hand weapons
  g.strokeStyle = '#5a4026'; g.lineWidth = 0.04;
  if (L.hand === 'javelin') {
    const x0 = p === D.P_THROW ? -0.75 : -0.4, x1 = p === D.P_THROW ? 0.4 : 0.75;
    for (const dy of p === D.P_THROW ? [0.27] : [0.24, 0.3]) { g.beginPath(); g.moveTo(x0, dy); g.lineTo(x1, dy); g.stroke(); g.fillStyle = '#9aa0a6'; g.beginPath(); g.moveTo(x1 + 0.1, dy); g.lineTo(x1 - 0.02, dy - 0.03); g.lineTo(x1 - 0.02, dy + 0.03); g.fill(); }
  } else if (L.hand === 'pilum' && p !== D.P_ATTACK) {
    const x0 = p === D.P_THROW ? -0.8 : -0.3, x1 = p === D.P_THROW ? 0.35 : 0.85;
    g.beginPath(); g.moveTo(x0, 0.28); g.lineTo(x1, 0.28); g.stroke();
    g.strokeStyle = '#a9aeb3'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x1, 0.28); g.lineTo(x1 + 0.3, 0.28); g.stroke();
  } else if (L.hand === 'longbow') {
    // a bow as tall as the man: drawn to the ear, or carried strung
    g.strokeStyle = '#7a5a30'; g.lineWidth = 0.055;
    if (p === D.P_SHOOT) {
      g.beginPath(); g.arc(0.24, 0, 0.62, -0.95, 0.95); g.stroke();
      g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.015; g.beginPath(); g.moveTo(0.598, -0.505); g.lineTo(-0.12, 0.02); g.lineTo(0.598, 0.505); g.stroke();
      g.strokeStyle = '#5a4026'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(-0.12, 0.02); g.lineTo(0.88, 0.02); g.stroke();
      g.fillStyle = '#efeae0'; g.beginPath(); g.moveTo(-0.12, 0.02); g.lineTo(-0.02, -0.03); g.lineTo(-0.02, 0.07); g.fill();
    } else { g.beginPath(); g.arc(-0.05, -0.3, 0.6, -1.1, 1.1); g.stroke(); }
    // arrow bag at the belt
    rr(g, -0.3, 0.1, 0.12, 0.26, 0.04); g.fillStyle = '#6a4424'; g.fill();
    g.strokeStyle = '#efeae0'; g.lineWidth = 0.02; for (const yy of [0.14, 0.2, 0.26]) { g.beginPath(); g.moveTo(-0.3, yy); g.lineTo(-0.4, yy); g.stroke(); }
  } else if (L.hand === 'xbow') {
    // the crossbow: a stock pointing forward with a short steel bow across it; winding when not shooting
    const fwd = p === D.P_SHOOT ? 0.62 : 0.3, ang = p === D.P_SHOOT ? 0 : 0.5;
    g.save(); g.rotate(ang);
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.05, 0.08); g.lineTo(fwd, 0.08); g.stroke();
    g.strokeStyle = '#6e7276'; g.lineWidth = 0.045; g.beginPath(); g.arc(fwd - 0.45, 0.08, 0.38, -0.8, 0.8); g.stroke();
    g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.012; g.beginPath(); g.moveTo(fwd - 0.18, -0.19); g.lineTo(p === D.P_SHOOT ? fwd - 0.32 : fwd - 0.08, 0.08); g.lineTo(fwd - 0.18, 0.35); g.stroke();
    g.restore();
    if (p !== D.P_SHOOT) { g.strokeStyle = '#4a4a4a'; g.lineWidth = 0.03; g.beginPath(); g.arc(-0.1, 0.24, 0.07, 0, 7); g.stroke(); }
  } else if (L.hand === 'bow') {
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 0.05;
    if (p === D.P_SHOOT) {
      g.beginPath(); g.arc(0.3, 0, 0.38, -1.05, 1.05); g.stroke();
      g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.015; g.beginPath(); g.moveTo(0.49, -0.33); g.lineTo(-0.05, 0.02); g.lineTo(0.49, 0.33); g.stroke();
      g.strokeStyle = '#5a4026'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(-0.05, 0.02); g.lineTo(0.75, 0.02); g.stroke();
    } else { g.beginPath(); g.arc(0.05, -0.28, 0.4, -0.9, 0.9); g.stroke(); }
    // quiver on the back
    rr(g, -0.32, -0.06, 0.12, 0.3, 0.04); g.fillStyle = '#7a4a26'; g.fill();
  }
  if (p === D.P_ATTACK && (T.cls === 'heavy' || T.cls === 'skirm' || T.cls === 'archer') && !(T.cls === 'heavy' && T.long)) {
    // short sword thrust
    g.strokeStyle = '#c9ced2'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.3, 0.24); g.lineTo(0.78, 0.18); g.stroke();
    g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 0.02; g.beginPath(); g.arc(0.35, 0.1, 0.5, -0.4, 0.5); g.stroke();
  }
  helmet(g, L, 0.02, 0, rank);
  if (rank === D.R_STANDARD) {
    // standard: a signum of discs for Rome, a small banner for Macedon
    if (T.culture === 0) { g.fillStyle = '#d9b450'; for (const k of [0, 1, 2]) { g.beginPath(); g.arc(-0.05 - k * 0.0, 0.32, 0.075 - k * 0.012, 0, 7); g.fill(); } ell(g, -0.05, 0.32, 0.04, 0.04, '#7a5a20', ''); ell(g, -0.12, 0, 0.16, 0.25, 'rgba(110,80,50,0.85)', ''); helmet(g, L, 0.02, 0, 0, 0.11); }
    else if (L.badge || D.CULTURES[T.culture].era === 2) {
      // a square heraldic banner on a pole
      const c = D.CULTURES[T.culture];
      g.fillStyle = '#d9b450'; g.beginPath(); g.arc(-0.05, 0.32, 0.05, 0, 7); g.fill();
      g.fillStyle = c.key === 'england' ? '#ece6d6' : c.color; g.fillRect(-0.5, 0.26, 0.44, 0.3);
      g.strokeStyle = '#d9b450'; g.lineWidth = 0.02; g.strokeRect(-0.5, 0.26, 0.44, 0.3);
      if (c.key === 'england') { g.strokeStyle = '#b3261e'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.5, 0.41); g.lineTo(-0.06, 0.41); g.moveTo(-0.28, 0.26); g.lineTo(-0.28, 0.56); g.stroke(); }
      else { g.fillStyle = '#e0c060'; for (const [x, y] of [[-0.4, 0.34], [-0.16, 0.34], [-0.28, 0.48]]) { g.beginPath(); g.arc(x, y, 0.04, 0, 7); g.fill(); } }
    }
    else { g.fillStyle = '#d9b450'; g.beginPath(); g.arc(-0.05, 0.32, 0.05, 0, 7); g.fill(); g.fillStyle = MAC.light; g.fillRect(-0.45, 0.28, 0.42, 0.24); g.strokeStyle = '#e6c46a'; g.lineWidth = 0.02; g.strokeRect(-0.45, 0.28, 0.42, 0.24); star(g, -0.24, 0.4, 0.07, '#e6c46a'); }
  }
  if (rank === D.R_MUSICIAN) { g.strokeStyle = '#d9b450'; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, 0.36, -2.4, 1.3); g.stroke(); ell(g, 0.12, 0.34, 0.07, 0.07, '#d9b450', '#7a5a20', 0.02); }
  if (raised) shieldIdle(g, L, true, false);
  g.restore();
}

function drawRider(g: Ctx, T: D.UType, L: Look, rank: number, p: number, rim: string) {
  base(g, true, rim);
  const gallop = p === D.P_CHARGE;
  const stretch = gallop ? 1.08 : 1;
  ell(g, 0.05, 0.08, 1.0 * stretch, 0.36, 'rgba(0,0,0,0.25)', '');
  // legs show when galloping
  if (gallop) { g.strokeStyle = 'rgba(30,20,12,0.85)'; g.lineWidth = 0.07; g.beginPath(); for (const [x, y] of [[0.65, 0.3], [0.65, -0.3], [-0.75, 0.28], [-0.75, -0.28]]) { g.moveTo(x * 0.85, y * 0.6); g.lineTo(x * 1.25, y); } g.stroke(); }
  // tail
  g.strokeStyle = shade(L.horse!, -40); g.lineWidth = 0.09; g.beginPath(); g.moveTo(-0.9 * stretch, 0); g.quadraticCurveTo(-1.15 * stretch, gallop ? 0.02 : 0.1, -1.25 * stretch, gallop ? 0 : 0.14); g.stroke();
  // horse body, neck and head
  ell(g, -0.12, 0, 0.88 * stretch, 0.31, L.horse!);
  ell(g, 0.72 * stretch, 0, 0.34, 0.15, L.horse!);
  ell(g, 1.0 * stretch, 0, 0.17, 0.11, shade(L.horse!, -15));
  g.strokeStyle = shade(L.horse!, -50); g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.35, 0); g.lineTo(0.95 * stretch, 0); g.stroke();
  ell(g, 0.92 * stretch, 0.07, 0.04, 0.03, shade(L.horse!, -40), ''); ell(g, 0.92 * stretch, -0.07, 0.04, 0.03, shade(L.horse!, -40), '');
  // saddle cloth in army colour, or a full caparison that hangs to the knees
  if (L.barding) {
    ell(g, -0.12, 0, 0.84 * stretch, 0.36, L.barding, 'rgba(20,14,8,0.6)', 0.03);
    ell(g, 0.62 * stretch, 0, 0.3, 0.17, L.barding, 'rgba(20,14,8,0.6)', 0.03);
    if (L.badge === 'cross' || T.culture === 4) { g.strokeStyle = '#b3261e'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(-0.7, 0); g.lineTo(0.4, 0); g.stroke(); }
    else { g.fillStyle = '#e0c060'; for (const [x, y] of [[-0.6, -0.18], [-0.6, 0.18], [0.25, -0.18], [0.25, 0.18], [-0.18, 0.26], [-0.18, -0.26]]) { g.beginPath(); g.arc(x, y, 0.045, 0, 7); g.fill(); } }
  } else { rr(g, -0.42, -0.33, 0.6, 0.66, 0.1); g.fillStyle = D.CULTURES[T.culture].color; g.fill(); }
  // rider
  if (L.cloak) ell(g, -0.2, 0, 0.22, 0.3, L.cloak);
  if (L.shield === 'parma') { g.save(); g.translate(0.02, -0.28); ell(g, 0, 0, 0.11, 0.24, L.shieldCol, L.shieldRim, 0.035); g.restore(); }
  if (L.shield === 'heater') { g.save(); g.translate(0.0, -0.3); g.beginPath(); g.moveTo(-0.1, -0.08); g.lineTo(0.12, -0.08); g.quadraticCurveTo(0.12, 0.06, 0.01, 0.12); g.quadraticCurveTo(-0.1, 0.06, -0.1, -0.08); g.closePath(); g.fillStyle = L.shieldCol; g.fill(); g.strokeStyle = L.shieldRim; g.lineWidth = 0.03; g.stroke(); g.restore(); }
  ell(g, -0.04, 0, 0.17, 0.26, L.tunic);
  ell(g, -0.03, 0, 0.12, 0.2, L.armour, 'rgba(20,14,8,0.4)', 0.02);
  if (L.badge) { ell(g, -0.04, 0, 0.11, 0.18, L.tunic, '', 0); g.save(); g.translate(-0.05, 0); g.scale(0.8, 0.8); badge(g, L); g.restore(); }
  const armX = p === D.P_ATTACK ? 0.32 : 0.06;
  ell(g, armX, 0.24, 0.07, 0.07, '#c89a72');
  if (p === D.P_ATTACK) { g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 0.025; g.beginPath(); g.arc(0.4, 0.15, 0.6, -0.5, 0.6); g.stroke(); }
  helmet(g, L, -0.02, 0, rank, 0.12);
  if (rank === D.R_GENERAL) { g.strokeStyle = '#f2d27a'; g.lineWidth = 0.05; g.beginPath(); g.arc(-0.02, 0, 0.26, 0, 7); g.stroke(); }
  if (p === D.P_FLEE) { g.fillStyle = 'rgba(240,240,240,0.0)'; }
}

function drawFallen(g: Ctx, T: D.UType, L: Look, rim: string) {
  // a tipped-over miniature: the base on its edge, the figure lying across the felt
  g.save();
  g.globalAlpha = 0.92;
  if (T.mounted) {
    g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, -1.15, -0.25, 2.3, 0.75, 0.2); g.fill();
    ell(g, -0.1, 0.12, 0.9, 0.42, desat(L.horse!));
    ell(g, 0.75, 0.32, 0.32, 0.14, desat(L.horse!), 'rgba(20,14,8,0.7)', 0.035, 0.6);
    ell(g, -0.1, -0.5, 0.2, 0.26, desat(L.tunic), 'rgba(20,14,8,0.7)', 0.035, 1.3);
    ell(g, 0.12, -0.55, 0.11, 0.11, desat(L.helmet));
    g.strokeStyle = rim; g.lineWidth = 0.08; g.beginPath(); g.ellipse(-0.1, 0.5, 1.2, 0.12, 0, 0, Math.PI); g.stroke();
  } else {
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0.05, 0.05, 0.55, 0.3, 0, 0, 7); g.fill();
    g.fillStyle = '#3a4628'; g.beginPath(); g.ellipse(-0.42, 0.04, 0.12, 0.48, 0, 0, 7); g.fill();
    g.strokeStyle = rim; g.lineWidth = 0.07; g.beginPath(); g.ellipse(-0.42, 0.04, 0.1, 0.46, 0, 0, 7); g.stroke();
    ell(g, 0, 0, 0.32, 0.17, desat(L.tunic));
    ell(g, 0.32, 0, 0.12, 0.12, desat(L.helmet));
    if (L.shield !== 'none') ell(g, 0.05, 0.3, 0.22, 0.13, desat(L.shieldCol), desat(L.shieldRim || '#555'), 0.03, 0.3);
  }
  g.restore();
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt)), gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${gg},${b})`;
}
function desat(hex: string): string {
  if (!hex.startsWith('#')) return '#6a6a62';
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, gg = (n >> 8) & 255, b = n & 255, l = (r + gg + b) / 3;
  const m = (c: number) => Math.round(c * 0.45 + l * 0.35 + 40 * 0.2);
  return `rgb(${m(r)},${m(gg)},${m(b)})`;
}

// Courier figure: a rider at the gallop with a message case
export function courierSprite(culture: number): HTMLCanvasElement {
  const key = 'courier' + culture;
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(3.4 * PX); c.height = Math.ceil(2 * PX);
  const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.scale(PX, PX);
  if (D.CULTURES[culture].era === 1) {
    // an aide-de-camp in a cocked hat, riding hard
    const T = TYPES[D.TYPE_INDEX[culture === 2 ? 'ldragoons' : 'lancers']];
    mRider(g, T, { ...MLOOK[T.key], hat: 'bicorne', hatCol: '#141210', arm: 'none' }, 0, D.P_CHARGE, '#e8dcc0');
  } else {
    const T = TYPES[culture === 0 ? D.TYPE_INDEX.equites : culture === 1 ? D.TYPE_INDEX.thessalians : culture === 4 ? D.TYPE_INDEX.hobilars : D.TYPE_INDEX.chevaliers];
    const L = { ...LOOK[T.key], cloak: '#e8dcc0', barding: undefined };
    drawRider(g, T, L, 0, D.P_CHARGE, '#e8dcc0');
  }
  cache.set(key, c); return c;
}

// ======================= Musket and Line figures =======================
interface MLook {
  coat: string; facing: string; belts: string; hat: 'shako' | 'bicorne' | 'bearskin' | 'helmet' | 'czapka';
  hatCol: string; plume: string; pack: string; horse?: string; cuirass?: boolean;
  arm: 'musket' | 'rifle' | 'sabre' | 'lance' | 'rammer' | 'sword' | 'none';
}
const MLOOK: Record<string, MLook> = {
  redcoats: { coat: '#b3271c', facing: '#e2cf86', belts: '#efe9dc', hat: 'shako', hatCol: '#1b1816', plume: '#efe9dc', pack: '#24201c', arm: 'musket' },
  guards: { coat: '#bd2418', facing: '#23336e', belts: '#f6f2e8', hat: 'shako', hatCol: '#121010', plume: '#ffffff', pack: '#1d1915', arm: 'musket' },
  rifles: { coat: '#2e4a2b', facing: '#141414', belts: '#1a1612', hat: 'shako', hatCol: '#121010', plume: '#1e3a1b', pack: '#2a231d', arm: 'rifle' },
  hdragoons: { coat: '#b3271c', facing: '#23336e', belts: '#efe9dc', hat: 'helmet', hatCol: '#c9a04a', plume: '#141210', pack: '', horse: '#5e3a22', arm: 'sabre' },
  ldragoons: { coat: '#1f2a4e', facing: '#d9c27a', belts: '#efe9dc', hat: 'shako', hatCol: '#141210', plume: '#efe9dc', pack: '', horse: '#7a4b2a', arm: 'sabre' },
  rartillery: { coat: '#1c2746', facing: '#b3271c', belts: '#efe9dc', hat: 'shako', hatCol: '#141210', plume: '#efe9dc', pack: '', arm: 'rammer' },
  bgeneral: { coat: '#1c2236', facing: '#c9a04a', belts: '#efe9dc', hat: 'bicorne', hatCol: '#141210', plume: '', pack: '', horse: '#8a4a22', arm: 'sword' },
  ligne: { coat: '#25367c', facing: '#efe9dc', belts: '#f4f0e6', hat: 'shako', hatCol: '#141210', plume: '#c22a1c', pack: '#7a5634', arm: 'musket' },
  oldguard: { coat: '#1c2b66', facing: '#c22a1c', belts: '#f6f2e8', hat: 'bearskin', hatCol: '#1a1612', plume: '#c22a1c', pack: '#7a5634', arm: 'musket' },
  voltigeurs: { coat: '#25367c', facing: '#d9c23a', belts: '#f4f0e6', hat: 'shako', hatCol: '#141210', plume: '#d9c23a', pack: '#7a5634', arm: 'musket' },
  cuirassiers: { coat: '#1c2b66', facing: '#c22a1c', belts: '#efe9dc', hat: 'helmet', hatCol: '#cfd3d7', plume: '#141210', pack: '', horse: '#3a2a20', cuirass: true, arm: 'sabre' },
  lancers: { coat: '#2b5934', facing: '#c22a1c', belts: '#efe9dc', hat: 'czapka', hatCol: '#c22a1c', plume: '#efe9dc', pack: '', horse: '#6a4024', arm: 'lance' },
  fartillery: { coat: '#1c2746', facing: '#c22a1c', belts: '#efe9dc', hat: 'shako', hatCol: '#141210', plume: '#c22a1c', pack: '', arm: 'rammer' },
  fgeneral: { coat: '#1c2b66', facing: '#d9b450', belts: '#d9b450', hat: 'bicorne', hatCol: '#141210', plume: '#efe9dc', pack: '', horse: '#ece6d8', arm: 'sword' },
};
const SKIN = '#c89a72';

function hat(g: Ctx, M: MLook, x: number, y: number, rank: number, r = 0.115) {
  if (M.hat === 'bearskin') {
    // a tall fur cap: from above a big shaggy disc with a plume on its side
    g.save(); g.fillStyle = M.hatCol;
    g.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, rr2 = r * (1.35 + (k % 2) * 0.12); g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(x + 0.03, y - 0.04, r * 0.6, 0, 7); g.fill();
    ell(g, x - 0.02, y - r * 1.2, 0.05, 0.05, M.plume, ''); g.restore(); return;
  }
  if (M.hat === 'bicorne') {
    // worn athwart by the French, fore-and-aft by British staff
    const along = M.coat === '#1c2236';
    ell(g, x, y, along ? 0.27 : 0.1, along ? 0.1 : 0.27, M.hatCol, 'rgba(0,0,0,0.6)', 0.03);
    g.strokeStyle = '#d9b450'; g.lineWidth = 0.02; g.beginPath();
    if (along) { g.moveTo(x - 0.24, y); g.lineTo(x + 0.24, y); } else { g.moveTo(x, y - 0.24); g.lineTo(x, y + 0.24); } g.stroke();
    if (M.plume) ell(g, x + 0.02, y + (along ? 0 : -0.14), 0.06, 0.05, M.plume, '');
    if (rank === D.R_GENERAL) ell(g, x + 0.05, y, 0.04, 0.04, M.coat === '#1c2236' ? '#1c1c1c' : '#2a46a0', '#efe9dc', 0.02);  // cockade
    return;
  }
  if (M.hat === 'helmet') {
    // brass or steel dome with a horsehair mane running front to back
    ell(g, x, y, r * 1.05, r * 1.05, M.hatCol);
    g.fillStyle = 'rgba(255,255,240,0.55)'; g.beginPath(); g.arc(x + 0.03, y - 0.04, r * 0.4, 0, 7); g.fill();
    g.strokeStyle = M.plume; g.lineWidth = 0.075; g.beginPath(); g.moveTo(x + r * 0.6, y); g.lineTo(x - r * 2.2, y + 0.02); g.stroke();
    return;
  }
  if (M.hat === 'czapka') {
    // the lancer's square-topped cap, set corner-forward
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
    g.fillStyle = M.hatCol; g.fillRect(-r, -r, r * 2, r * 2); g.strokeStyle = '#e8d27a'; g.lineWidth = 0.02; g.strokeRect(-r, -r, r * 2, r * 2);
    g.restore(); ell(g, x + 0.05, y - 0.08, 0.05, 0.05, M.plume, ''); return;
  }
  // shako: a black cylinder, its peak to the front and a pompom or plume above the badge
  ell(g, x, y, r, r, M.hatCol, 'rgba(0,0,0,0.6)', 0.025);
  g.fillStyle = '#0c0a09'; g.beginPath(); g.ellipse(x + r * 0.95, y, r * 0.45, r * 0.85, 0, -Math.PI / 2, Math.PI / 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.arc(x - 0.02, y - 0.04, r * 0.45, 0, 7); g.fill();
  ell(g, x + r * 0.55, y, 0.045, 0.045, rank === D.R_OFFICER ? '#efe9dc' : M.plume, 'rgba(0,0,0,0.4)', 0.015);
}

// a musket from above: dark walnut stock, steel barrel, and the bayonet when it is fixed
function musket(g: Ctx, x0: number, y0: number, x1: number, y1: number, bayonet: boolean) {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
  g.strokeStyle = 'rgba(20,12,6,0.6)'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = '#7a5530'; g.lineWidth = 0.065; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + ux * L * 0.62, y0 + uy * L * 0.62); g.stroke();
  g.strokeStyle = '#b4bac0'; g.lineWidth = 0.036; g.beginPath(); g.moveTo(x0 + ux * L * 0.35, y0 + uy * L * 0.35); g.lineTo(x1, y1); g.stroke();
  if (bayonet) { g.strokeStyle = '#eef0f2'; g.lineWidth = 0.028; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + ux * 0.32, y1 + uy * 0.32); g.stroke(); }
}

function mFoot(g: Ctx, T: D.UType, M: MLook, rank: number, p: number, rim: string) {
  base(g, false, rim);
  const crouch = p === D.P_BRACE ? 0.88 : p === D.P_SURRENDER ? 0.8 : 1;
  g.save(); g.scale(crouch, crouch);
  const officer = rank === D.R_OFFICER, armed = !officer && rank !== D.R_STANDARD && rank !== D.R_MUSICIAN;
  const fixed = T.cls === 'line' || T.cls === 'art';
  if (p === D.P_PRONE) {
    // lying flat in the grass behind the crest, musket beside him
    ell(g, -0.05, 0.03, 0.46, 0.22, 'rgba(0,0,0,0.25)', '');
    ell(g, -0.12, 0, 0.42, 0.19, M.coat);
    if (M.pack) { rr(g, -0.32, -0.13, 0.22, 0.26, 0.04); g.fillStyle = M.pack; g.fill(); }
    g.strokeStyle = M.belts; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0.12, -0.15); g.lineTo(-0.05, 0.15); g.stroke();
    if (armed) musket(g, -0.4, 0.22, 0.62, 0.2, fixed);
    hat(g, M, 0.32, 0, rank, 0.12);
    g.restore(); return;
  }
  ell(g, 0.06, 0.07, 0.24, 0.33, 'rgba(0,0,0,0.25)', '');
  if (p === D.P_FLEE) {
    // musket thrown away, running
    ell(g, -0.02, 0, 0.19, 0.27, M.coat); ell(g, 0.04, 0.26, 0.07, 0.07, SKIN); ell(g, -0.04, -0.26, 0.07, 0.07, SKIN);
    hat(g, M, -0.02, 0, rank);
    g.restore(); return;
  }
  if (p === D.P_SURRENDER) {
    ell(g, 0, 0, 0.19, 0.27, M.coat); ell(g, 0.2, 0.12, 0.06, 0.06, SKIN); ell(g, 0.2, -0.12, 0.06, 0.06, SKIN);
    hat(g, M, 0, 0, rank);
    g.restore();
    if (armed) { g.save(); g.translate(-0.25, 0.35); g.rotate(0.3); musket(g, -0.5, 0, 0.5, 0, false); g.restore(); }
    return;
  }
  // knapsack with the rolled greatcoat on top
  if (M.pack && !officer) { rr(g, -0.33, -0.17, 0.2, 0.34, 0.05); g.fillStyle = M.pack; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke(); ell(g, -0.33, 0, 0.05, 0.17, '#8d8a80', 'rgba(0,0,0,0.4)', 0.015); }
  // coat, epaulettes or wings, white crossbelts
  ell(g, 0, 0, 0.22, 0.31, M.coat, 'rgba(15,10,6,0.75)', 0.03);
  g.fillStyle = 'rgba(255,240,220,0.18)'; g.beginPath(); g.ellipse(0.04, -0.06, 0.12, 0.18, 0, 0, 7); g.fill();
  ell(g, 0.02, 0.27, 0.07, 0.06, M.facing, 'rgba(0,0,0,0.35)', 0.015); ell(g, 0.02, -0.27, 0.07, 0.06, M.facing, 'rgba(0,0,0,0.35)', 0.015);
  if (!officer) { g.strokeStyle = M.belts; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.13, -0.18); g.lineTo(-0.1, 0.2); g.moveTo(0.13, 0.18); g.lineTo(-0.1, -0.2); g.stroke(); }
  else { g.strokeStyle = T.culture === 2 ? '#a8203a' : '#d9b450'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.12, -0.2); g.lineTo(-0.1, 0.2); g.stroke(); }
  // arms and the musket in each drill position
  if (armed && M.arm === 'rammer') {
    // gunner with the sponge-rammer: driving it home while the gun reloads
    const push = p === D.P_RELOAD ? 0.18 : 0;
    ell(g, 0.12 + push, 0.2, 0.07, 0.07, SKIN); ell(g, 0.2 + push, -0.02, 0.07, 0.07, SKIN);
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 0.045; g.beginPath(); g.moveTo(-0.55 + push, 0.12); g.lineTo(0.95 + push, 0.08); g.stroke();
    ell(g, 0.98 + push, 0.08, 0.07, 0.06, '#3a3430', '');
  } else if (armed) {
    if (p === D.P_SHOOT) {
      // present: musket levelled, cheek on the stock
      ell(g, 0.05, 0.14, 0.07, 0.07, SKIN); ell(g, 0.42, 0.08, 0.07, 0.07, SKIN);
      musket(g, -0.08, 0.13, 1.02, 0.05, fixed);
    } else if (p === D.P_RELOAD) {
      // loading: musket upright in front, biting the cartridge, ramrod going down the barrel
      ell(g, 0.2, 0.16, 0.07, 0.07, SKIN); ell(g, 0.24, -0.06, 0.07, 0.07, SKIN);
      musket(g, 0.36, 0.18, 0.22, 0.16, false);
      g.strokeStyle = '#b8bdc2'; g.lineWidth = 0.018; g.beginPath(); g.moveTo(0.22, 0.16); g.lineTo(0.05, 0.02); g.stroke();
      g.fillStyle = '#f2ecdc'; g.fillRect(0.2, -0.1, 0.07, 0.04);
    } else if (p === D.P_ATTACK) {
      ell(g, 0.2, 0.12, 0.07, 0.07, SKIN); ell(g, 0.52, 0.06, 0.07, 0.07, SKIN);
      musket(g, 0.05, 0.12, 1.15, 0.03, true);
    } else if (p === D.P_CHARGE || p === D.P_BRACE) {
      // charge bayonet, or kneeling in the square with the point out
      ell(g, 0.0, 0.15, 0.07, 0.07, SKIN); ell(g, 0.32, 0.08, 0.07, 0.07, SKIN);
      musket(g, -0.15, 0.15, 0.9, p === D.P_BRACE ? 0.12 : 0.04, fixed);
    } else {
      // shouldered: sloped back over the left shoulder
      ell(g, 0.1, 0.25, 0.07, 0.07, SKIN); ell(g, 0.1, -0.24, 0.07, 0.07, SKIN);
      musket(g, 0.14, -0.2, -0.5, -0.24, false);
    }
  } else {
    ell(g, p === D.P_ATTACK ? 0.32 : 0.1, 0.25, 0.07, 0.07, SKIN); ell(g, 0.1, -0.25, 0.07, 0.07, SKIN);
  }
  if (officer) {
    // sword drawn and sloped, or cutting
    g.strokeStyle = '#d6dadd'; g.lineWidth = 0.03; g.beginPath();
    if (p === D.P_ATTACK) { g.moveTo(0.32, 0.25); g.lineTo(0.85, 0.12); } else { g.moveTo(0.12, 0.26); g.lineTo(0.62, 0.42); }
    g.stroke();
    if (p === D.P_ATTACK) { g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 0.02; g.beginPath(); g.arc(0.35, 0.1, 0.55, -0.4, 0.6); g.stroke(); }
  }
  if (rank === D.R_STANDARD) {
    // the colours: a regimental flag for the British, a gilded eagle over a tricolour for the French
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0.08, 0.3); g.lineTo(0.0, 0.3); g.stroke();
    if (T.culture === 2) {
      g.fillStyle = '#1f3a8a'; g.fillRect(-0.62, 0.3, 0.62, 0.36);
      g.strokeStyle = '#efe9dc'; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.62, 0.48); g.lineTo(0, 0.48); g.moveTo(-0.31, 0.3); g.lineTo(-0.31, 0.66); g.stroke();
      g.strokeStyle = '#c22a1c'; g.lineWidth = 0.04; g.stroke();
      g.strokeStyle = '#d9b450'; g.lineWidth = 0.015; g.strokeRect(-0.62, 0.3, 0.62, 0.36);
    } else {
      const c3 = ['#25367c', '#f2ecdc', '#c22a1c'];
      for (let k = 0; k < 3; k++) { g.fillStyle = c3[k]; g.fillRect(-0.2 * (k + 1), 0.3, 0.2, 0.36); }
      g.strokeStyle = '#d9b450'; g.lineWidth = 0.015; g.strokeRect(-0.6, 0.3, 0.6, 0.36);
      g.fillStyle = '#e2bd4a'; g.beginPath(); g.moveTo(0.02, 0.3); g.lineTo(0.12, 0.22); g.lineTo(0.12, 0.38); g.closePath(); g.fill();
    }
  }
  if (rank === D.R_MUSICIAN) {
    if (T.cls === 'light') { g.strokeStyle = '#d9b450'; g.lineWidth = 0.04; g.beginPath(); g.arc(0.14, 0.3, 0.09, 0, 7); g.stroke(); }
    else { ell(g, 0.0, 0.33, 0.16, 0.11, M.facing, '#3a2a18', 0.03); g.strokeStyle = M.coat; g.lineWidth = 0.02; g.beginPath(); g.moveTo(-0.14, 0.3); g.lineTo(-0.02, 0.4); g.lineTo(0.1, 0.27); g.stroke(); }
  }
  hat(g, M, 0.02, 0, rank);
  g.restore();
}

function mRider(g: Ctx, T: D.UType, M: MLook, rank: number, p: number, rim: string) {
  base(g, true, rim);
  const gallop = p === D.P_CHARGE, stretch = gallop ? 1.08 : 1, horse = M.horse || '#6a4024';
  ell(g, 0.05, 0.08, 1.0 * stretch, 0.36, 'rgba(0,0,0,0.25)', '');
  if (gallop) { g.strokeStyle = 'rgba(30,20,12,0.85)'; g.lineWidth = 0.07; g.beginPath(); for (const [x, y] of [[0.65, 0.3], [0.65, -0.3], [-0.75, 0.28], [-0.75, -0.28]]) { g.moveTo(x * 0.85, y * 0.6); g.lineTo(x * 1.25, y); } g.stroke(); }
  g.strokeStyle = shade(horse, -40); g.lineWidth = 0.09; g.beginPath(); g.moveTo(-0.9 * stretch, 0); g.quadraticCurveTo(-1.15 * stretch, gallop ? 0.02 : 0.1, -1.25 * stretch, gallop ? 0 : 0.14); g.stroke();
  ell(g, -0.12, 0, 0.88 * stretch, 0.31, horse);
  ell(g, 0.72 * stretch, 0, 0.34, 0.15, horse);
  ell(g, 1.0 * stretch, 0, 0.17, 0.11, shade(horse, -15));
  g.strokeStyle = shade(horse, -50); g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.35, 0); g.lineTo(0.95 * stretch, 0); g.stroke();
  // shabraque and the rolled cloak behind the saddle
  rr(g, -0.48, -0.34, 0.66, 0.68, 0.12); g.fillStyle = M.coat; g.fill(); g.strokeStyle = M.facing; g.lineWidth = 0.045; g.stroke();
  ell(g, -0.5, 0, 0.07, 0.24, '#8d8a80', 'rgba(0,0,0,0.4)', 0.015);
  ell(g, -0.04, 0, 0.17, 0.26, M.coat);
  ell(g, -0.02, 0.24, 0.06, 0.05, M.facing, '', 0); ell(g, -0.02, -0.24, 0.06, 0.05, M.facing, '', 0);
  if (M.cuirass) { ell(g, -0.03, 0, 0.13, 0.2, '#cfd3d7', 'rgba(40,40,40,0.6)', 0.02); g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(0.02, -0.05, 0.05, 0.1, 0, 0, 7); g.fill(); }
  else if (rank !== D.R_GENERAL) { g.strokeStyle = M.belts; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0.1, -0.18); g.lineTo(-0.12, 0.18); g.stroke(); }
  else { g.strokeStyle = '#d9b450'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(0.1, -0.2); g.lineTo(-0.12, 0.2); g.stroke(); }
  const cut = p === D.P_ATTACK;
  ell(g, cut ? 0.32 : 0.06, 0.24, 0.07, 0.07, SKIN);
  if (M.arm === 'sabre' || M.arm === 'sword') {
    g.strokeStyle = '#d6dadd'; g.lineWidth = M.cuirass ? 0.035 : 0.03; g.beginPath();
    if (cut) { g.moveTo(0.32, 0.24); g.quadraticCurveTo(0.7, 0.3, 0.92, 0.1); }
    else if (gallop) { g.moveTo(0.06, 0.24); g.lineTo(0.95, 0.22); }      // the point, at the charge
    else { g.moveTo(0.06, 0.24); g.lineTo(0.3, 0.52); }
    g.stroke();
    if (cut) { g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 0.025; g.beginPath(); g.arc(0.4, 0.15, 0.6, -0.5, 0.6); g.stroke(); }
  }
  if (rank === D.R_STANDARD) { g.fillStyle = T.culture === 2 ? '#b3271c' : '#25367c'; g.fillRect(-0.55, 0.26, 0.42, 0.26); g.strokeStyle = '#d9b450'; g.lineWidth = 0.02; g.strokeRect(-0.55, 0.26, 0.42, 0.26); }
  if (rank === D.R_MUSICIAN) { g.strokeStyle = '#d9b450'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0.05, -0.22); g.lineTo(0.45, -0.3); g.stroke(); ell(g, 0.47, -0.3, 0.05, 0.05, '#d9b450', '', 0); }
  hat(g, M, -0.02, 0, rank, 0.12);
  if (rank === D.R_GENERAL) { g.strokeStyle = '#f2d27a'; g.lineWidth = 0.05; g.beginPath(); g.arc(-0.02, 0, 0.3, 0, 7); g.stroke(); }
}

function mFallen(g: Ctx, T: D.UType, M: MLook, rim: string) {
  g.save(); g.globalAlpha = 0.92;
  if (T.mounted) {
    g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, -1.15, -0.25, 2.3, 0.75, 0.2); g.fill();
    ell(g, -0.1, 0.12, 0.9, 0.42, desat(M.horse || '#6a4024'));
    ell(g, 0.75, 0.32, 0.32, 0.14, desat(M.horse || '#6a4024'), 'rgba(20,14,8,0.7)', 0.035, 0.6);
    ell(g, -0.1, -0.5, 0.2, 0.26, desat(M.coat), 'rgba(20,14,8,0.7)', 0.035, 1.3);
    ell(g, 0.12, -0.55, 0.11, 0.11, desat(M.hatCol));
    g.strokeStyle = rim; g.lineWidth = 0.08; g.beginPath(); g.ellipse(-0.1, 0.5, 1.2, 0.12, 0, 0, Math.PI); g.stroke();
  } else {
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0.05, 0.05, 0.55, 0.3, 0, 0, 7); g.fill();
    g.fillStyle = '#3a4628'; g.beginPath(); g.ellipse(-0.42, 0.04, 0.12, 0.48, 0, 0, 7); g.fill();
    g.strokeStyle = rim; g.lineWidth = 0.07; g.beginPath(); g.ellipse(-0.42, 0.04, 0.1, 0.46, 0, 0, 7); g.stroke();
    ell(g, 0, 0, 0.32, 0.17, desat(M.coat));
    g.strokeStyle = 'rgba(230,226,214,0.6)'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(-0.15, -0.12); g.lineTo(0.15, 0.12); g.stroke();
    ell(g, 0.34, 0, 0.12, 0.12, desat(M.hatCol));
    if (M.arm === 'musket' || M.arm === 'rifle') { g.save(); g.translate(0.05, 0.32); g.rotate(0.25); musket(g, -0.5, 0, 0.5, 0, false); g.restore(); }
  }
  g.restore();
}

// A field gun from above: two wheels, the trail behind and the barrel. Drawn once per culture and state.
export function gunSprite(culture: number, state: 'ready' | 'limbered' | 'wrecked'): HTMLCanvasElement {
  const key = 'gun' + culture + state;
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(7 * PX); c.height = Math.ceil(3 * PX);
  const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.scale(PX, PX);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const wood = culture === 2 ? '#5f6f4a' : '#4f6a3a';                 // British grey-green, French olive carriages
  const metal = culture === 2 ? '#3a3a38' : '#a98a3e';                // iron or bronze barrel
  const wreck = state === 'wrecked';
  g.save(); if (wreck) g.rotate(0.35);
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, -2.5, -0.85, 4.6, 1.8, 0.3); g.fill();
  // trail
  g.fillStyle = wood; g.beginPath(); g.moveTo(-0.1, -0.32); g.lineTo(-2.5, -0.12); g.lineTo(-2.5, 0.12); g.lineTo(-0.1, 0.32); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.04; g.stroke();
  // axle and wheels (a wheel from above is a narrow rim)
  g.fillStyle = '#3a2a1a'; g.fillRect(-0.12, -0.78, 0.24, 1.56);
  for (const sy of [-1, 1]) {
    if (wreck && sy > 0) { g.save(); g.translate(0.4, 0.95); g.rotate(1.1); rr(g, -0.7, -0.08, 1.4, 0.16, 0.06); g.fillStyle = '#4a3420'; g.fill(); g.restore(); continue; }
    rr(g, -0.68, sy * 0.78 - 0.08, 1.36, 0.16, 0.06); g.fillStyle = '#4a3420'; g.fill(); g.strokeStyle = '#1e1a16'; g.lineWidth = 0.035; g.stroke();
  }
  // barrel
  if (!wreck) {
    g.fillStyle = metal; g.beginPath(); g.moveTo(-0.6, -0.18); g.lineTo(1.75, -0.12); g.lineTo(1.75, 0.12); g.lineTo(-0.6, 0.18); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.03; g.stroke();
    ell(g, -0.68, 0, 0.11, 0.11, metal);
    g.fillStyle = 'rgba(255,240,200,0.35)'; g.fillRect(-0.4, -0.1, 2.0, 0.05);
    g.fillStyle = '#111'; g.beginPath(); g.arc(1.75, 0, 0.07, 0, 7); g.fill();
  } else {
    g.save(); g.translate(0.6, -0.6); g.rotate(-0.5); g.fillStyle = metal; rr(g, -1.1, -0.15, 2.3, 0.3, 0.1); g.fill(); g.restore();
  }
  g.restore();
  if (state === 'limbered') {
    // limber box and a team of four horses ahead of the trail
    rr(g, -3.4, -0.55, 0.9, 1.1, 0.12); g.fillStyle = wood; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.035; g.stroke();
  }
  cache.set(key, c); return c;
}
