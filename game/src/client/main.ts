// The page: starts the simulation in a Web Worker, draws it, and turns clicks into orders.
import { Host, StartCfg } from '../sim/host';
import * as D from '../sim/data';
import { TYPES, MAP_KINDS, MAP_KIND_NAMES, MAP_W, MAP_H } from '../sim/data';
import { hashSeed, seedWord } from '../sim/rng';
import { DEPLOY } from '../sim/terrain';
import { Renderer, Static, Snap, UN } from './render';
import { BattleAudio } from './audio';
import * as UI from './ui';

declare const __WORKER_SRC__: string;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------- link to the simulation ----------------
class Link {
  private worker: Worker | null = null;
  private host: Host | null = null;
  private heard = false;
  private pending: any = null;
  constructor(private onMsg: (m: any) => void) {
    try {
      const url = URL.createObjectURL(new Blob([__WORKER_SRC__], { type: 'text/javascript' }));
      this.worker = new Worker(url);
      this.worker.onmessage = e => { this.heard = true; this.onMsg(e.data); };
      this.worker.onerror = () => { if (!this.heard) this.fallback(); };
    } catch (e) { this.fallback(); }
  }
  private fallback() {
    if (this.host) return;
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* ignore */ } }
    this.worker = null;
    this.host = new Host(m => setTimeout(() => this.onMsg(m), 0), () => performance.now());
    if (this.pending) this.host.handle(this.pending);
  }
  send(m: any) {
    if (m.type === 'start') this.pending = m;
    if (this.worker) this.worker.postMessage(m); else if (this.host) this.host.handle(m);
  }
}

// ---------------- state ----------------
const cv = $<HTMLCanvasElement>('cv');
const R = new Renderer(cv);
const audio = new BattleAudio();
let st: Static | null = null;
let cur: Snap | null = null;
let match = D.MATCHUPS[0];
let cfg: StartCfg = { seed: 1, kind: 'plain', player: -1, couriers: true, speed: 1, cultures: match.cultures };
let seedText = '';
let player = -1;
let phase = 'battle';
let ended = false;
let speed = 1, paused = false;
let follow = false;
let orderMode: '' | 'move' | 'attack' | 'charge' = '';
let gens: UI.GenState[] = [];
let log: { t: number; side: number; s: string; key: boolean }[] = [];
let tab = 'inspect';
let lastPanel = 0;
let dirtyPanel = true;
let inMenu = true;
let lastReport: any = null;
let lastPhase = '';

const link = new Link(onMsg);

function onMsg(m: any) {
  if (m.type === 'static') {
    st = m as Static; R.setStatic(st); R.fit();
    player = m.player; ended = false; gens = []; log = []; cur = null;
    R.selUnit = R.selAgent = R.hoverUnit = -1; follow = false; orderMode = '';
    R.opts.view = player >= 0 ? player : +$<HTMLSelectElement>('view').value;
    if (player >= 0) $<HTMLSelectElement>('view').value = String(player);
    $<HTMLSelectElement>('view').disabled = player >= 0;
    R.deployZone = null;
    dirtyPanel = true;
    sideLabels();
    updateHeader();
  } else if (m.type === 'snap') {
    const s = m as Snap;
    cur = s; R.pushSnap(s, performance.now());
    phase = s.phase;
    if (phase !== lastPhase) { lastPhase = phase; onPhase(); }
    for (let k = 0; k < s.gen.length; k++) {
      const g = s.gen[k];
      if (!gens[k]) gens[k] = { phase: g.phase, intent: g.intent, dead: g.dead, active: g.active, notes: [] };
      const G = gens[k]; G.phase = g.phase; G.intent = g.intent; G.dead = g.dead; G.active = g.active;
      if (g.notes.length) { G.notes.push(...g.notes); if (G.notes.length > 60) G.notes.splice(0, G.notes.length - 60); }
    }
    if (s.log.length) {
      log.push(...s.log); if (log.length > 400) log.splice(0, log.length - 400);
      if (tab === 'log') dirtyPanel = true;
    }
    if (!inMenu) for (const e of s.ev) if (e.k === 'snd') audio.event(e.s, e.x, e.y, e.n, R.cam, R.W);
    if (s.insA || s.insU) dirtyPanel = true;
    if (tab === 'generals') dirtyPanel = true;
    $('clock').textContent = UI.clock(s.t);
    updateBalance();
  } else if (m.type === 'end') {
    ended = true; lastReport = m.report;
    if (!inMenu) { audio.ui('horn', 0.6); setTimeout(showReport, 1200); }
  }
}

function onPhase() {
  const deploy = phase === 'deploy' && player >= 0;
  R.deployZone = deploy ? DEPLOY[player] : null;
  $('banner').hidden = !deploy;
  updateOrders();
  dirtyPanel = true;
}

function start(c: StartCfg) {
  cfg = c;
  link.send({ type: 'start', cfg: c });
  speed = c.speed; paused = false; updateSpeedUI();
  if (c.player < 0 && !inMenu) audio.ui('horn', 0.5);
}

// ---------------- header, balance, orders ----------------
const cultureOf = (side: number) => D.CULTURES[(st ? st.cultures : cfg.cultures)[side]];
function updateHeader() {
  const kind = st ? MAP_KIND_NAMES[st.kind] || st.kind : '';
  const mode = player < 0 ? 'Watching the AI' : `You command ${cultureOf(player).name}`;
  $('sub').textContent = `${cultureOf(0).name} against ${cultureOf(1).name} · ${mode} · ${kind} · seed ${seedText || cfg.seed}`;
}
// names in the header controls follow the armies on the table
function sideLabels() {
  for (let s = 0; s < 2; s++) {
    const c = cultureOf(s);
    $(`bn${s}`).textContent = c.name; $(`v${s}`).textContent = `What ${c.name} knows`; $(`o${s}`).textContent = `${c.adj} threat map`;
  }
}

function updateBalance() {
  if (!st || !cur) return;
  const tot = [0, 0], up = [0, 0];
  for (const u of st.units) {
    const o = u.id * UN; tot[u.side] += u.initial;
    const state = cur.un[o + 3];
    if (state < D.U_ROUTING || state === D.U_RALLYING) up[u.side] += cur.un[o + 18];
  }
  for (let s = 0; s < 2; s++) {
    const v = tot[s] ? up[s] / tot[s] : 0;
    ($(`bal${s}`) as HTMLElement).style.width = `${v * 100}%`;
    $(`balv${s}`).textContent = `${Math.round(v * 100)}%`;
  }
}

function ownSelected() {
  return player >= 0 && R.selUnit >= 0 && st !== null && st.units[R.selUnit].side === player;
}

function updateOrders() {
  const show = player >= 0 && phase === 'battle' && !ended && ownSelected() && unitAlive(R.selUnit);
  $('orders').hidden = !show;
  if (!show) { setOrderMode(''); return; }
  const T = TYPES[st!.units[R.selUnit].ti];
  $('oAttack').textContent = T.gun ? 'Target…' : T.cls === 'line' ? 'Fire on…' : T.mounted ? 'Charge…' : T.ranged && T.ranged.range > 20 ? 'Shoot at…' : 'Attack…';
  $('oDrill').hidden = !T.forms;
  if (T.forms && cur) {
    const f = cur.un[R.selUnit * UN + 20];
    for (const id of ['oLine', 'oColumn', 'oSquare']) $(id).setAttribute('aria-pressed', String(+$(id).dataset.form! === f));
  }
  $('oEta').textContent = courierEta(R.selUnit);
}

function unitAlive(uid: number) {
  if (!cur) return false;
  const o = uid * UN; return cur.un[o + 18] > 0 && cur.un[o + 3] !== D.U_GONE;
}

function courierEta(uid: number) {
  if (!st || !cur || player < 0) return '';
  if (!cfg.couriers) return 'Orders arrive instantly (couriers are off).';
  const cmd = st.units.find(u => u.side === player && TYPES[u.ti].cls === 'cmd');
  if (!cmd || !unitAlive(cmd.id)) return 'Your general has fallen. Orders arrive as officers relay them.';
  if (cmd.id === uid) return 'Your general\'s own guard: orders are instant.';
  const a = cmd.id * UN, b = uid * UN;
  const d = Math.hypot(cur.un[a + 6] - cur.un[b + 6], cur.un[a + 7] - cur.un[b + 7]);
  if (d < 30) return 'Within shouting distance of your general: orders are instant.';
  return `A courier needs about ${Math.round(d / 9.5)} s to reach them.`;
}

function setOrderMode(m: '' | 'move' | 'attack' | 'charge') {
  orderMode = m;
  $('oMove').setAttribute('aria-pressed', String(m === 'move'));
  $('oAttack').setAttribute('aria-pressed', String(m === 'attack'));
  $('oCharge').setAttribute('aria-pressed', String(m === 'charge'));
  cv.style.cursor = m ? 'crosshair' : '';
  $('hint').textContent = m === 'move' ? 'Click the table where they should go.' : m === 'attack' ? 'Click the enemy unit to attack.' : m === 'charge' ? 'Click the enemy unit to charge with the bayonet.' : '';
  $('hint').hidden = !m;
}

function issue(order: any) {
  if (R.selUnit < 0) return;
  link.send({ type: 'order', unit: R.selUnit, order });
  audio.ui('tick');
  setOrderMode('');
  dirtyPanel = true;
}

function moveOrder(x: number, y: number, face?: number) {
  if (face === undefined) face = player === 0 ? -Math.PI / 2 : Math.PI / 2;
  issue({ kind: 'move', x: clamp(x, 6, MAP_W - 6), y: clamp(y, 6, MAP_H - 6), face });
}
function attackOrder(target: number, charge = false) {
  const T = TYPES[st!.units[R.selUnit].ti];
  const skirm = T.ranged && T.ranged.range > 20 && T.cls !== 'heavy' && T.cls !== 'line' && !T.gun;
  issue({ kind: skirm ? 'skirmish' : 'attack', target, charge: charge || undefined });
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------------- selection and panel ----------------
function select(agent: number, unit: number) {
  R.selAgent = agent; R.selUnit = unit;
  if (agent < 0) follow = false;
  link.send({ type: 'inspect', agent, unit });
  if (tab !== 'inspect') setTab('inspect');
  dirtyPanel = true;
  updateOrders();
  openSheet();
}

function setTab(t: string) {
  tab = t;
  document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  for (const id of ['inspect', 'generals', 'log']) $(`tab-${id}`).hidden = id !== t;
  dirtyPanel = true;
}

function renderPanel() {
  if (!cur) return;
  if (tab === 'inspect') {
    let html = '';
    const own = st && R.selUnit >= 0 ? st.units[R.selUnit].side === player : false;
    if (R.selAgent >= 0 && cur.insA) html += UI.agentHTML(cur.insA, cur.t, follow);
    if (R.selUnit >= 0 && cur.insU) html += UI.unitHTML(cur.insU, player >= 0, own, courierEta(R.selUnit));
    if (!html) html = UI.emptyInspector(player >= 0, st ? st.cultures : cfg.cultures);
    $('tab-inspect').innerHTML = html;
  } else if (tab === 'generals') {
    $('tab-generals').innerHTML = UI.generalsHTML(gens, cur.t, player, ended, st ? st.cultures : cfg.cultures);
  } else {
    $('tab-log').innerHTML = UI.logHTML(log, ended ? -1 : player);
  }
}

// ---------------- the frame loop ----------------
function frame(now: number) {
  if (follow && R.selAgent >= 0 && cur && cur.insA) {
    const o = R.selAgent * 7;
    R.cam.x += (cur.ag[o] - R.cam.x) * 0.12; R.cam.y += (cur.ag[o + 1] - R.cam.y) * 0.12;
  }
  keyPan();
  R.frame(now);
  audio.update(R.cam.z, paused || inMenu);
  if (dirtyPanel && now - lastPanel > 250) { lastPanel = now; dirtyPanel = false; renderPanel(); if (player >= 0) updateOrders(); }
  requestAnimationFrame(frame);
}

// ---------------- input on the table ----------------
interface Ptr { id: number; x: number; y: number; x0: number; y0: number; btn: number }
const ptrs = new Map<number, Ptr>();
let dragUnit = -1, dragLast = 0, panning = false, pinch0 = 0, pinchZ = 0, moved = false, rightDown: { x: number; y: number; target: number } | null = null;

function local(e: PointerEvent | WheelEvent) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const p = local(e);
  ptrs.set(e.pointerId, { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, btn: e.button });
  moved = false;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchZ = R.cam.z; dragUnit = -1; return;
  }
  if (e.button === 2) {
    if (player >= 0 && phase === 'battle' && ownSelected()) {
      const w = R.toWorld(p.x, p.y), hit = R.pick(p.x, p.y);
      const target = hit.unit >= 0 && st!.units[hit.unit].side !== player ? hit.unit : -1;
      rightDown = { x: w.x, y: w.y, target };
    }
    return;
  }
  // deploying: grab one of your own units
  if (phase === 'deploy' && player >= 0) {
    const hit = R.pick(p.x, p.y);
    if (hit.unit >= 0 && st!.units[hit.unit].side === player) { dragUnit = hit.unit; R.selUnit = hit.unit; return; }
  }
});
cv.addEventListener('pointermove', e => {
  const p = local(e);
  const P = ptrs.get(e.pointerId);
  if (!P) {
    if (e.pointerType === 'mouse') { const h = R.pick(p.x, p.y); R.hoverUnit = h.unit; R.targetHint = (orderMode === 'attack' || orderMode === 'charge') && h.unit >= 0 && st && st.units[h.unit].side !== player ? h.unit : -1; }
    return;
  }
  const dx = p.x - P.x, dy = p.y - P.y; P.x = p.x; P.y = p.y;
  if (Math.hypot(p.x - P.x0, p.y - P.y0) > 6) moved = true;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    zoomAt(mid.x, mid.y, (pinchZ * d / Math.max(1, pinch0)) / R.cam.z);
    R.cam.x -= dx / 2 / R.cam.z; R.cam.y -= dy / 2 / R.cam.z; R.clampCam();
    return;
  }
  if (P.btn === 2) {
    if (rightDown) { const w = R.toWorld(p.x, p.y); R.dragFace = Math.hypot(w.x - rightDown.x, w.y - rightDown.y) > 4 && rightDown.target < 0 ? { x0: rightDown.x, y0: rightDown.y, x1: w.x, y1: w.y } : null; }
    return;
  }
  if (dragUnit >= 0) {
    const now = performance.now();
    if (now - dragLast > 60) { dragLast = now; const w = R.toWorld(p.x, p.y); link.send({ type: 'deploy', unit: dragUnit, x: w.x, y: w.y }); }
    return;
  }
  if (moved) { panning = true; follow = false; R.cam.x -= dx / R.cam.z; R.cam.y -= dy / R.cam.z; R.clampCam(); }
});
function endPtr(e: PointerEvent) {
  const P = ptrs.get(e.pointerId); if (!P) return;
  ptrs.delete(e.pointerId);
  const p = local(e);
  if (ptrs.size > 0) return;
  if (P.btn === 2) {
    if (rightDown) {
      if (rightDown.target >= 0) attackOrder(rightDown.target);
      else { const d = R.dragFace; moveOrder(rightDown.x, rightDown.y, d ? Math.atan2(d.y1 - d.y0, d.x1 - d.x0) : undefined); }
    }
    rightDown = null; R.dragFace = null; return;
  }
  if (dragUnit >= 0) {
    const w = R.toWorld(p.x, p.y);
    link.send({ type: 'deploy', unit: dragUnit, x: w.x, y: w.y }); audio.ui('place');
    select(-1, dragUnit); dragUnit = -1; return;
  }
  if (panning || moved) { panning = false; return; }
  click(p.x, p.y);
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); dragUnit = -1; panning = false; rightDown = null; R.dragFace = null; });

function click(x: number, y: number) {
  const hit = R.pick(x, y);
  if (orderMode === 'move') { const w = R.toWorld(x, y); moveOrder(w.x, w.y); return; }
  if (orderMode === 'attack' || orderMode === 'charge') {
    if (hit.unit >= 0 && st!.units[hit.unit].side !== player) attackOrder(hit.unit, orderMode === 'charge');
    return;
  }
  if (hit.agent < 0 && hit.unit < 0) { select(-1, -1); return; }
  select(hit.agent, hit.unit);
}

cv.addEventListener('wheel', e => {
  e.preventDefault();
  const p = local(e);
  zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)));
}, { passive: false });

function zoomAt(sx: number, sy: number, f: number) {
  const before = R.toWorld(sx, sy);
  R.cam.z *= f; R.clampCam();
  const after = R.toWorld(sx, sy);
  R.cam.x += before.x - after.x; R.cam.y += before.y - after.y; R.clampCam();
}

const keys = new Set<string>();
function keyPan() {
  const s = 9 / R.cam.z;
  if (keys.has('ArrowLeft') || keys.has('a')) R.cam.x -= s;
  if (keys.has('ArrowRight') || keys.has('d')) R.cam.x += s;
  if (keys.has('ArrowUp') || keys.has('w')) R.cam.y -= s;
  if (keys.has('ArrowDown') || keys.has('s')) R.cam.y += s;
  if (keys.size) R.clampCam();
}
window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).closest('input,select,textarea')) return;
  if (inMenu || !$('end').hidden) { if (e.key === 'Escape' && !$('end').hidden) $('end').hidden = true; return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); follow = false; e.preventDefault(); return; }
  if (k === ' ') { setPaused(!paused); e.preventDefault(); }
  else if (k === '1' || k === '2' || k === '3' || k === '4') setSpeed([1, 2, 4, 8][+k - 1]);
  else if (k === 'f') R.fit();
  else if (k === '+' || k === '=') zoomAt(R.W / 2, R.H / 2, 1.25);
  else if (k === '-') zoomAt(R.W / 2, R.H / 2, 0.8);
  else if (k === 'Escape') { if (orderMode) setOrderMode(''); else select(-1, -1); }
  else if (k === 'h' && !$('orders').hidden) issue({ kind: 'hold' });
});
window.addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
window.addEventListener('blur', () => keys.clear());

// ---------------- controls ----------------
function setSpeed(v: number) { speed = v; link.send({ type: 'speed', v }); updateSpeedUI(); }
function setPaused(v: boolean) { paused = v; link.send({ type: 'pause', v }); updateSpeedUI(); }
function updateSpeedUI() {
  document.querySelectorAll<HTMLButtonElement>('#speed button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === speed)));
  $('pause').setAttribute('aria-pressed', String(paused));
  $('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  $('pauseIcon').innerHTML = paused ? '<path d="M7 5l12 7-12 7z"/>' : '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
  $('pausedTag').hidden = !paused;
}
$('pause').onclick = () => setPaused(!paused);
document.querySelectorAll<HTMLButtonElement>('#speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.v!));
$<HTMLSelectElement>('view').onchange = e => { R.opts.view = +(e.target as HTMLSelectElement).value; };
$<HTMLSelectElement>('overlay').onchange = e => {
  const v = +(e.target as HTMLSelectElement).value;
  R.opts.threat = v >= 0; link.send({ type: 'threat', side: v });
};
const toggle = (id: string, fn: (v: boolean) => void) => {
  const b = $(id); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); fn(v); };
};
toggle('tPlans', v => { R.opts.plans = v; });
toggle('tLabels', v => { R.opts.labels = v; });
toggle('tSound', v => { audio.enable(v); if (v) audio.ui('horn', 0.35); });
$('newBattle').onclick = () => openMenu();
$('fit').onclick = () => R.fit();
$('zin').onclick = () => zoomAt(R.W / 2, R.H / 2, 1.4);
$('zout').onclick = () => zoomAt(R.W / 2, R.H / 2, 1 / 1.4);
document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach(b => b.onclick = () => { setTab(b.dataset.tab!); openSheet(); });
$('sheetToggle').onclick = () => document.body.classList.toggle('sheet-open');
function openSheet() { document.body.classList.add('sheet-open'); }

$('tab-inspect').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act=follow]');
  if (b) { follow = !follow; if (follow && R.cam.z < 8) R.cam.z = 12; dirtyPanel = true; lastPanel = 0; }
});

$('oMove').onclick = () => setOrderMode(orderMode === 'move' ? '' : 'move');
$('oAttack').onclick = () => setOrderMode(orderMode === 'attack' ? '' : 'attack');
$('oHold').onclick = () => issue({ kind: 'hold' });
$('oCharge').onclick = () => setOrderMode(orderMode === 'charge' ? '' : 'charge');
for (const id of ['oLine', 'oColumn', 'oSquare']) $(id).onclick = () => issue({ kind: 'hold', form: +$(id).dataset.form! });
$('oBack').onclick = () => {
  if (!cur || R.selUnit < 0) return;
  const o = R.selUnit * UN;
  issue({ kind: 'withdraw', x: cur.un[o + 6], y: player === 0 ? MAP_H - 20 : 20, face: player === 0 ? -Math.PI / 2 : Math.PI / 2 });
};
$('begin').onclick = () => { link.send({ type: 'begin' }); audio.ui('horn', 0.6); };

// ---------------- menu and report ----------------
let menuMode = -1;
function openMenu() {
  inMenu = true; $('menu').hidden = false; $('end').hidden = true;
  if (!seedText) rollSeed();
  ($('mStart') as HTMLButtonElement).focus();
}
function rollSeed() { seedText = seedWord(Math.floor(Math.random() * 24 * 12 * 97)); $<HTMLInputElement>('mSeed').value = seedText; }
// the matchup picker: which two armies meet
function setMatch(key: string) {
  match = D.MATCHUPS.find(m => m.key === key) || D.MATCHUPS[0];
  document.querySelectorAll<HTMLButtonElement>('#matchups button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.key === match.key)));
  $('mEra').textContent = `Epoch · 2D prototype · ${match.era}`;
  $('mTitle').textContent = match.title; $('mLede').textContent = match.lede;
  for (let s = 0; s < 2; s++) { const c = D.CULTURES[match.cultures[s]]; $(`m${s}b`).textContent = `Command ${c.name}`; $(`m${s}s`).textContent = c.pitch; }
}
$('matchups').innerHTML = D.MATCHUPS.map(m => `<button data-key="${m.key}" aria-pressed="false"><small>${UI.esc(m.era)}</small><b>${UI.esc(m.title)}</b></button>`).join('');
document.querySelectorAll<HTMLButtonElement>('#matchups button').forEach(b => b.onclick = () => setMatch(b.dataset.key!));
setMatch('musket');
document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(b => b.onclick = () => {
  menuMode = +b.dataset.mode!;
  document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});
$('mRoll').onclick = () => rollSeed();
const kindSel = $<HTMLSelectElement>('mKind');
kindSel.innerHTML = MAP_KINDS.map(k => `<option value="${k}">${MAP_KIND_NAMES[k]}</option>`).join('');
kindSel.value = 'random';
$('mStart').onclick = () => {
  seedText = $<HTMLInputElement>('mSeed').value.trim() || seedWord(Math.floor(Math.random() * 27000));
  inMenu = false; $('menu').hidden = true;
  if (!audio.on && $('tSound').getAttribute('aria-pressed') === 'true') audio.enable(true);
  start({ seed: hashSeed(seedText), kind: kindSel.value, player: menuMode, couriers: $<HTMLInputElement>('mCouriers').checked, speed: 1, cultures: match.cultures });
  updateHeader();
  setTab('inspect');
};
$('mSound').onclick = () => {
  const v = $('tSound').getAttribute('aria-pressed') !== 'true';
  $('tSound').setAttribute('aria-pressed', String(v)); $('mSound').setAttribute('aria-pressed', String(v));
  audio.enable(v); if (v) audio.ui('tick');
};

function showReport() {
  if (!lastReport) return;
  $('endBody').innerHTML = UI.reportHTML(lastReport, player);
  $('end').hidden = false;
  $<HTMLSelectElement>('view').disabled = false;
  dirtyPanel = true;
}
$('eReplay').onclick = () => { $('end').hidden = true; start({ ...cfg, speed: 1 }); };
$('eNew').onclick = () => openMenu();
$('eClose').onclick = () => { $('end').hidden = true; };

// ---------------- boot ----------------
new ResizeObserver(() => { const fitNow = !st || Math.abs(R.cam.z - Math.min(R.W / (MAP_W + 24), R.H / (MAP_H + 24))) < 1e-3; R.resize(); if (fitNow) R.fit(); }).observe(cv);
rollSeed();
updateSpeedUI();
setTab('inspect');
// a battle plays behind the menu, so the table is alive from the first second
start({ seed: hashSeed('laurel-ridge-7'), kind: 'plain', player: -1, couriers: true, speed: 1, cultures: D.MATCHUPS[0].cultures });
openMenu();
requestAnimationFrame(frame);
(window as any).__epoch = { R, get cur() { return cur; }, get st() { return st; } };   // for automated checks
