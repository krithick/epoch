// The first time in the valley, before an army or at the castle, somebody tells you what to do next: one thing at a time, and it waits until you have done it.
import { raised, within } from '../sim/map';
import type { Battle } from '../sim/battle';
import { caps } from './book';

export interface GuideHooks { touch: boolean; battle(): Battle; /** Is he looking down from above; has he chosen a company? */ above(): boolean; chosen(): boolean; page(): string; play(k: string, g?: number): void; saved(): Record<string, number>; keep(): void; busy(): boolean }
interface Step { t: string; /** The same on a phone. */ m?: string; ok(g: Guide): boolean }
const any = (g: Guide, f: (c: any) => boolean) => !!g.b.host?.cos.some(c => !c.side && c.fit && f(c)), wait = (n: number) => (g: Guide) => g.t > n;
const STEPS: Record<string, Step[]> = {
  valley: [
    { t: 'Press [M] to see the valley and where to go.', m: 'Tap [Map] to see the valley and where to go.', ok: g => g.h.page() === 'map' },
    { t: 'Follow the road to Millbrook. Hold [Shift] to run. Your soldiers march behind you.', m: 'Follow the road to Millbrook. Push the stick all the way to run. Your soldiers march behind you.', ok: g => g.b.valley!.bands.some(k => !k.beat && k.squad.alarmed) || g.b.valley!.s.free.length > 0 },
    { t: 'There they are. [3] sends your soldiers at them, [1] calls them back to you.', m: 'There they are. [Charge] sends your soldiers at them, [Follow me] calls them back.', ok: g => any(g, c => c.order === 'charge') || g.b.valley!.s.free.length > 0 },
    { t: 'Beat everyone who holds the village. The arrows on the strip at the top show who is left.', ok: g => g.b.valley!.s.free.length > 0 },
    { t: 'Our fire is lit. Hold [E] beside it to rest, buy better arms and hire soldiers.', m: 'Our fire is lit. Tap the words beside it to rest, buy better arms and hire soldiers.', ok: g => g.h.page() === 'camp' },
    { t: 'Ranulf will try to take places back. On the map [M] you can choose a company to guard one.', m: 'Ranulf will try to take places back. On the [Map] you can choose a company to guard one.', ok: g => any(g, c => !!c.post) || g.t > 40 },
    { t: 'Free three places, and you can storm his castle. [F1] explains everything else.', m: 'Free three places, and you can storm his castle. The [?] button explains everything else.', ok: wait(9) },
  ],
  field: [
    { t: 'This is your army. Press [C] to see the field from above.', m: 'This is your army. Tap [See the field].', ok: g => g.h.above() },
    { t: 'Click one of your companies, then click the ground. They march there.', m: 'Tap one of your companies, then tap the ground. They march there.', ok: g => any(g, c => c.order === 'move' && !!c.to) || g.h.chosen() && any(g, c => c.order === 'charge') },
    { t: '[C] brings you back to your own eyes.', m: '[Back to the fight] brings you back to your own eyes.', ok: g => !g.h.above() },
    { t: '[4] is a shield wall. Use it when they come running at you.', m: '[Shield wall]: use it when they come running at you.', ok: g => any(g, c => c.order === 'wall') },
    { t: '[3] is the charge. Best when they are tired, or busy with somebody else.', m: '[Charge]: best when they are tired, or busy with somebody else.', ok: g => any(g, c => c.order === 'charge') },
    { t: '[B] is your war cry. It gives them heart, and turns back those who run.', m: '[Cry] gives them heart, and turns back those who run.', ok: g => g.b.cap.criedAt > g.since },
    { t: 'Stay near your soldiers, they fight better. [F1] explains everything else.', m: 'Stay near your soldiers, they fight better. The [?] button explains everything else.', ok: wait(8) },
  ],
  siege: [
    { t: 'Press [7]. A company takes the ram to the gate.', m: 'Tap [Take the ram]. A company pushes it to the gate.', ok: g => g.z.ram.state !== 'idle' || g.z.opened > 0 },
    { t: 'Press [8]. Two companies carry ladders to the wall.', m: 'Tap [Ladders to the wall]. Two companies carry them there.', ok: g => g.z.ladders.some(l => l.state !== 'stack') || g.z.opened > 0 },
    { t: 'Go with them. Climb a ladder, or push the ram: [E] does both.', m: 'Go with them. At a ladder or at the ram, tap the words on the screen.', ok: g => g.b.cap.phase === 'climb' || g.b.cap.phase === 'heave' || g.z.opened > 0 },
    { t: 'On the wall, [F] shoves a man over the edge. The stair leads down to the yard.', m: 'On the wall, [Shove] throws a man over the edge. The stair leads down to the yard.', ok: g => g.z.opened > 0 || within(g.b.cap.x, g.b.cap.z) && raised(g.b.cap.x, g.b.cap.z) < 1 },
    { t: 'The gate: hold [E] beside it to open it from inside, or let the ram break it.', m: 'The gate: tap the words beside it to open it from inside, or let the ram break it.', ok: g => g.z.opened > 0 },
    { t: 'The way is open. [3], everyone charges. Bring down Ranulf.', m: 'The way is open. [Charge], and bring down Ranulf.', ok: wait(9) },
  ],
  hold: [
    { t: 'Ranulf is coming with an army. Your archers and swords are on the wall, your spears hold the gate, your axes wait in the yard.', ok: wait(8) },
    { t: 'Heaps of stones lie along the wall. Stand at one and press [E]: you throw a stone at whoever is below.', m: 'Heaps of stones lie along the wall. Stand at one and tap the words: you throw a stone at whoever is below.', ok: g => g.b.cap.doing === 'stone' || g.k.wave > 1 },
    { t: 'When a ladder comes up, run to the top of it. Press [E] and push until it falls.', m: 'When a ladder comes up, run to the top of it. Tap the words and push until it falls.', ok: g => g.b.cap.phase === 'heave' && typeof g.b.cap.lad === 'object' && !!g.b.cap.lad || g.k.wave > 2 },
    { t: 'Next to the gate, at the end of the wall, stands a lever. [E] pours burning pitch over the gate. Wait until the ram is there.', m: 'Next to the gate, at the end of the wall, stands a lever. Tap the words to pour burning pitch over the gate. Wait until the ram is there.', ok: g => g.k.pours > 0 || g.k.wave > 2 && g.k.quiet },
    { t: 'Between two attacks, hold [E] at the fire in the yard: rest, hire soldiers, buy better arms.', m: 'Between two attacks, tap the words at the fire in the yard: rest, hire soldiers, buy better arms.', ok: g => g.h.page() === 'camp' || g.k.wave > 2 && !g.k.quiet },
    { t: '[7] sends soldiers to the gate, [8] onto the wall, [9] into the yard. Your shoulder helps at the gate, too: [E] beside it.', m: '[Hold the gate], [Man the wall] and [Wait in the yard] move your soldiers. Your shoulder helps at the gate, too.', ok: wait(10) },
  ],
};
export const LENGTH = Object.fromEntries(Object.entries(STEPS).map(([k, v]) => [k, v.length]));
const $ = (i: string) => document.getElementById(i)!;
export class Guide {
  mode = ''; at = 0; t = 0; since = 0; private rest = 0; private shown = -1;
  constructor(public h: GuideHooks) { $('guideN').onclick = () => this.skip(); }
  get b() { return this.h.battle(); }
  get z() { return this.b.valley!.war.siege; }
  get k() { return this.b.valley!.war.hold!; }
  get on() { return !!this.mode && this.at < STEPS[this.mode].length; }
  begin(mode: string) { this.mode = STEPS[mode] ? mode : ''; { const n = this.h.saved()[mode] || 0, all = STEPS[mode]?.length || 0; this.at = !this.mode ? 0 : n >= all - 1 ? all : mode === 'valley' ? n : 0; } this.t = 0; this.rest = 1.6; this.shown = -1; this.since = this.mode ? this.b.world.time : 0; this.draw(); }
  end() { this.mode = ''; this.draw(); }
  /** Asked for once more, from the manual. */
  again() { for (const k in STEPS) delete this.h.saved()[k]; this.h.keep(); }
  skip() { if (this.on && this.shown === this.at) this.next(false); }
  private next(done: boolean) { $('guide').classList.toggle('done', done); if (done) this.h.play('learn', 1.2); this.at++; this.h.saved()[this.mode] = this.at; this.h.keep(); this.rest = done ? 1.2 : 0.15; this.t = 0; this.since = this.b.world.time; }
  /** Called for every picture, whether the game stands still or not: opening the map is one of the steps. */
  tick(dt: number) {
    if (!this.on && this.rest <= 0) { if (this.shown >= 0) { this.shown = -1; this.draw(); } return; } if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) { this.t = 0; this.draw(); } return; } if (!this.h.busy()) this.t += dt; if (STEPS[this.mode][this.at].ok(this)) this.next(true);
  }
  private draw() {
    const g = $('guide'); g.hidden = !this.on; g.classList.remove('done'); if (!this.on) { this.shown = -1; return; } this.shown = this.at; const L = STEPS[this.mode], s = L[this.at], p = g.querySelector('p')!, d = g.querySelector('div')!; p.textContent = ''; p.append(...caps(this.h.touch && s.m ? s.m : s.t)); d.textContent = ''; L.forEach((_, i) => { const e = document.createElement('i'); e.className = i < this.at ? 'on' : i === this.at ? 'now' : ''; d.append(e); });
  }
}
