// The campaign screen: a hex map of the region drawn like a painted war-game board. March armies,
// besiege and recruit, follow the war in the chronicle, and step in with war powers. Every clash
// opens a battle you can command, watch or leave to the dice.
import * as M from '../campaign/model';
import * as D from '../sim/data';
import { CULTURES, TYPES, WEATHER, MATCHUPS } from '../sim/data';
import { hashSeed, seedWord } from '../sim/rng';
import { esc, ask } from './ui';
import type { App } from './main';

const KEY = 'epoch.campaign.v1';
const S = 24;                                   // hex radius, map units
const TER_COL = ['#9aa865', '#b4a85c', '#4d6a35', '#a1965f', '#8b847a', '#6f8a68', '#3e6b90', '#4d7fa2'];
type CTool = { key: string; hint: string; target: 'army' | 'town' | 'hex'; apply: (c: M.Campaign, id: number) => void };

export class CampaignScreen {
  c: M.Campaign | null = null;
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private dpr = 1; private W = 1; private H = 1;
  cam = { x: 0, y: 0, z: 1 };
  private base: HTMLCanvasElement | null = null; private baseFor = '';
  private own: HTMLCanvasElement | null = null; private ownVer = -1;
  private vis: Uint8Array | null = null; private visT = -1;
  sel: { kind: 'army' | 'town' | 'hex'; id: number } | null = null;
  private hoverHex = -1; private moveMode = false; private tool: CTool | null = null;
  running = false; speed = 1; private acc = 0; private last = 0;
  private tab = 'sel'; private dirty = true; private lastPanel = 0;
  private tside: number[] = [0, 1];
  private menuMatch = 'medieval'; private menuMode = 0;
  private toastT: any = 0;
  private parts: { x: number; y: number; v: number }[] = [];
  private powSide = 0;

  constructor(private app: App) {
    this.cv = document.getElementById('ccv') as HTMLCanvasElement;
    this.g = this.cv.getContext('2d')!;
    this.bindInput();
    this.bindUI();
  }
  private $(id: string) { return document.getElementById(id) as HTMLElement; }

  // ---------------- the menu tab ----------------
  renderMenu() {
    const box = this.$('cMatch');
    if (!box.childElementCount) {
      box.innerHTML = MATCHUPS.map(m => `<button data-key="${m.key}" aria-pressed="false"><small>${esc(m.era)}</small><b>${esc(m.title)}</b></button>`).join('');
      box.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (b) { this.menuMatch = b.dataset.key!; this.renderMenu(); } });
      this.$('cModes').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (b) { this.menuMode = +b.dataset.mode!; this.renderMenu(); } });
      (this.$('cSeed') as HTMLInputElement).value = seedWord((Math.random() * 27000) | 0);
      this.$('cStart').onclick = () => this.startNew();
      this.$('cSaved').addEventListener('click', e => {
        const t = e.target as HTMLElement;
        if (t.closest('[data-cont]')) this.continueSaved();
        else if (t.closest('[data-cdel]')) ask('Delete the saved campaign?', 'Delete').then(ok => { if (ok) { localStorage.removeItem(KEY); this.renderMenu(); } });
      });
    }
    box.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.key === this.menuMatch)));
    const m = MATCHUPS.find(x => x.key === this.menuMatch) || MATCHUPS[0];
    this.$('c0b').textContent = `Lead ${CULTURES[m.cultures[0]].name}`; this.$('c1b').textContent = `Lead ${CULTURES[m.cultures[1]].name}`;
    this.$('cModes').querySelectorAll<HTMLButtonElement>('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.mode! === this.menuMode)));
    const s = this.loadSaved();
    this.$('cSaved').innerHTML = s ? `<h4>Your campaign</h4><div class="saverow"><button data-cont>Continue: ${esc(CULTURES[s.factions[0].culture].name)} against ${esc(CULTURES[s.factions[1].culture].name)}<small>${esc(M.dateText(s))} · day ${s.day + 1}${s.over ? ' · the war is over' : ''}</small></button><button class="ic" data-cdel aria-label="Delete the saved campaign">×</button></div>` : '';
  }
  private loadSaved(): M.Campaign | null { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  save(quiet = false) {
    if (!this.c) return;
    try { localStorage.setItem(KEY, JSON.stringify(this.c)); if (!quiet) this.toast('Campaign saved in this browser.'); }
    catch (e) { if (!quiet) this.toast('Could not save: the browser\'s storage is full or blocked.'); }
  }
  private startNew(sure = false) {
    const m = MATCHUPS.find(x => x.key === this.menuMatch) || MATCHUPS[0];
    const seedText = (this.$('cSeed') as HTMLInputElement).value.trim() || seedWord((Math.random() * 27000) | 0);
    const saved = this.loadSaved();
    if (!sure && saved && !saved.over) { ask('Start a new war? Your saved campaign will be replaced when this one is saved.', 'Start a new war').then(ok => { if (ok) this.startNew(true); }); return; }
    this.c = M.newCampaign({ seed: hashSeed(seedText), cultures: m.cultures, player: this.menuMode, size: (this.$('cSize') as HTMLSelectElement).value as 's' | 'm' | 'l', match: m.key });
    this.enter(true);
    this.save(true);
    this.toast(this.c.player >= 0 ? 'Select an army, then right-click (or press "March to…") to send it somewhere. Space starts the clock.' : 'Press space or the play button to start the war.');
  }
  private continueSaved() {
    const s = this.loadSaved(); if (!s) return;
    this.c = s; this.enter(true);
  }
  // back from a tactical battle
  reopen() {
    if (!this.c) { this.app.openMenu(); return; }
    this.enter(false);
    if (this.c.lastResult) this.showResult(this.c.lastResult);
  }

  private enter(fit: boolean) {
    this.app.screen('campaign');
    this.running = false; this.sel = null; this.moveMode = false; this.tool = null;
    this.base = null; this.own = null; this.vis = null;
    requestAnimationFrame(() => { this.resize(); if (fit) this.fit(); });
    this.setTab(this.tab);
    this.updateBar();
    if (this.c && this.c.pending) setTimeout(() => this.showBattle(), 50);
    else if (this.c && this.c.over) setTimeout(() => this.showOver(), 50);
  }

  // ---------------- camera ----------------
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
  }
  private mapW() { return this.c ? S * M.SQ3 * (this.c.W + 0.5) : 100; }
  private mapH() { return this.c ? S * (1.5 * this.c.H + 0.5) : 100; }
  fit() { const z = Math.min(this.W / (this.mapW() + 30), this.H / (this.mapH() + 30)); this.cam = { x: this.mapW() / 2, y: this.mapH() / 2, z }; }
  private clampCam() {
    const minZ = Math.min(this.W / (this.mapW() + 300), this.H / (this.mapH() + 300));
    this.cam.z = Math.max(minZ, Math.min(6, this.cam.z));
    this.cam.x = Math.max(-60, Math.min(this.mapW() + 60, this.cam.x)); this.cam.y = Math.max(-60, Math.min(this.mapH() + 60, this.cam.y));
  }
  private toWorld(sx: number, sy: number) { return { x: (sx - this.W / 2) / this.cam.z + this.cam.x, y: (sy - this.H / 2) / this.cam.z + this.cam.y }; }
  private toScreen(x: number, y: number) { return { x: (x - this.cam.x) * this.cam.z + this.W / 2, y: (y - this.cam.y) * this.cam.z + this.H / 2 }; }
  private zoomAt(sx: number, sy: number, f: number) {
    const b = this.toWorld(sx, sy); this.cam.z *= f; this.clampCam(); const a = this.toWorld(sx, sy);
    this.cam.x += b.x - a.x; this.cam.y += b.y - a.y; this.clampCam();
  }
  private hexAt(x: number, y: number) {
    const c = this.c!; let best = -1, bd = 1e9;
    const r0 = Math.round((y - S) / (1.5 * S));
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= c.H) continue;
      const q0 = Math.round((x - S * M.SQ3 / 2) / (S * M.SQ3) - 0.5 * (r & 1));
      for (let q = q0 - 1; q <= q0 + 1; q++) {
        if (q < 0 || q >= c.W) continue;
        const i = r * c.W + q, p = M.hexCenter(c, i, S), d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = i; }
      }
    }
    return bd < S * 1.05 ? best : -1;
  }
  private armyPos(a: M.Army) {
    const c = this.c!, p0 = M.hexCenter(c, a.hex, S);
    let x = p0.x, y = p0.y;
    if (a.path.length && a.prog > 0) { const p1 = M.hexCenter(c, a.path[0], S); const t = Math.min(0.95, a.prog); x += (p1.x - x) * t; y += (p1.y - y) * t; }
    // armies sharing a hex stand side by side
    const same = c.armies.filter(b => b.hex === a.hex && !(b.path.length && b.prog > 0));
    const k = same.indexOf(a);
    if (same.length > 1 && k >= 0) { x += (k - (same.length - 1) / 2) * 13; y += 4; }
    return { x, y };
  }
  private seen(a: M.Army) {
    const c = this.c!;
    if (!c.fog || c.player < 0 || a.side === c.player) return true;
    return !!this.vis && !!this.vis[a.hex];
  }

  // ---------------- time ----------------
  frame(now: number) {
    const c = this.c;
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now;
    if (c && this.running && !c.pending && !c.over) {
      this.acc += dt * this.speed * 24;
      let n = 0;
      while (this.acc >= 1 && n < 300) {
        this.acc -= 1; n++;
        const before = c.log.length;
        const ok = M.stepHour(c);
        if (c.log.length !== before) { this.dirty = true; const e = c.log[c.log.length - 1]; if (e.key && e.side === c.player && c.player >= 0) this.toast(e.s); }
        if (c.hour === 0) { this.dirty = true; if (c.day % 15 === 0) this.save(true); }
        if (!ok) break;
      }
      if (n) { this.dirty = true; this.updateBar(); }
      if (c.pending) { this.running = false; this.updateBar(); this.showBattle(); }
      else if (c.over) { this.running = false; this.updateBar(); this.save(true); this.showOver(); }
    }
    if (c && c.player >= 0 && c.fog && (this.visT !== c.day * 24 + c.hour || !this.vis)) { this.vis = M.visibility(c, c.player); this.visT = c.day * 24 + c.hour; }
    this.draw(now, dt);
    if (this.dirty && now - this.lastPanel > 300) { this.lastPanel = now; this.dirty = false; this.renderPanel(); }
  }
  private setRunning(v: boolean) {
    const c = this.c; if (!c) return;
    if (v && (c.pending || c.over)) { if (c.pending) this.showBattle(); return; }
    this.running = v; this.updateBar();
    if (v) this.app.audio.ui('drum', 0.3);
  }
  private updateBar() {
    const c = this.c; if (!c) return;
    const w = WEATHER[D.WEATHER_INDEX[c.weather] ?? 0];
    this.$('cDate').textContent = M.dateText(c);
    this.$('cSub').textContent = `${M.SEASONS[M.season(c)]} · ${w.name}${c.frozen ? ' · rivers frozen' : ''} · ${c.player >= 0 ? `You lead ${CULTURES[c.factions[c.player].culture].name}` : 'Watching the war'}`;
    const f = c.player >= 0 ? c.factions[c.player] : null;
    this.$('cTreasury').textContent = f ? `${f.gold} gold · ${f.manpower} recruits` : `${c.factions.map(x => `${CULTURES[x.culture].name} ${x.gold}g`).join(' · ')}`;
    this.$('cPause').setAttribute('aria-pressed', String(!this.running));
    this.$('cPause').setAttribute('aria-label', this.running ? 'Pause' : 'Run');
    this.$('cPauseIcon').innerHTML = this.running ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>' : '<path d="M7 5l12 7-12 7z"/>';
    document.querySelectorAll<HTMLButtonElement>('#cSpeed button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === this.speed)));
    this.$('cFog').setAttribute('aria-pressed', String(c.fog));
    (this.$('cFog') as HTMLButtonElement).disabled = c.player < 0;
  }

  // ---------------- drawing ----------------
  private draw(now: number, dt: number) {
    const g = this.g, c = this.c;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#241b13'; g.fillRect(0, 0, this.W, this.H);
    if (!c) return;
    const key = `${c.seed}:${c.W}`;
    if (!this.base || this.baseFor !== key) { this.base = this.renderBase(); this.baseFor = key; }
    if (!this.own || this.ownVer !== c.version) { this.own = this.renderOwnership(); this.ownVer = c.version; }
    const z = this.cam.z;
    g.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (this.W / 2 - this.cam.x * z), this.dpr * (this.H / 2 - this.cam.y * z));
    // the board and its frame
    const mw = this.mapW(), mh = this.mapH();
    g.fillStyle = '#5a391f'; g.fillRect(-14, -14, mw + 28, mh + 28);
    g.strokeStyle = 'rgba(255,220,170,0.2)'; g.lineWidth = 1 / z; g.strokeRect(-12, -12, mw + 24, mh + 24);
    g.drawImage(this.base, 0, 0, mw, mh);
    const se = M.season(c);
    if (se === 3 || c.weather === 'snow') { g.globalAlpha = c.weather === 'snow' ? 0.32 : 0.18; g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, mw, mh); g.globalAlpha = 1; }
    if (c.frozen) { g.strokeStyle = 'rgba(235,245,255,0.85)'; g.lineWidth = 3.2; g.lineCap = 'round'; for (const r of c.rivers) this.pathLine(g, r, true); }
    g.drawImage(this.own, 0, 0, mw, mh);
    // the fog: what your scouts cannot see now
    if (c.fog && c.player >= 0 && this.vis) {
      g.fillStyle = 'rgba(30,22,14,0.38)';
      for (let i = 0; i < c.hexes.length; i++) if (!this.vis[i]) { const p = M.hexCenter(c, i, S); this.hexPath(g, p.x, p.y, S + 0.6); g.fill(); }
    }
    // the hovered hex and the selection
    if (this.hoverHex >= 0) { const p = M.hexCenter(c, this.hoverHex, S); this.hexPath(g, p.x, p.y, S - 1); g.strokeStyle = 'rgba(255,240,200,0.6)'; g.lineWidth = 1.5 / z; g.stroke(); }
    if (this.sel && this.sel.kind !== 'army') { const hx = this.sel.kind === 'town' ? c.towns[this.sel.id].hex : this.sel.id; const p = M.hexCenter(c, hx, S); this.hexPath(g, p.x, p.y, S - 1.5); g.strokeStyle = '#ffe9a0'; g.lineWidth = 2.4 / z; g.stroke(); }
    // marching orders of the selected army, and where it would go
    const sa = this.selArmy();
    if (sa && this.seen(sa)) {
      if (sa.path.length && (sa.side === c.player || c.player < 0)) this.drawPath(g, sa, sa.path, sa.side === c.player ? '#ffe9a0' : 'rgba(255,233,160,0.6)');
      if ((this.moveMode || this.rightHover) && sa.side === c.player && this.hoverHex >= 0 && this.hoverHex !== sa.hex) {
        const p = M.findPath(c, sa.hex, this.hoverHex, M.cavOnly(sa));
        if (p) this.drawPath(g, sa, p, 'rgba(255,255,255,0.75)', true);
      }
    }
    // towns, armies and labels are drawn at a fixed size on screen
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const t of c.towns) this.drawTown(g, t);
    for (const a of c.armies) if (this.seen(a)) this.drawArmy(g, a);
    // enemy armies you know of but cannot see now: their last known place
    if (c.fog && c.player >= 0) {
      const f = c.factions[c.player];
      for (const [id, it] of Object.entries(f.intel)) {
        const a = c.armies.find(x => x.id === +id); if (a && this.seen(a)) continue;
        if (this.vis && this.vis[it.hex]) continue;
        const p = M.hexCenter(c, it.hex, S), s = this.toScreen(p.x, p.y);
        g.globalAlpha = 0.55; this.token(g, s.x, s.y, 1 - c.player, `${(it.men / 1000).toFixed(1)}k?`, false); g.globalAlpha = 1;
        g.font = '600 11px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f3e9cc';
        g.fillText(`seen ${Math.max(0, Math.round(c.day - it.day))}d ago`, s.x, s.y + 26);
      }
    }
    if (c.pending) {
      const p = M.hexCenter(c, c.pending.hex, S), s = this.toScreen(p.x, p.y), k = 1 + 0.12 * Math.sin(now / 160);
      g.save(); g.translate(s.x, s.y - 26); g.scale(k, k);
      g.fillStyle = 'rgba(20,14,8,0.8)'; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
      g.strokeStyle = '#ffe9a0'; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-7, -7); g.lineTo(7, 7); g.moveTo(7, -7); g.lineTo(-7, 7); g.stroke();
      g.restore();
    }
    this.drawWeather(g, dt);
  }
  private rightHover = false;
  private hexPath(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); const px = x + r * Math.cos(a), py = y + r * Math.sin(a); if (k) g.lineTo(px, py); else g.moveTo(px, py); }
    g.closePath();
  }
  private pathLine(g: CanvasRenderingContext2D, path: number[], smooth: boolean) {
    const c = this.c!; if (path.length < 2) return;
    const pts = path.map(i => M.hexCenter(c, i, S));
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    if (!smooth) for (let k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
    else { for (let k = 1; k < pts.length - 1; k++) { const mx = (pts[k].x + pts[k + 1].x) / 2, my = (pts[k].y + pts[k + 1].y) / 2; g.quadraticCurveTo(pts[k].x, pts[k].y, mx, my); } g.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); }
    g.stroke();
  }
  private drawPath(g: CanvasRenderingContext2D, a: M.Army, path: number[], col: string, preview = false) {
    const c = this.c!, z = this.cam.z, p0 = this.armyPos(a);
    g.strokeStyle = col; g.lineWidth = 2.2 / z; g.setLineDash([6 / z, 5 / z]); g.lineCap = 'round';
    g.beginPath(); g.moveTo(p0.x, p0.y);
    for (const j of path) { const p = M.hexCenter(c, j, S); g.lineTo(p.x, p.y); }
    g.stroke(); g.setLineDash([]);
    // a mark at the end of each day's march
    let h = 0, from = a.hex, day = 1;
    const per = M.marchHours(a);
    for (const j of path) {
      h += M.moveCost(c, from, j, M.cavOnly(a)); from = j;
      while (h >= per * day) { const p = M.hexCenter(c, j, S); g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, 3 / z, 0, 7); g.fill(); day++; }
    }
    const end = M.hexCenter(c, path[path.length - 1], S);
    g.strokeStyle = col; g.lineWidth = 2 / z; g.beginPath(); g.arc(end.x, end.y, 7 / z, 0, 7); g.stroke();
    if (preview) {
      const d = M.etaDays(c, a, path);
      g.font = `700 ${13 / z}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff';
      g.fillText(d < 1 ? 'less than a day' : `${d.toFixed(1)} days`, end.x, end.y - 12 / z);
    }
  }
  private drawTown(g: CanvasRenderingContext2D, t: M.Town) {
    const c = this.c!, p = M.hexCenter(c, t.hex, S), s = this.toScreen(p.x, p.y), z = this.cam.z;
    if (s.x < -60 || s.y < -60 || s.x > this.W + 60 || s.y > this.H + 60) return;
    const col = CULTURES[c.factions[t.owner].culture];
    const k = Math.max(0.7, Math.min(1.6, z * 0.9));
    g.save(); g.translate(s.x, s.y); g.scale(k, k);
    // walls
    if (t.walls) { g.strokeStyle = '#d8d2c4'; g.lineWidth = t.walls === 2 ? 3 : 2; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; const r = 11 + t.size * 2; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); } g.closePath(); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8; g.stroke(); }
    // houses
    const n = t.size === 3 ? 9 : t.size === 2 ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = i === 0 ? 0 : 3 + (i % 3) * 3;
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.75;
      g.fillStyle = '#e9dfc6'; g.fillRect(x - 3, y - 1.5, 6, 4);
      g.fillStyle = col.color; g.beginPath(); g.moveTo(x - 3.6, y - 1.4); g.lineTo(x, y - 4.6); g.lineTo(x + 3.6, y - 1.4); g.closePath(); g.fill();
    }
    if (t.capital) { g.fillStyle = '#e8c35a'; g.strokeStyle = '#3a2a10'; g.lineWidth = 0.8; star(g, 0, -15, 5); }
    // a siege: tents round the town
    if (c.armies.some(a => a.siege === t.id)) { g.strokeStyle = '#f0d070'; g.lineWidth = 2; g.setLineDash([2, 3]); g.beginPath(); g.arc(0, 0, 19 + t.size * 2, 0, 7); g.stroke(); g.setLineDash([]); }
    g.restore();
    if (z > 0.55) {
      g.font = `${t.capital ? 700 : 600} ${t.capital ? 13 : 12}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
      const label = t.name, tw = g.measureText(label).width, y = s.y + 12 * k + 2;
      g.fillStyle = 'rgba(25,18,10,0.7)'; g.fillRect(s.x - tw / 2 - 4, y - 1, tw + 8, 16);
      g.fillStyle = col.light; g.fillRect(s.x - tw / 2 - 4, y - 1, 3, 16);
      g.fillStyle = '#f3e9cc'; g.fillText(label, s.x, y);
      g.textBaseline = 'alphabetic';
    }
  }
  private drawArmy(g: CanvasRenderingContext2D, a: M.Army) {
    const c = this.c!, p = this.armyPos(a), s = this.toScreen(p.x, p.y);
    if (s.x < -40 || s.y < -40 || s.x > this.W + 40 || s.y > this.H + 40) return;
    const men = M.armyMen(a);
    const selected = this.sel && this.sel.kind === 'army' && this.sel.id === a.id;
    this.token(g, s.x, s.y - 10, a.side, men >= 1000 ? `${(men / 1000).toFixed(1)}k` : String(men), !!selected, a.siege >= 0, a.food <= 0);
  }
  // an army on the board: a painted stand with its flag and its strength
  private token(g: CanvasRenderingContext2D, x: number, y: number, side: number, label: string, selected: boolean, siege = false, hungry = false) {
    const c = this.c!, col = CULTURES[c.factions[side].culture];
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(1.5, 12, 15, 5, 0, 0, 7); g.fill();
    if (selected) { g.strokeStyle = '#ffe9a0'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 10, 17, 7, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#3b2a1a'; g.beginPath(); g.ellipse(0, 10, 14, 5.5, 0, 0, 7); g.fill();
    g.fillStyle = col.color; g.fillRect(-13, -2, 26, 12);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(-13, -2, 26, 3);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.strokeRect(-13, -2, 26, 12);
    g.fillStyle = '#f6efdc'; g.font = '700 10px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 4.5);
    // the flag
    g.strokeStyle = '#2a1c10'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-9, -2); g.lineTo(-9, -20); g.stroke();
    g.fillStyle = col.light; g.beginPath(); g.moveTo(-9, -20); g.lineTo(5, -17); g.lineTo(-9, -13); g.closePath(); g.fill();
    if (siege) { g.fillStyle = '#f0d070'; g.font = '700 9px sans-serif'; g.fillText('SIEGE', 0, 20); }
    if (hungry) { g.fillStyle = '#ff9a7a'; g.font = '700 9px sans-serif'; g.fillText('STARVING', 0, siege ? 30 : 20); }
    g.textBaseline = 'alphabetic';
    g.restore();
  }
  private drawWeather(g: CanvasRenderingContext2D, dt: number) {
    const c = this.c!, w = c.weather;
    const want = w === 'rain' || w === 'storm' ? 140 : w === 'snow' ? 110 : 0;
    while (this.parts.length < want) this.parts.push({ x: Math.random() * this.W, y: Math.random() * this.H, v: 0.5 + Math.random() });
    if (this.parts.length > want) this.parts.length = want;
    if (!want) { if (w === 'fog') { g.fillStyle = 'rgba(220,220,214,0.18)'; g.fillRect(0, 0, this.W, this.H); } return; }
    const snow = w === 'snow', sp = this.running ? 1 : 0.25;
    g.strokeStyle = 'rgba(220,230,240,0.45)'; g.fillStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1;
    g.beginPath();
    for (const p of this.parts) {
      p.y += (snow ? 30 : 420) * p.v * dt * sp; p.x += (snow ? Math.sin(p.y / 30) * 10 : 60) * dt * sp;
      if (p.y > this.H) { p.y = -5; p.x = Math.random() * this.W; } if (p.x > this.W) p.x -= this.W;
      if (snow) { g.moveTo(p.x + 1.4, p.y); g.arc(p.x, p.y, 1.4 * p.v, 0, 7); } else { g.moveTo(p.x, p.y); g.lineTo(p.x - 2, p.y - 9 * p.v); }
    }
    if (snow) g.fill(); else g.stroke();
  }
  // the land, rivers and roads, painted once
  private renderBase() {
    const c = this.c!, sc = 2, cv = document.createElement('canvas');
    cv.width = Math.ceil(this.mapW() * sc); cv.height = Math.ceil(this.mapH() * sc);
    const g = cv.getContext('2d')!; g.scale(sc, sc);
    g.fillStyle = '#8f9c5c'; g.fillRect(0, 0, this.mapW(), this.mapH());
    const rnd = mul(c.seed ^ 0x51ed);
    for (let i = 0; i < c.hexes.length; i++) {
      const h = c.hexes[i], p = M.hexCenter(c, i, S);
      const j = (rnd() - 0.5) * 14;
      g.fillStyle = shade(TER_COL[h.t], j);
      this.hexPath(g, p.x, p.y, S + 0.7); g.fill();
    }
    // the sea has a shore
    for (let i = 0; i < c.hexes.length; i++) if (c.hexes[i].coast) { const p = M.hexCenter(c, i, S); for (const nb of M.neighbors(c, i)) if (c.hexes[nb].t === M.T_SEA) { const q = M.hexCenter(c, nb, S); g.fillStyle = 'rgba(230,214,160,0.55)'; g.beginPath(); g.arc((p.x * 2 + q.x) / 3, (p.y * 2 + q.y) / 3, S * 0.45, 0, 7); g.fill(); } }
    for (let i = 0; i < c.hexes.length; i++) this.decorate(g, i, rnd);
    g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 0.8;
    for (let i = 0; i < c.hexes.length; i++) { const p = M.hexCenter(c, i, S); this.hexPath(g, p.x, p.y, S); g.stroke(); }
    // rivers, then roads over them (bridges)
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of c.rivers) { g.strokeStyle = '#2f5c80'; g.lineWidth = 5; this.pathLine(g, r, true); g.strokeStyle = '#5f93bb'; g.lineWidth = 2.6; this.pathLine(g, r, true); }
    for (const r of c.roads) { g.strokeStyle = 'rgba(70,48,24,0.55)'; g.lineWidth = 2.6; this.pathLine(g, r, false); g.strokeStyle = '#c9ad7a'; g.lineWidth = 1.4; g.setLineDash([4, 2]); this.pathLine(g, r, false); g.setLineDash([]); }
    return cv;
  }
  private decorate(g: CanvasRenderingContext2D, i: number, rnd: () => number) {
    const c = this.c!, h = c.hexes[i], p = M.hexCenter(c, i, S);
    if (h.t === M.T_FOREST) {
      for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * S * 0.72, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, s = 3 + rnd() * 2;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + 1, y + 1.4, s, 0, 7); g.fill();
        g.fillStyle = shade('#3c5a28', (rnd() - 0.5) * 20); g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
        g.fillStyle = 'rgba(160,200,110,0.3)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.3, s * 0.45, 0, 7); g.fill(); }
    } else if (h.t === M.T_HILLS) {
      for (let k = 0; k < 3; k++) { const x = p.x + (k - 1) * 8 + (rnd() - 0.5) * 4, y = p.y + (k % 2) * 6 - 3; g.fillStyle = 'rgba(90,70,40,0.35)'; g.beginPath(); g.ellipse(x + 1.5, y + 1, 8, 5, 0, Math.PI, 0); g.fill(); g.fillStyle = 'rgba(210,195,140,0.55)'; g.beginPath(); g.ellipse(x, y, 7, 4.5, 0, Math.PI, 0); g.fill(); }
    } else if (h.t === M.T_MOUNT) {
      for (let k = 0; k < 3; k++) { const x = p.x + (k - 1) * 9 + (rnd() - 0.5) * 3, y = p.y + 6 - (k === 1 ? 4 : 0), hh = 13 + rnd() * 5;
        g.fillStyle = '#6d665d'; g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x, y - hh); g.lineTo(x + 8, y); g.closePath(); g.fill();
        g.fillStyle = '#a49c90'; g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x, y - hh); g.lineTo(x - 1, y); g.closePath(); g.fill();
        g.fillStyle = '#f2f0ea'; g.beginPath(); g.moveTo(x - 3, y - hh + 5); g.lineTo(x, y - hh); g.lineTo(x + 3, y - hh + 5); g.closePath(); g.fill(); }
    } else if (h.t === M.T_FARM) {
      g.save(); this.hexPath(g, p.x, p.y, S - 1); g.clip();
      for (let k = -4; k < 4; k++) { g.fillStyle = k % 2 ? 'rgba(220,196,110,0.45)' : 'rgba(140,150,70,0.35)'; g.save(); g.translate(p.x, p.y); g.rotate(0.5 + (i % 3) * 0.6); g.fillRect(-S, k * 6, S * 2, 5); g.restore(); }
      g.restore();
    } else if (h.t === M.T_MARSH) {
      g.strokeStyle = 'rgba(40,70,60,0.6)'; g.lineWidth = 1;
      for (let k = 0; k < 7; k++) { const x = p.x + (rnd() - 0.5) * S * 1.2, y = p.y + (rnd() - 0.5) * S; g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y); g.lineTo(x - 1, y - 3); g.moveTo(x, y); g.lineTo(x + 1.5, y - 3); g.stroke(); }
      g.fillStyle = 'rgba(80,120,140,0.35)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(p.x + (rnd() - 0.5) * S, p.y + (rnd() - 0.5) * S * 0.8, 4, 2, 0, 0, 7); g.fill(); }
    } else if (h.t === M.T_SEA || h.t === M.T_LAKE) {
      g.strokeStyle = 'rgba(200,225,240,0.35)'; g.lineWidth = 1;
      for (let k = 0; k < 3; k++) { const x = p.x + (rnd() - 0.5) * S, y = p.y + (rnd() - 0.5) * S; g.beginPath(); g.moveTo(x - 4, y); g.quadraticCurveTo(x - 2, y - 2, x, y); g.quadraticCurveTo(x + 2, y + 2, x + 4, y); g.stroke(); }
    } else {
      g.strokeStyle = 'rgba(60,80,30,0.35)'; g.lineWidth = 0.8;
      for (let k = 0; k < 5; k++) { const x = p.x + (rnd() - 0.5) * S * 1.3, y = p.y + (rnd() - 0.5) * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1, y - 2.5); g.moveTo(x, y); g.lineTo(x + 1, y - 2.5); g.stroke(); }
    }
  }
  // who holds what: a wash of colour and a painted border
  private renderOwnership() {
    const c = this.c!, sc = 2, cv = document.createElement('canvas');
    cv.width = Math.ceil(this.mapW() * sc); cv.height = Math.ceil(this.mapH() * sc);
    const g = cv.getContext('2d')!; g.scale(sc, sc);
    for (let i = 0; i < c.hexes.length; i++) {
      const h = c.hexes[i]; if (h.owner < 0) continue;
      const p = M.hexCenter(c, i, S); g.fillStyle = hexA(CULTURES[c.factions[h.owner].culture].color, 0.13);
      this.hexPath(g, p.x, p.y, S + 0.5); g.fill();
    }
    g.lineCap = 'round';
    for (let i = 0; i < c.hexes.length; i++) {
      const h = c.hexes[i]; if (h.owner < 0) continue;
      const p = M.hexCenter(c, i, S);
      for (const nb of M.neighbors(c, i)) {
        const o = c.hexes[nb].owner; if (o === h.owner || o < 0) continue;
        const q = M.hexCenter(c, nb, S), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
        const ex = -dy / L * S * 0.5, ey = dx / L * S * 0.5, ix = -dx / L * 2, iy = -dy / L * 2;
        g.strokeStyle = hexA(CULTURES[c.factions[h.owner].culture].color, 0.9); g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(mx - ex + ix, my - ey + iy); g.lineTo(mx + ex + ix, my + ey + iy); g.stroke();
      }
    }
    return cv;
  }

  // ---------------- picking and input ----------------
  private selArmy() { return this.sel && this.sel.kind === 'army' && this.c ? this.c.armies.find(a => a.id === this.sel!.id) || null : null; }
  private pick(sx: number, sy: number): { kind: 'army' | 'town' | 'hex'; id: number } | null {
    const c = this.c!;
    let best: M.Army | null = null, bd = 20;
    for (const a of c.armies) { if (!this.seen(a)) continue; const p = this.armyPos(a), s = this.toScreen(p.x, p.y); const d = Math.hypot(s.x - sx, s.y - 10 - sy); if (d < bd) { bd = d; best = a; } }
    if (best) return { kind: 'army', id: best.id };
    for (const t of c.towns) { const p = M.hexCenter(c, t.hex, S), s = this.toScreen(p.x, p.y); if (Math.hypot(s.x - sx, s.y - sy) < 16) return { kind: 'town', id: t.id }; }
    const w = this.toWorld(sx, sy), h = this.hexAt(w.x, w.y);
    return h >= 0 ? { kind: 'hex', id: h } : null;
  }
  private bindInput() {
    const cv = this.cv;
    const ptrs = new Map<number, { x: number; y: number; x0: number; y0: number; btn: number }>();
    let moved = false, pinch0 = 0, pinchZ = 1;
    const local = (e: MouseEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); const p = local(e);
      ptrs.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, btn: e.button }); moved = false;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); pinchZ = this.cam.z; }
      if (e.button === 2) this.rightHover = true;
    });
    cv.addEventListener('pointermove', e => {
      const p = local(e), P = ptrs.get(e.pointerId);
      if (this.c) { const w = this.toWorld(p.x, p.y); this.hoverHex = this.hexAt(w.x, w.y); }
      if (!P) return;
      const dx = p.x - P.x, dy = p.y - P.y; P.x = p.x; P.y = p.y;
      if (Math.hypot(p.x - P.x0, p.y - P.y0) > 6) moved = true;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinchZ * d / Math.max(1, pinch0) / this.cam.z); return; }
      if (moved && P.btn !== 2) { this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.clampCam(); }
    });
    const up = (e: PointerEvent) => {
      const P = ptrs.get(e.pointerId); if (!P) return; ptrs.delete(e.pointerId);
      const p = local(e);
      if (ptrs.size) return;
      if (P.btn === 2) { this.rightHover = false; if (!moved || true) this.command(p.x, p.y); return; }
      if (!moved) this.click(p.x, p.y);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); this.rightHover = false; });
    cv.addEventListener('pointerleave', () => { if (!ptrs.size) this.hoverHex = -1; });
    cv.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018))); }, { passive: false });
  }
  private click(sx: number, sy: number) {
    const c = this.c; if (!c) return;
    const hit = this.pick(sx, sy);
    if (this.tool) {
      if (!hit) return;
      let id = -1;
      if (this.tool.target === 'army' && hit.kind === 'army') id = hit.id;
      else if (this.tool.target === 'town') id = hit.kind === 'town' ? hit.id : hit.kind === 'hex' && c.hexes[hit.id].town >= 0 ? c.hexes[hit.id].town : -1;
      else if (this.tool.target === 'hex') id = hit.kind === 'hex' ? hit.id : hit.kind === 'town' ? c.towns[hit.id].hex : c.armies.find(a => a.id === hit.id)!.hex;
      if (id < 0) { this.toast(`Click ${this.tool.target === 'army' ? 'an army' : this.tool.target === 'town' ? 'a town' : 'a place on the map'}.`); return; }
      this.tool.apply(c, id); this.app.audio.ui('drum', 0.4);
      this.base = this.base; this.dirty = true; this.updateBar();
      if (c.pending) this.showBattle();
      return;
    }
    if (this.moveMode) { this.moveMode = false; this.$('cHint').hidden = true; this.command(sx, sy); return; }
    this.sel = hit; this.dirty = true; this.lastPanel = 0;
    if (hit) this.app.audio.ui('tick');
    this.setTab('sel');
  }
  // right-click: send the selected army there (or at that enemy)
  private command(sx: number, sy: number) {
    const c = this.c, a = this.selArmy(); if (!c || !a) return;
    if (a.side !== c.player) { if (c.player >= 0) this.toast('That army is not yours to command.'); return; }
    const w = this.toWorld(sx, sy), h = this.hexAt(w.x, w.y);
    if (h < 0) return;
    if (h === a.hex) { a.path = []; a.dest = -1; this.dirty = true; return; }
    if (!M.orderMarch(c, a, h)) { this.toast('There is no way to get there.'); return; }
    this.app.audio.ui('tick'); this.dirty = true;
  }
  key(e: KeyboardEvent) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!this.$('cBattle').hidden) return;
    if (k === ' ') { e.preventDefault(); this.setRunning(!this.running); }
    else if (k >= '1' && k <= '4') { this.speed = [0.5, 1, 4, 10][+k - 1]; this.updateBar(); }
    else if (k === 'Escape') { if (this.tool) this.setTool(null); else if (this.moveMode) { this.moveMode = false; this.$('cHint').hidden = true; } else { this.sel = null; this.dirty = true; } }
    else if (k === 'f') this.fit();
    else if (k === '+' || k === '=') this.zoomAt(this.W / 2, this.H / 2, 1.25);
    else if (k === '-') this.zoomAt(this.W / 2, this.H / 2, 0.8);
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) {
      e.preventDefault(); const s = 60 / this.cam.z;
      if (k === 'ArrowLeft') this.cam.x -= s; if (k === 'ArrowRight') this.cam.x += s; if (k === 'ArrowUp') this.cam.y -= s; if (k === 'ArrowDown') this.cam.y += s; this.clampCam();
    }
  }

  // ---------------- the bar and the panel ----------------
  private bindUI() {
    this.$('cPause').onclick = () => this.setRunning(!this.running);
    document.querySelectorAll<HTMLButtonElement>('#cSpeed button').forEach(b => b.onclick = () => { this.speed = +b.dataset.v!; this.updateBar(); if (!this.running) this.setRunning(true); });
    this.$('cFog').onclick = () => { if (!this.c || this.c.player < 0) return; this.c.fog = !this.c.fog; this.updateBar(); };
    this.$('cSave').onclick = () => this.save();
    this.$('cMenu').onclick = () => { this.save(true); this.running = false; this.app.openMenu(); };
    document.querySelectorAll<HTMLButtonElement>('#cTabs button').forEach(b => b.onclick = () => this.setTab(b.dataset.tab!));
    for (const id of ['ct-sel', 'ct-war', 'ct-chron', 'ct-cpow']) this.$(id).addEventListener('click', e => this.panelClick(e));
  }
  private setTab(t: string) {
    this.tab = t;
    document.querySelectorAll<HTMLButtonElement>('#cTabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    for (const id of ['sel', 'war', 'chron', 'cpow']) this.$(`ct-${id}`).hidden = id !== t;
    if (t !== 'cpow') this.setTool(null);
    this.dirty = true; this.lastPanel = 0;
  }
  private renderPanel() {
    const c = this.c; if (!c) return;
    if (this.tab === 'sel') this.$('ct-sel').innerHTML = this.selHTML();
    else if (this.tab === 'war') this.$('ct-war').innerHTML = this.warHTML();
    else if (this.tab === 'chron') this.$('ct-chron').innerHTML = `<ul class="chron">${c.log.slice().reverse().slice(0, 150).map(l => `<li class="${l.side === 0 ? 'rome' : l.side === 1 ? 'mac' : ''}"><span>${esc(M.dateText(c, l.day))}</span>${l.key ? `<b>${esc(l.s)}</b>` : esc(l.s)}</li>`).join('')}</ul>`;
    else if (this.tab === 'cpow') this.$('ct-cpow').innerHTML = this.powHTML();
  }
  private bar(v: number, col = 'var(--accent-bg)') { return `<div class="bt"><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%;background:${col}"></i></div>`; }
  private selHTML() {
    const c = this.c!;
    if (!this.sel) return `<div class="pw"><p class="hint">${c.player >= 0 ? 'Click one of your armies to see its regiments, its supplies and its general. Right-click a place on the map to march there; a dot marks the end of each day\'s march. Click a town to recruit or fortify it.' : 'Click any army or town to see what it is doing. Use the War powers tab to step in.'}</p>
      <p class="hint">Armies eat. At home they are fed from your towns; in enemy country they live off the land, which runs out, and in winter it gives nothing. Starving armies lose men every day.</p></div>`;
    if (this.sel.kind === 'army') {
      const a = c.armies.find(x => x.id === this.sel!.id);
      if (!a) return '<p class="hint">That army is gone.</p>';
      const mine = a.side === c.player, full = mine || c.player < 0;
      const cu = CULTURES[c.factions[a.side].culture], men = M.armyMen(a);
      const status = a.siege >= 0 ? `Besieging ${esc(c.towns[a.siege].name)}, day ${c.towns[a.siege].siegeDays}.` : a.path.length ? `Marching to ${esc(M.placeName(c, a.path[a.path.length - 1]))}, about ${Math.max(0.1, M.etaDays(c, a, a.path)).toFixed(1)} days.` : a.resting ? 'Resting.' : 'Halted.';
      const here = c.armies.filter(b => b !== a && b.hex === a.hex && b.side === a.side);
      const town = c.hexes[a.hex].town >= 0 ? c.towns[c.hexes[a.hex].town] : null;
      const actions = mine ? `<div class="pgrid">
          <button class="pbtn" data-c="march">March to…</button>
          <button class="pbtn" data-c="halt">Halt</button>
          <button class="pbtn" data-c="forced" aria-pressed="${a.forced}">Forced march</button>
          <button class="pbtn" data-c="rest" aria-pressed="${a.resting}">Rest</button>
          <button class="pbtn" data-c="split"${a.units.length < 2 ? ' disabled' : ''}>Split in two</button>
          ${here.length ? `<button class="pbtn" data-c="merge" data-v="${here[0].id}">Join ${esc(here[0].name)}</button>` : ''}
          ${a.siege >= 0 ? '<button class="pbtn primary" data-c="assault">Storm the town</button>' : ''}
          ${town && town.owner === a.side ? `<button class="pbtn" data-c="town" data-v="${town.id}">Recruit at ${esc(town.name)}</button>` : ''}
        </div>` : '';
      const units = full ? `<h4>Regiments</h4><div class="cunits">${a.units.map(u => { const T = TYPES[D.TYPE_INDEX[u.k]]; return `<div class="cu" style="grid-template-columns:1fr 64px 52px"><span>${esc(u.name)}<br><small class="muted">${esc(T.plural)} · ${u.exp > 0.5 ? 'veterans' : u.exp < -0.2 ? 'recruits' : 'trained'}</small></span>${this.bar(u.str)}<b>${M.unitMen(u)}</b></div>`; }).join('')}</div>` : `<p class="hint">Your scouts count about ${Math.round(men / 500) * 500 || men} men in ${a.units.length} regiments.</p>`;
      return `<div class="pw"><h3 class="${a.side === 0 ? 'rome' : 'mac'}" style="margin:0">${esc(a.name)}</h3>
        <div class="army-sum">${esc(cu.name)} · ${full ? `${men} men` : 'strength uncertain'} · ${esc(a.gen.name)}, <span title="${esc(M.TRAIT_TIPS[a.gen.trait])}">${esc(a.gen.trait.toLowerCase())}</span>, ${'★'.repeat(a.gen.skill)}${'☆'.repeat(5 - a.gen.skill)}</div>
        ${full ? `<p class="hint">${status}${c.factions[a.side].ai && a.intent ? ` <i>${esc(a.intent)}</i>` : ''}</p>
        <div class="stat"><span>Food</span>${this.bar(a.food / 20, a.food < 4 ? '#c0503a' : undefined)}<b>${Math.round(a.food)} days</b></div>
        <div class="stat"><span>Morale</span>${this.bar(a.morale)}<b>${Math.round(a.morale * 100)}%</b></div>
        <div class="stat"><span>Fatigue</span>${this.bar(a.fatigue, '#a48a5a')}<b>${Math.round(a.fatigue * 100)}%</b></div>` : ''}
        ${actions}${units}</div>`;
    }
    if (this.sel.kind === 'town') return this.townHTML(c.towns[this.sel.id]);
    const h = c.hexes[this.sel.id];
    return `<div class="pw"><h3 style="margin:0">${esc(M.placeName(c, this.sel.id).replace(/^(\w)/, m => m.toUpperCase()))}</h3>
      <div class="army-sum">${M.TER_NAMES[h.t]}${h.river ? ', a river' : ''}${h.road ? ', a road' : ''} · ${h.owner >= 0 ? esc(CULTURES[c.factions[h.owner].culture].name) : 'nobody\'s'} land</div>
      <div class="stat"><span>Forage</span>${this.bar(h.forage)}<b>${Math.round(h.forage * 100)}%</b></div>
      <p class="ptip">A battle here would be fought on a ${esc((D.MAP_KIND_NAMES[M.battleKind(c, { hex: this.sel.id, att: [], def: [], town: h.town, attSide: 0, defSide: 1, kind: 'field' })] || '').toLowerCase())} table.</p></div>`;
  }
  private townHTML(t: M.Town) {
    const c = this.c!, mine = t.owner === c.player, cu = CULTURES[c.factions[t.owner].culture];
    const besieger = c.armies.find(a => a.siege === t.id);
    const size = ['', 'Village', 'Town', 'City'][t.size];
    const f = c.factions[t.owner];
    const rec = mine ? `<h4>Recruit</h4><p class="ptip">${f.gold} gold and ${f.manpower} recruits available. New regiments join an army in the town, or form a new one.</p>
      <div class="unitlist">${M.recruitable(f.culture).map(T => { const k = M.unitCost(T.key); return `<button class="pbtn" data-c="recruit" data-v="${T.key}" data-t="${t.id}"${f.gold < k.gold || f.manpower < k.men ? ' disabled' : ''}><span>${esc(T.plural)}</span><small>${k.gold} gold · ${k.men} men · ${k.days} days</small></button>`; }).join('')}</div>
      ${t.walls < 2 ? `<div class="prow"><button class="pbtn" data-c="walls" data-v="${t.id}">${t.walls ? 'Strengthen the walls' : 'Build walls'} (${220 * (t.walls + 1)} gold)</button></div>` : ''}` : '';
    return `<div class="pw"><h3 class="${t.owner === 0 ? 'rome' : 'mac'}" style="margin:0">${esc(t.name)}${t.capital ? ' ★' : ''}</h3>
      <div class="army-sum">${size} of ${esc(cu.name)}${t.capital ? ', the capital' : ''} · ${t.walls === 2 ? 'strong walls' : t.walls ? 'walls' : 'no walls'} · garrison ${t.garrison}</div>
      ${besieger ? `<p class="hint"><b>Under siege</b> by ${esc(besieger.name)} for ${t.siegeDays} days. Food for ${Math.max(0, Math.round(t.food))} more days.</p>` : ''}
      ${t.queue.length ? `<p class="ptip">Training: ${t.queue.map(q => `${esc(TYPES[D.TYPE_INDEX[q.k]].plural)} (${q.days} days)`).join(', ')}</p>` : ''}
      ${rec}</div>`;
  }
  private warHTML() {
    const c = this.c!;
    const rows = c.factions.map(f => {
      const cu = CULTURES[f.culture], towns = c.towns.filter(t => t.owner === f.side), arm = c.armies.filter(a => a.side === f.side);
      const men = arm.reduce((s, a) => s + M.armyMen(a), 0), cap = c.towns.find(t => t.capital && t.founder === f.side)!;
      return `<div class="edarmy ${f.side === 0 ? 'rome' : 'mac'}"><h4 style="margin:0">${esc(cu.name)} ${f.side === c.player ? '(you)' : f.ai ? '(AI)' : ''}</h4>
        <div class="army-sum">${towns.length} of ${c.towns.length} towns · ${arm.length} armies · ${men} men in the field · ${f.gold} gold · ${f.manpower} recruits</div>
        <div class="army-sum">Capital: ${esc(cap.name)}${cap.owner !== f.side ? ' (lost!)' : ''}</div></div>`;
    });
    const p0 = c.armies.filter(a => a.side === 0).reduce((s, a) => s + M.power(c, [a]), 0), p1 = c.armies.filter(a => a.side === 1).reduce((s, a) => s + M.power(c, [a]), 0);
    return `<div class="pw"><h4>${esc(M.dateText(c))}</h4><p class="hint">${M.SEASONS[M.season(c)]}. ${M.season(c) === 3 ? 'Armies in the open lose men to the cold and find no forage; rivers may freeze.' : M.season(c) === 1 ? 'The harvest is in the fields: armies can live off the land.' : 'The roads are passable and the land has food.'}</p>
      ${rows.join('')}
      <h4>Strength in the field</h4><div class="odds"><i style="width:${Math.round(p0 / Math.max(1, p0 + p1) * 100)}%;background:var(--rome)"></i><i style="flex:1;background:var(--mac)"></i></div>
      <h4>How the war is won</h4><p class="ptip">Take the enemy capital, or every one of their towns. Towns fall to a siege when their food or their walls give out, or to a storm.</p>
      ${c.player >= 0 ? `<label class="check"><input type="checkbox" id="cAuto"${c.autoBattles ? ' checked' : ''}><span>Let the dice decide every battle</span></label>` : ''}</div>`;
  }
  private powHTML() {
    const c = this.c!, cu = c.factions.map(f => CULTURES[f.culture]);
    const on = (k: string) => this.tool && this.tool.key === k ? 'true' : 'false';
    return `<div class="pw"><p class="hint">Change the war. Pick a power, then click the map. <kbd>Esc</kbd> puts it down.</p>
      <div class="sidepick">${[0, 1].map(s => `<button class="pbtn ${s === 0 ? 'rome' : 'mac'}" data-c="pside" data-v="${s}" aria-pressed="${this.powSide === s}">${esc(cu[s].name)}</button>`).join('')}</div>
      <h4>For ${esc(cu[this.powSide].name)}</h4>
      <div class="pgrid">
        <button class="pbtn" data-c="gold">+500 gold</button>
        <button class="pbtn" data-c="men">+2,000 recruits</button>
        <button class="pbtn" data-c="t:raise" aria-pressed="${on('raise')}">Raise an army…</button>
        <button class="pbtn" data-c="t:seize" aria-pressed="${on('seize')}">Seize a town…</button>
      </div>
      <h4>Armies</h4>
      <div class="pgrid">
        <button class="pbtn" data-c="t:inspire" aria-pressed="${on('inspire')}">Feed and inspire…</button>
        <button class="pbtn" data-c="t:plague" aria-pressed="${on('plague')}">Plague…</button>
        <button class="pbtn" data-c="t:starve" aria-pressed="${on('starve')}">Lose the wagons…</button>
        <button class="pbtn" data-c="t:kill" aria-pressed="${on('kill')}">Kill the general…</button>
      </div>
      <h4>Weather</h4>
      <div class="pgrid">${WEATHER.map(w => `<button class="pbtn" data-c="wx" data-v="${w.key}" aria-pressed="${c.weather === w.key}">${esc(w.name)}</button>`).join('')}
        <button class="pbtn" data-c="freeze" aria-pressed="${c.frozen}">${c.frozen ? 'Thaw the rivers' : 'Freeze the rivers'}</button></div>
      <h4>Time</h4>
      <div class="pgrid"><button class="pbtn" data-c="skip" data-v="7">Skip a week</button><button class="pbtn" data-c="skip" data-v="30">Skip a month</button><button class="pbtn" data-c="skip" data-v="120">Skip to the next season</button></div>
      <h4>Battles</h4>
      <label class="check"><input type="checkbox" id="cAuto2"${c.autoBattles ? ' checked' : ''}><span>Let the dice decide every battle without asking</span></label>
    </div>`;
  }
  private setTool(t: CTool | null) {
    this.tool = t;
    this.$('cHint').hidden = !t; this.$('cHint').textContent = t ? `${t.hint}  (Esc to stop)` : '';
    this.cv.style.cursor = t ? 'crosshair' : '';
    this.dirty = true; this.lastPanel = 0;
  }
  private panelClick(e: Event) {
    const c = this.c; if (!c) return;
    const inp = (e.target as HTMLElement).closest<HTMLInputElement>('#cAuto,#cAuto2');
    if (inp) { c.autoBattles = inp.checked; return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-c]'); if (!b) return;
    const k = b.dataset.c!, v = b.dataset.v || '';
    const a = this.selArmy();
    const ps = this.powSide;
    switch (k) {
      case 'march': this.moveMode = true; this.$('cHint').hidden = false; this.$('cHint').textContent = 'Click where the army should march.  (Esc to cancel)'; break;
      case 'halt': if (a) { a.path = []; a.dest = -1; } break;
      case 'forced': if (a) a.forced = !a.forced; break;
      case 'rest': if (a) { a.resting = !a.resting; if (a.resting) a.path = []; } break;
      case 'split': if (a) { const b2 = M.splitArmy(c, a); if (b2) this.toast(`${b2.name} formed from half of ${a.name}.`); } break;
      case 'merge': if (a) { const o = c.armies.find(x => x.id === +v); if (o) { M.mergeArmies(c, o, a); this.sel = { kind: 'army', id: o.id }; } } break;
      case 'assault': if (a && M.assault(c, a)) { this.showBattle(); } break;
      case 'town': this.sel = { kind: 'town', id: +v }; break;
      case 'recruit': { const t = c.towns[+b.dataset.t!]; const err = M.recruit(c, t, v); this.toast(err || `${TYPES[D.TYPE_INDEX[v]].plural} will be ready in ${M.unitCost(v).days} days.`); this.updateBar(); break; }
      case 'walls': { const err = M.buildWalls(c, c.towns[+v]); if (err) this.toast(err); this.updateBar(); break; }
      case 'pside': this.powSide = +v; break;
      case 'gold': c.factions[ps].gold += 500; this.updateBar(); break;
      case 'men': c.factions[ps].manpower += 2000; this.updateBar(); break;
      case 'wx': M.setWeather(c, v); this.updateBar(); break;
      case 'freeze': c.frozen = !c.frozen; M.addLog(c, -1, c.frozen ? 'The rivers freeze solid.' : 'The ice breaks up.'); this.updateBar(); break;
      case 'skip': this.skip(+v); break;
      case 't:raise': this.toggleTool({ key: 'raise', target: 'hex', hint: `Click where the new ${CULTURES[c.factions[ps].culture].adj} army should appear.`, apply: (cc, h) => { const na = M.raiseArmy(cc, ps, h); if (!na) this.toast('Not on water.'); else { cc.version++; } } }); break;
      case 't:seize': this.toggleTool({ key: 'seize', target: 'town', hint: `Click a town to give it to ${CULTURES[c.factions[ps].culture].name}.`, apply: (cc, id) => M.seizeTown(cc, cc.towns[id], ps) }); break;
      case 't:inspire': this.toggleTool({ key: 'inspire', target: 'army', hint: 'Click an army to feed, rest and inspire it.', apply: (cc, id) => M.inspireArmy(cc, cc.armies.find(x => x.id === id)!) }); break;
      case 't:plague': this.toggleTool({ key: 'plague', target: 'army', hint: 'Click an army to strike it with sickness.', apply: (cc, id) => M.plague(cc, cc.armies.find(x => x.id === id)!) }); break;
      case 't:starve': this.toggleTool({ key: 'starve', target: 'army', hint: 'Click an army to lose its supply wagons.', apply: (cc, id) => M.starve(cc, cc.armies.find(x => x.id === id)!) }); break;
      case 't:kill': this.toggleTool({ key: 'kill', target: 'army', hint: 'Click an army to kill its general.', apply: (cc, id) => M.killGeneral(cc, cc.armies.find(x => x.id === id)!) }); break;
    }
    this.app.audio.ui('tick');
    this.dirty = true; this.lastPanel = 0;
  }
  private toggleTool(t: CTool) { this.setTool(this.tool && this.tool.key === t.key ? null : t); }
  private skip(days: number) {
    const c = this.c!; let n = 0;
    while (n < days * 24 && M.stepHour(c)) n++;
    this.updateBar(); this.dirty = true;
    if (c.pending) this.showBattle(); else if (c.over) this.showOver();
  }

  // ---------------- battles ----------------
  private showBattle() {
    const c = this.c!, p = c.pending; if (!p) return;
    if (c.autoBattles) { this.resolveAuto(); return; }
    const s = M.battleSides(c, p), o = M.odds(c, p);
    const cu = [CULTURES[c.factions[p.attSide].culture], CULTURES[c.factions[p.defSide].culture]];
    const kind = M.battleKind(c, p);
    const w = WEATHER[D.WEATHER_INDEX[c.weather] ?? 0];
    const col = (side: number) => side === 0 ? 'rome' : 'mac';
    const side = (arr: M.Army[], garrison: number, sd: number, cul: typeof cu[0]) => {
      const visible = c.player < 0 || sd === c.player || !c.fog;
      const men = arr.reduce((a, x) => a + M.armyMen(x), 0) + garrison;
      return `<div class="${col(sd)}"><h3>${esc(cul.name)}</h3><ul>${arr.map(a => `<li><b>${esc(a.name)}</b>, ${visible ? `${M.armyMen(a)} men` : `about ${Math.round(M.armyMen(a) / 500) * 500} men`}<br><small>${esc(a.gen.name)} · morale ${Math.round(a.morale * 100)}%${a.food <= 0 ? ' · starving' : ''}</small></li>`).join('')}${garrison ? `<li>Garrison of ${esc(s.town!.name)}, ${garrison} men${s.town!.walls ? ' behind walls' : ''}</li>` : ''}</ul><div class="army-sum">${visible ? men : '~' + Math.round(men / 500) * 500} men</div></div>`;
    };
    const involved = c.player === p.attSide || c.player === p.defSide;
    const youAtt = c.player === p.attSide;
    const pct = Math.round((youAtt || c.player < 0 ? o : 1 - o) * 100);
    this.$('cBattleBody').innerHTML = `<div class="eyebrow">${esc(M.dateText(c))} · ${esc(w.name)}</div>
      <h2>${p.kind === 'assault' ? `Assault on ${esc(s.town!.name)}` : `Battle at ${esc(M.placeName(c, p.hex))}`}</h2>
      <p class="lede">${p.kind === 'assault' ? `${esc(s.att.map(a => a.name).join(' and '))} will storm the ${s.town!.walls ? 'walls' : 'streets'} of ${esc(s.town!.name)}.` : `${esc(s.att.map(a => a.name).join(' and '))} ${s.def.length ? `runs into ${esc(s.def.map(a => a.name).join(' and '))}` : 'attacks'}.`} The ground: ${esc((D.MAP_KIND_NAMES[kind] || kind).toLowerCase())}.</p>
      <div class="vs">${side(s.att, 0, p.attSide, cu[0])}<div class="mid">vs</div>${side(s.def, s.garrison, p.defSide, cu[1])}</div>
      <div class="odds"><i style="width:${Math.round(o * 100)}%;background:var(--${p.attSide === 0 ? 'rome' : 'mac'})"></i><i style="flex:1;background:var(--${p.defSide === 0 ? 'rome' : 'mac'})"></i></div>
      <p class="ptip">${involved ? `Your staff give you about a ${pct}% chance if the dice decide.` : `The odds favour ${esc(o > 0.5 ? cu[0].name : cu[1].name)} (${Math.round(Math.max(o, 1 - o) * 100)}%).`} On the table, your own command decides it.</p>`;
    const btn: string[] = [];
    if (involved) btn.push('<button id="cbCmd" class="primary">Command the battle</button>');
    btn.push('<button id="cbWatch">Watch it</button>', '<button id="cbAuto">Let the dice decide</button>');
    if (involved && !(c.player === p.defSide && p.kind === 'assault')) btn.push(`<button id="cbRetreat">${youAtt ? 'Call off the attack' : 'Retreat'}</button>`);
    this.$('cBattleBtns').innerHTML = btn.join('');
    this.$('cBattle').hidden = false;
    this.app.audio.ui('horn', 0.5);
    const cb = (id: string, f: () => void) => { const el = document.getElementById(id); if (el) el.onclick = f; };
    cb('cbCmd', () => this.fight(true));
    cb('cbWatch', () => this.fight(false));
    cb('cbAuto', () => this.resolveAuto());
    cb('cbRetreat', () => { if (M.retreatFrom(c, c.player)) { this.$('cBattle').hidden = true; this.dirty = true; this.updateBar(); this.save(true); } else this.toast('There is nowhere to retreat to.'); });
  }
  private resolveAuto() {
    const c = this.c!; if (!c.pending) return;
    const r = M.autoResolve(c);
    this.save(true);
    this.showResult(r);
  }
  private fight(command: boolean) {
    const c = this.c!, p = c.pending!;
    const b = M.battleScenario(c, p);
    this.tside = b.tside;
    this.save(true);
    const tactical = c.player < 0 || !command ? -1 : c.player === p.attSide ? 0 : 1;
    this.$('cBattle').hidden = true;
    if (b.held[0] + b.held[1] > 0) setTimeout(() => this.app.toast(`Only the 24 strongest regiments on each side take the field; ${b.held[0] + b.held[1]} are held back.`), 1500);
    this.app.fight({ seed: b.seed, kind: b.scen.kind || 'plain', player: tactical, couriers: true, speed: 1, cultures: b.cultures, scen: b.scen, fog: this.c!.fog }, 'campaign',
      { onEnd: rep => { if (this.c && this.c.pending) { M.applyTactical(this.c, rep, this.tside, b.scen.hour); this.save(true); } } });
  }
  private showResult(r: M.BattleResult) {
    const c = this.c!;
    c.lastResult = null;
    const wn = CULTURES[c.factions[r.winner].culture];
    const youWon = c.player >= 0 ? r.winner === c.player : null;
    this.$('cBattleBody').innerHTML = `<div class="eyebrow">${esc(M.dateText(c))}</div><h2>${esc(r.title)}</h2>
      <p class="lede">${youWon === null ? `${esc(wn.name)} wins.` : youWon ? 'Victory.' : 'Defeat.'} ${r.tactical ? 'Decided on the table.' : 'Decided by the dice.'}</p>
      <table class="rtab"><thead><tr><th></th><th>Men</th><th>Lost</th></tr></thead><tbody>
      ${[0, 1].map(k => { const sd = r.sides ? r.sides[k] : k; return `<tr><th class="${sd === 0 ? 'rome' : 'mac'}">${esc(CULTURES[c.factions[sd].culture].name)} <small class="muted">${k === 0 ? 'attacking' : 'defending'}</small></th><td>${r.men[k]}</td><td>${r.losses[k]}</td></tr>`; }).join('')}</tbody></table>
      ${r.lines.length ? `<ul>${r.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
    this.$('cBattleBtns').innerHTML = '<button id="cbOk" class="primary">Continue the war</button>';
    this.$('cBattle').hidden = false;
    document.getElementById('cbOk')!.onclick = () => { this.$('cBattle').hidden = true; this.dirty = true; this.updateBar(); if (c.over) this.showOver(); };
    this.app.audio.ui(youWon === false ? 'drum' : 'bugle', 0.5);
    this.dirty = true; this.updateBar();
  }
  private showOver() {
    const c = this.c!; if (!c.over) return;
    const youWon = c.player >= 0 ? c.over.winner === c.player : null;
    this.$('cBattleBody').innerHTML = `<div class="eyebrow">${esc(M.dateText(c))} · after ${c.day + 1} days</div><h2>${youWon === null ? 'The war is over' : youWon ? 'You have won the war' : 'You have lost the war'}</h2><p class="lede">${esc(c.over.reason)}</p>`;
    this.$('cBattleBtns').innerHTML = '<button id="cbLook">Look at the map</button><button id="cbMenu" class="primary">Menu</button>';
    this.$('cBattle').hidden = false;
    document.getElementById('cbLook')!.onclick = () => { this.$('cBattle').hidden = true; };
    document.getElementById('cbMenu')!.onclick = () => { this.$('cBattle').hidden = true; this.app.openMenu(); };
  }

  private toast(s: string) {
    const el = this.$('cToast'); el.textContent = s; el.hidden = false;
    clearTimeout(this.toastT); this.toastT = setTimeout(() => { el.hidden = true; }, 3600);
  }
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath(); g.fill(); g.stroke();
}
function mul(seed: number) { let s = seed >>> 0 || 1; return () => { let t = (s = (s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shade(h: string, d: number) { const n = parseInt(h.slice(1), 16); const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + d))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function hexA(h: string, a: number) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
