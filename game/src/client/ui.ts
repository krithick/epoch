// Side-panel content: the Mind Inspector, the generals' thinking and the battle log.
// Pure functions that turn snapshot data into HTML, so main.ts stays about control flow.
import * as D from '../sim/data';
import { TYPES, CULTURES } from '../sim/data';

export const esc = (s: string) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
// An in-page yes/no question. The page may run in a sandbox where the browser's own confirm() is
// silently refused, so every question the game asks goes through this instead.
export function ask(msg: string, ok = 'Yes', cancel = 'Cancel'): Promise<boolean> {
  return new Promise(res => {
    const o = document.createElement('div');
    o.className = 'overlay askbox'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = `<div class="sheet report"><p>${esc(msg)}</p><div class="ebtns"><button data-a="0">${esc(cancel)}</button><button class="primary" data-a="1">${esc(ok)}</button></div></div>`;
    document.body.appendChild(o);
    const done = (v: boolean) => { o.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); } };
    o.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b) done(b.dataset.a === '1'); else if (e.target === o) done(false); });
    document.addEventListener('keydown', key, true);
    (o.querySelector('.primary') as HTMLElement).focus();
  });
}

export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ago = (s: number) => s < 1 ? 'now' : s < 60 ? `${Math.round(s)}s ago` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s ago`;
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const sideCls = (s: number) => s === 0 ? 'rome' : s === 1 ? 'mac' : 'neutral';

function bar(label: string, v: number, opts: { cls?: string; marker?: number; markerLabel?: string; value?: string; max?: number } = {}) {
  const max = opts.max ?? 1;
  const w = Math.max(0, Math.min(1, v / max)) * 100;
  const m = opts.marker !== undefined ? `<i class="mk" style="left:${Math.min(100, opts.marker / max * 100)}%" title="${esc(opts.markerLabel || '')}"></i>` : '';
  return `<div class="bar ${opts.cls || ''}"><div class="bl"><span>${esc(label)}</span><b>${esc(opts.value ?? pct(v / max))}</b></div><div class="bt"><i style="width:${w}%"></i>${m}</div></div>`;
}

function fearWord(r: number) {
  return r >= 1 ? 'Past breaking point' : r > 0.85 ? 'Close to breaking' : r > 0.6 ? 'Afraid' : r > 0.35 ? 'Uneasy' : 'Steady';
}

const RANK_NAMES = ['Soldier', 'Officer', 'Standard-bearer', 'Musician', 'General'];

export function emptyInspector(play: boolean, cultures: number[] = [0, 1]) {
  const musket = cultures.some(c => CULTURES[c].era === 1), classical = cultures.some(c => CULTURES[c].era === 0), medieval = cultures.some(c => CULTURES[c].era === 2);
  return `<div class="intro">
    <h3>Mind Inspector</h3>
    <p>Every soldier on the table is his own agent: he sees, remembers, gets tired and gets scared. Click any miniature to read his mind, or click a formation to see how its officer reads the fight.</p>
    <h4>Controls</h4>
    <ul class="keys">
      <li><kbd>Drag</kbd> pan the table, <kbd>Wheel</kbd> or pinch to zoom</li>
      <li><kbd>Click</kbd> a soldier or formation to inspect it</li>
      ${play ? `<li><kbd>Right-click</kbd> ground to move your selected unit there, drag to set its facing</li>
      <li><kbd>Right-click</kbd> an enemy to attack it. On touch, use the order buttons</li>` : ''}
      <li><kbd>Space</kbd> pause, <kbd>1</kbd>–<kbd>4</kbd> speed, <kbd>F</kbd> fit the table</li>
    </ul>
    <h4>What to watch for</h4>
    <ul class="watch">
      <li>Officers carry orders on horseback. Watch the riders cross the field; a dead courier is a lost order.</li>
      <li>Fear spreads. When one unit runs, its neighbours feel it.</li>
      ${musket ? `<li>Muskets take about 20 seconds to reload. Officers hold fire, then give one volley at close range. Powder smoke blinds both sides.</li>
      <li>Infantry forms square when it sees cavalry coming. Horses will not ride into bayonets, but a square is a perfect target for the guns.</li>
      <li>Round shot bounces through the ranks. British battalions lie down behind the crest to let it pass.</li>` : ''}
      ${medieval ? `<li>English longbowmen who stand still for a quarter of a minute drive sharpened stakes in front of them. Horses will not ride onto them.</li>
      <li>A crossbow bolt goes through mail, but winding the crossbow takes a quarter of a minute; the pavise shield covers the man while he winds.</li>
      <li>Plate armour turns most arrows. Men-at-arms are slow and tire fast, but very hard to kill.</li>` : ''}
      ${musket && (classical || medieval) ? `<li>Ancient and medieval soldiers have never seen gunpowder. Watch the "weapons from an age it had never seen" fear, and watch it fade as they get used to it.</li>` : ''}
      ${classical ? `<li>Pikes win head-on. Rough ground, flanks and tired men undo them.</li>` : ''}
      <li>Switch <b>View</b> to see only what one general knows. Ghost markers show where he last saw the enemy.</li>
    </ul>
  </div>`;
}

export function agentHTML(a: any, t: number, following: boolean) {
  const T = TYPES.find(x => x.name === a.type);
  const breakAt = Math.max(0.05, a.ceff);
  const fearMax = Math.max(1, breakAt * 1.25);
  const scores: number[] = a.scores;
  const best = scores.reduce((bi, v, i) => v > scores[bi] ? i : bi, 0);
  const smax = Math.max(0.01, ...scores);
  const scoreRows = D.SCORE_LABELS.map((l, i) => ({ l, v: scores[i], i })).sort((x, y) => y.v - x.v)
    .map(r => `<div class="sc${r.i === best ? ' best' : ''}"><span>${esc(r.l)}</span><div class="bt"><i style="width:${Math.max(0, r.v / smax) * 100}%"></i></div><b>${r.v.toFixed(2)}</b></div>`).join('');
  const dead = a.act >= D.A_DEAD;
  const thoughts = (a.thoughts as { t: number; s: string }[]).map(th => `<li><span>${esc(ago(t - th.t))}</span>${esc(th.s)}</li>`).join('') || '<li class="muted">Nothing on his mind yet.</li>';
  const friends = (a.friends as { name: string; alive: boolean }[]).map(f => `<span class="chip${f.alive ? '' : ' dead'}">${esc(f.name)}${f.alive ? '' : ' (fallen)'}</span>`).join('') || '<span class="muted">None in this unit</span>';
  const ammo = a.maxAmmo > 0 ? `<div class="kv"><span>${a.gunpowder ? 'Cartridges' : 'Missiles left'}</span><b>${Math.max(0, Math.round(a.ammo))} of ${a.maxAmmo}</b></div>` : '';
  const loaded = a.gunpowder ? `<div class="kv"><span>Musket</span><b>${a.reload > 0.05 ? `reloading, ${Math.ceil(a.reload)} s` : 'loaded'}</b></div>` : '';
  const shield = T && T.shield > 0 ? `<div class="kv"><span>Shield</span><b>${a.shield < 0.6 ? 'ruined by a pilum' : 'sound'}</b></div>` : '';
  return `<section class="card ${sideCls(a.side)}">
    <div class="hd"><div><div class="eyebrow">${esc(RANK_NAMES[a.rank] || 'Soldier')} · ${esc(a.type)}</div><h3>${esc(a.name)}</h3><div class="sub">${esc(a.unit)}</div></div>
    <button class="mini-btn" data-act="follow" aria-pressed="${following}">${following ? 'Following' : 'Follow'}</button></div>
    <div class="now ${dead ? 'dead' : ''}"><span>${dead ? 'State' : 'Doing now'}</span><b>${esc(D.ACTION_NAMES[a.act] || '')}</b></div>
    ${dead ? '' : `
    ${bar('Health', a.hp / a.maxhp, { cls: 'hp' })}
    ${bar('Fatigue', a.fatigue, { cls: 'fat' })}
    ${bar('Fear', a.stress, { cls: 'fear', max: fearMax, marker: breakAt, markerLabel: 'Breaking point', value: fearWord(a.stress / breakAt) })}
    <h4>Why he chose it <small>utility scores, highest wins</small></h4>
    <div class="scores">${scoreRows}</div>`}
    <h4>On his mind</h4>
    <ul class="thoughts">${thoughts}</ul>
    <div class="grid2">
      <div class="kv"><span>Kills</span><b>${a.kills}</b></div>
      <div class="kv"><span>Courage</span><b>${pct(a.courage)}</b></div>
      <div class="kv"><span>Skill</span><b>${pct(a.skill)}</b></div>
      ${ammo}${loaded}${shield}
    </div>
    <h4>Friends in the ranks</h4>
    <div class="chips">${friends}</div>
  </section>`;
}

export function unitHTML(u: any, play: boolean, own: boolean, courierEta: string) {
  const T = TYPES[u.ti];
  const causes = (u.causes as { name: string; share: number }[]).map(c => `<div class="cause"><span>${esc(c.name)}</span><div class="bt"><i style="width:${c.share * 100}%"></i></div></div>`).join('') || '<p class="muted">Calm so far.</p>';
  const flags: string[] = [];
  if (u.leaderless) flags.push('Leaderless: the officer is down');
  if (u.giving) flags.push('Giving ground before the pikes');
  if (u.balked) flags.push('The horses refuse to close with a hedge of points');
  if (u.prone) flags.push('Lying down behind the crest to let the round shot pass over');
  if (u.limbering) flags.push(u.limbered ? 'Unlimbering the guns' : 'Limbering up to move');
  else if (u.limbered) flags.push('Limbered: the guns are hitched to their teams and cannot fire');
  if (u.atWill) flags.push('Firing at will: every man loads and fires as fast as he can');
  else if (u.openRange) flags.push(`Holding fire until the enemy is within ${u.openRange} m${u.volleys ? `, ${u.volleys} volley${u.volleys > 1 ? 's' : ''} fired` : ''}`);
  if (u.exposure >= 0 && u.exposure > 0) flags.push(u.exposure > 40 ? 'Hardened to gunfire now' : u.exposure > 12 ? 'Starting to get used to the thunder of the guns' : 'Terrified by weapons they have never seen');
  if (u.resting) flags.push('Resting the horses');
  if (u.routs > 0) flags.push(`Has broken ${u.routs} time${u.routs > 1 ? 's' : ''}`);
  const broke = (u.broke as string[]).length ? `<p class="broke">Broke because of ${esc((u.broke as string[]).join(', '))}.</p>` : '';
  return `<section class="card unit ${sideCls(u.side)}">
    <div class="hd"><div><div class="eyebrow">${esc(CULTURES[u.culture ?? u.side].name)} · ${esc(u.role)}${u.form ? ` · ${esc(u.form)}` : ''}</div><h3>${esc(u.name)}</h3><div class="sub">${esc(T.desc)}</div></div></div>
    <div class="now"><span>${esc(D.UNIT_STATE_NAMES[u.state])}</span><b>${esc(u.order.replace('Orders: ', ''))}</b></div>
    ${u.courier ? `<p class="courier">A courier is riding with new orders, ${Math.round(u.courier.dist)} m away: <i>${esc(u.courier.order.replace('Orders: ', ''))}</i></p>` : ''}
    ${play && own && courierEta ? `<p class="hint">${esc(courierEta)}</p>` : ''}
    ${bar('Strength', u.strength, { cls: 'hp', value: `${u.alive} of ${u.initial}` })}
    ${bar('Cohesion', u.cohesion, { cls: 'coh' })}
    ${bar('Average fear', u.stress, { cls: 'fear' })}
    ${bar('Fatigue', u.fatigue, { cls: 'fat' })}
    ${T.ranged ? bar(D.isGunpowder(T.ranged.kind) ? 'Cartridges' : 'Missiles', u.ammo / T.ranged.ammo, { cls: 'ammo' }) : ''}
    ${u.guns ? `<div class="grid2"><div class="kv"><span>Guns</span><b>${u.guns.ok} of ${u.guns.n} ${esc(u.guns.name)}s</b></div><div class="kv"><span>Crew at the guns</span><b>${u.guns.crew}</b></div><div class="kv wide"><span>Target</span><b>${esc(u.guns.target || 'none')}</b></div></div>` : ''}
    <div class="grid2">
      <div class="kv"><span>In formation</span><b>${u.inForm}</b></div>
      <div class="kv"><span>Fleeing</span><b>${u.fleeing}</b></div>
      <div class="kv wide"><span>Officer</span><b>${esc(u.leader || 'none')}</b></div>
    </div>
    ${flags.length ? `<ul class="flags">${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    <h4>What is wearing them down</h4>
    ${causes}${broke}
  </section>`;
}

export interface GenState { phase: string; intent: string; dead: boolean; active: boolean; notes: { t: number; s: string }[] }

export function generalsHTML(gens: GenState[], t: number, player: number, reveal: boolean, cultures: number[] = [0, 1]) {
  return gens.map((g, s) => {
    const C = CULTURES[cultures[s]], title = C.general;
    const hidden = player >= 0 && s !== player && !reveal;
    const you = player === s;
    let body: string;
    if (hidden) body = `<p class="muted">You cannot read the enemy's mind. Watch what his army does, and switch on a ghost view of your own scouting with <b>View</b>.</p>`;
    else if (you) body = `<p class="intent">You are in command. Your orders ride out by courier unless the unit is within shouting distance of your general.</p>`;
    else body = `<p class="intent">${esc(g.intent)}</p>
      <ul class="notes">${g.notes.slice().reverse().slice(0, 30).map(n => `<li><span>${clock(n.t)}</span>${esc(n.s)}</li>`).join('') || '<li class="muted">Still reading the field.</li>'}</ul>`;
    return `<section class="card gen ${sideCls(s)}">
      <div class="hd"><div><div class="eyebrow">${esc(C.army)}</div><h3>${title}</h3></div><span class="pill">${esc(g.dead ? 'Fallen' : hidden ? 'Unknown' : you ? 'You' : g.phase)}</span></div>
      ${body}
    </section>`;
  }).join('') + `<p class="foot muted">Generals plan only from what their own men have seen. They never read the true state of the battle.</p>`;
}

export function logHTML(log: { t: number; side: number; s: string; key: boolean }[], player: number) {
  const rows = log.filter(l => player < 0 || l.side < 0 || l.side === player).slice(-200).reverse();
  if (!rows.length) return '<p class="muted pad">The armies are forming up.</p>';
  return `<ul class="log">${rows.map(l => `<li class="${sideCls(l.side)}${l.key ? ' key' : ''}"><span>${clock(l.t)}</span>${esc(l.s)}</li>`).join('')}</ul>`;
}

export function reportHTML(r: any, player: number) {
  const names = (r.cultures as number[] || [0, 1]).map(c => CULTURES[c].name);
  const title = r.winner < 0 ? 'A drawn battle' : player >= 0 ? (r.winner === player ? 'Victory' : 'Defeat') : `${names[r.winner]} wins`;
  const sub = r.winner >= 0 && player >= 0 ? `${names[r.winner]} holds the field. ` : '';
  const rows = r.sides.map((s: any, k: number) => `<tr class="${sideCls(k)}"><th>${names[k]}</th><td>${s.total}</td><td>${s.killed}</td><td>${s.fled}</td><td>${s.surrendered}</td><td>${s.standing}</td></tr>`).join('');
  const key = (r.key as any[]).map(k => `<li class="${sideCls(k.side)}"><span>${clock(k.t)}</span>${esc(k.s)}</li>`).join('');
  const hero = r.hero ? `<p class="hero"><b>Most kills:</b> ${esc(r.hero.name)} of the ${esc(r.hero.unit)}, ${r.hero.kills} men${r.hero.alive ? '. He walked off the field.' : '. He did not survive.'}</p>` : '';
  return `<div class="eyebrow">Battle report · ${clock(r.t)} of fighting</div>
    <h2 class="${r.winner === 0 ? 'rome' : r.winner === 1 ? 'mac' : ''}">${esc(title)}</h2>
    <p class="reason">${esc(sub)}${esc(r.reason)}</p>
    <table class="cas"><thead><tr><th></th><th>Fielded</th><th>Killed</th><th>Fled</th><th>Surrendered</th><th>Standing</th></tr></thead><tbody>${rows}</tbody></table>
    ${hero}
    <h4>How it unfolded</h4>
    <ul class="log">${key}</ul>`;
}
