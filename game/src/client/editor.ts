// The battle editor: paint the table, pick a nation for each side from any era, place every
// regiment, set the weather and the hour, then command a side or watch. Battles are saved in the
// browser and can be fought again and again.
import * as D from '../sim/data';
import { TYPES, CULTURES, WEATHER, MAP_W, MAP_H, CELL, GW, GH } from '../sim/data';
import { Terrain, BRUSHES } from '../sim/terrain';
import type { ScenUnit, Scenario } from '../sim/world';
import { armyFor } from '../sim/armies';
import { Rng, hashSeed, seedWord } from '../sim/rng';
import type { Static } from './render';
import { sprite, PX, thumb } from './sprites';
import { esc, ask } from './ui';
import { unitPoints, aiArmy } from '../sim/builder';
import type { App } from './main';

interface EUnit extends ScenUnit { id: number }
interface Saved {
  id: string; name: string; info: string; w: number; h: number; cultures: number[]; units: ScenUnit[];
  weather: string; hour: number; dayCycle: boolean; frozen: boolean; hq: string; g: string; at: number;
}
type Tool = 'select' | 'paint' | 'place';

const KEY = 'epoch.battles.v1';
const SWATCH: Record<string, string> = {
  grass: '#8aa05a', forest: '#3f5f2c', field: '#c8b25e', rough: '#8a8065', marsh: '#5f7a5c', sand: '#e0cc92', road: '#b59a6c',
  water: '#3f6e96', ford: '#79a2b8', bridge: '#8a6440', town: '#a2654a', wall: '#8d8a84', trench: '#5a4630', rock: '#7b746c',
  raise: 'linear-gradient(#b7a77a,#7d8a52)', mountain: 'linear-gradient(#ece8e0,#7b746c)', lower: 'linear-gradient(#5f7a5c,#3a5240)', flatten: '#9aa070',
};
const EXP = [{ v: -0.6, name: 'Raw recruits' }, { v: 0, name: 'Trained' }, { v: 0.6, name: 'Veterans' }, { v: 1.2, name: 'Elite' }];
const HOURS = [[5, 'Before dawn, 5:00'], [6, 'Dawn, 6:00'], [9, 'Morning, 9:00'], [13, 'Midday, 13:00'], [17, 'Afternoon, 17:00'], [20, 'Dusk, 20:00'], [23, 'Night, 23:00']] as const;

// heights and ground in a compact string for saving
function packH(h: Float32Array) { const q = new Uint16Array(h.length); for (let i = 0; i < h.length; i++) q[i] = Math.max(0, Math.min(65535, Math.round(h[i] * 400))); return b64(new Uint8Array(q.buffer)); }
function unpackH(s: string, n: number) { const b = unb64(s); const q = new Uint16Array(b.buffer, b.byteOffset, Math.min(n, b.length >> 1)); const h = new Float32Array(n); for (let i = 0; i < q.length; i++) h[i] = q[i] / 400; return h; }
function b64(b: Uint8Array) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 0x8000))); return btoa(s); }
function unb64(s: string) { const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
// ground types change in long runs: run-length encode them
function packG(g: Uint8Array) { const out: number[] = []; for (let i = 0; i < g.length;) { let j = i; while (j < g.length && g[j] === g[i] && j - i < 255) j++; out.push(g[i], j - i); i = j; } return b64(new Uint8Array(out)); }
function unpackG(s: string, n: number) { const b = unb64(s), g = new Uint8Array(n); let k = 0; for (let i = 0; i + 1 < b.length && k < n; i += 2) for (let r = 0; r < b[i + 1] && k < n; r++) g[k++] = b[i]; return g; }

export class Editor {
  w = 480; h = 320;
  terrain!: Terrain;
  st!: Static;
  cultures = [2, 3];
  units: EUnit[] = [];
  nextId = 1;
  weather = 'clear'; hour = 9; dayCycle = true; frozen = false; couriers = true; fog = false;
  budget = 0;                 // points each side may spend (0: no limit)
  builder = false;            // opened from Quick battle to build your army: the big Fight button commands your side
  player = 0;
  name = ''; saveId = '';
  tool: Tool = 'place';
  brush = 'forest'; radius = 10;
  side = 0; placeKey = ''; strength = 1; exp = 0;
  selected = -1;
  private drag: { id: number; dx: number; dy: number; moved: boolean } | null = null;
  private painting = false; private paintLast = 0; private dirtyRect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private hoverW: { x: number; y: number } | null = null;
  private lastDab: { x: number; y: number } | null = null;

  constructor(private app: App, private el: HTMLElement) {
    el.addEventListener('click', e => this.panelClick(e));
    el.addEventListener('change', e => this.panelChange(e));
    el.addEventListener('input', e => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'edRadius') { this.radius = +t.value; this.q('#edRadiusV').textContent = `${this.radius} m`; }
      if (t.id === 'edStrength') { this.strength = +t.value / 100; this.q('#edStrengthV').textContent = `${t.value}%`; }
      if (t.id === 'edSelStr') { const u = this.sel(); if (u) { u.strength = +t.value / 100; this.q('#edSelStrV').textContent = `${t.value}%`; } }
      if (t.id === 'edName') this.name = t.value;
    });
  }
  private q(s: string) { return this.el.querySelector(s) as HTMLElement; }
  private sel() { return this.units.find(u => u.id === this.selected) || null; }

  // ---------------- opening ----------------
  // Quick battle's "Build my own army": the chosen ground, the enemy already raised by the AI to the
  // same points, and your half of the table waiting for your troop cards
  openBuilder(o: { w: number; h: number; kind: string; cultures: number[]; budget: number; weather: string; hour: number; dayCycle: boolean; couriers: boolean; fog: boolean; player: number; seed: number }) {
    this.openNew(o.w, o.h, o.kind, o.cultures, false);
    this.weather = o.weather; this.hour = o.hour; this.dayCycle = o.dayCycle; this.couriers = o.couriers; this.fog = o.fog;
    this.budget = o.budget; this.builder = true; this.player = o.player < 0 ? -1 : 0;
    this.units = [];
    this.raise(1, o.budget > 0 ? o.budget : this.standardPoints(1), o.seed);
    this.tool = 'place'; this.side = 0; this.placeKey = '';
    this.render();
    this.app.toast(`${CULTURES[this.cultures[1]].name} has raised its army. Now build yours: pick a troop card, then click the table.`);
  }
  openNew(w: number, h: number, kind: string, cultures: number[], enemy = true) {
    this.builder = false; this.budget = 0; this.player = 0; this.fog = false;
    this.w = w; this.h = h;
    D.setMapSize(w, h);
    const seed = (Math.random() * 1e9) | 0;
    this.terrain = new Terrain(seed, kind);
    this.cultures = cultures.slice(0, 2);
    this.units = []; this.nextId = 1; this.selected = -1;
    this.name = kind === 'blank' ? '' : D.MAP_KIND_NAMES[kind] || '';
    this.saveId = ''; this.frozen = false;
    this.weather = 'clear'; this.hour = 9; this.dayCycle = true;
    this.tool = kind === 'blank' ? 'paint' : 'place';
    this.side = 0; this.placeKey = '';
    this.enter(true);
    // the enemy is never missing: the far side starts with its standard army, ready to be changed
    if (enemy) { this.fillNow(1); this.render(); }
  }
  openSaved(id: string) {
    this.builder = false; this.budget = 0; this.player = 0;
    const s = Editor.load().find(x => x.id === id); if (!s) return;
    this.w = s.w; this.h = s.h;
    D.setMapSize(s.w, s.h);
    const n = GW * GH;
    this.terrain = new Terrain(1, 'blank', { h: unpackH(s.hq, n), g: unpackG(s.g, n) });
    this.cultures = s.cultures.slice(0, 2);
    this.units = s.units.map((u, k) => ({ ...u, id: k + 1 })); this.nextId = this.units.length + 1;
    this.weather = s.weather; this.hour = s.hour; this.dayCycle = s.dayCycle; this.frozen = s.frozen;
    this.name = s.name; this.saveId = s.id; this.selected = -1; this.tool = 'place'; this.side = 0; this.placeKey = '';
    this.enter(true);
  }
  // back from a battle: the table is as you left it
  reopen() { if (!this.terrain) { this.app.openMenu(); return; } this.enter(false); }

  private enter(fit: boolean) {
    D.setMapSize(this.w, this.h);
    this.st = {
      seed: 1, kind: 'custom', player: -1, cultures: this.cultures, wind: { x: 0, y: 0 }, smokeW: this.w / 8, smokeH: this.h / 8, mapW: this.w, mapH: this.h,
      scenName: this.name, dayCycle: this.dayCycle,
      terrain: { h: this.terrain.h, g: this.terrain.g, rivers: [], riverW: 0, fords: [], roads: [] },
      agents: { n: 0, type: new Uint8Array(0), unit: new Int16Array(0), side: new Int8Array(0), rank: new Uint8Array(0), jx: new Float32Array(0), names: [] },
      units: [],
    };
    this.app.screen('editor');
    const R = this.app.R;
    R.setStatic(this.st);
    if (fit) R.fit(); else R.clampCam();
    R.extraDraw = (g, z) => this.draw(g, z);
    this.render();
    document.getElementById('sub')!.textContent = `Battle editor · ${CULTURES[this.cultures[0]].name} against ${CULTURES[this.cultures[1]].name} · ${this.w} × ${this.h} m`;
  }

  // ---------------- the panel ----------------
  render() {
    const cu = this.cultures;
    const types = TYPES.filter(t => t.culture === cu[this.side] && t.cls !== 'cmd');
    if (!types.some(t => t.key === this.placeKey)) this.placeKey = (types.find(t => t.cls !== 'cmd') || types[0]).key;
    const sideCls = (s: number) => s === 0 ? 'rome' : 'mac';
    const count = (s: number) => this.units.filter(u => u.side === s).length;
    const men = (s: number) => this.units.filter(u => u.side === s).reduce((a, u) => { const T = TYPES[D.TYPE_INDEX[u.k]]; return a + Math.round(T.files * T.ranks * (u.strength ?? 1)); }, 0);
    const U = this.sel();
    const tb = (t: Tool, label: string) => `<button class="pbtn" data-ed="tool" data-v="${t}" aria-pressed="${this.tool === t}">${label}</button>`;
    let tool = '';
    if (this.tool === 'paint') {
      const b = BRUSHES.find(x => x.key === this.brush)!;
      tool = `<h4>Paint the ground</h4>
        <div class="pgrid">${BRUSHES.map(x => `<button class="pbtn" data-ed="brush" data-v="${x.key}" aria-pressed="${this.brush === x.key}"><span class="sw" style="background:${SWATCH[x.key] || '#999'}"></span>${esc(x.name)}</button>`).join('')}</div>
        <div class="prow"><label>Brush <input id="edRadius" type="range" min="2" max="60" step="1" value="${this.radius}"></label><span id="edRadiusV" class="muted">${this.radius} m</span></div>
        <p class="ptip">${esc(b.tip)} Click or drag on the table. Right-drag or drag with two fingers to move the view.</p>`;
    } else if (this.tool === 'place') {
      const PT = TYPES[D.TYPE_INDEX[this.placeKey]];
      tool = `<h4>Pick a troop, then click the table</h4>
        <div class="sidepick">${[0, 1].map(s => `<button class="pbtn ${sideCls(s)}" data-ed="side" data-v="${s}" aria-pressed="${this.side === s}">${s === 0 ? 'Your army' : 'Enemy'}: ${esc(CULTURES[cu[s]].name)}</button>`).join('')}</div>
        <div class="tcards">${types.map(t => `<button class="tcard" data-ed="ptype" data-v="${t.key}" aria-pressed="${this.placeKey === t.key}" title="${esc(t.desc)}"><img src="${thumb(D.TYPE_INDEX[t.key], t.cls === 'cmd' ? D.R_GENERAL : 0)}" alt=""><b>${esc(t.plural)}</b><small>${t.gun ? `${t.gun.n} guns` : `${t.files * t.ranks} men`} · ${unitPoints(t.key, this.strength, this.exp)} pts</small></button>`).join('')}</div>
        ${PT ? `<p class="tdesc"><b>${esc(PT.plural)}.</b> ${esc(PT.desc)}</p>` : ''}
        <div class="prow"><label>Strength <input id="edStrength" type="range" min="20" max="100" step="5" value="${Math.round(this.strength * 100)}"></label><span id="edStrengthV" class="muted">${Math.round(this.strength * 100)}%</span></div>
        <div class="prow"><label>Quality <select id="edExp">${EXP.map(x => `<option value="${x.v}"${x.v === this.exp ? ' selected' : ''}>${x.name}</option>`).join('')}</select></label></div>
        <p class="ptip">Click the table to place. Drag a unit to move it; <kbd>Q</kbd>/<kbd>E</kbd> or the mouse wheel over it turns it; <kbd>Delete</kbd> removes it.</p>`;
    } else {
      tool = `<p class="ptip">Click a unit to select it, drag to move it. Drag on empty ground to move the view.</p>`;
    }
    const selHtml = U ? (() => {
      const T = TYPES[D.TYPE_INDEX[U.k]];
      return `<div class="edsel"><h4>Selected: ${esc(CULTURES[T.culture].adj)} ${esc(T.plural.toLowerCase())}</h4>
        <div class="prow"><label>Strength <input id="edSelStr" type="range" min="20" max="100" step="5" value="${Math.round((U.strength ?? 1) * 100)}"></label><span id="edSelStrV" class="muted">${Math.round((U.strength ?? 1) * 100)}%</span></div>
        <div class="prow"><label>Quality <select id="edSelExp">${EXP.map(x => `<option value="${x.v}"${x.v === (U.exp ?? 0) ? ' selected' : ''}>${x.name}</option>`).join('')}</select></label></div>
        <div class="pgrid">
          <button class="pbtn" data-ed="turn" data-v="-1">Turn left</button>
          <button class="pbtn" data-ed="turn" data-v="1">Turn right</button>
          <button class="pbtn" data-ed="del">Remove</button>
        </div></div>`;
    })() : '';
    const pts = (s: number) => this.points(s);
    const left = this.budget > 0 ? this.budget - pts(0) : 0;
    const intro = this.builder ? `<div class="bintro"><b>Build your army.</b> ${this.budget > 0 ? `<span class="${left < 0 ? 'over' : ''}">${pts(0)} of ${this.budget} points spent, ${Math.max(0, left)} left.</span>` : `${pts(0)} points so far.`}
        The enemy, ${esc(CULTURES[cu[1]].name)}, has ${pts(1)} points on the field.
        <div class="pgrid two"><button class="pbtn primary" data-ed="fight" data-v="${this.player}">${this.player < 0 ? 'Watch the battle' : `Fight! Command ${esc(CULTURES[cu[0]].name)}`}</button><button class="pbtn" data-ed="aifill" data-v="0">Let the AI pick for me</button></div></div>` : '';
    this.el.innerHTML = `<div class="pw ed">
      ${intro}
      <div class="pgrid">${tb('place', 'Troops')}${tb('paint', 'Ground')}${tb('select', 'Select')}</div>
      ${tool}
      ${selHtml}
      <h4>Armies</h4>
      ${[0, 1].map(s => `<div class="edarmy ${sideCls(s)}">
        <label class="sel"><span>${s === 0 ? 'Your army, south' : 'Enemy, north'}</span><select data-side="${s}" class="edNation">${CULTURES.map((c, k) => `<option value="${k}"${k === cu[s] ? ' selected' : ''}>${esc(c.name)} · ${D.ERAS[c.era].name}</option>`).join('')}</select></label>
        <div class="army-sum">${count(s) ? `${count(s)} units, ${men(s)} men, ${pts(s)} points` : 'No troops yet'}</div>
        <div class="pgrid three"><button class="pbtn" data-ed="fill" data-v="${s}">Standard army</button><button class="pbtn" data-ed="aifill" data-v="${s}">AI picks</button><button class="pbtn" data-ed="clear" data-v="${s}">Clear</button></div>
      </div>`).join('')}
      <h4>Conditions</h4>
      <div class="opts tight">
        <label><span>Weather</span><select id="edWeather">${WEATHER.map(w => `<option value="${w.key}"${w.key === this.weather ? ' selected' : ''}>${w.name}</option>`).join('')}</select></label>
        <label><span>Starts at</span><select id="edHour">${HOURS.map(([h, n]) => `<option value="${h}"${h === this.hour ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" id="edDays"${this.dayCycle ? ' checked' : ''}><span>Night falls; the battle can last days</span></label>
        <label class="check"><input type="checkbox" id="edFrozen"${this.frozen ? ' checked' : ''}><span>Rivers and lakes frozen solid</span></label>
        <label class="check"><input type="checkbox" id="edCouriers"${this.couriers ? ' checked' : ''}><span>Your orders travel by courier</span></label>
        <label class="check"><input type="checkbox" id="edFog"${this.fog ? ' checked' : ''}><span>Fog of war: see only what your scouts see</span></label>
      </div>
      <h4>Fight it</h4>
      <div class="prow"><input id="edName" placeholder="Name this battle" value="${esc(this.name)}" spellcheck="false" autocomplete="off"><button class="pbtn" data-ed="save">Save</button></div>
      <div class="pgrid fight">
        <button class="pbtn rome" data-ed="fight" data-v="0">Command ${esc(CULTURES[cu[0]].name)}</button>
        <button class="pbtn mac" data-ed="fight" data-v="1">Command ${esc(CULTURES[cu[1]].name)}</button>
        <button class="pbtn primary" data-ed="fight" data-v="-1">Watch the AI</button>
      </div>
      <p class="ptip">During the battle, the War powers tab lets you change anything: drop in troops, dig, burn, flood, change the weather or the hour.</p>
    </div>`;
  }

  private panelClick(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ed]'); if (!b) return;
    const k = b.dataset.ed!, v = b.dataset.v || '';
    switch (k) {
      case 'tool': this.tool = v as Tool; this.app.R.brushHint = null; break;
      case 'brush': this.brush = v; this.tool = 'paint'; break;
      case 'side': this.side = +v; this.placeKey = ''; break;
      case 'ptype': this.placeKey = v; this.tool = 'place'; break;
      case 'turn': this.turn(+v * Math.PI / 8); break;
      case 'del': this.remove(); break;
      case 'fill': this.fill(+v); return;
      case 'clear': {
        const s = +v;
        if (!this.units.some(u => u.side === s)) break;
        ask(`Remove all of ${CULTURES[this.cultures[s]].name}'s troops?`, 'Remove them').then(ok => { if (ok) { this.units = this.units.filter(u => u.side !== s); this.selected = -1; this.render(); } });
        return;
      }
      case 'aifill': {
        const s = +v, target = this.budget > 0 ? this.budget : Math.max(this.points(1 - s), this.standardPoints(s));
        const go = () => { this.units = this.units.filter(u => u.side !== s); this.raise(s, target, (Math.random() * 1e9) | 0); this.selected = -1; this.render(); this.app.toast(`The AI picked ${this.points(s)} points of troops for ${CULTURES[this.cultures[s]].name}.`); };
        if (this.units.some(u => u.side === s)) ask(`Replace ${CULTURES[this.cultures[s]].name}'s troops with an army the AI picks?`, 'Replace them').then(ok => { if (ok) go(); });
        else go();
        return;
      }
      case 'save': this.save(); return;
      case 'fight': this.fight(+v); return;
    }
    this.app.audio.ui('tick');
    this.render();
  }
  private panelChange(e: Event) {
    const t = e.target as HTMLInputElement & HTMLSelectElement;
    if (t.classList.contains('edNation')) {
      const s = +t.dataset.side!, c = +t.value;
      const go = () => {
        const had = this.units.some(u => u.side === s);
        this.units = this.units.filter(u => u.side !== s); this.cultures[s] = c; this.selected = -1; this.placeKey = '';
        this.st.cultures = this.cultures;
        this.app.R.st = this.st;
        if (had || s === 1) this.fillNow(s);       // the new nation comes with its standard army
        document.getElementById('sub')!.textContent = `Battle editor · ${CULTURES[this.cultures[0]].name} against ${CULTURES[this.cultures[1]].name} · ${this.w} × ${this.h} m`;
        this.render();
      };
      if (this.units.some(u => u.side === s)) { t.value = String(this.cultures[s]); ask(`Change to ${CULTURES[c].name}? A new nation brings its own troops: ${CULTURES[this.cultures[s]].name}'s are removed.`, 'Change nation').then(ok => { if (ok) { t.value = String(c); go(); } }); }
      else go();
      return;
    }
    switch (t.id) {
      case 'edExp': this.exp = +t.value; break;
      case 'edSelExp': { const u = this.sel(); if (u) u.exp = +t.value; break; }
      case 'edWeather': this.weather = t.value; break;
      case 'edHour': this.hour = +t.value; break;
      case 'edDays': this.dayCycle = t.checked; break;
      case 'edFrozen': this.frozen = t.checked; break;
      case 'edCouriers': this.couriers = t.checked; break;
      case 'edFog': this.fog = t.checked; break;
    }
  }

  // ---------------- armies ----------------
  // the nation's usual order of battle, laid out where it would stand
  fill(s: number) {
    if (this.units.some(u => u.side === s)) { ask(`Replace ${CULTURES[this.cultures[s]].name}'s troops with its standard army?`, 'Replace them').then(ok => { if (ok) { this.fillNow(s); this.render(); } }); return; }
    this.fillNow(s); this.render();
  }
  fillNow(s: number) {
    this.units = this.units.filter(u => u.side !== s);
    const army = armyFor(this.cultures[s], new Rng((Math.random() * 1e9) | 0));
    const face = s === 0 ? -Math.PI / 2 : Math.PI / 2;
    const frontY = s === 0 ? MAP_H - 88 : 88;
    for (const d of army) {
      const x = s === 0 ? MAP_W / 2 + d.lat : MAP_W / 2 - d.lat;
      const y = s === 0 ? frontY + d.dep : frontY - d.dep;
      this.units.push({ id: this.nextId++, side: s, k: d.k, x, y, face, name: d.name, role: d.role, form: d.form, strength: 1, exp: 0 });
    }
    this.app.audio.ui('drum', 0.4);
  }
  // points on the table for one side
  points(s: number) { return this.units.filter(u => u.side === s).reduce((a, u) => a + unitPoints(u.k, u.strength ?? 1, u.exp ?? 0), 0); }
  standardPoints(s: number) { return armyFor(this.cultures[s], new Rng(1)).reduce((a, d) => a + unitPoints(d.k), 0); }
  // the AI raises an army for this side, worth about this many points, laid out the way its general would
  raise(s: number, target: number, seed: number) {
    for (const u of aiArmy(this.cultures[s], target, s, this.w, this.h, seed)) this.units.push({ ...u, id: this.nextId++ });
  }
  private place(x: number, y: number) {
    const T = TYPES[D.TYPE_INDEX[this.placeKey]]; if (!T) return;
    if (this.budget > 0 && this.side === 0) {
      const cost = unitPoints(T.key, this.strength, this.exp), left = this.budget - this.points(0);
      if (cost > left) { this.app.toast(`Not enough points: ${T.plural} cost ${cost} and you have ${left} left. Remove a unit or lower its strength.`); this.app.audio.ui('tick'); return; }
    }
    const face = this.side === 0 ? -Math.PI / 2 : Math.PI / 2;
    const u: EUnit = { id: this.nextId++, side: this.side, k: T.key, x: clamp(x, 6, MAP_W - 6), y: clamp(y, 6, MAP_H - 6), face, strength: this.strength, exp: this.exp };
    this.units.push(u); this.selected = u.id;
    this.app.audio.ui('place');
    this.render();
  }
  private turn(a: number) { const u = this.sel(); if (u) { u.face = (u.face ?? 0) + a; this.app.audio.ui('tick'); } }
  private remove() { if (this.selected < 0) return; this.units = this.units.filter(u => u.id !== this.selected); this.selected = -1; this.app.audio.ui('tick'); }

  // footprint of a unit on the table, for drawing and picking
  private shape(u: ScenUnit) {
    const T = TYPES[D.TYPE_INDEX[u.k]];
    const count = T.gun ? T.gun.n : Math.max(4, Math.round(T.files * T.ranks * (u.strength ?? 1)));
    let files = T.gun ? T.gun.n : Math.min(T.files, count), ranks = T.gun ? 1 : Math.ceil(count / files);
    if (u.form === D.F_COLUMN && T.forms) { files = Math.max(4, Math.round(T.files / 4)); ranks = Math.ceil(count / files); }
    const sp = T.gun ? T.gun.spacing : T.spacing, rg = T.gun ? 5 : T.rowGap;
    const w = (files - 1) * sp + 2 * T.radius + (T.gun ? 3 : 0), dep = (ranks - 1) * rg + 2 * T.radius + (T.gun ? 4 : 0);
    return { T, files, ranks, sp, rg, w, dep, count };
  }
  private pick(x: number, y: number): EUnit | null {
    for (let k = this.units.length - 1; k >= 0; k--) {
      const u = this.units[k], s = this.shape(u), f = u.face ?? 0;
      const fx = Math.cos(f), fy = Math.sin(f), dx = x - u.x, dy = y - u.y;
      const along = dx * -fy + dy * fx, back = -(dx * fx + dy * fy);
      if (Math.abs(along) <= s.w / 2 + 2 && back >= -3 && back <= s.dep + 2) return u;
    }
    return null;
  }

  // ---------------- drawing ----------------
  private draw(g: CanvasRenderingContext2D, z: number) {
    const minis = z >= 4.5;
    const taken: number[][] = [];   // label boxes already drawn: a label that would overlap one is skipped until you zoom in
    const sel = this.units.find(u => u.id === this.selected);
    const order = sel ? [...this.units.filter(u => u !== sel), sel] : this.units;
    for (const u of order) {
      const s = this.shape(u), f = u.face ?? 0, c = CULTURES[TYPES[D.TYPE_INDEX[u.k]].culture];
      const isSel = u.id === this.selected;
      g.save(); g.translate(u.x, u.y); g.rotate(f);
      // in this frame, +x points at the enemy; the block runs along y and stands behind x = 0
      g.fillStyle = hexA(c.color, minis ? 0.18 : 0.75);
      g.fillRect(-s.dep, -s.w / 2, s.dep, s.w);
      g.strokeStyle = isSel ? '#ffe9a0' : hexA(c.light, 0.9); g.lineWidth = (isSel ? 2.2 : 1) / z;
      g.strokeRect(-s.dep, -s.w / 2, s.dep, s.w);
      // the front edge and a facing arrow
      g.strokeStyle = isSel ? '#ffe9a0' : '#f3e9cc'; g.lineWidth = 1.6 / z;
      g.beginPath(); g.moveTo(0, -s.w / 2); g.lineTo(0, s.w / 2); g.stroke();
      g.beginPath(); g.moveTo(2, -2); g.lineTo(5, 0); g.lineTo(2, 2); g.stroke();
      if (minis) {
        const ti = D.TYPE_INDEX[u.k];
        const spr = sprite(ti, 0, D.P_IDLE), sc = 1 / PX;
        let n = 0;
        for (let r = 0; r < s.ranks && n < s.count; r++) for (let fl = 0; fl < s.files && n < s.count; fl++, n++) {
          const px = -T_R(s) - r * s.rg, py = (fl - (s.files - 1) / 2) * s.sp;
          g.drawImage(spr, px - spr.width / 2 * sc, py - spr.height / 2 * sc, spr.width * sc, spr.height * sc);
        }
      }
      g.restore();
      if (z > 1.6) {
        const T = TYPES[D.TYPE_INDEX[u.k]];
        const label = u.name || T.plural;
        const fs = 11 / z;
        g.font = `600 ${fs}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
        const bx = u.x - Math.cos(f) * (s.dep + 3), by = u.y - Math.sin(f) * (s.dep + 3);
        const tw = g.measureText(label).width, box = [bx - tw / 2 - 3 / z, by - 2 / z, bx + tw / 2 + 3 / z, by + fs + 2 / z];
        if (u === sel || !taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) {
          taken.push(box);
          g.fillStyle = 'rgba(20,14,8,0.65)'; g.fillRect(bx - tw / 2 - 2 / z, by - 1 / z, tw + 4 / z, fs + 2 / z);
          g.fillStyle = '#f3e9cc'; g.fillText(label, bx, by);
        }
      }
    }
    // where the next unit will land
    if (this.tool === 'place' && this.hoverW && !this.drag) {
      const T = TYPES[D.TYPE_INDEX[this.placeKey]];
      if (T) {
        const ghost: ScenUnit = { side: this.side, k: T.key, x: this.hoverW.x, y: this.hoverW.y, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2, strength: this.strength };
        const s = this.shape(ghost);
        g.save(); g.translate(ghost.x, ghost.y); g.rotate(ghost.face!);
        g.setLineDash([3 / z, 3 / z]); g.strokeStyle = hexA(CULTURES[this.cultures[this.side]].light, 0.9); g.lineWidth = 1.2 / z;
        g.strokeRect(-s.dep, -s.w / 2, s.dep, s.w); g.setLineDash([]);
        g.restore();
      }
    }
  }

  // ---------------- input from the table ----------------
  /** Pointer pressed with the main button. Returns true when the editor takes the drag. */
  down(sx: number, sy: number, _e: PointerEvent): boolean {
    const w = this.app.R.toWorld(sx, sy);
    if (this.tool === 'paint') { this.painting = true; this.paintAt(w.x, w.y); this.paintLast = performance.now(); this.lastDab = w; return true; }
    const u = this.pick(w.x, w.y);
    if (u) { this.selected = u.id; this.drag = { id: u.id, dx: u.x - w.x, dy: u.y - w.y, moved: false }; this.render(); return true; }
    return false;
  }
  move(sx: number, sy: number, _e: PointerEvent) {
    const w = this.app.R.toWorld(sx, sy);
    this.hoverW = w;
    if (this.painting) {
      this.app.R.brushHint = { x: w.x, y: w.y, r: this.radius, col: '#f3e9cc' };
      const now = performance.now();
      if (now - this.paintLast > 30 && this.lastDab) {
        const d = Math.hypot(w.x - this.lastDab.x, w.y - this.lastDab.y), n = Math.min(16, Math.floor(d / Math.max(1.5, this.radius * 0.5)));
        for (let k = 1; k <= n; k++) this.paintAt(this.lastDab.x + (w.x - this.lastDab.x) * k / n, this.lastDab.y + (w.y - this.lastDab.y) * k / n);
        if (n) { this.paintLast = now; this.lastDab = w; }
      }
      return;
    }
    if (this.drag) {
      const u = this.units.find(q => q.id === this.drag!.id); if (!u) return;
      u.x = clamp(w.x + this.drag.dx, 4, MAP_W - 4); u.y = clamp(w.y + this.drag.dy, 4, MAP_H - 4); this.drag.moved = true;
    }
  }
  up(_sx: number, _sy: number, _e: PointerEvent) {
    if (this.painting) { this.painting = false; this.flushPaint(); return; }
    if (this.drag) { if (this.drag.moved) this.app.audio.ui('place'); this.drag = null; }
  }
  cancelDrag() { this.painting = false; this.drag = null; this.flushPaint(); }
  click(sx: number, sy: number, _e: PointerEvent) {
    const w = this.app.R.toWorld(sx, sy);
    const u = this.pick(w.x, w.y);
    if (u) { this.selected = u.id; this.render(); return; }
    if (this.tool === 'place') { this.place(w.x, w.y); this.render(); return; }
    if (this.selected >= 0) { this.selected = -1; this.render(); }
  }
  hover(sx: number, sy: number) {
    const w = this.app.R.toWorld(sx, sy);
    this.hoverW = w;
    this.app.R.brushHint = this.tool === 'paint' ? { x: w.x, y: w.y, r: this.radius, col: '#f3e9cc' } : null;
    this.app.cv.style.cursor = this.tool === 'paint' ? 'crosshair' : this.pick(w.x, w.y) ? 'grab' : this.tool === 'place' ? 'copy' : '';
  }
  wheel(e: WheelEvent): boolean {
    const r = this.app.cv.getBoundingClientRect();
    const w = this.app.R.toWorld(e.clientX - r.left, e.clientY - r.top);
    const u = this.pick(w.x, w.y);
    if (u && u.id === this.selected && !e.ctrlKey) { u.face = (u.face ?? 0) + Math.sign(e.deltaY) * Math.PI / 16; return true; }
    if (this.tool === 'paint' && e.shiftKey) { this.radius = clamp(this.radius - Math.sign(e.deltaY) * 2, 2, 60); this.render(); return true; }
    return false;
  }
  key(e: KeyboardEvent): boolean {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ((k === 'Delete' || k === 'Backspace') && this.selected >= 0) { this.remove(); this.render(); return true; }
    if (k === 'q' && this.selected >= 0) { this.turn(-Math.PI / 8); return true; }
    if (k === 'e' && this.selected >= 0) { this.turn(Math.PI / 8); return true; }
    if (k === 'Escape') { if (this.selected >= 0) { this.selected = -1; this.render(); return true; } }
    return false;
  }

  private paintAt(x: number, y: number) {
    const rc = this.terrain.paint(x, y, this.radius, this.brush);
    if (!rc) return;
    this.app.R.bakeRect(rc.x0 * CELL - 4, rc.y0 * CELL - 4, rc.x1 * CELL + 4, rc.y1 * CELL + 4);
    const d = this.dirtyRect;
    this.dirtyRect = d ? { x0: Math.min(d.x0, rc.x0), y0: Math.min(d.y0, rc.y0), x1: Math.max(d.x1, rc.x1), y1: Math.max(d.y1, rc.y1) } : rc;
  }
  private flushPaint() {
    if (!this.dirtyRect) return;
    const d = this.dirtyRect; this.dirtyRect = null;
    // a final pass over the whole stroke smooths the joins between dabs
    this.app.R.bakeRect(d.x0 * CELL - 6, d.y0 * CELL - 6, d.x1 * CELL + 6, d.y1 * CELL + 6);
    this.app.R.buildMasks();
  }

  // ---------------- saving ----------------
  static load(): Saved[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  static savedList() { return Editor.load().sort((a, b) => b.at - a.at).map(s => ({ id: s.id, name: s.name, info: s.info })); }
  static deleteSaved(id: string) { try { localStorage.setItem(KEY, JSON.stringify(Editor.load().filter(s => s.id !== id))); } catch (e) { /* ignore */ } }
  private save() {
    if (!this.name.trim()) this.name = seedWord((Math.random() * 27000) | 0);
    const id = this.saveId || `b${Date.now().toString(36)}`;
    const c = this.cultures.map(k => CULTURES[k].name).join(' v ');
    const s: Saved = {
      id, name: this.name.trim(), info: `${c} · ${this.units.length} units · ${this.w} × ${this.h} m`, w: this.w, h: this.h, cultures: this.cultures.slice(),
      units: this.units.map(({ id: _id, ...u }) => u), weather: this.weather, hour: this.hour, dayCycle: this.dayCycle, frozen: this.frozen,
      hq: packH(this.terrain.h), g: packG(this.terrain.g), at: Date.now(),
    };
    const all = Editor.load().filter(x => x.id !== id); all.push(s);
    try { localStorage.setItem(KEY, JSON.stringify(all)); this.saveId = id; this.app.toast(`Saved "${s.name}" in this browser.`); this.app.audio.ui('place'); }
    catch (e) { this.app.toast('Could not save: the browser\'s storage is full or blocked.'); }
    this.render();
  }

  // ---------------- to battle ----------------
  scenario(): Scenario {
    return {
      w: this.w, h: this.h, kind: 'custom', terrain: { h: this.terrain.h.slice(), g: this.terrain.g.slice() },
      units: this.units.map(({ id: _id, ...u }) => ({ ...u })),
      weather: this.weather, hour: this.hour, dayCycle: this.dayCycle, frozen: this.frozen, name: this.name.trim() || 'Your battle',
    };
  }
  private fight(player: number, sure = false) {
    if (!sure && this.builder && player === 0) {
      const mine = this.points(0), theirs = this.points(1);
      if (mine > 0 && theirs > 0 && mine < theirs * 0.7) {
        ask(`Your army is worth ${mine} points and the enemy's ${theirs}. You will be badly outnumbered. Fight anyway?`, 'Fight anyway', 'Keep building').then(ok => { if (ok) this.fight(player, true); });
        return;
      }
    }
    const empty = [0, 1].filter(s => !this.units.some(u => u.side === s && TYPES[D.TYPE_INDEX[u.k]].cls !== 'cmd'));
    if (empty.length === 2) { this.app.toast('Both sides are empty. Pick troops from the cards, or press "Standard army" or "AI picks".'); return; }
    if (this.budget > 0 && player === 0 && this.points(0) > this.budget) { this.app.toast(`Your army costs ${this.points(0)} points, over the ${this.budget} allowed. Remove a unit first.`); return; }
    // an empty side is never a reason not to fight: the AI raises an army to match the other one
    for (const s of empty) {
      this.raise(s, this.budget > 0 ? this.budget : Math.max(200, this.points(1 - s)), (Math.random() * 1e9) | 0);
      this.app.toast(`${CULTURES[this.cultures[s]].name} had no troops, so the AI raised ${this.points(s)} points of them.`);
    }
    const seed = hashSeed((this.name || 'battle') + this.units.length + Date.now());
    this.app.audio.ui('horn', 0.5);
    this.app.fight({ seed, kind: 'custom', player, couriers: this.couriers, speed: 1, cultures: this.cultures.slice(), scen: this.scenario(), fog: this.fog }, 'editor', { skipDeploy: true });
  }
}

function T_R(s: { T: { radius: number } }) { return s.T.radius; }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function hexA(h: string, a: number) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
