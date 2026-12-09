// Officer AI: each unit's leader runs the formation, carries out orders and reacts to threats.
import * as D from './data';
import { DT, MAP_W, MAP_H } from './data';
import type { World, Unit } from './world';

const SP = { x: 0, y: 0 };
const tmp = new Int32Array(512);

// Where slot s of a unit stands. Slot 0 is the front-left file; rank 0 is the front.
export function slotPos(w: World, u: Unit, s: number, i = -1): { x: number; y: number } {
  const file = s % u.files, rank = (s / u.files) | 0;
  let lat = (file - (u.files - 1) / 2) * u.t.spacing, dep = rank * u.t.rowGap;
  if (i >= 0) { lat += w.jx[i]; dep += w.jy[i]; }
  const fx = Math.cos(u.face), fy = Math.sin(u.face);
  SP.x = u.cx - fx * dep - fy * lat;
  SP.y = u.cy - fy * dep + fx * lat;
  return SP;
}

export function assignSlots(w: World, u: Unit, list: number[]) {
  u.grid.fill(-1);
  const cap = u.t.files * u.t.ranks;
  u.files = Math.max(2, Math.min(u.t.files, Math.ceil(list.length / u.t.ranks)));
  u.ranks = u.t.ranks;
  if (u.files * u.ranks > cap) u.files = u.t.files;
  for (let k = 0; k < list.length && k < u.files * u.ranks; k++) { u.grid[k] = list[k]; w.slot[list[k]] = k; }
}

// Close up the ranks: men step forward into the gaps left by the fallen.
function compact(w: World, u: Unit) {
  const F = u.files, R = u.ranks;
  for (let f = 0; f < F; f++) {
    let k = 0;
    for (let r = 0; r < R; r++) { const i = u.grid[r * F + f]; if (i >= 0) { u.grid[r * F + f] = -1; tmp[k++] = i; } }
    for (let r = 0; r < k; r++) { u.grid[r * F + f] = tmp[r]; w.slot[tmp[r]] = r * F + f; }
  }
  let front = 0, total = 0;
  for (let f = 0; f < F; f++) if (u.grid[f] >= 0) front++;
  for (let k = 0; k < F * R; k++) if (u.grid[k] >= 0) total++;
  if (total > 0 && front < F * 0.75 && F > 2) {
    const list: number[] = [];
    for (let k = 0; k < F * R; k++) if (u.grid[k] >= 0) list.push(u.grid[k]);
    assignSlots(w, u, list);
  }
}

function freeSlots(u: Unit) { let n = 0; for (let k = 0; k < u.files * u.ranks; k++) if (u.grid[k] < 0) n++; return n; }

export function unitTick(w: World, u: Unit) {
  if (u.state === D.U_GONE) return;
  u.thinkT -= DT;
  if (u.volleyNow > 0) u.volleyNow -= DT;
  if (u.thinkT <= 0) { u.thinkT = 0.3; think(w, u); }
  moveAnchor(w, u);
}

function think(w: World, u: Unit) {
  const T = u.t;
  // ---- gather stats ----
  let alive = 0, inForm = 0, fleeing = 0, rallying = 0, sx = 0, sy = 0, ax = 0, ay = 0, st = 0, fa = 0, am = 0, lag = 0, coh = 0, dis = 0, dn = 0;
  for (const i of u.members) {
    const a = w.act[i];
    if (a >= D.A_DEAD || a === D.A_SURRENDER) continue;
    alive++; ax += w.x[i]; ay += w.y[i];
    if (a === D.A_FLEE) { fleeing++; continue; }
    if (a === D.A_RALLY) { rallying++; continue; }
    inForm++; sx += w.x[i]; sy += w.y[i];
    st += w.stress[i] / Math.max(0.1, w.ceff[i] || w.courage[i]); fa += w.fatigue[i]; am += w.ammo[i];
    if (w.slot[i] >= 0) {
      const p = slotPos(w, u, w.slot[i], i), d = Math.hypot(p.x - w.x[i], p.y - w.y[i]);
      if (d > 3) lag++;
      coh += Math.max(0, 1 - d / (T.spacing * 2.2 + 0.8));
    }
    if ((dn++ & 1) === 0) dis += w.terrain.disorder(w.x[i], w.y[i], T.cls);
  }
  u.alive = alive; u.inForm = inForm; u.fleeing = fleeing; u.rallying = rallying;
  u.strength = alive / u.initial;
  if (inForm > 0) { u.mx = sx / inForm; u.my = sy / inForm; u.avgStress = st / inForm; u.avgFatigue = fa / inForm; u.avgAmmo = am / inForm; u.lag = lag / inForm; }
  else if (alive > 0) { u.mx = ax / alive; u.my = ay / alive; }
  const samples = Math.ceil(dn / 2) || 1;
  // fighting on two fronts breaks up a block, a pike block most of all
  const twoFronts = u.contactFlank >= 2 ? (T.cls === 'pike' ? 0.62 : 0.85) : 1;
  const cohT = inForm > 0 ? (coh / inForm) * (dis / samples) * (u.leaderless > 0 ? 0.85 : 1) * twoFronts : 0;
  u.cohesion += (cohT - u.cohesion) * 0.35;
  // how hard this block pushes in a melee: weight, depth of supporting ranks, order, breath
  const depthN = Math.min(8, inForm / Math.max(1, u.files));
  u.press = T.mass * (1 + 0.14 * depthN) * (0.4 + 0.6 * u.cohesion) * (1 - 0.4 * u.avgFatigue);
  for (let c = 0; c < D.N_CAUSES; c++) u.causes[c] *= 0.985;

  if (alive === 0) {
    if (u.state !== D.U_GONE) { u.state = D.U_GONE; if (!u.broken) w.addLog(u.side, `${u.name} has been destroyed.`, true); }
    return;
  }

  // ---- contact and engagement ----
  const engaged = w.t - u.engagedT < 1.5 && inForm > 0;
  const flanked = u.contactFlank >= 2 && u.contactFlank > u.contactFront * 0.5;
  u.contactFront *= 0.5; u.contactFlank *= 0.5;
  u.pikeBlocked = u.pikeBlocked * 0.5 + 0.5 * (u.pikeHits / Math.max(1, inForm * 3)); u.pikeHits = 0;
  for (const [k, v] of u.contactUnits) { if (v < 0.3) u.contactUnits.delete(k); else u.contactUnits.set(k, v * 0.6); }

  // nearest enemy unit (by true position, used only for local reactions)
  let nd = 1e9;
  for (const e of w.units) {
    if (e.side === u.side || e.state === D.U_GONE || e.alive === 0) continue;
    const d = Math.hypot(e.mx - u.mx, e.my - u.my) - (e.width + u.width) * 0.3;
    if (d < nd) nd = d;
  }
  u.nearestEnemyD = nd; u.enemyNear = nd < 30;

  // ---- breaking and rallying ----
  if (u.state === D.U_ROUTING) { routing(w, u); return; }
  if (u.state === D.U_SHATTERED) return;
  if (T.cls !== 'cmd' && (fleeing >= Math.max(2, alive * 0.4) || (inForm < 3 && u.initial > 8))) { rout(w, u); return; }

  // ---- leadership ----
  if (u.leaderless > 0) u.leaderless -= 0.3;
  if ((u.leader < 0 || !w.alive(u.leader)) && T.cls !== 'cmd' && u.leaderless <= 0) promote(w, u);

  u.compactT -= 0.3;
  if (u.compactT <= 0) { u.compactT = 1.5; compact(w, u); if (u.rallying > 0 && freeSlots(u) === 0 && u.files < u.t.files) widen(w, u); }

  // ---- state ----
  if (engaged) { if (u.state !== D.U_ENGAGED) u.engagedSince = w.t; u.state = D.U_ENGAGED; }
  else u.state = u.speed > 0.2 ? D.U_MOVING : D.U_READY;

  // ---- orders ----
  execOrder(w, u);

  // ---- reactions: turn to face a flank attack ----
  if (engaged && flanked && !T.mounted && u.flankFrom >= 0 && u.flankFrom !== u.order.target && w.t - u.lastFaceThreatT > 7 && u.leaderless <= 0) {
    const e = w.units[u.flankFrom];
    if (e && !e.broken && (T.cls !== 'pike' || u.contactFront < 1)) {
      u.goalFace = Math.atan2(e.my - u.my, e.mx - u.mx);
      u.lastFaceThreatT = w.t;
      if (u.order.kind === 'attack' && u.order.target !== e.id) { u.order = { kind: 'attack', target: e.id, side: u.side }; u.targetUnit = e.id; }
      w.addLog(u.side, `${u.name} turns to meet ${e.name} on its flank.`);
      if (u.leader >= 0) w.think_(u.leader, `${e.name} is in our flank. Wheel to face them!`);
    }
  }
}

function widen(w: World, u: Unit) {
  const list: number[] = [];
  for (let k = 0; k < u.files * u.ranks; k++) if (u.grid[k] >= 0) list.push(u.grid[k]);
  u.files = Math.min(u.t.files, u.files + 1);
  u.grid.fill(-1);
  for (let k = 0; k < list.length; k++) { u.grid[k] = list[k]; w.slot[list[k]] = k; }
}

function promote(w: World, u: Unit) {
  let best = -1, bs = -1;
  for (const i of u.members) {
    if (!w.alive(i) || w.act[i] === D.A_FLEE || w.act[i] === D.A_RALLY || w.act[i] === D.A_SURRENDER) continue;
    const s = w.skill[i] + w.courage[i] - (w.slot[i] >= 0 ? ((w.slot[i] / u.files) | 0) * 0.05 : 0.3);
    if (s > bs) { bs = s; best = i; }
  }
  if (best < 0) return;
  u.leader = best; w.rank[best] = D.R_OFFICER;
  const title = u.t.culture === 0 ? (u.t.cls === 'cav' ? 'Decurion' : 'Optio') : 'File-leader';
  w.names[best] = title + ' ' + w.names[best].replace(/^(Signifer|Standard-bearer) /, '');
  w.addLog(u.side, `${w.names[best]} takes command of ${u.name}.`);
  w.think_(best, 'The officer is dead. They are looking at me now.');
}

function rout(w: World, u: Unit) {
  u.routs++; u.routT = w.t;
  const tot = u.causes.reduce((a, b) => a + b, 0) || 1;
  const order = Array.from(u.causes).map((v, k) => ({ v, k })).sort((a, b) => b.v - a.v);
  u.brokeCauses = order.filter(o => o.v / tot > 0.12).slice(0, 3).map(o => D.CAUSE_NAMES[o.k]);
  const shattered = u.routs >= 2 || u.strength < 0.3;
  u.state = shattered ? D.U_SHATTERED : D.U_ROUTING;
  const homeY = u.side === 0 ? MAP_H - 14 : 14;
  u.rallyX = Math.max(20, Math.min(MAP_W - 20, u.mx));
  u.rallyY = u.side === 0 ? Math.min(homeY, u.my + 75) : Math.max(homeY, u.my - 75);
  const why = u.brokeCauses.length ? u.brokeCauses.join(', ') : 'panic';
  w.addLog(u.side, `${u.name} ${shattered ? 'is shattered and flees the field' : 'breaks and runs'}: ${why}.`, true);
  for (const i of u.members) {
    if (!w.alive(i) || w.act[i] === D.A_FLEE || w.act[i] === D.A_SURRENDER) continue;
    w.addStress(i, 0.35, D.C_ROUT);
    w.flee(i, u, 'The whole unit is running. I ran with them.');
  }
  u.grid.fill(-1);
  w.sound('roar', u.mx, u.my, 2);
  // the news spreads to neighbouring units
  for (const o of w.units) {
    if (o === u || o.broken) continue;
    const d = Math.hypot(o.mx - u.mx, o.my - u.my);
    if (d > 40) continue;
    const minor = D.lightTroops(u.t.cls) && !D.lightTroops(o.t.cls);   // light troops running is no great news
    const v = (o.side === u.side ? 0.05 : -0.05) * (minor ? 0.25 : 1);
    for (const i of o.members) if (w.alive(i)) { if (v > 0) w.addStress(i, v, D.C_ROUT); else w.stress[i] = Math.max(0, w.stress[i] + v); }
  }
}

function routing(w: World, u: Unit) {
  if (w.t - u.routT < 10) return;
  // gather at the rally point once nobody is chasing
  let threat = false;
  for (const e of w.units) if (e.side !== u.side && !e.broken && e.alive > 0 && Math.hypot(e.mx - u.rallyX, e.my - u.rallyY) < 50) threat = true;
  if (threat) return;
  const list: number[] = [];
  for (const i of u.members) if (w.act[i] === D.A_RALLY && Math.hypot(w.x[i] - u.rallyX, w.y[i] - u.rallyY) < 18) list.push(i);
  if (list.length >= Math.max(4, u.alive * 0.45)) {
    u.state = D.U_READY;
    u.cx = u.rallyX; u.cy = u.rallyY;
    u.face = u.side === 0 ? -Math.PI / 2 : Math.PI / 2; u.goalFace = u.face;
    // Sort so the bravest stand in front
    list.sort((a, b) => w.courage[b] - w.courage[a]);
    assignSlots(w, u, list);
    for (const i of list) { w.act[i] = D.A_FORM; w.stress[i] *= 0.6; w.think_(i, 'We formed up again on the standard.'); }
    u.cohesion = 0.4; u.order = { kind: 'hold', side: u.side }; u.path = []; u.targetUnit = -1;
    for (let c = 0; c < D.N_CAUSES; c++) u.causes[c] *= 0.4;
    w.addLog(u.side, `${u.name} has rallied with ${list.length} men.`, true);
  }
}

// ---------------- carrying out orders ----------------
function setPath(w: World, u: Unit, x: number, y: number, direct = false) {
  x = Math.max(4, Math.min(MAP_W - 4, x)); y = Math.max(4, Math.min(MAP_H - 4, y));
  const last = u.path.length ? u.path[u.path.length - 1] : null;
  if (last && Math.hypot(last.x - x, last.y - y) < 3 && w.t - u.pathT < 6) return;
  const d = Math.hypot(x - u.cx, y - u.cy);
  if (direct || d < 40) {
    // straight line unless water or (for pikes) bad ground is in the way
    let clear = true;
    const steps = Math.ceil(d / 3);
    for (let s = 1; s < steps; s++) { const px = u.cx + (x - u.cx) * s / steps, py = u.cy + (y - u.cy) * s / steps; if (!w.terrain.passable(px, py)) { clear = false; break; } }
    if (clear) { u.path = [{ x, y }]; u.pathI = 0; u.pathT = w.t; return; }
  }
  u.path = w.terrain.findPath(u.cx, u.cy, x, y, u.t.cls); u.pathI = 0; u.pathT = w.t;
}

function nearestMemberDist(w: World, e: Unit, x: number, y: number): number {
  let b = 1e9;
  for (const j of e.members) {
    const a = w.act[j]; if (a >= D.A_DEAD || a === D.A_SURRENDER || a === D.A_FLEE) continue;
    const d = (w.x[j] - x) ** 2 + (w.y[j] - y) ** 2; if (d < b) b = d;
  }
  return Math.sqrt(b);
}

function execOrder(w: World, u: Unit) {
  const o = u.order, T = u.t;
  u.fireOk = false; u.halt = false; u.charging = false;
  if (u.recoilT > 0) {
    u.recoilT -= 0.3; u.pace = T.run;
    if (u.recoilT <= 0) { u.balked = false; u.engagedSince = w.t; }
    return;
  }
  switch (o.kind) {
    case 'hold': holdOrder(w, u); break;
    case 'move': case 'withdraw': {
      const tx = o.x ?? u.cx, ty = o.y ?? u.cy;
      const d = Math.hypot(tx - u.cx, ty - u.cy);
      if (d < 2.5) { u.path = []; u.goalFace = o.face ?? u.goalFace; holdOrder(w, u); break; }
      setPath(w, u, tx, ty);
      u.pace = o.run ? T.run * 0.85 : T.walk;
      u.goalFace = o.face ?? u.goalFace;
      u.backStep = o.kind === 'withdraw' && d < 30;
      break;
    }
    case 'attack': attackOrder(w, u); break;
    case 'skirmish': skirmishOrder(w, u); break;
    case 'pursue': {
      const e = w.units[o.target ?? -1];
      u.pursueT += 0.3;
      if (!e || e.state === D.U_GONE || e.alive === 0 || u.pursueT > (T.mounted ? 25 : 10) || (!e.broken && e.state !== D.U_ROUTING)) {
        u.order = { kind: 'hold', side: u.side }; u.path = []; break;
      }
      setPath(w, u, e.mx, e.my, true); u.pace = T.mounted ? T.run : T.run * 0.8; u.goalFace = Math.atan2(e.my - u.cy, e.mx - u.cx);
      break;
    }
  }
}

function holdOrder(w: World, u: Unit) {
  u.halt = true; u.path = [];
  // ranged troops shoot at whatever they can reach
  if (u.t.ranged && u.avgAmmo > 0.3 && u.t.cls !== 'heavy') {
    const e = pickMissileTarget(w, u);
    if (e) { u.targetUnit = e.id; fireControl(w, u); u.goalFace = Math.atan2(e.my - u.my, e.mx - u.mx); }
  }
  // turn to face an enemy coming from the side
  if (u.state !== D.U_ENGAGED && w.t - u.lastFaceThreatT > 5) {
    let best: Unit | null = null, bd = 75;
    for (const e of w.units) {
      if (e.side === u.side || e.broken || e.alive === 0 || !e.visible[u.side]) continue;
      const d = Math.hypot(e.mx - u.mx, e.my - u.my); if (d < bd) { bd = d; best = e; }
    }
    if (best) {
      const ang = Math.atan2(best.my - u.my, best.mx - u.mx);
      let df = ang - u.face; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      if (Math.abs(df) > 0.9 && (u.t.cls !== 'pike' || bd < 50)) { u.goalFace = ang; u.lastFaceThreatT = w.t; }
    }
  }
}

function pickMissileTarget(w: World, u: Unit): Unit | null {
  const R = u.t.ranged!; let best: Unit | null = null, bs = -1e9;
  for (const e of w.units) {
    if (e.side === u.side || e.state === D.U_GONE || e.alive === 0 || !e.visible[u.side]) continue;
    const d = Math.hypot(e.mx - u.mx, e.my - u.my);
    if (d > R.range * 0.95) continue;
    if (inMeleeWithFriends(w, e, u.side)) continue;       // fire discipline: never shoot into a melee
    const s = -d + (e.t.cls === 'pike' ? 25 : 0) + (e.t.mounted ? 15 : 0) + (u.targetUnit === e.id ? 20 : 0);
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

function inMeleeWithFriends(w: World, e: Unit, side: number): boolean {
  for (const k of e.contactUnits.keys()) if (w.units[k].side === side) return true;
  return false;
}

function fireControl(w: World, u: Unit) {
  u.fireOk = true;
  const R = u.t.ranged!;
  if (R.volley && R.kind === D.K_ARROW) {
    u.volleyT -= 0.3;
    if (u.volleyT <= 0) {
      u.volleyT = R.interval; u.volleyNow = 1.3;
      w.sound('volley', u.mx, u.my);
      if (u.leader >= 0 && w.alive(u.leader)) w.think_(u.leader, `Draw! Loose! Volley at ${w.units[u.targetUnit].name}.`);
    }
  }
}

function attackOrder(w: World, u: Unit) {
  const o = u.order, T = u.t;
  const e = w.units[o.target ?? -1];
  if (!e || e.state === D.U_GONE || e.alive === 0) { u.order = { kind: 'hold', side: u.side }; u.path = []; holdOrder(w, u); return; }
  if (e.broken) {
    // the enemy runs: horsemen and eager men chase, disciplined foot halt
    if (T.mounted || w.rng.chance(0.4 * (1 - T.discipline))) {
      u.order = { kind: 'pursue', target: e.id, side: u.side }; u.pursueT = 0;
      if (u.leader >= 0) w.think_(u.leader, `${e.name} is running. After them!`);
    } else {
      u.order = { kind: 'hold', side: u.side }; u.path = [];
      if (u.leader >= 0) w.think_(u.leader, `${e.name} broke. Hold the line, do not chase.`);
    }
    return;
  }
  // where do we believe the target is?
  let tx = e.mx, ty = e.my, tf = e.face;
  const close = Math.hypot(e.mx - u.mx, e.my - u.my) < 45;
  if (!e.visible[u.side] && !close) {
    const b = w.generals[u.side].beliefs.get(e.id);
    if (b) { tx = b.x; ty = b.y; tf = b.face; }
  }
  const dE = nearestMemberDist(w, e, u.cx, u.cy);
  let approach = o.approach ?? 'front';
  if (u.leaderless > 0) approach = 'front';

  // cavalry will not ride onto a braced, unbroken wall of spears
  const tfx = Math.cos(tf), tfy = Math.sin(tf), trx = -tfy, tryy = tfx;
  const relx = u.mx - tx, rely = u.my - ty, rl = Math.hypot(relx, rely) || 1;
  const inFront = (relx * tfx + rely * tfy) / rl;
  if (T.mounted && e.t.brace && e.cohesion > 0.5 && approach === 'front' && inFront > 0.45 && dE < 36 && !u.balked) {
    u.balked = true; o.approach = approach = 'flank';
    w.addLog(u.side, `${u.name}: the horses balk at the ${e.t.plural.toLowerCase()}. Swinging round to the flank.`);
    if (u.leader >= 0) w.think_(u.leader, 'The horses will not face those points. Round the flank!');
  }
  // cavalry stuck in a static melee pulls back to charge again
  if (T.mounted && u.state === D.U_ENGAGED && w.t - (u.engagedSince ?? w.t) > 9 && !e.broken && (e.t.brace || u.avgStress > 0.55)) {
    const away = Math.atan2(u.my - ty, u.mx - tx);
    u.recoilT = 7; u.path = [{ x: Math.max(8, Math.min(MAP_W - 8, u.cx + Math.cos(away) * 45)), y: Math.max(8, Math.min(MAP_H - 8, u.cy + Math.sin(away) * 45)) }]; u.pathI = 0;
    u.pace = T.run; u.goalFace = away;
    if (u.leader >= 0) w.think_(u.leader, 'We are stuck. Pull back, re-form, charge again.');
    return;
  }

  const halfW = e.width / 2 + 2, halfD = e.depth / 2 + 1;
  let gx: number, gy: number, gface: number;
  const gap = T.cls === 'pike' ? 3 : T.mounted ? 1.5 : 0.8;
  // centre of the target block
  const ccx = tx - tfx * e.depth / 2, ccy = ty - tfy * e.depth / 2;
  if (approach === 'front') {
    gx = tx + tfx * gap; gy = ty + tfy * gap; gface = tf + Math.PI;
  } else {
    const sideSign = ((u.mx - ccx) * trx + (u.my - ccy) * tryy) >= 0 ? 1 : -1;
    if (approach === 'flank') {
      gx = ccx + trx * sideSign * (halfW + gap + u.depth * 0.1); gy = ccy + tryy * sideSign * (halfW + gap);
    } else {
      gx = ccx - tfx * (halfD + gap); gy = ccy - tfy * (halfD + gap);
    }
    gface = Math.atan2(ccy - gy, ccx - gx);
    // swing wide if we are still in front of them
    if (inFront > 0.2 && dE < 70) {
      const wx = ccx + trx * sideSign * (halfW + 28) + (approach === 'rear' ? -tfx * (halfD + 20) : tfx * 5);
      const wy = ccy + tryy * sideSign * (halfW + 28) + (approach === 'rear' ? -tfy * (halfD + 20) : tfy * 5);
      if (Math.hypot(wx - u.cx, wy - u.cy) > 6) { gx = wx; gy = wy; gface = Math.atan2(ccy - wy, ccx - wx); }
    }
  }
  u.goalFace = gface;
  if (!T.mounted && T.cls !== 'pike' && e.t.cls === 'pike' && approach === 'front') {
    const wallUp = e.cohesion > 0.68 && e.contactFlank < 2;
    if (wallUp && u.pikeBlocked > 0.2) {
      if (!u.givingGround) {
        u.givingGround = true;
        if (u.leader >= 0) w.think_(u.leader, 'The points are too thick. Give ground step by step, keep the line, wait for a gap.');
        w.addLog(u.side, `${u.name} gives ground slowly before the pikes of ${e.name}.`);
      }
      const back = gface + Math.PI;
      u.path = [{ x: u.cx + Math.cos(back) * 4, y: u.cy + Math.sin(back) * 4 }]; u.pathI = 0;
      u.pace = 0.5; u.backStep = true; u.targetUnit = e.id;
      return;
    }
    if (u.givingGround && !wallUp) {
      u.givingGround = false;
      if (u.leader >= 0) w.think_(u.leader, `Their ranks are ragged. Inside the points, now!`);
      w.addLog(u.side, `${e.name} has lost its order. ${u.name} pushes in among the pikes.`, true);
    }
  }
  const chargeDist = T.mounted ? 42 : 20;
  const contactDist = T.cls === 'pike' ? 4.2 : T.mounted ? 2.2 : 1.8;
  if (dE < contactDist) {
    u.halt = true; u.path = []; u.charging = false;
    u.goalFace = Math.atan2(ccy - u.cy, ccx - u.cx);
  } else {
    setPath(w, u, gx, gy, dE < 80);
    if (dE < chargeDist && u.cohesion > 0.3) {
      if (!u.chargeT || w.t - u.chargeT > 20) {
        u.chargeT = w.t; w.sound(T.mounted ? 'gallop' : 'roar', u.mx, u.my, T.mounted ? 1 : 0.6);
        if (u.leader >= 0) w.think_(u.leader, T.mounted ? 'Charge!' : `At them! Charge ${e.name}!`);
      }
      u.charging = true; u.pace = T.mounted ? T.chargeSpd : T.run * 0.9;
    } else u.pace = T.mounted ? T.run * 0.8 : T.walk;
  }
  // pila: one volley just before contact
  if (T.ranged && T.ranged.kind === D.K_PILUM && !u.pilaDone && dE < 17 && dE > 5) {
    u.pilaDone = true; u.targetUnit = e.id; u.volleyNow = 1.4; u.pilaWindow = w.t + 1.5;
    w.sound('volley', u.mx, u.my, 0.6);
    if (u.leader >= 0) w.think_(u.leader, 'Pila! Throw!');
  }
  if (u.pilaWindow && w.t < u.pilaWindow) { u.fireOk = true; u.targetUnit = e.id; }
  else u.targetUnit = e.id;
}

function skirmishOrder(w: World, u: Unit) {
  const T = u.t, R = T.ranged;
  if (!R) { u.order = { kind: 'attack', target: u.order.target, side: u.side }; return; }
  let e = w.units[u.order.target ?? -1];
  if (!e || e.broken || e.alive === 0 || inMeleeWithFriends(w, e, u.side) || (!e.visible[u.side] && Math.hypot(e.mx - u.mx, e.my - u.my) > R.range)) {
    const alt = pickMissileTarget(w, u);
    if (alt) { e = alt; u.order.target = alt.id; }
  }
  // threatened by heavy troops or horse? fall back toward our own lines
  let threat: Unit | null = null, td = 1e9;
  for (const o of w.units) {
    if (o.side === u.side || o.broken || o.alive === 0) continue;
    if (o.t.cls === 'skirm' || o.t.cls === 'archer') continue;
    const d = Math.hypot(o.mx - u.mx, o.my - u.my);
    const lim = o.t.mounted ? 55 : R.kind === D.K_ARROW ? 42 : 32;
    if (d < lim && d < td) { td = d; threat = o; }
  }
  if (threat) {
    const homeY = u.side === 0 ? MAP_H - 10 : 10;
    const ax = u.mx - threat.mx, ay = u.my - threat.my, al = Math.hypot(ax, ay) || 1;
    const bx = ax / al * 0.6, by = ay / al * 0.6 + (homeY > u.my ? 0.8 : -0.8);
    const bl = Math.hypot(bx, by) || 1;
    setPath(w, u, u.cx + bx / bl * 30, u.cy + by / bl * 30, true);
    u.pace = T.run * 0.85;
    if (w.t - (u.fallbackT ?? -99) > 10) {
      u.fallbackT = w.t;
      if (u.leader >= 0) w.think_(u.leader, `${threat.name} is coming for us. Fall back!`);
    }
    if (R.kind === D.K_ARROW && u.avgAmmo > 0.5 && e && !e.broken) { u.targetUnit = e.id; fireControl(w, u); }
    return;
  }
  if (!e || e.broken || e.alive === 0) { holdOrder(w, u); return; }
  if (u.avgAmmo < 0.4) { holdOrder(w, u); return; }
  const dx = e.mx - u.mx, dy = e.my - u.my, d = Math.hypot(dx, dy) - e.depth / 2;
  u.targetUnit = e.id;
  u.goalFace = Math.atan2(dy, dx);
  if (d > R.range * 0.85) {
    const want = R.range * 0.7;
    setPath(w, u, e.mx - dx / (d || 1) * want, e.my - dy / (d || 1) * want, true);
    u.pace = T.cls === 'skirm' ? T.run * 0.6 : T.walk;
    if (d < R.range) fireControl(w, u);
  } else if (d < R.range * 0.45 && R.range > 40) {
    setPath(w, u, u.cx - dx / (d || 1) * 15, u.cy - dy / (d || 1) * 15, true); u.pace = T.walk; u.backStep = true;
  } else {
    u.halt = true; u.path = [];
    fireControl(w, u);
  }
}

// ---------------- moving the formation ----------------
function moveAnchor(w: World, u: Unit) {
  if (u.broken || u.state === D.U_RALLYING) { u.speed = 0; return; }
  const T = u.t;
  const turnRate = Math.max(0.12, Math.min(1.1, (T.mounted ? 1.4 : 0.9) * 6 / Math.max(4, u.files * T.spacing / 1.6))) * DT;
  let wantFace = u.goalFace;
  let sp = 0;
  if (!u.halt && u.path.length && u.pathI < u.path.length) {
    const wp = u.path[u.pathI];
    const dx = wp.x - u.cx, dy = wp.y - u.cy, d = Math.hypot(dx, dy);
    if (d < 1.2) { u.pathI++; }
    else {
      let rem = d;
      for (let k = u.pathI; k < u.path.length - 1; k++) rem += Math.hypot(u.path[k + 1].x - u.path[k].x, u.path[k + 1].y - u.path[k].y);
      sp = u.pace || T.walk;
      if (u.lag > 0.4) sp *= 0.3; else if (u.lag > 0.22) sp *= 0.65;
      sp *= w.terrain.speedMul(u.cx, u.cy, T.mounted) * (1 - 0.3 * u.avgFatigue);
      if (!u.backStep && (rem > 14 || u.charging)) wantFace = Math.atan2(dy, dx);
      if (u.backStep) sp *= 0.55;
      let df = wantFace - u.face; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
      if (Math.abs(df) > 0.7 && !u.charging) sp *= 0.25;
      const step = Math.min(d, sp * DT);
      u.cx += dx / d * step; u.cy += dy / d * step;
    }
  } else if (u.pathI >= u.path.length) u.backStep = false;
  u.speed = sp;
  let df = wantFace - u.face; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
  u.face += Math.max(-turnRate, Math.min(turnRate, df));
  // an engaged block drifts with the press of bodies instead of its own anchor
  if (u.state === D.U_ENGAGED && u.inForm > 0) {
    let fx = 0, fy = 0, c = 0;
    for (let f = 0; f < u.files; f++) {
      const i = u.grid[f]; if (i < 0) continue;
      const p = slotPos(w, u, f, i); fx += w.x[i] - p.x; fy += w.y[i] - p.y; c++;
    }
    if (c > 0) { u.cx += (fx / c) * 0.08; u.cy += (fy / c) * 0.08; }
  }
  u.cx = Math.max(2, Math.min(MAP_W - 2, u.cx)); u.cy = Math.max(2, Math.min(MAP_H - 2, u.cy));
}
