// The flight recorder: what happened, where and when, and how fast the game ran. It is always on, costs next to nothing, and can be copied as text, so that a problem
// can be handed on without having to describe it. It stays on this computer until somebody copies it.
//   begin() ... at('rules') ... at('drawing') ... end()   measures one frame; note() says what was special about it; add() writes a line with the time.
export const PARTS = ['rules', 'events', 'soldiers', 'world', 'screen', 'drawing'] as const; export type Part = typeof PARTS[number];
export interface LogHooks { build: string; /** Where he is and what he is doing, in a few words; and everything that may matter, line by line. */ where(): string; state(): string[]; machine(): string[]; info(): { calls: number; triangles: number; programs: number; textures: number; geometries: number }; gl(): WebGL2RenderingContext | null }
interface Line { t: number; k: string; x: string; n: number; last: number }
interface Slow { t: number; gap: number; parts: number[]; gpu: number; why: string; notes: string; where: string }
interface Sample { t: number; fps: number; low: number; code: number; gpu: number; calls: number; tri: number; heap: number; where: string }
export const LIMIT = { ms: 26 }; const KEY = 'captain.log', LINES = 260, SLOW = 90, SAMPLES = 120, clock = (ms: number) => { const s = Math.max(0, ms) / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; }, r1 = (v: number) => v < 10 ? v.toFixed(1) : v.toFixed(0);
/** Known place in the built file; `tools/where.mjs` needs it to turn positions back into source lines. */
export const ANCHOR = (/:(\d+):(\d+)\)?\s*$/.exec((new Error('anchor').stack || '').split('\n').filter(l => /:\d+:\d+/.test(l))[0] || '') || []).slice(1).join(':');
export class Log {
  readonly t0 = performance.now(); private born = new Date(); private lines: Line[] = []; private slow: Slow[] = []; private samples: Sample[] = []; private marks: string[] = []; private keys: string[] = []; private before = ''; private saveT = 0; private causes: Record<string, { n: number; ms: number; worst: number }> = {}; frames = 0; stutters = 0; errors = 0;
  // the frame being measured
  private stamp = -1; private mark = 0; private p = new Float64Array(PARTS.length); private notes: string[] = []; private was = { programs: 0, textures: 0, geometries: 0 }; private got = { programs: 0, textures: 0, geometries: 0 }; private swept = false; private hidden = false; private live = false; private gone = false;
  // the last ten seconds or so
  private gaps = new Float32Array(720); private codes = new Float32Array(720); private gn = 0; private sampleT = 0; private sumG = 0; private sumN = 0; private sumC = 0; private median = 16.7; private low = 60; fps = 60; code = 0; gpu = -1; calls = 0; tri = 0;
  private q: { ext: any; free: WebGLQuery[]; wait: WebGLQuery[]; on: boolean } | null = null; private tried = false;
  constructor(private h: LogHooks) {
    this.broom(); try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.text && !o.closed) this.before = `The session before this one broke off (${o.when}, after ${o.after}). It may have frozen or been reloaded. Its end:\n${o.text}`; else if (o && o.text) this.before = ''; } catch { /* then without */ }
    addEventListener('error', e => { if (e.message) this.error(e.error || `${e.message} at ${e.filename?.split('/').pop()}:${e.lineno}:${e.colno}`); }); addEventListener('unhandledrejection', e => this.error(e.reason, 'promise'));
    for (const k of ['error', 'warn'] as const) { const f = console[k].bind(console); console[k] = (...a: unknown[]) => { f(...a); const s = a.map(x => x instanceof Error ? x.stack || String(x) : String(x)).join(' '); if (!s.startsWith('captain:')) this.add(k === 'error' ? 'ERROR' : 'warning', s.replace(/\s+/g, ' ').slice(0, 420)); }; }
    document.addEventListener('visibilitychange', () => { this.hidden = true; this.add('page', document.hidden ? 'hidden: another tab or window' : 'visible again'); if (document.hidden && !this.gone) this.store(false); }); addEventListener('pagehide', () => { this.store(true); this.gone = true; }); addEventListener('pageshow', () => { this.gone = false; });
    addEventListener('keydown', e => { if (e.repeat || (e.target as HTMLElement)?.matches?.('input,textarea')) return; this.keys.push(`${e.code.replace(/^(Key|Digit)/, '')}`); if (this.keys.length > 18) this.keys.shift(); }, true); addEventListener('mousedown', e => { this.keys.push(['Click', 'Middle', 'RightClick'][e.button] || 'Button'); if (this.keys.length > 18) this.keys.shift(); }, true);
  }
  /** The browser tells when something nobody needs any more has been swept away; that happens only in the big cleanups. */
  private broom() { try { const F = new FinalizationRegistry<number>(() => { this.swept = true; F.register({}, 0); }); F.register({}, 0); } catch { /* an old browser */ } }
  get now() { return performance.now() - this.t0; }
  /** A line in the story. The same line again within a while is only counted. */
  add(k: string, x: string) { const t = this.now; for (let i = this.lines.length - 1; i >= Math.max(0, this.lines.length - 12); i--) { const l = this.lines[i]; if (l.k === k && l.x === x && t - l.last < 20000) { l.n++; l.last = t; return; } } this.lines.push({ t, k, x, n: 1, last: t }); if (this.lines.length > LINES) { const i = this.lines.findIndex(l => l.k !== 'ERROR'); this.lines.splice(Math.max(0, i), 1); } }
  error(e: unknown, kind = '') { this.errors++; const s = String((e as Error)?.stack || e).replace(/\n\s+/g, ' | ').slice(0, 900); this.add('ERROR', `${kind ? kind + ': ' : ''}${s}  [${this.h.where()}]`); this.store(false); }
  /** What was special about this frame: a new soldier, a limb, a page opened. */
  note(x: string) { if (this.notes.length < 9) this.notes.push(x); }

  // ---------- one frame ----------
  begin(stamp: number, live: boolean) {
    const t = performance.now(); if (this.stamp >= 0) this.judge(stamp - this.stamp); this.stamp = stamp; this.mark = t; this.p.fill(0); this.notes.length = 0; this.live = live; this.hidden = false; this.timer(true);
  }
  at(k: Part) { const t = performance.now(); this.p[PARTS.indexOf(k)] += t - this.mark; this.mark = t; }
  end() { this.timer(false); const i = this.h.info(); if (i.calls) { this.calls = i.calls; this.tri = i.triangles; } this.got.programs = i.programs; this.got.textures = i.textures; this.got.geometries = i.geometries; }
  /** The frame before this one is over: how long did it stand on the screen, and if too long, why? */
  private judge(gap: number) {
    let code = 0; for (const v of this.p) code += v; const G = this.got, W = this.was, prog = G.programs - W.programs, tex = G.textures - W.textures, geo = G.geometries - W.geometries, heap = this.swept; this.swept = false; W.programs = G.programs; W.textures = G.textures; W.geometries = G.geometries; if (this.hidden || gap <= 0) return; this.frames++;
    this.gaps[this.gn % 720] = gap; this.codes[this.gn % 720] = code; this.gn++; this.sumG += gap; this.sumN++; this.sumC += code; if (this.gn % 60 === 0) this.reckon();
    if (gap > (this.live ? 700 : 2500)) this.add('FROZE', `the picture stood still for ${(gap / 1000).toFixed(1)} s [${this.h.where()}]${this.notes.length ? ' during: ' + this.notes.join(', ') : ''}`);
    if (this.live && gap > Math.max(LIMIT.ms, this.median * 2.1)) {
      this.stutters++; const N = this.notes.slice(); if (prog > 0) N.push(`${prog} new shader${prog > 1 ? 's' : ''}`); if (tex > 0) N.push(`${tex} new texture${tex > 1 ? 's' : ''}`); if (geo > 2) N.push(`${geo} new shapes`); if (heap) N.push('big memory cleanup'); let b = 0; for (let i = 1; i < PARTS.length; i++) if (this.p[i] > this.p[b]) b = i;
      const why = code > gap * 0.45 ? `${PARTS[b]}${N.length ? ': ' + N[0].replace(/ [A-Z]\w*$/, '') : ''}` : prog > 0 ? 'new shader' : heap ? 'big memory cleanup' : tex > 0 ? 'new texture' : 'graphics card or browser'; const c = (this.causes[why] ||= { n: 0, ms: 0, worst: 0 }); c.n++; c.ms += gap; c.worst = Math.max(c.worst, gap);
      this.slow.push({ t: this.now - gap, gap, parts: Array.from(this.p), gpu: this.gpu, why, notes: N.join(', '), where: this.h.where() }); if (this.slow.length > SLOW) { let m = 0; for (let i = 1; i < this.slow.length - 10; i++) if (this.slow[i].gap < this.slow[m].gap) m = i; this.slow.splice(m, 1); }
    }
    if ((this.sampleT += gap) > 10000) { this.sampleT = 0; if (this.live) { this.samples.push({ t: this.now, fps: 1000 * this.sumN / this.sumG, low: this.low, code: this.sumC / this.sumN, gpu: this.gpu, calls: this.calls, tri: this.tri, heap: ((performance as any).memory?.usedJSHeapSize || 0) / 1e6, where: this.h.where() }); if (this.samples.length > SAMPLES) this.samples.shift(); } this.sumG = this.sumN = this.sumC = 0; }
    if ((this.saveT += gap) > 10000) { this.saveT = 0; this.store(false); }
  }
  private reckon() { const n = Math.min(this.gn, 720); if (!n) return; const A = Array.from(this.gaps.subarray(0, n)).sort((a, b) => a - b); this.median = A[n >> 1]; let s = 0; for (const v of A) s += v; const k = Math.max(1, Math.round(n / 100)); let w = 0; for (let i = n - k; i < n; i++) w += A[i]; this.low = 1000 * k / w; let f = 0, m = Math.min(n, 60); for (let i = 0; i < m; i++) f += this.gaps[(this.gn - 1 - i + 7200) % 720]; this.fps = 1000 * m / f; let c = 0; for (let i = 0; i < m; i++) c += this.codes[(this.gn - 1 - i + 7200) % 720]; this.code = c / m; }
  /** How long the graphics card needs, where the browser tells. The answer comes a few frames later. */
  private timer(start: boolean) {
    const g = this.h.gl(); if (!g) return; if (!this.tried) { this.tried = true; const ext = g.getExtension('EXT_disjoint_timer_query_webgl2'); if (ext) this.q = { ext, free: [], wait: [], on: false }; } const q = this.q; if (!q) return;
    if (start) { while (q.wait.length && g.getQueryParameter(q.wait[0], g.QUERY_RESULT_AVAILABLE)) { const x = q.wait.shift()!; if (!g.getParameter(q.ext.GPU_DISJOINT_EXT)) { const ms = g.getQueryParameter(x, g.QUERY_RESULT) / 1e6; this.gpu = this.gpu < 0 ? ms : this.gpu * 0.9 + ms * 0.1; } q.free.push(x); } if (q.wait.length < 4) { const x = q.free.pop() || g.createQuery(); if (x) { g.beginQuery(q.ext.TIME_ELAPSED_EXT, x); q.wait.push(x); q.on = true; } } }
    else if (q.on) { g.endQuery(q.ext.TIME_ELAPSED_EXT); q.on = false; }
  }
  /** The last seconds as bars for the little graph: newest last. */
  graph(n: number) { const o: number[] = []; for (let i = Math.min(n, this.gn) - 1; i >= 0; i--) o.push(this.gaps[(this.gn - 1 - i + 7200) % 720]); return o; }
  get lowest() { return this.low; }

  // ---------- handing it on ----------
  /** The player says: here, now, something is wrong. */
  flag(x = '') { const s = `${clock(this.now)}  ${x || 'something is wrong here'}  [${this.h.where()}]`; this.marks.push(s); if (this.marks.length > 12) this.marks.shift(); this.add('MARKED', x || 'by the player'); }
  text(note = ''): string {
    const o: string[] = [], put = (h: string, l: string[]) => { if (l.length) o.push('', `== ${h} ==`, ...l); }, d = this.born, two = (n: number) => String(n).padStart(2, '0'); this.reckon(); o.push(`CAPTAIN LOG  build ${this.h.build}  anchor ${ANCHOR}  started ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}  copied after ${clock(this.now)}`); if (note.trim()) put('WHAT THE PLAYER SAYS', [note.trim().slice(0, 1200)]); put('MARKED BY THE PLAYER', this.marks);
    put('NOW', this.h.state()); put('MACHINE', this.h.machine()); const E = this.lines.filter(l => l.k === 'ERROR' || l.k === 'LOOKS WRONG'); put(`ERRORS AND ODD THINGS (${this.errors} errors)`, E.length ? E.slice(-16).map(l => `${clock(l.t)}${l.n > 1 ? ` x${l.n}` : ''}  ${l.k === 'ERROR' ? '' : 'LOOKS WRONG: '}${l.x}`) : ['none']);
    put('SPEED', [`now ${this.fps.toFixed(0)} FPS, slowest 1% of the last seconds ${this.low.toFixed(0)} FPS, usual frame ${this.median.toFixed(1)} ms`, `game code ${r1(this.code)} ms a frame, graphics card ${this.gpu < 0 ? 'not told by this browser' : r1(this.gpu) + ' ms'}, ${this.calls} draw calls, ${(this.tri / 1e6).toFixed(2)} M triangles`, `${this.stutters} stutters in ${this.frames} frames`]);
    put('WHAT CAUSED THE STUTTERS', Object.entries(this.causes).sort((a, b) => b[1].ms - a[1].ms).slice(0, 12).map(([k, c]) => `${String(c.n).padStart(4)}x  on average ${(c.ms / c.n).toFixed(0)} ms, worst ${c.worst.toFixed(0)} ms  ${k}`));
    const line = (s: Slow) => `${clock(s.t)}  ${s.gap.toFixed(0)} ms  (${PARTS.map((k, i) => [k, s.parts[i]] as const).filter(x => x[1] >= 1).map(x => `${x[0]} ${r1(x[1])}`).join(', ') || 'game code under 1'})${s.notes ? '  ' + s.notes : ''}  [${s.where}]`; const worst = this.slow.slice().sort((a, b) => b.gap - a.gap).slice(0, 18), set = new Set(worst); put('THE WORST STUTTERS', worst.sort((a, b) => a.t - b.t).map(line)); put('THE LATEST STUTTERS', this.slow.filter(s => !set.has(s)).slice(-8).map(line));
    const S = this.samples, step = Math.max(1, Math.ceil(S.length / 30)); put('EVERY FEW SECONDS (time, FPS, slowest 1%, game code ms, graphics card ms, draw calls, M triangles, memory MB, where)', S.filter((_, i) => i % step === (S.length - 1) % step).map(s => `${clock(s.t)}  ${s.fps.toFixed(0)}  ${s.low.toFixed(0)}  ${r1(s.code)}  ${s.gpu < 0 ? '-' : r1(s.gpu)}  ${s.calls}  ${(s.tri / 1e6).toFixed(1)}  ${s.heap ? s.heap.toFixed(0) : '-'}  ${s.where}`));
    put('LAST KEYS', [this.keys.join(' ')]); put('WHAT HAPPENED', this.lines.slice(-120).map(l => l.k === 'ERROR' ? { ...l, x: l.x.split(' | ')[0] + ' (see above)' } : l).map(l => `${clock(l.t)}  ${l.k}: ${l.x}${l.n > 1 ? `  (${l.n} times, last at ${clock(l.last)})` : ''}`)); if (this.before) put('BEFORE', [this.before]); o.push('', 'END OF LOG'); return o.join('\n').slice(0, 40000);
  }
  /** Kept for the next start, in case this one ends badly. */
  private store(closed: boolean) { try { const E = this.lines.slice(-46).map(l => `${clock(l.t)}  ${l.k}: ${l.x.slice(0, 300)}${l.n > 1 ? ` (x${l.n})` : ''}`), S = this.slow.slice(-6).map(s => `${clock(s.t)}  stutter ${s.gap.toFixed(0)} ms ${s.why} [${s.where}]`); localStorage.setItem(KEY, JSON.stringify({ closed, when: new Date().toISOString().slice(0, 16).replace('T', ' '), after: clock(this.now), text: [`${this.h.where()}, ${this.fps.toFixed(0)} FPS`, ...S, ...E].join('\n') })); } catch { /* no room: then not */ } }
}
/** Text to the clipboard. Must be called from a key or a click. */
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* the old way */ }
  const a = document.createElement('textarea'), had = document.activeElement as HTMLElement | null; a.value = t; a.style.cssText = 'position:fixed;left:-9999px;top:0'; a.setAttribute('readonly', ''); document.body.append(a); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* refused */ } a.remove(); had?.focus?.(); return ok;
}
