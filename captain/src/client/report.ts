// The page on which the log is copied (F2), the small FPS counter (F3), and a watch that notices when something is wrong without an error.
import { type Log, copyText } from './log';
const $ = <T extends HTMLElement = HTMLElement>(i: string) => document.getElementById(i) as T;
export interface ReportHooks { touch: boolean; hold(on: boolean): void; /** Is there a game behind the page that he can go back to? */ fighting(): boolean; saved(on: boolean): void; /** What is on the screen, so that the counter covers nothing. */ at(): 'menu' | 'fight' | 'ring' | 'lab' }
export class Report {
  open = false; on = false; private words = $<HTMLTextAreaElement>('logW'); private T = 0; private cv = $<HTMLCanvasElement>('fpsG'); private num = $('fpsN'); private sub = $('fpsS');
  constructor(private log: Log, private h: ReportHooks) {
    // first in line for every key, so that what he writes here moves nobody
    addEventListener('keydown', e => {
      if (e.code === 'F2') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { if (this.open) void this.copy(); else void this.show('by the player'); } return; }
      if (e.code === 'F3') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.meter(!this.on, true); return; }
      if (!this.open) return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); this.close(); } else if (e.code === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void this.copy(); }
    }, true); addEventListener('keyup', e => { if (this.open) e.stopImmediatePropagation(); }, true);
    $('logC').onclick = () => void this.copy(); $('logX').onclick = () => this.close(); $('logB').onclick = () => void this.show('');
    $<HTMLInputElement>('oFps').onchange = e => this.meter((e.target as HTMLInputElement).checked, true);
  }
  /** Opened with a key or a click, so it may copy at once. */
  async show(mark: string) { if (this.open) return; if (mark) this.log.flag(mark); this.open = true; this.words.value = ''; this.h.hold(true); $('logS').hidden = false; $('logX').textContent = this.h.fighting() ? 'Back to the fight' : 'Close'; $('logS').scrollTop = 0; await this.copy(); if (!this.h.touch && this.open) this.words.focus({ preventScroll: true }); }
  close() { if (!this.open) return; const a = document.activeElement as HTMLElement | null; if (a && $('logS').contains(a)) a.blur(); this.open = false; $('logS').hidden = true; this.h.hold(false); }
  async copy() {
    const t = this.log.text(this.words.value), box = $<HTMLTextAreaElement>('logT'), n = $('logN'); box.value = t; const ok = await copyText(t), own = !!this.words.value.trim();
    n.textContent = ok ? `Copied${own ? ', with your words' : ''}. Now paste it into the chat with Claude.` : 'The browser would not let me copy it. Tap into the text below, select all of it and copy it yourself.'; n.classList.toggle('bad', !ok); $('logC').textContent = own || ok ? 'Copy again' : 'Copy the log'; if (!ok) { ($('logD') as unknown as HTMLDetailsElement).open = true; box.focus(); box.select(); }
  }
  meter(v: boolean, told = false) { this.on = v; $('fps').hidden = !v || this.h.at() === 'menu'; $<HTMLInputElement>('oFps').checked = v; this.T = 9; if (told) this.h.saved(v); }
  /** Four times a second is enough to read, and costs nothing. */
  draw(dt: number) {
    if (!this.on || (this.T += dt) < 0.25) return; this.T = 0; const w = this.h.at(), box = $('fps'); if (box.hidden !== (w === 'menu')) box.hidden = w === 'menu'; if (box.dataset.at !== w) box.dataset.at = w; if (w === 'menu') return; const L = this.log, fps = Math.round(L.fps), low = Math.round(L.lowest); this.num.textContent = `${fps} FPS`; this.num.className = fps >= 50 ? '' : fps >= 30 ? 'mid' : 'bad'; this.sub.textContent = `slowest ${Math.min(low, fps)} · game ${L.code.toFixed(1)} ms${L.gpu >= 0 ? ` · graphics ${L.gpu.toFixed(1)} ms` : ''}`;
    const g = this.cv.getContext('2d')!, W = this.cv.width, H = this.cv.height; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(244,234,214,.28)'; g.fillRect(0, H - 1 - 16.7 * H / 50, W, 1); const G = L.graph(W >> 1); G.forEach((v, i) => { const h = Math.min(H, Math.max(1, v * H / 50)); g.fillStyle = v < 20 ? '#8fb573' : v < 34 ? '#d9a441' : '#e0523f'; g.fillRect((i + (W >> 1) - G.length) * 2, H - h, 2, h); });
  }
}
/** What the watch looks at, once a second. */
export interface Seen { live: boolean; phase: string; push: boolean; x: number; z: number; mouse: number; turn: number; free: boolean; close: number; own: boolean; bad: string }
/** Notices what a player would call "stuck", and writes it down with place and time. */
export class Watch {
  private was: Seen | null = null; private phaseT = 0; private still = 0; private blind = 0; private near = 0; private told: Record<string, number> = {};
  constructor(private log: Log) { }
  private tell(k: string, x: string) { const t = performance.now(); if (t - (this.told[k] ?? -1e9) < 25000) return; this.told[k] = t; this.log.add('LOOKS WRONG', x); }
  look(s: Seen) {
    const w = this.was; this.was = s; if (!s.live) { this.phaseT = this.still = this.blind = this.near = 0; return; } if (s.bad) this.tell('bad', s.bad); if (!w || !w.live) return;
    this.phaseT = s.phase === w.phase && !/^(free|wind|down|dead|heave|climb)$/.test(s.phase) ? this.phaseT + 1 : 0; if (this.phaseT >= 7) this.tell('phase', `the captain has been in "${s.phase}" for ${this.phaseT} seconds`);
    this.still = s.push && w.push && s.phase === 'free' && w.phase === 'free' && Math.hypot(s.x - w.x, s.z - w.z) < 0.15 ? this.still + 1 : 0; if (this.still >= 3) this.tell('still', `a direction key is held, but the captain has not moved for ${this.still} seconds, at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}. Perhaps only a wall`);
    this.blind = s.free && s.mouse > 160 && s.turn < 0.02 ? this.blind + 1 : s.mouse > 160 ? 0 : this.blind; if (this.blind >= 2) this.tell('blind', 'the mouse moves, but the view does not turn');
    this.near = !s.own && s.close < 0.75 ? this.near + 1 : 0; if (this.near >= 4) this.tell('near', `the camera has been ${s.close.toFixed(2)} m from the captain for ${this.near} seconds`);
  }
}
