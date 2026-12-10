// War powers: the player's hand on a running battle. Drop in troops, take them away, reshape the
// ground, set fires, call down a shell, change the weather and the hour, break or inspire a unit,
// cut an army's supply. The panel builds the tool; main.ts feeds it clicks on the table.
import * as D from '../sim/data';
import { TYPES, CULTURES, WEATHER } from '../sim/data';
import { BRUSHES } from '../sim/terrain';
import type { Power } from '../sim/host';
import { esc } from './ui';

export interface PowerTool {
  kind: 'point' | 'unit' | 'brush';
  key: string;
  hint: string;
  radius?: number;
  color: string;
  apply: (x: number, y: number, unit: number) => void;
}

export interface PowerCtx { cultures: number[]; weather: string; hour: number; day: number; frozen: boolean; wind: { x: number; y: number }; ended: boolean }

const GROUND = ['trench', 'wall', 'water', 'bridge', 'forest', 'rough', 'grass', 'raise', 'lower'];
const GROUND_LABEL: Record<string, string> = { water: 'Flood', rough: 'Craters', grass: 'Clear ground', raise: 'Raise hill', lower: 'Lower ground', trench: 'Dig trench', wall: 'Build wall', bridge: 'Build bridge', forest: 'Plant forest' };
const WIND = [['N', -Math.PI / 2], ['NE', -Math.PI / 4], ['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', 3 * Math.PI / 4], ['W', Math.PI], ['NW', -3 * Math.PI / 4]] as const;

export class PowersPanel {
  tool: PowerTool | null = null;
  side = 0; spawnKey = ''; radius = 8;
  constructor(
    private el: HTMLElement,
    private send: (p: Power) => void,
    private ctx: () => PowerCtx,
    private onTool: (t: PowerTool | null) => void,
  ) {
    el.addEventListener('click', e => this.click(e));
    el.addEventListener('input', e => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'pwRadius') { this.radius = +t.value; const o = this.el.querySelector('#pwRadiusV'); if (o) o.textContent = `${this.radius} m`; if (this.tool && this.tool.radius !== undefined) this.tool.radius = this.radius; }
      if (t.id === 'pwType') this.spawnKey = t.value;
    });
  }

  // the panel only rebuilds when something it shows changes; the clock ticks in place
  key(c: PowerCtx) { return [c.cultures.join(','), c.weather, c.frozen, c.day, c.ended, Math.round(Math.atan2(c.wind.y, c.wind.x) * 4), this.side, this.tool ? this.tool.key : ''].join('|'); }
  tick(c: PowerCtx) {
    const el = this.el.querySelector('#pwTime'); if (!el) return;
    const hh = Math.floor(((c.hour % 24) + 24) % 24), mm = Math.floor((c.hour % 1) * 60);
    el.textContent = `day ${c.day}, ${hh}:${String(mm).padStart(2, '0')}`;
  }
  setTool(t: PowerTool | null) { this.tool = t; this.onTool(t); this.render(); }

  render() {
    const c = this.ctx(), cu = c.cultures;
    const types = TYPES.filter(t => t.culture === cu[this.side] && t.cls !== 'cmd');
    if (!types.some(t => t.key === this.spawnKey)) this.spawnKey = types[0] ? types[0].key : '';
    const on = (k: string) => this.tool && this.tool.key === k ? 'true' : 'false';
    const sideCls = (s: number) => s === 0 ? 'rome' : 'mac';
    const hh = Math.floor(((c.hour % 24) + 24) % 24), mm = Math.floor((c.hour % 1) * 60);
    const windA = Math.atan2(c.wind.y, c.wind.x), windS = Math.hypot(c.wind.x, c.wind.y);
    this.el.innerHTML = `<div class="pw">
      <p class="hint">${c.ended ? 'The battle is over, but the table is still yours to change.' : 'Change the war while it runs. Pick a power, then click the table. <kbd>Esc</kbd> puts it down.'}</p>
      <h4>Reinforcements</h4>
      <div class="sidepick">${[0, 1].map(s => `<button class="pbtn ${sideCls(s)}" data-pw="side" data-v="${s}" aria-pressed="${this.side === s}">${esc(CULTURES[cu[s]].name)}</button>`).join('')}</div>
      <div class="prow"><select id="pwType" aria-label="Unit to send">${types.map(t => `<option value="${t.key}"${t.key === this.spawnKey ? ' selected' : ''}>${esc(t.plural)}</option>`).join('')}</select></div>
      <div class="pgrid two">
        <button class="pbtn" data-pw="spawn" aria-pressed="${on('spawn')}">Drop them in…</button>
        <button class="pbtn" data-pw="remove" aria-pressed="${on('remove')}">Remove a unit…</button>
      </div>
      <h4>The ground</h4>
      <div class="pgrid">${GROUND.map(k => `<button class="pbtn" data-pw="brush" data-v="${k}" aria-pressed="${on('brush:' + k)}">${esc(GROUND_LABEL[k] || k)}</button>`).join('')}</div>
      <div class="prow"><label>Brush <input id="pwRadius" type="range" min="2" max="30" step="1" value="${this.radius}"></label><span id="pwRadiusV" class="muted">${this.radius} m</span></div>
      <div class="pgrid two">
        <button class="pbtn" data-pw="ignite" aria-pressed="${on('ignite')}">Set a fire…</button>
        <button class="pbtn" data-pw="shell" aria-pressed="${on('shell')}">Heavy shell…</button>
      </div>
      <p class="ptip">Fire spreads downwind through woods, towns and crops, and rain puts it out. A shell blows bridges into the river and knocks breaches in walls.</p>
      <h4>Weather</h4>
      <div class="pgrid">${WEATHER.map(w => `<button class="pbtn" data-pw="weather" data-v="${w.key}" aria-pressed="${c.weather === w.key}">${esc(w.name)}</button>`).join('')}
        <button class="pbtn" data-pw="freeze" aria-pressed="${c.frozen}">${c.frozen ? 'Thaw the ice' : 'Freeze rivers'}</button></div>
      <div class="prow"><span class="muted">Wind from</span></div>
      <div class="pgrid four">${WIND.map(([n, a]) => `<button class="pbtn" data-pw="wind" data-v="${a + Math.PI}" aria-pressed="${windS > 0.15 && Math.abs(angDiff(windA, a + Math.PI)) < 0.3}">${n}</button>`).join('')}</div>
      <h4>Time · <span id="pwTime">day ${c.day}, ${hh}:${String(mm).padStart(2, '0')}</span></h4>
      <div class="pgrid">
        <button class="pbtn" data-pw="hour" data-v="+1">One hour on</button>
        <button class="pbtn" data-pw="hour" data-v="5.5">Dawn</button>
        <button class="pbtn" data-pw="hour" data-v="12">Noon</button>
        <button class="pbtn" data-pw="hour" data-v="19.5">Dusk</button>
        <button class="pbtn" data-pw="hour" data-v="23">Midnight</button>
        <button class="pbtn" data-pw="nextDay">Next morning</button>
      </div>
      <h4>Morale and supply</h4>
      <div class="pgrid two">
        <button class="pbtn" data-pw="inspire" aria-pressed="${on('inspire')}">Inspire a unit…</button>
        <button class="pbtn" data-pw="panic" aria-pressed="${on('panic')}">Spread panic…</button>
      </div>
      ${[0, 1].map(s => `<div class="prow"><b class="${sideCls(s)}" style="min-width:70px">${esc(CULTURES[cu[s]].name)}</b></div>
      <div class="pgrid">
        <button class="pbtn ${sideCls(s)}" data-pw="kill" data-v="${s}">Kill the general</button>
        <button class="pbtn ${sideCls(s)}" data-pw="cut" data-v="${s}">Cut supply</button>
        <button class="pbtn ${sideCls(s)}" data-pw="resupply" data-v="${s}">Resupply</button>
        <button class="pbtn ${sideCls(s)}" data-pw="tire" data-v="${s}">Exhaust</button>
        <button class="pbtn ${sideCls(s)}" data-pw="rest" data-v="${s}">Rest</button>
      </div>`).join('')}
    </div>`;
  }

  private click(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pw]'); if (!b) return;
    const k = b.dataset.pw!, v = b.dataset.v || '';
    const c = this.ctx();
    const tog = (key: string, mk: () => PowerTool) => this.setTool(this.tool && this.tool.key === key ? null : mk());
    switch (k) {
      case 'side': this.side = +v; this.render(); break;
      case 'spawn': tog('spawn', () => ({ kind: 'point', key: 'spawn', color: this.side === 0 ? '#e0674e' : '#7095dd', hint: `Click where the ${TYPES[D.TYPE_INDEX[this.spawnKey]].plural.toLowerCase()} should march on.`, radius: 10,
        apply: (x, y) => this.send({ p: 'spawn', su: { side: this.side, k: this.spawnKey, x, y, face: this.side === 0 ? -Math.PI / 2 : Math.PI / 2 } }) })); break;
      case 'remove': tog('remove', () => ({ kind: 'unit', key: 'remove', color: '#f0d070', hint: 'Click a unit to take it off the table.', apply: (_x, _y, u) => { if (u >= 0) this.send({ p: 'remove', unit: u }); } })); break;
      case 'brush': tog('brush:' + v, () => ({ kind: 'brush', key: 'brush:' + v, color: '#f3e9cc', radius: this.radius, hint: `${BRUSHES.find(q => q.key === v)?.tip || ''} Click or drag on the table.`,
        apply: (x, y) => this.send({ p: 'paint', x, y, r: this.tool?.radius ?? this.radius, brush: v }) })); break;
      case 'ignite': tog('ignite', () => ({ kind: 'point', key: 'ignite', color: '#ff9a40', radius: 10, hint: 'Click woods, a town or a field to set it alight.', apply: (x, y) => this.send({ p: 'ignite', x, y, r: 10 }) })); break;
      case 'shell': tog('shell', () => ({ kind: 'point', key: 'shell', color: '#ff6a40', radius: 7, hint: 'Click where the shell lands.', apply: (x, y) => this.send({ p: 'shell', x, y }) })); break;
      case 'inspire': tog('inspire', () => ({ kind: 'unit', key: 'inspire', color: '#9cc46a', hint: 'Click a unit to fill it with courage.', apply: (_x, _y, u) => { if (u >= 0) this.send({ p: 'inspire', unit: u }); } })); break;
      case 'panic': tog('panic', () => ({ kind: 'unit', key: 'panic', color: '#ef7a5c', hint: 'Click a unit to break its nerve.', apply: (_x, _y, u) => { if (u >= 0) this.send({ p: 'panic', unit: u }); } })); break;
      case 'weather': this.send({ p: 'weather', k: v }); break;
      case 'freeze': this.send({ p: 'freeze', v: !c.frozen }); break;
      case 'wind': this.send({ p: 'wind', a: +v, s: 0.9 }); break;
      case 'hour': this.send({ p: 'hour', h: v === '+1' ? c.hour + 1 : +v }); break;
      case 'nextDay': this.send({ p: 'nextDay' }); break;
      case 'kill': this.send({ p: 'killGeneral', side: +v }); break;
      case 'cut': this.send({ p: 'supply', side: +v, full: false }); break;
      case 'resupply': this.send({ p: 'supply', side: +v, full: true }); break;
      case 'tire': this.send({ p: 'fatigue', side: +v, v: 0.95 }); break;
      case 'rest': this.send({ p: 'fatigue', side: +v, v: 0 }); break;
    }
  }
}

function angDiff(a: number, b: number) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
