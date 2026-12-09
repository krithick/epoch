// Battle sound, synthesized live with the Web Audio API: no sound files to download.
// Each sound is placed where it happens: panned left or right, muffled and delayed by
// distance (sound travels at 343 m/s), and quieter when the camera is zoomed out,
// where a low battle rumble takes over.

type Dest = AudioNode;
interface NzOpt { type?: BiquadFilterType; f?: number; f2?: number; q?: number; dur: number; g: number; at?: number }
interface OsOpt { type?: OscillatorType; f: number; f2?: number; glide?: number; dur: number; g: number; at?: number; hold?: number; lp?: number; vib?: number; vd?: number }

const LIMIT: Record<string, number> = { clash: 0.09, shield: 0.12, bow: 0.18, throw: 0.2, volley: 0.9, roar: 3.5, gallop: 1.6, horn: 3, place: 0.05 };

export class BattleAudio {
  on = false;
  private ac: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedFilter: BiquadFilterNode | null = null;
  private lastAt: Record<string, number> = {};
  private intensity = 0;
  private voices = 0;

  /** Must be called from a click or tap: browsers only allow audio after a gesture. */
  enable(v: boolean) {
    this.on = v;
    if (v) {
      if (!this.ac) this.init();
      if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    }
    if (this.master && this.ac) this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ac.currentTime, 0.05);
  }

  private init() {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const a: AudioContext = new AC();
    this.ac = a;
    const len = a.sampleRate * 2;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const comp = a.createDynamicsCompressor(); comp.connect(a.destination);
    this.master = a.createGain(); this.master.gain.value = 0.8; this.master.connect(comp);
    // the distant battle: filtered noise whose level follows how much fighting there is
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
    this.bedFilter = a.createBiquadFilter(); this.bedFilter.type = 'lowpass'; this.bedFilter.frequency.value = 320; this.bedFilter.Q.value = 0.5;
    this.bedGain = a.createGain(); this.bedGain.gain.value = 0.0001;
    src.connect(this.bedFilter); this.bedFilter.connect(this.bedGain); this.bedGain.connect(this.master);
    src.start();
  }

  /** Called every frame with the camera, so the rumble follows the fighting and the zoom. */
  update(z: number, paused: boolean) {
    if (!this.ac || !this.bedGain || !this.bedFilter) return;
    this.intensity *= 0.985;
    const far = Math.max(0, Math.min(1, (6 - z) / 5));
    const lvl = paused ? 0.0001 : Math.min(0.32, 0.015 + this.intensity * 0.006 * (0.5 + far));
    this.bedGain.gain.setTargetAtTime(lvl, this.ac.currentTime, 0.4);
    this.bedFilter.frequency.setTargetAtTime(220 + 260 * (1 - far), this.ac.currentTime, 0.4);
  }

  /** A sound from the simulation at world position (x, y). */
  event(s: string, x: number, y: number, n: number, cam: { x: number; y: number; z: number }, viewW: number) {
    if (s === 'clash' || s === 'shield') this.intensity += n;
    if (!this.on || !this.ac || this.ac.state !== 'running') return;
    const now = this.ac.currentTime;
    if (now - (this.lastAt[s] || 0) < (LIMIT[s] ?? 0.2)) return;
    if (this.voices > 26) return;
    // the listener hangs above the camera centre; zooming out lifts them higher
    const height = 30 + 900 / Math.max(0.5, cam.z);
    const dx = x - cam.x, dy = y - cam.y;
    const dist = Math.hypot(dx, dy, height);
    let vol = Math.min(1, 60 / dist) * Math.min(2.2, 0.6 + Math.log2(1 + n) * 0.5);
    if (vol < 0.04) return;
    this.lastAt[s] = now;
    const pan = Math.max(-0.9, Math.min(0.9, dx * cam.z / (viewW * 0.6)));
    const delay = Math.min(1.2, Math.hypot(dx, dy) / 343);
    const cutoff = Math.max(700, 16000 * Math.min(1, 50 / dist));
    this.play(s, vol, pan, delay, cutoff);
  }

  /** Sounds that do not come from a place on the field (UI and signals). */
  ui(s: string, vol = 0.7) {
    if (!this.on || !this.ac) return;
    const now = this.ac.currentTime;
    if (now - (this.lastAt[s] || 0) < (LIMIT[s] ?? 0.05)) return;
    this.lastAt[s] = now;
    this.play(s, vol, 0, 0, 18000);
  }

  private play(s: string, vol: number, pan: number, delay: number, cutoff: number) {
    const a = this.ac!; const t = a.currentTime + 0.02 + delay;
    const g = a.createGain(); g.gain.value = vol;
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    g.connect(lp);
    let out: AudioNode = lp;
    if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = pan; lp.connect(p); out = p; }
    out.connect(this.master!);
    this.voices++;
    let len = 0.6;
    const R = Math.random;
    switch (s) {
      case 'clash': {
        const k = 0.9 + R() * 0.25;
        this.nz(g, t, { type: 'highpass', f: 2500, dur: 0.05, g: 0.35 });
        [1240, 1873, 2610, 3390].forEach((fr, i) => this.os(g, t, { f: fr * k, dur: 0.55 - i * 0.1, g: 0.2 / (i + 1), at: 0.002 }));
        break;
      }
      case 'shield':
        this.nz(g, t, { f: 380 + R() * 120, dur: 0.15, g: 0.55, at: 0.002 });
        this.os(g, t, { f: 140, f2: 60, dur: 0.17, g: 0.4, at: 0.002 });
        len = 0.3; break;
      case 'bow':
        this.os(g, t, { type: 'triangle', f: 190 + R() * 30, f2: 105, dur: 0.3, g: 0.3 });
        this.nz(g, t + 0.02, { type: 'bandpass', f: 900, f2: 2600, q: 1.2, dur: 0.35, g: 0.18, at: 0.04 });
        break;
      case 'throw':
        this.nz(g, t, { type: 'bandpass', f: 1800, f2: 500, q: 1.4, dur: 0.45, g: 0.22, at: 0.05 });
        this.nz(g, t + 0.42, { f: 450, dur: 0.08, g: 0.2 });
        break;
      case 'volley':
        for (let i = 0; i < 10; i++) {
          this.nz(g, t + R() * 0.5, { type: 'bandpass', f: 1200 + R() * 1500, f2: 2800 + R() * 1500, q: 2, dur: 0.45, g: 0.06, at: 0.08 });
          this.nz(g, t + 0.9 + R() * 0.5, { f: 500, dur: 0.07, g: 0.09 });
        }
        len = 1.6; break;
      case 'roar':
        this.nz(g, t, { type: 'bandpass', f: 500, f2: 900, q: 0.6, dur: 2.6, g: 0.3, at: 0.8 });
        this.nz(g, t, { f: 220, dur: 2.6, g: 0.25, at: 1 });
        for (let i = 0; i < 6; i++) this.nz(g, t + 0.5 + R() * 1.6, { f: 2000, f2: 300, dur: 0.35, g: 0.08 });
        len = 2.8; break;
      case 'gallop':
        for (let c = 0; c < 3; c++) [0, 0.09, 0.18, 0.3].forEach((d, i) => {
          const tt = t + c * 0.42 + d;
          this.nz(g, tt, { f: 700, dur: 0.07, g: i === 3 ? 0.2 : 0.32, at: 0.002 });
          this.os(g, tt, { f: 95, f2: 60, dur: 0.08, g: 0.22 });
        });
        len = 1.5; break;
      case 'horn':
        [110, 164.8].forEach(fr => this.os(g, t, { type: 'sawtooth', f: fr * 0.97, f2: fr, glide: 0.25, dur: 1.8, hold: 1.1, g: 0.14, at: 0.25, lp: 900, vib: 5, vd: 2 }));
        len = 2; break;
      case 'place':      // a miniature set down on the felt
        this.nz(g, t, { type: 'bandpass', f: 1400, q: 1.5, dur: 0.06, g: 0.35, at: 0.002 });
        this.os(g, t, { f: 260, f2: 180, dur: 0.07, g: 0.25, at: 0.002 });
        len = 0.15; break;
      case 'tick':
        this.os(g, t, { type: 'triangle', f: 880, dur: 0.05, g: 0.12, at: 0.002 });
        len = 0.1; break;
    }
    setTimeout(() => { this.voices--; try { out.disconnect(); } catch (e) { /* already gone */ } }, (delay + len + 0.4) * 1000);
  }

  private nz(dest: Dest, t: number, o: NzOpt) {
    const a = this.ac!;
    const s = a.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const fl = a.createBiquadFilter(); fl.type = o.type || 'lowpass';
    fl.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    fl.Q.value = o.q || 0.7;
    const g = a.createGain(); const at = o.at || 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + o.dur + 0.05);
  }

  private os(dest: Dest, t: number, o: OsOpt) {
    const a = this.ac!;
    const s = a.createOscillator(); s.type = o.type || 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
    const g = a.createGain(); const at = o.at || 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.g, t + at);
    if (o.hold) g.gain.setValueAtTime(o.g, t + at + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node: AudioNode = g;
    if (o.lp) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; g.connect(fl); node = fl; }
    if (o.vib) {
      const l = a.createOscillator(); l.frequency.value = o.vib;
      const lg = a.createGain(); lg.gain.value = o.vd || 3;
      l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + o.dur + 0.05);
    }
    s.connect(g); node.connect(dest);
    s.start(t); s.stop(t + o.dur + 0.05);
  }
}
