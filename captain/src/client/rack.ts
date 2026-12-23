// The rack: every weapon the captain has, side by side, with what each is good for. Hold X, point at one, let go. The figures under it are measured (tools/power.ts), not guessed.
import { RACK, SHOOTS, WEAPONS, type Weapon } from '../sim/core';
import measured from '../../assets/measured.json';
import sheet from '../../assets/rack.webp';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, el = (t: string, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const M = measured as Record<string, { cloth: number; mail: number; plate: number; shield: number; down: number; behind?: number }>;
const speed = (w: Weapon) => 1 / (w.wind + w.act + w.rec), most = (f: (w: Weapon) => number) => Math.max(...RACK.filter(k => !SHOOTS(k)).map(k => f(WEAPONS[k])));
const BARS: [string, (w: Weapon) => number][] = [['Power', w => w.dmg / most(w => w.dmg)], ['Speed', w => speed(w) / most(speed)], ['Reach', w => w.reach / most(w => w.reach)], ['Against armour', w => { const f = (w: Weapon) => w.dmg * (1 - 0.46 * (1 - w.pierce)); return f(w) / most(f); }], ['Against shields', w => w.wreck * (w.two ? 1.26 : 1) / most(w => w.wreck * (w.two ? 1.26 : 1))], ['Throws them down', w => Math.max(0.06, (w.heft + (w.two ? 0.2 : 0) - 0.7) / most(w => w.heft + (w.two ? 0.2 : 0) - 0.7))], ['Takes limbs', w => w.cut / most(w => w.cut)]];
export interface RackHooks { touch: boolean; now(): string; has(k: string): boolean; pick(k: string): void; free(on: boolean): void; play(k: string, g?: number): void }
export class Rack {
  open = false; at = 0; private cards: HTMLButtonElement[] = []; private mx = 0; private my = 0; private timer = 0; private down = false; private since = 0; private moved = false; private built = false;
  constructor(private h: RackHooks) { $('rackX').onclick = () => this.close(); $('rackT').onclick = () => this.take(); }
  private build() {
    this.built = true; const G = $('rackG'); RACK.forEach((k, i) => { const b = el('button', 'arm') as HTMLButtonElement, p = el('i'); p.style.backgroundImage = `url(${sheet})`; p.style.backgroundPosition = `0 ${i / (RACK.length - 1) * 100}%`; p.style.backgroundSize = `100% ${RACK.length * 100}%`; b.append(p, el('b', '', WEAPONS[k].name)); b.onmouseenter = () => { if (!this.h.touch) this.go(i); }; b.onclick = () => { if (this.h.touch && this.at !== i) this.go(i); else { this.go(i); this.take(); } }; this.cards.push(b); G.append(b); });
    const T = $('rackB'); for (const [n] of BARS) { const r = el('div', 'bar'); r.append(el('span', '', n), el('u')); r.lastElementChild!.append(el('i'), el('s')); T.append(r); }
  }
  toggle() { if (this.open) this.close(); else this.show(); }
  show() { if (!this.built) this.build(); this.open = true; this.mx = this.my = 0; $('rack').hidden = false; $('rack').classList.toggle('held', this.down); this.h.free(true); this.go(Math.max(0, RACK.indexOf(this.h.now())), true); this.h.play('step', 1.2); }
  close() { if (!this.open) return; this.open = false; $('rack').hidden = true; this.h.free(false); (document.activeElement as HTMLElement)?.blur?.(); }
  take() { const k = RACK[this.at]; if (!this.h.has(k)) { this.h.play('step'); return; } this.close(); this.h.pick(k); }
  /** X goes down: held, it opens the rack; let go at once, it does not. */
  press(at: number) { if (this.down) return; this.down = true; this.since = at; this.moved = false; if (this.open) return; clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (this.down) this.show(); }, 200); }
  /** X comes up. Returns true if it was only tapped. */
  release(at: number) { if (!this.down) return false; this.down = false; clearTimeout(this.timer); if (this.open && at - this.since < 220 && !this.moved) { this.close(); return true; } if (this.open) { this.take(); return false; } return true; }
  move(dx: number, dy: number) { this.mx += dx; this.my += dy; const cols = this.cols; if (Math.abs(this.mx) > 70) { const s = Math.sign(this.mx); this.mx = this.my = 0; if ((this.at % cols) + s >= 0 && (this.at % cols) + s < cols) this.go(this.at + s); } else if (Math.abs(this.my) > 55) { const s = Math.sign(this.my); this.mx = this.my = 0; this.go(this.at + s * cols); } }
  key(code: string) { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -this.cols, ArrowDown: this.cols }[code]; if (d) { this.go(this.at + d); return true; } if (code === 'Enter' || code === 'Space') { this.take(); return true; } if (code === 'Escape') { this.down = false; this.close(); return true; } return false; }
  private get cols() { return getComputedStyle($('rackG')).gridTemplateColumns.split(' ').length; }
  go(i: number, quiet = false) {
    if (i < 0 || i >= RACK.length || i === this.at && !quiet) return; this.at = i; if (!quiet) { this.moved = true; this.h.play('tick'); } const k = RACK[i], w = WEAPONS[k], c = WEAPONS[this.h.now()] || w; this.cards.forEach((b, n) => { b.setAttribute('aria-pressed', String(n === i)); b.classList.toggle('now', RACK[n] === this.h.now()); b.classList.toggle('gone', !this.h.has(RACK[n])); }); this.cards[i].scrollIntoView({ block: 'nearest' });
    $('rackN').textContent = w.name; $('rackS').textContent = this.h.has(k) ? w.say : 'You have thrown it away. Pick it up again.'; $('rackT').toggleAttribute('disabled', !this.h.has(k)); $('rackT').textContent = k === this.h.now() ? 'Keep it' : 'Take it';
    const rows = $('rackB').children, bow = SHOOTS(k), was = SHOOTS(c.key); BARS.forEach(([, f], n) => { const [a, s] = rows[n].lastElementChild!.children as unknown as HTMLElement[]; a.style.width = `${Math.max(0, bow ? 0 : f(w)) * 100}%`; s.style.left = `${was ? 0 : f(c) * 100}%`; s.style.display = c === w || was ? 'none' : ''; }); $('rackB').style.visibility = bow ? 'hidden' : ''; $('rackL').style.visibility = bow || c === w || was ? 'hidden' : '';
    const m = M[k]; $('rackM').textContent = !m ? '' : k === 'bow' ? `Arrows to bring a man down, fully drawn: ${m.cloth} in cloth, ${m.mail} in mail, ${m.plate} in plate. Fewer in the head. Shields stop them.` : k === 'cross' ? `Bolts to bring a man down: ${m.cloth} in cloth, ${m.mail} in mail, ${m.plate} in plate. A shield does not stop them. Loading takes 2.3 seconds.` : `Blows to bring a man down: ${m.cloth} in cloth, ${m.mail} in mail, ${m.plate} in plate. To break his shield: ${m.shield}.${m.behind ? ` From behind, in mail: ${m.behind}.` : ''}`;
  }
}
