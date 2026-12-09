// Procedurally painted tabletop miniatures, seen from above. Each unit type has its own figure,
// with poses for the animation system. Long weapons (pikes, spears) are drawn live by the renderer.
import * as D from '../sim/data';
import { TYPES } from '../sim/data';

export const PX = 44;                      // sprite pixels per metre

type Ctx = CanvasRenderingContext2D;
interface Look {
  tunic: string; armour: string; helmet: string; crest: string; crestAlong: boolean;
  shield: 'scutum' | 'parma' | 'aspis' | 'pelte' | 'pelta' | 'none'; shieldCol: string; shieldRim: string; emblem: string;
  horse?: string; cloak?: string; hat?: boolean; hand: 'javelin' | 'pilum' | 'bow' | 'none';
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
  const L = LOOK[T.key];
  const wM = T.mounted ? 3.4 : 2.4, hM = T.mounted ? 2.0 : 2.4;
  c = document.createElement('canvas');
  c.width = Math.ceil(wM * PX); c.height = Math.ceil(hM * PX);
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2); g.scale(PX, PX);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const side = T.culture, rim = rank === D.R_GENERAL ? '#e8c35a' : D.CULTURES[side].color;
  if (p === D.P_DEAD) { drawFallen(g, T, L, rim); }
  else if (T.mounted) drawRider(g, T, L, rank, p, rim);
  else drawFoot(g, T, L, rank, p, rim);
  cache.set(key, c);
  return c;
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
  if (L.hat) { ell(g, x, y, 0.24, 0.24, L.helmet); ell(g, x, y, 0.12, 0.12, '#8a7656'); return; }
  ell(g, x, y, r, r, L.helmet);
  g.fillStyle = 'rgba(255,240,200,0.45)'; g.beginPath(); g.arc(x + 0.03, y - 0.04, r * 0.45, 0, 7); g.fill();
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
  }
  g.restore();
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
  if (p === D.P_ATTACK && (T.cls === 'heavy' || T.cls === 'skirm' || T.cls === 'archer')) {
    // short sword thrust
    g.strokeStyle = '#c9ced2'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.3, 0.24); g.lineTo(0.78, 0.18); g.stroke();
    g.strokeStyle = 'rgba(255,255,240,0.55)'; g.lineWidth = 0.02; g.beginPath(); g.arc(0.35, 0.1, 0.5, -0.4, 0.5); g.stroke();
  }
  helmet(g, L, 0.02, 0, rank);
  if (rank === D.R_STANDARD) {
    // standard: a signum of discs for Rome, a small banner for Macedon
    if (T.culture === 0) { g.fillStyle = '#d9b450'; for (const k of [0, 1, 2]) { g.beginPath(); g.arc(-0.05 - k * 0.0, 0.32, 0.075 - k * 0.012, 0, 7); g.fill(); } ell(g, -0.05, 0.32, 0.04, 0.04, '#7a5a20', ''); ell(g, -0.12, 0, 0.16, 0.25, 'rgba(110,80,50,0.85)', ''); helmet(g, L, 0.02, 0, 0, 0.11); }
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
  // saddle cloth in army colour
  rr(g, -0.42, -0.33, 0.6, 0.66, 0.1); g.fillStyle = D.CULTURES[T.culture].color; g.fill();
  // rider
  if (L.cloak) ell(g, -0.2, 0, 0.22, 0.3, L.cloak);
  if (L.shield === 'parma') { g.save(); g.translate(0.02, -0.28); ell(g, 0, 0, 0.11, 0.24, L.shieldCol, L.shieldRim, 0.035); g.restore(); }
  ell(g, -0.04, 0, 0.17, 0.26, L.tunic);
  ell(g, -0.03, 0, 0.12, 0.2, L.armour, 'rgba(20,14,8,0.4)', 0.02);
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
export function courierSprite(side: number): HTMLCanvasElement {
  const key = 'courier' + side;
  let c = cache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(3.4 * PX); c.height = Math.ceil(2 * PX);
  const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.scale(PX, PX);
  const T = TYPES[side === 0 ? D.TYPE_INDEX.equites : D.TYPE_INDEX.thessalians];
  const L = { ...LOOK[T.key], cloak: '#e8dcc0' };
  drawRider(g, T, L, 0, D.P_CHARGE, '#e8dcc0');
  cache.set(key, c); return c;
}
