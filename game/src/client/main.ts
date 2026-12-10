// The page: menus, the battle table, the battle editor and the campaign. The simulation runs in a
// Web Worker; this file draws it and turns clicks into orders and war powers.
import { Host, StartCfg, Power } from '../sim/host';
import * as D from '../sim/data';
import { TYPES, MAP_KINDS, MAP_KIND_NAMES, MAP_W, MAP_H, MAP_SIZES, WEATHER } from '../sim/data';
import { hashSeed, seedWord } from '../sim/rng';
import { deployZone } from '../sim/terrain';
import { clockText } from '../sim/world';
import { Renderer, Static, Snap, UN } from './render';
import { thumb } from './sprites';
import { BUDGETS } from '../sim/builder';
import { BattleAudio } from './audio';
import * as UI from './ui';
import { PowersPanel, PowerTool, PowerCtx } from './powers';
import { Editor } from './editor';
import { CampaignScreen } from './campaign';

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
export type Mode = 'menu' | 'battle' | 'editor' | 'campaign';
type From = 'quick' | 'editor' | 'campaign';
const cv = $<HTMLCanvasElement>('cv');
const R = new Renderer(cv);
const audio = new BattleAudio();
let mode: Mode = 'menu';
let from: From = 'quick';
let onBattleEnd: ((rep: any) => void) | null = null;
let st: Static | null = null;
let cur: Snap | null = null;
let waitStatic = false;                 // after a start, ignore snaps from the battle before
// the two armies picked in the menu: a known matchup, or any two nations
interface Match { key: string; cultures: number[]; title: string; era: string; lede: string }
let match: Match = D.MATCHUPS.find(m => m.key === 'medieval')!;
let cfg: StartCfg = { seed: 1, kind: 'plain', player: -1, couriers: true, speed: 1, cultures: match.cultures };
let seedText = '';
let player = -1;
let phase = 'battle';
let ended = false;
let speed = 1, paused = false;
let follow = false;
let orderMode: '' | 'move' | 'attack' | 'charge' = '';
let sel: number[] = [];                 // the units you have selected (yours, when commanding)
let gens: UI.GenState[] = [];
let log: { t: number; side: number; s: string; key: boolean }[] = [];
let tab = 'inspect';
let lastPanel = 0;
let dirtyPanel = true;
let lastReport: any = null;
let lastPhase = '';
let powersKey = '';
let skipDeploy = false;

const link = new Link(onMsg);

function onMsg(m: any) {
  if (mode === 'editor' || mode === 'campaign') { if (m.type === 'static') waitStatic = false; return; }
  if (m.type === 'static') {
    waitStatic = false;
    st = m as Static; R.setStatic(st); R.fit();
    player = m.player; ended = false; gens = []; log = []; cur = null; lastReport = null;
    sel = []; R.multiSel = sel; R.selUnit = R.selAgent = R.hoverUnit = -1; follow = false; orderMode = '';
    // fog of war is a choice: with it you see only what your own scouts have seen
    const fog = player >= 0 && !!cfg.fog;
    R.opts.view = fog ? player : player >= 0 ? -1 : +$<HTMLSelectElement>('view').value;
    $<HTMLSelectElement>('view').value = String(R.opts.view);
    $<HTMLSelectElement>('view').disabled = fog;
    $('bannerEnemy').textContent = fog ? 'The enemy is deploying too, out of sight.' : `${cultureOfSt(m, 1 - Math.max(0, player)).name} is drawn up on the far side of the table.`;
    rosterKey = ''; rosterOpen = innerWidth > 760;   // on a phone the list starts folded, one tap opens it
    R.deployZone = null;
    dirtyPanel = true; powersKey = '';
    sideLabels();
    updateHeader();
    if (skipDeploy && player >= 0) { link.send({ type: 'begin' }); skipDeploy = false; }
    return;
  }
  if (waitStatic) return;
  if (m.type === 'snap') {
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
    if (mode === 'battle') {
      for (const e of s.ev) if (e.k === 'snd') audio.event(e.s, e.x, e.y, e.n, R.cam, R.W);
      if (s.fi && !paused && R.cam.z > 3) { let any = false; for (let k = 0; k < s.fi.length; k += 3) if (s.fi[k] > 40) { any = true; break; } if (any) audio.ui('fire', 0.18); }
    }
    if (s.insA || s.insU) dirtyPanel = true;
    if (tab === 'generals') dirtyPanel = true;
    if (tab === 'powers') { const c = powerCtx(); const k = powers.key(c); if (k !== powersKey) { powersKey = k; powers.render(); } else powers.tick(c); }
    $('clock').textContent = UI.clock(s.t);
    updateDayClock(s);
    updateBalance();
    if (s.paused !== paused && !s.paused) { paused = false; updateSpeedUI(); }
  } else if (m.type === 'end') {
    ended = true; lastReport = m.report; $('dusk').hidden = true;
    if (onBattleEnd) { const f = onBattleEnd; onBattleEnd = null; f(m.report); }
    if (mode === 'battle') { audio.ui('horn', 0.6); setTimeout(showReport, 1200); }
    powersKey = '';
  } else if (m.type === 'patch') {
    R.applyPatch(m);
  } else if (m.type === 'add') {
    R.addAgents(m.agents, m.units);
    dirtyPanel = true;
  } else if (m.type === 'dusk') {
    if (mode === 'battle') showDusk(m.day, m.report);
  } else if (m.type === 'toast') {
    toast(m.s);
  }
}

const cultureOfSt = (m: any, side: number) => D.CULTURES[m.cultures[side]];

function onPhase() {
  const deploy = phase === 'deploy' && player >= 0;
  R.deployZone = deploy ? deployZone(player) : null;
  $('banner').hidden = !deploy;
  updateOrders();
  dirtyPanel = true;
}

function start(c: StartCfg) {
  cfg = c; waitStatic = true;
  link.send({ type: 'start', cfg: c });
  speed = c.speed; paused = !!c.paused; updateSpeedUI();
  $('dusk').hidden = true;
  if (c.player < 0 && mode === 'battle') audio.ui('horn', 0.5);
}

// ---------------- header, balance, orders ----------------
const cultureOf = (side: number) => D.CULTURES[(st ? st.cultures : cfg.cultures)[side]];
function updateHeader() {
  const kind = st ? (st.scenName || MAP_KIND_NAMES[st.kind] || st.kind) : '';
  const who = player < 0 ? 'Watching the AI' : `You command ${cultureOf(player).name}`;
  const where = from === 'campaign' ? 'Campaign battle' : from === 'editor' ? 'Your battle' : `seed ${seedText || cfg.seed}`;
  $('sub').textContent = `${cultureOf(0).name} against ${cultureOf(1).name} · ${who} · ${kind} · ${where}`;
  $('backEditor').hidden = from !== 'editor' || mode !== 'battle';
  $('backCamp').hidden = from !== 'campaign' || mode !== 'battle';
}
function updateDayClock(s: Snap) {
  const dc = $('dayclock');
  const on = !!cfg.scen;
  dc.hidden = !on; $('clock').hidden = on;
  if (!on) return;
  const w = WEATHER[D.WEATHER_INDEX[s.weather] ?? 0];
  const night = s.light < 0.3;
  dc.textContent = `Day ${s.day} · ${clockText(s.hour)}${night ? ' · night' : ''} · ${w.name}${s.frozen ? ' · ice' : ''}`;
}
// names in the header controls follow the armies on the table
function sideLabels() {
  for (let s = 0; s < 2; s++) {
    const c = cultureOf(s);
    $(`bn${s}`).textContent = c.name; $(`v${s}`).textContent = `What ${c.name} knows`; $(`o${s}`).textContent = `${c.adj} threat map`;
    $(`bal${s}`).style.background = c.light;
  }
}

function updateBalance() {
  if (!st || !cur) return;
  const tot = [0, 0], up = [0, 0];
  for (const u of st.units) {
    const o = u.id * UN; if (o + 18 >= cur.un.length) continue;
    tot[u.side] += u.initial;
    const state = cur.un[o + 3];
    if (state < D.U_ROUTING || state === D.U_RALLYING) up[u.side] += cur.un[o + 18];
  }
  for (let s = 0; s < 2; s++) {
    const v = tot[s] ? Math.min(1, up[s] / tot[s]) : 0;
    ($(`bal${s}`) as HTMLElement).style.width = `${v * 100}%`;
    $(`balv${s}`).textContent = `${Math.round(v * 100)}%`;
  }
}

function unitAlive(uid: number) {
  if (!cur || uid * UN + 18 >= cur.un.length) return false;
  const o = uid * UN; return cur.un[o + 18] > 0 && cur.un[o + 3] !== D.U_GONE;
}
const mine = (uid: number) => player >= 0 && st !== null && uid >= 0 && uid < st.units.length && st.units[uid].side === player;
// the units an order goes to: everything selected that is yours and still on the field
function orderUnits() { return sel.filter(u => mine(u) && unitAlive(u)); }

function updateOrders() {
  const ids = orderUnits();
  const show = player >= 0 && phase === 'battle' && !ended && ids.length > 0;
  $('orders').hidden = !show;
  if (!show) { setOrderMode(''); return; }
  const Ts = ids.map(u => TYPES[st!.units[u].ti]);
  const T = Ts[0];
  $('oAttack').textContent = ids.length > 1 ? 'Attack…' : T.gun ? 'Target…' : T.cls === 'line' ? 'Fire on…' : T.mounted ? 'Charge…' : T.ranged && T.ranged.range > 20 ? 'Shoot at…' : 'Attack…';
  const drill = Ts.every(t => t.forms);
  $('oDrill').hidden = !drill;
  if (drill && cur) {
    const f = cur.un[ids[0] * UN + 20];
    for (const id of ['oLine', 'oColumn', 'oSquare']) $(id).setAttribute('aria-pressed', String(ids.every(u => cur!.un[u * UN + 20] === +$(id).dataset.form!) && +$(id).dataset.form! === f));
  }
  $('oCouriers').setAttribute('aria-pressed', String(cfg.couriers));
  $('oEta').textContent = ids.length > 1 ? `${ids.length} units selected. Right-click to move them together, keeping their places.` : courierEta(ids[0]);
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
  if (m) powers.setTool(null);
  $('oMove').setAttribute('aria-pressed', String(m === 'move'));
  $('oAttack').setAttribute('aria-pressed', String(m === 'attack'));
  $('oCharge').setAttribute('aria-pressed', String(m === 'charge'));
  cv.style.cursor = m ? 'crosshair' : '';
  $('hint').textContent = m === 'move' ? 'Click the table where they should go.' : m === 'attack' ? 'Click the enemy unit to attack.' : m === 'charge' ? 'Click the enemy unit to charge with the bayonet.' : '';
  $('hint').hidden = !m;
}

function sendOrder(unit: number, order: any) { link.send({ type: 'order', unit, order }); }
function issueAll(order: any) {
  const ids = orderUnits(); if (!ids.length) return;
  for (const u of ids) sendOrder(u, order);
  audio.ui('tick'); setOrderMode(''); dirtyPanel = true;
}
const baseFace = () => player === 0 ? -Math.PI / 2 : Math.PI / 2;
// a move for the whole selection: the group keeps its shape, turned to face the new direction
function moveOrder(x: number, y: number, face?: number) {
  const ids = orderUnits(); if (!ids.length || !cur) return;
  const nf = face ?? baseFace();
  if (ids.length === 1) { sendOrder(ids[0], { kind: 'move', x: clamp(x, 6, MAP_W - 6), y: clamp(y, 6, MAP_H - 6), face: nf }); }
  else {
    let cx = 0, cy = 0;
    for (const u of ids) { cx += cur.un[u * UN + 6]; cy += cur.un[u * UN + 7]; }
    cx /= ids.length; cy /= ids.length;
    const da = nf - baseFace(), c = Math.cos(da), s = Math.sin(da);
    for (const u of ids) {
      const dx = cur.un[u * UN + 6] - cx, dy = cur.un[u * UN + 7] - cy;
      sendOrder(u, { kind: 'move', x: clamp(x + dx * c - dy * s, 6, MAP_W - 6), y: clamp(y + dx * s + dy * c, 6, MAP_H - 6), face: nf });
    }
  }
  audio.ui('tick'); setOrderMode(''); dirtyPanel = true;
}
function attackOrder(target: number, charge = false) {
  const ids = orderUnits(); if (!ids.length) return;
  for (const u of ids) {
    const T = TYPES[st!.units[u].ti];
    const skirm = T.ranged && T.ranged.range > 20 && T.cls !== 'heavy' && T.cls !== 'line' && !T.gun;
    sendOrder(u, { kind: skirm ? 'skirmish' : 'attack', target, charge: charge || undefined });
  }
  audio.ui('tick'); setOrderMode(''); dirtyPanel = true;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------------- selection and panel ----------------
function select(agent: number, unit: number, add = false) {
  if (add && unit >= 0 && mine(unit)) {
    const k = sel.indexOf(unit);
    if (k >= 0) sel.splice(k, 1); else sel.push(unit);
    R.selUnit = sel.length ? sel[sel.length - 1] : -1; R.selAgent = -1;
  } else {
    R.selAgent = agent; R.selUnit = unit;
    sel.length = 0; if (unit >= 0) sel.push(unit);
  }
  R.multiSel = sel;
  if (R.selAgent < 0) follow = false;
  link.send({ type: 'inspect', agent: R.selAgent, unit: R.selUnit });
  if (tab !== 'inspect' && tab !== 'powers') setTab('inspect');
  dirtyPanel = true;
  updateOrders();
  if (unit >= 0 || agent >= 0) openSheet();
}
function selectMany(ids: number[]) {
  sel.length = 0; sel.push(...ids); R.multiSel = sel;
  R.selUnit = ids.length ? ids[0] : -1; R.selAgent = -1;
  link.send({ type: 'inspect', agent: -1, unit: R.selUnit });
  dirtyPanel = true; updateOrders();
}

function setTab(t: string) {
  tab = t;
  document.querySelectorAll<HTMLButtonElement>('#tabs button[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  for (const id of ['inspect', 'generals', 'log', 'powers', 'editor']) $(`tab-${id}`).hidden = id !== t;
  if (t === 'powers') { powersKey = ''; }
  if (t !== 'powers') powers.setTool(null);
  dirtyPanel = true;
}

function renderPanel() {
  if (mode !== 'battle') return;
  if (tab === 'powers') { const c = powerCtx(); const k = powers.key(c); if (k !== powersKey) { powersKey = k; powers.render(); } return; }
  if (!cur) return;
  if (tab === 'inspect') {
    let html = '';
    const own = R.selUnit >= 0 && mine(R.selUnit);
    if (R.selAgent >= 0 && cur.insA) html += UI.agentHTML(cur.insA, cur.t, follow);
    if (R.selUnit >= 0 && cur.insU) html += UI.unitHTML(cur.insU, player >= 0, own, courierEta(R.selUnit));
    if (sel.length > 1) html = `<div class="army-sum"><b>${sel.length} units selected:</b> ${sel.map(u => st && st.units[u] ? UI.esc(st.units[u].name) : '').filter(Boolean).join(', ')}.</div>` + html;
    if (!html) html = UI.emptyInspector(player >= 0, st ? st.cultures : cfg.cultures) + (player >= 0 ? '<p class="hint">Shift-click or shift-drag to select several units, <kbd>Ctrl</kbd>+<kbd>A</kbd> for all. Right-click to move them together; drag while right-clicking to set which way they face.</p>' : '');
    $('tab-inspect').innerHTML = html;
  } else if (tab === 'generals') {
    $('tab-generals').innerHTML = UI.generalsHTML(gens, cur.t, player, ended, st ? st.cultures : cfg.cultures);
  } else if (tab === 'log') {
    $('tab-log').innerHTML = UI.logHTML(log, ended ? -1 : player);
  }
}

// ---------------- war powers ----------------
function powerCtx(): PowerCtx {
  return { cultures: st ? st.cultures : cfg.cultures, weather: cur ? cur.weather : 'clear', hour: cur ? cur.hour : 12, day: cur ? cur.day : 1,
    frozen: cur ? cur.frozen : false, wind: cur ? cur.wind : { x: 0, y: 0 }, ended };
}
function sendPower(p: Power) {
  link.send({ type: 'power', power: p });
  if (p.p === 'shell') audio.ui('shell', 0.8);
  else if (p.p === 'ignite') audio.ui('fire', 0.5);
  else if (p.p === 'paint') audio.ui('dig', 0.35);
  else if (p.p === 'spawn') audio.ui('drum', 0.5);
  else if (p.p === 'weather' && p.k === 'storm') audio.ui('thunder', 0.6);
  else audio.ui('tick');
  if (p.p === 'weather' || p.p === 'freeze' || p.p === 'wind' || p.p === 'hour' || p.p === 'nextDay') powersKey = '';
}
const powers = new PowersPanel($('tab-powers'), sendPower, powerCtx, t => {
  if (t) setOrderMode('');
  $('powerHint').hidden = !t; $('powerHint').textContent = t ? t.hint + '  (Esc to stop)' : '';
  cv.style.cursor = t ? 'crosshair' : '';
  if (!t) R.brushHint = null;
  powersKey = '';
});

// ---------------- dusk: rest, fight on, or end ----------------
function showDusk(day: number, rep: any) {
  const s = rep.sides;
  const row = (k: number) => {
    const c = cultureOf(k), x = s[k];
    return `<tr><th class="${k === 0 ? 'rome' : 'mac'}">${UI.esc(c.name)}</th><td>${x.standing}</td><td>${x.killed}</td><td>${x.fled}</td><td>${x.surrendered}</td></tr>`;
  };
  $('duskBody').innerHTML = `<div class="eyebrow">Day ${day} · 21:00</div><h2>Night falls on the field</h2>
    <p class="lede">The light is gone and neither army has broken. Rest until dawn and the battle goes on tomorrow: the wounded are carried back, many of the men who ran find their regiments again, and the armies pull apart for the night. Or fight on in the dark, where no one can see who is coming.</p>
    <table class="rtab"><thead><tr><th></th><th>Still standing</th><th>Killed</th><th>Ran</th><th>Taken</th></tr></thead><tbody>${row(0)}${row(1)}</tbody></table>`;
  $('dusk').hidden = false;
  paused = true; updateSpeedUI();
  audio.ui('bugle', 0.4);
}
$('dDawn').onclick = () => { $('dusk').hidden = true; link.send({ type: 'power', power: { p: 'nextDay' } }); paused = false; link.send({ type: 'pause', v: false }); updateSpeedUI(); audio.ui('drum', 0.5); };
$('dFight').onclick = () => { $('dusk').hidden = true; link.send({ type: 'power', power: { p: 'fightOn' } }); paused = false; link.send({ type: 'pause', v: false }); updateSpeedUI(); };
$('dEnd').onclick = () => { $('dusk').hidden = true; link.send({ type: 'power', power: { p: 'endBattle' } }); };

// ---------------- toasts ----------------
let toastT: any = 0;
function toast(s: string) {
  const el = $('toast'); el.textContent = s; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3200);
}

// ---------------- your army: every regiment in a list, to pick any one ----------------
let lastRoster = 0, rosterKey = '', rosterOpen = true;
function renderRoster() {
  const box = $('roster');
  const show = mode === 'battle' && player >= 0 && !!st && !!cur;
  box.hidden = !show; if (!show) return;
  const mineU = st!.units.filter(u => u.side === player);
  const rows = mineU.map(u => {
    const o = u.id * UN; const alive = o + 18 < cur!.un.length ? cur!.un[o + 18] : 0, state = cur!.un[o + 3];
    return { u, alive, state, frac: u.initial ? alive / u.initial : 0 };
  }).filter(r => r.state !== D.U_GONE || r.alive > 0);
  const key = rows.map(r => `${r.u.id}:${r.alive}:${r.state}:${sel.includes(r.u.id) ? 1 : 0}`).join('|') + rosterOpen;
  if (key === rosterKey) return; rosterKey = key;
  const men = rows.reduce((a, r) => a + r.alive, 0);
  $('rosterSum').textContent = `${rows.length} regiments, ${men} men`;
  $('rosterHead').setAttribute('aria-expanded', String(rosterOpen));
  $('rosterList').hidden = !rosterOpen;
  if (!rosterOpen) return;
  $('rosterList').innerHTML = rows.map(r => {
    const T = TYPES[r.u.ti], bad = r.state === D.U_ROUTING || r.state === D.U_SHATTERED;
    return `<button role="listitem" class="rchip${sel.includes(r.u.id) ? ' on' : ''}${bad ? ' bad' : ''}" data-ru="${r.u.id}" title="${UI.esc(T.plural)}">
      <img src="${thumb(r.u.ti, T.cls === 'cmd' ? D.R_GENERAL : 0)}" alt=""><span class="rn">${UI.esc(r.u.name)}</span>
      <span class="rs">${UI.esc(D.UNIT_STATE_NAMES[r.state] || '')} · ${r.alive}</span><i style="width:${Math.round(Math.min(1, r.frac) * 100)}%"></i></button>`;
  }).join('');
}
$('rosterHead').onclick = () => { rosterOpen = !rosterOpen; rosterKey = ''; renderRoster(); };
$('rosterList').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ru]'); if (!b || !cur) return;
  const id = +b.dataset.ru!;
  select(-1, id, (e as MouseEvent).shiftKey);
  const o = id * UN; R.cam.x = cur.un[o + 6]; R.cam.y = cur.un[o + 7]; if (R.cam.z < 2.2) R.cam.z = 2.6; R.clampCam();
  audio.ui('tick'); rosterKey = ''; renderRoster();
});

// ---------------- the frame loop ----------------
function frame(now: number) {
  if (mode === 'battle' || mode === 'menu') {
    if (follow && R.selAgent >= 0 && cur && cur.insA) {
      const o = R.selAgent * 7;
      R.cam.x += (cur.ag[o] - R.cam.x) * 0.12; R.cam.y += (cur.ag[o + 1] - R.cam.y) * 0.12;
    }
  }
  if (mode !== 'campaign') { keyPan(); R.frame(now); }
  else campaign.frame(now);
  audio.update(R.cam.z, paused || mode !== 'battle');
  if (dirtyPanel && now - lastPanel > 250) { lastPanel = now; dirtyPanel = false; renderPanel(); if (player >= 0 && mode === 'battle') updateOrders(); }
  if (now - lastRoster > 400) { lastRoster = now; renderRoster(); }
  requestAnimationFrame(frame);
}

// ---------------- input on the table ----------------
interface Ptr { id: number; x: number; y: number; x0: number; y0: number; btn: number; shift: boolean }
const ptrs = new Map<number, Ptr>();
let dragUnit = -1, dragLast = 0, panning = false, pinch0 = 0, pinchZ = 0, moved = false, rightDown: { x: number; y: number; target: number } | null = null;
let boxing = false, painting = false, paintLast = 0, editorDrag = false, paintAt: { x: number; y: number } | null = null;

function local(e: PointerEvent | WheelEvent | MouseEvent) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (mode === 'campaign') return;
  cv.setPointerCapture(e.pointerId);
  const p = local(e);
  ptrs.set(e.pointerId, { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, btn: e.button, shift: e.shiftKey });
  moved = false; editorDrag = false;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchZ = R.cam.z; dragUnit = -1; painting = false; boxing = false; R.boxSel = null;
    if (mode === 'editor') editor.cancelDrag();
    return;
  }
  if (mode === 'editor') { if (e.button === 0) editorDrag = editor.down(p.x, p.y, e); return; }
  if (mode !== 'battle') return;
  if (e.button === 2) {
    if (powers.tool) { powers.setTool(null); return; }
    if (player >= 0 && phase === 'battle' && orderUnits().length) {
      const w = R.toWorld(p.x, p.y), hit = R.pick(p.x, p.y);
      const target = hit.unit >= 0 && !mine(hit.unit) ? hit.unit : -1;
      rightDown = { x: w.x, y: w.y, target };
    }
    return;
  }
  if (e.button !== 0) return;
  // a war power: brushes paint as you drag
  if (powers.tool && powers.tool.kind === 'brush') {
    painting = true; const w = R.toWorld(p.x, p.y); powers.tool.apply(w.x, w.y, -1); paintLast = performance.now(); paintAt = w; return;
  }
  // deploying: grab one of your own units
  if (phase === 'deploy' && player >= 0 && !powers.tool) {
    const hit = R.pick(p.x, p.y);
    if (hit.unit >= 0 && mine(hit.unit)) { dragUnit = hit.unit; R.selUnit = hit.unit; return; }
  }
  if (e.shiftKey && player >= 0 && !powers.tool) { boxing = true; const w = R.toWorld(p.x, p.y); R.boxSel = { x0: w.x, y0: w.y, x1: w.x, y1: w.y }; }
});
cv.addEventListener('pointermove', e => {
  if (mode === 'campaign') return;
  const p = local(e);
  const P = ptrs.get(e.pointerId);
  if (!P) {
    if (e.pointerType === 'mouse') hover(p.x, p.y);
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
  if (mode === 'editor') {
    if (editorDrag) { editor.move(p.x, p.y, e); return; }
    if (moved || P.btn !== 0) { R.cam.x -= dx / R.cam.z; R.cam.y -= dy / R.cam.z; R.clampCam(); panning = true; }
    return;
  }
  if (P.btn === 2) {
    if (rightDown) { const w = R.toWorld(p.x, p.y); R.dragFace = Math.hypot(w.x - rightDown.x, w.y - rightDown.y) > 4 && rightDown.target < 0 ? { x0: rightDown.x, y0: rightDown.y, x1: w.x, y1: w.y } : null; }
    else if (moved) { R.cam.x -= dx / R.cam.z; R.cam.y -= dy / R.cam.z; R.clampCam(); }
    return;
  }
  if (painting && powers.tool) {
    const w = R.toWorld(p.x, p.y); R.brushHint = { x: w.x, y: w.y, r: powers.tool.radius ?? 6, col: powers.tool.color };
    const now = performance.now();
    if (now - paintLast > 60 && paintAt) {
      const r = powers.tool.radius ?? 6, d = Math.hypot(w.x - paintAt.x, w.y - paintAt.y), n = Math.min(12, Math.floor(d / Math.max(1.5, r * 0.6)));
      for (let k = 1; k <= n; k++) powers.tool.apply(paintAt.x + (w.x - paintAt.x) * k / n, paintAt.y + (w.y - paintAt.y) * k / n, -1);
      if (n) { paintLast = now; paintAt = w; }
    }
    return;
  }
  if (boxing && R.boxSel) { const w = R.toWorld(p.x, p.y); R.boxSel.x1 = w.x; R.boxSel.y1 = w.y; return; }
  if (dragUnit >= 0) {
    const now = performance.now();
    if (now - dragLast > 60) { dragLast = now; const w = R.toWorld(p.x, p.y); link.send({ type: 'deploy', unit: dragUnit, x: w.x, y: w.y }); }
    return;
  }
  if (moved) { panning = true; follow = false; R.cam.x -= dx / R.cam.z; R.cam.y -= dy / R.cam.z; R.clampCam(); }
});
function hover(x: number, y: number) {
  if (mode === 'editor') { editor.hover(x, y); return; }
  if (mode !== 'battle') return;
  const h = R.pick(x, y);
  R.hoverUnit = h.unit;
  const t = powers.tool;
  R.targetHint = (orderMode === 'attack' || orderMode === 'charge') && h.unit >= 0 && !mine(h.unit) ? h.unit : t && t.kind === 'unit' && h.unit >= 0 ? h.unit : -1;
  if (t && t.kind !== 'unit') { const w = R.toWorld(x, y); R.brushHint = { x: w.x, y: w.y, r: t.radius ?? 6, col: t.color }; }
  else R.brushHint = null;
}
function endPtr(e: PointerEvent) {
  const P = ptrs.get(e.pointerId); if (!P) return;
  ptrs.delete(e.pointerId);
  const p = local(e);
  if (ptrs.size > 0) return;
  if (mode === 'editor') {
    if (editorDrag) { editor.up(p.x, p.y, e); editorDrag = false; return; }
    if (panning || moved) { panning = false; return; }
    if (P.btn === 0) editor.click(p.x, p.y, e);
    return;
  }
  if (mode !== 'battle') return;
  if (P.btn === 2) {
    if (rightDown) {
      if (rightDown.target >= 0) attackOrder(rightDown.target);
      else { const d = R.dragFace; moveOrder(rightDown.x, rightDown.y, d ? Math.atan2(d.y1 - d.y0, d.x1 - d.x0) : undefined); }
    }
    rightDown = null; R.dragFace = null; return;
  }
  if (painting) { painting = false; return; }
  if (boxing) {
    boxing = false; const b = R.boxSel; R.boxSel = null;
    if (b && cur && Math.abs(b.x1 - b.x0) + Math.abs(b.y1 - b.y0) > 3) {
      const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
      const ids = st!.units.filter(u => mine(u.id) && unitAlive(u.id)).map(u => u.id).filter(id => { const o = id * UN; return cur!.un[o] >= x0 && cur!.un[o] <= x1 && cur!.un[o + 1] >= y0 && cur!.un[o + 1] <= y1; });
      const keep = P.shift ? sel.filter(u => !ids.includes(u)) : [];
      selectMany([...keep, ...ids]);
      return;
    }
  }
  if (dragUnit >= 0) {
    const w = R.toWorld(p.x, p.y);
    link.send({ type: 'deploy', unit: dragUnit, x: w.x, y: w.y }); audio.ui('place');
    select(-1, dragUnit); dragUnit = -1; return;
  }
  if (panning || moved) { panning = false; return; }
  click(p.x, p.y, P.shift);
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); dragUnit = -1; panning = false; painting = false; boxing = false; R.boxSel = null; rightDown = null; R.dragFace = null; if (editorDrag) { editor.cancelDrag(); editorDrag = false; } });
cv.addEventListener('pointerleave', () => { if (!ptrs.size && mode === 'battle') R.brushHint = null; });

function click(x: number, y: number, shift: boolean) {
  const hit = R.pick(x, y);
  const t = powers.tool;
  if (t) {
    const w = R.toWorld(x, y);
    if (t.kind === 'unit') { if (hit.unit >= 0) t.apply(w.x, w.y, hit.unit); else toast('Click on a unit.'); }
    else t.apply(w.x, w.y, -1);
    return;
  }
  if (orderMode === 'move') { const w = R.toWorld(x, y); moveOrder(w.x, w.y); return; }
  if (orderMode === 'attack' || orderMode === 'charge') {
    if (hit.unit >= 0 && !mine(hit.unit)) attackOrder(hit.unit, orderMode === 'charge');
    return;
  }
  if (hit.agent < 0 && hit.unit < 0) { select(-1, -1); return; }
  select(shift ? -1 : hit.agent, hit.unit, shift);
}

cv.addEventListener('wheel', e => {
  if (mode === 'campaign') return;
  e.preventDefault();
  const p = local(e);
  if (mode === 'editor' && editor.wheel(e)) return;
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
  if (mode === 'campaign') { campaign.key(e); return; }
  if (mode === 'menu' || !$('end').hidden || !$('dusk').hidden) { if (e.key === 'Escape' && !$('end').hidden) $('end').hidden = true; return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mode === 'editor' && editor.key(e)) { e.preventDefault(); return; }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k) && !(e.ctrlKey || e.metaKey)) { keys.add(k); follow = false; e.preventDefault(); return; }
  if (k === 'f') { R.fit(); return; }
  if (k === '+' || k === '=') { zoomAt(R.W / 2, R.H / 2, 1.25); return; }
  if (k === '-') { zoomAt(R.W / 2, R.H / 2, 0.8); return; }
  if (mode !== 'battle') return;
  if (k === ' ') { setPaused(!paused); e.preventDefault(); }
  else if (k === '1' || k === '2' || k === '3' || k === '4') setSpeed([1, 2, 4, 8][+k - 1]);
  else if (k === 'Escape') { if (powers.tool) powers.setTool(null); else if (orderMode) setOrderMode(''); else select(-1, -1); }
  else if (k === 'h' && !$('orders').hidden) issueAll({ kind: 'hold' });
  else if (k === 'a' && (e.ctrlKey || e.metaKey) && player >= 0 && st) {
    e.preventDefault();
    selectMany(st.units.filter(u => mine(u.id) && unitAlive(u.id) && TYPES[u.ti].cls !== 'cmd').map(u => u.id));
  }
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
  $('pausedTag').hidden = !paused || mode !== 'battle';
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
toggle('tSound', v => setSound(v));
function setSound(v: boolean) {
  audio.enable(v); if (v) audio.ui('horn', 0.35);
  for (const id of ['tSound', 'mSound']) $(id).setAttribute('aria-pressed', String(v));
}
$('newBattle').onclick = () => openMenu();
$('fit').onclick = () => R.fit();
$('zin').onclick = () => zoomAt(R.W / 2, R.H / 2, 1.4);
$('zout').onclick = () => zoomAt(R.W / 2, R.H / 2, 1 / 1.4);
document.querySelectorAll<HTMLButtonElement>('#tabs button[data-tab]').forEach(b => b.onclick = () => { setTab(b.dataset.tab!); openSheet(); });
$('sheetToggle').onclick = () => document.body.classList.toggle('sheet-open');
function openSheet() { document.body.classList.add('sheet-open'); }

$('tab-inspect').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act=follow]');
  if (b) { follow = !follow; if (follow && R.cam.z < 8) R.cam.z = 12; dirtyPanel = true; lastPanel = 0; }
});

$('oMove').onclick = () => setOrderMode(orderMode === 'move' ? '' : 'move');
$('oAttack').onclick = () => setOrderMode(orderMode === 'attack' ? '' : 'attack');
$('oHold').onclick = () => issueAll({ kind: 'hold' });
$('oCharge').onclick = () => setOrderMode(orderMode === 'charge' ? '' : 'charge');
for (const id of ['oLine', 'oColumn', 'oSquare']) $(id).onclick = () => issueAll({ kind: 'hold', form: +$(id).dataset.form! });
$('oBack').onclick = () => {
  if (!cur) return;
  const ids = orderUnits();
  for (const u of ids) { const o = u * UN; sendOrder(u, { kind: 'withdraw', x: cur.un[o + 6], y: player === 0 ? MAP_H - 20 : 20, face: baseFace() }); }
  audio.ui('tick'); dirtyPanel = true;
};
$('oCouriers').onclick = () => {
  cfg.couriers = !cfg.couriers; link.send({ type: 'couriers', v: cfg.couriers });
  $('oCouriers').setAttribute('aria-pressed', String(cfg.couriers));
  toast(cfg.couriers ? 'Orders now ride out with couriers, as in a real battle.' : 'Orders now arrive instantly.');
  dirtyPanel = true;
};
$('begin').onclick = () => { link.send({ type: 'begin' }); audio.ui('horn', 0.6); };

// ---------------- screens ----------------
function screen(m: Mode) {
  mode = m;
  document.body.dataset.mode = m;
  $('menu').hidden = m !== 'menu';
  $('camp').hidden = m !== 'campaign';
  $('end').hidden = true; $('dusk').hidden = true;
  $('cBattle').hidden = true;
  const editorTab = document.querySelector<HTMLButtonElement>('#tabs button[data-tab=editor]')!;
  editorTab.hidden = m !== 'editor';
  document.querySelectorAll<HTMLButtonElement>('#tabs button[data-tab]').forEach(b => { if (b.dataset.tab !== 'editor') b.hidden = m === 'editor'; });
  if (m === 'editor') setTab('editor'); else if (tab === 'editor') setTab('inspect');
  if (m !== 'battle') { powers.setTool(null); setOrderMode(''); $('orders').hidden = true; $('banner').hidden = true; }
  if (m === 'editor' || m === 'campaign') { link.send({ type: 'pause', v: true }); paused = true; }
  R.extraDraw = null; R.brushHint = null; R.boxSel = null;
  updateSpeedUI(); updateHeader();
  requestAnimationFrame(() => { R.resize(); if (m === 'campaign') campaign.resize(); });
}

// a battle started by the editor or the campaign
function fight(c: StartCfg, origin: From, opts: { skipDeploy?: boolean; onEnd?: (rep: any) => void } = {}) {
  from = origin; onBattleEnd = opts.onEnd || null; skipDeploy = !!opts.skipDeploy;
  screen('battle');
  if (!audio.on && $('tSound').getAttribute('aria-pressed') === 'true') audio.enable(true);
  start(c);
  setTab('inspect');
  $('eEdit').hidden = origin !== 'editor'; $('eCamp').hidden = origin !== 'campaign';
  $('eReplay').hidden = origin === 'campaign';
  $('eNew').hidden = origin === 'campaign';
  updateHeader();
}
$('backEditor').onclick = () => { if (!ended) link.send({ type: 'pause', v: true }); editor.reopen(); };
$('eEdit').onclick = () => editor.reopen();
$('backCamp').onclick = () => {
  if (!ended) { UI.ask('Leave this battle? It will be decided by the dice from where it stands now.', 'Leave the battle').then(ok => { if (ok) link.send({ type: 'power', power: { p: 'endBattle' } }); }); return; }
  campaign.reopen();
};
$('eCamp').onclick = () => campaign.reopen();

// ---------------- menu and report ----------------
let menuMode = -1;
function openMenu(sure = false) {
  if (!sure && mode === 'battle' && from === 'campaign' && !ended) { UI.ask('Leave the campaign battle and go to the menu? The campaign is saved as it was before the battle.', 'Go to the menu').then(ok => { if (ok) openMenu(true); }); return; }
  const stale = mode === 'editor' || mode === 'campaign' || from !== 'quick';
  screen('menu');
  if (stale) { from = 'quick'; onBattleEnd = null; skipDeploy = false; startBackground(); }
  if (!seedText) rollSeed();
  if ((navigator as any).userActivation?.hasBeenActive) ($('mStart') as HTMLButtonElement).focus({ preventScroll: true });   // the viewer refuses focus before the first click $('menu').querySelector('.sheet')!.scrollTop = 0;
  renderSaved();
}
function startBackground() {
  start({ seed: hashSeed('laurel-ridge-7'), kind: 'plain', player: -1, couriers: true, speed: 1, cultures: D.MATCHUPS.find(m => m.key === 'medieval')!.cultures });
}
function rollSeed() { seedText = seedWord(Math.floor(Math.random() * 24 * 12 * 97)); $<HTMLInputElement>('mSeed').value = seedText; }
document.querySelectorAll<HTMLButtonElement>('.mtabs button').forEach(b => b.onclick = () => setMenuTab(b.dataset.m!));
function setMenuTab(m: string) {
  document.querySelectorAll<HTMLButtonElement>('.mtabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.m === m)));
  $('mQuick').hidden = m !== 'quick'; $('mEditor').hidden = m !== 'editor'; $('mCampaign').hidden = m !== 'campaign';
  renderSaved();
}
// ---- step 1: the era; step 2: the two nations ----
let era = 2;                        // an era index, or -1 for a clash of eras
const ERA_DEFAULT: Record<number, string> = { 0: 'classical', 1: 'musket', 2: 'medieval', [-1]: 'clash-ml' };
function renderEras() {
  const card = (k: number, name: string, years: string, who: string) => `<button data-era="${k}" aria-pressed="${era === k}"><small>${UI.esc(years)}</small><b>${UI.esc(name)}</b><span>${UI.esc(who)}</span></button>`;
  $('mEras').innerHTML = D.ERA_ORDER.map(k => card(k, D.ERAS[k].name, D.ERAS[k].years, D.CULTURES.filter(c => c.era === k).map(c => c.name).join(' · '))).join('')
    + card(-1, 'Clash of eras', 'any two armies', 'Legions against muskets, knights against redcoats')
    + D.ERAS_LATER.map(e => `<button disabled class="later"><small>${UI.esc(e.years)}</small><b>${UI.esc(e.name)}</b><span>Coming later</span></button>`).join('');
}
function nationsOf(e: number) { return D.CULTURES.map((c, k) => k).filter(k => e < 0 || D.CULTURES[k].era === e); }
function setEra(e: number, keep = false) {
  era = e; renderEras();
  const ks = nationsOf(e);
  const opts = ks.map(k => `<option value="${k}">${UI.esc(D.CULTURES[k].name)}${e < 0 ? ` · ${UI.esc(D.ERAS[D.CULTURES[k].era].name)}` : ''}</option>`).join('');
  $<HTMLSelectElement>('mYou').innerHTML = opts; $<HTMLSelectElement>('mThem').innerHTML = opts;
  if (!keep) { const m = D.MATCHUPS.find(x => x.key === ERA_DEFAULT[e])!; $<HTMLSelectElement>('mYou').value = String(m.cultures[0]); $<HTMLSelectElement>('mThem').value = String(m.cultures[1]); }
  setSides();
}
function setSides() {
  const you = +$<HTMLSelectElement>('mYou').value, them = +$<HTMLSelectElement>('mThem').value;
  const known = D.MATCHUPS.find(m => m.cultures[0] === you && m.cultures[1] === them) || D.MATCHUPS.find(m => m.cultures[0] === them && m.cultures[1] === you);
  const A = D.CULTURES[you], B = D.CULTURES[them];
  const eraName = A.era === B.era ? D.ERAS[A.era].name : 'Clash of eras';
  match = known ? { ...known, cultures: [you, them] } : { key: `${A.key}-${B.key}`, cultures: [you, them], title: `${A.name} against ${B.name}`, era: eraName,
    lede: you === them ? `A civil war: ${A.army} against ${A.army}.` : `${A.army} against the ${B.army}.` };
  $('mEra').textContent = `Epoch · ${match.era}`;
  $('mTitle').textContent = match.title;
  $('mLede').textContent = `${match.lede} ${A.name}: ${A.pitch} ${B.name}: ${B.pitch}`;
  $('m0b').textContent = `Command ${A.name}`;
}
$('mEras').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-era]'); if (b && !b.disabled) { setEra(+b.dataset.era!); audio.ui('tick'); } });
$('mYou').onchange = setSides; $('mThem').onchange = setSides;
setEra(2);
// ---- step 3: the standard army or one you build ----
let armyChoice = 'std';
$<HTMLSelectElement>('mBudget').innerHTML = BUDGETS.map(b => `<option value="${b.v}">${UI.esc(b.name)}</option>`).join('');
$<HTMLSelectElement>('mBudget').value = '1200';
document.querySelectorAll<HTMLButtonElement>('#mArmy button').forEach(b => b.onclick = () => {
  armyChoice = b.dataset.army!;
  document.querySelectorAll<HTMLButtonElement>('#mArmy button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('mBudgetRow').hidden = armyChoice !== 'build';
  $('mStart').textContent = armyChoice === 'build' ? 'Build my army' : 'To the table';
});
// ---- step 4: command or watch ----
menuMode = 0;
document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(b => b.onclick = () => {
  menuMode = +b.dataset.mode!;
  document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});
$('mRoll').onclick = () => rollSeed();
const kindSel = $<HTMLSelectElement>('mKind');
kindSel.innerHTML = MAP_KINDS.map(k => `<option value="${k}">${MAP_KIND_NAMES[k]}</option>`).join('');
kindSel.value = 'random';
const sizeOpts = MAP_SIZES.map(s => `<option value="${s.key}">${s.name}</option>`).join('');
$<HTMLSelectElement>('mSize').innerHTML = sizeOpts;
$<HTMLSelectElement>('eSize').innerHTML = sizeOpts;
$<HTMLSelectElement>('mWeather').innerHTML = '<option value="random">Random</option>' + WEATHER.map(w => `<option value="${w.key}">${w.name}</option>`).join('');
$<HTMLSelectElement>('mWeather').value = 'clear';
$<HTMLSelectElement>('eKind').innerHTML = ['blank', ...MAP_KINDS.filter(k => k !== 'random')].map(k => `<option value="${k}">${MAP_KIND_NAMES[k]}</option>`).join('');
$<HTMLSelectElement>('eKind').value = 'blank';

$('mStart').onclick = () => {
  seedText = $<HTMLInputElement>('mSeed').value.trim() || seedWord(Math.floor(Math.random() * 27000));
  const size = MAP_SIZES.find(s => s.key === $<HTMLSelectElement>('mSize').value) || MAP_SIZES[0];
  const seed = hashSeed(seedText);
  let weather = $<HTMLSelectElement>('mWeather').value;
  if (weather === 'random') { const r = (seed >>> 3) % 10; weather = ['clear', 'clear', 'clear', 'overcast', 'overcast', 'rain', 'fog', 'storm', 'snow', 'heat'][r]; }
  if (armyChoice === 'build') {
    // the army builder: the chosen ground, the enemy raised by the AI, your side empty and waiting for your cards
    let kind = kindSel.value; if (kind === 'random') kind = MAP_KINDS.filter(k => k !== 'random')[(seed >>> 5) % (MAP_KINDS.length - 1)];
    editor.openBuilder({ w: size.w, h: size.h, kind, cultures: match.cultures.slice(), budget: +$<HTMLSelectElement>('mBudget').value, weather, hour: +$<HTMLSelectElement>('mHour').value,
      dayCycle: $<HTMLInputElement>('mDays').checked, couriers: $<HTMLInputElement>('mCouriers').checked, fog: $<HTMLInputElement>('mFog').checked, player: menuMode, seed });
    return;
  }
  from = 'quick'; onBattleEnd = null; skipDeploy = false;
  screen('battle');
  if (!audio.on && $('tSound').getAttribute('aria-pressed') === 'true') audio.enable(true);
  start({ seed, kind: kindSel.value, player: menuMode, couriers: $<HTMLInputElement>('mCouriers').checked, speed: 1, cultures: match.cultures, fog: $<HTMLInputElement>('mFog').checked,
    scen: { w: size.w, h: size.h, kind: kindSel.value, weather, hour: +$<HTMLSelectElement>('mHour').value, dayCycle: $<HTMLInputElement>('mDays').checked } });
  $('eEdit').hidden = true; $('eCamp').hidden = true; $('eReplay').hidden = false; $('eNew').hidden = false;
  updateHeader();
  setTab('inspect');
};
$('mSound').onclick = () => setSound($('mSound').getAttribute('aria-pressed') !== 'true');

// editor and campaign entry points in the menu
$('eOpen').onclick = () => {
  const size = MAP_SIZES.find(s => s.key === $<HTMLSelectElement>('eSize').value) || MAP_SIZES[0];
  editor.openNew(size.w, size.h, $<HTMLSelectElement>('eKind').value, match.cultures);
};
function renderSaved() {
  const list = Editor.savedList();
  $('eSaved').innerHTML = list.length ? `<h4>Your saved battles</h4>${list.map(s => `<div class="saverow"><button data-open="${UI.esc(s.id)}">${UI.esc(s.name)}<small>${UI.esc(s.info)}</small></button><button class="ic" data-del="${UI.esc(s.id)}" aria-label="Delete ${UI.esc(s.name)}">×</button></div>`).join('')}` : '';
  campaign.renderMenu();
}
$('eSaved').addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const o = t.closest<HTMLElement>('[data-open]'); if (o) { editor.openSaved(o.dataset.open!); return; }
  const d = t.closest<HTMLElement>('[data-del]'); if (d) UI.ask('Delete this saved battle?', 'Delete').then(ok => { if (ok) { Editor.deleteSaved(d.dataset.del!); renderSaved(); } });
});

function showReport() {
  if (!lastReport || mode !== 'battle') return;
  $('endBody').innerHTML = UI.reportHTML(lastReport, player);
  $('end').hidden = false;
  $<HTMLSelectElement>('view').disabled = false;
  dirtyPanel = true;
}
$('eReplay').onclick = () => { $('end').hidden = true; start({ ...cfg, speed: 1 }); };
$('eNew').onclick = () => openMenu();
$('eClose').onclick = () => { $('end').hidden = true; };

// ---------------- the editor and the campaign ----------------
export interface App {
  R: Renderer; audio: BattleAudio; cv: HTMLCanvasElement;
  screen: (m: Mode) => void;
  fight: (c: StartCfg, origin: From, opts?: { skipDeploy?: boolean; onEnd?: (rep: any) => void }) => void;
  toast: (s: string) => void;
  openMenu: () => void;
  zoomAt: (sx: number, sy: number, f: number) => void;
  soundOn: () => boolean;
}
const app: App = { R, audio, cv, screen, fight, toast, openMenu, zoomAt, soundOn: () => $('tSound').getAttribute('aria-pressed') === 'true' };
const editor = new Editor(app, $('tab-editor'));
const campaign = new CampaignScreen(app);

// ---------------- boot ----------------
new ResizeObserver(() => {
  if (mode === 'campaign') return;
  const fitNow = !R.st || Math.abs(R.cam.z - Math.min(R.W / (MAP_W + 24), R.H / (MAP_H + 24))) < 1e-3;
  R.resize(); if (fitNow) R.fit();
}).observe(cv);
R.onThunder = () => { if (mode === 'battle') audio.ui('thunder', 0.7); };
rollSeed();
updateSpeedUI();
setTab('inspect');
// a battle plays behind the menu, so the table is alive from the first second
startBackground();
openMenu();
if (location.hash === '#editor') { setMenuTab('editor'); }
else if (location.hash === '#campaign') { setMenuTab('campaign'); }
requestAnimationFrame(frame);
(window as any).__epoch = { R, editor, campaign, get cur() { return cur; }, get st() { return st; }, get mode() { return mode; }, get sel() { return sel; } };   // for automated checks
