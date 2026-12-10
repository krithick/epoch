# Epoch

A tabletop-style 2D war simulator where every soldier is an AI agent. The long-term goal is a game covering every era of warfare, with AI that is the gameplay: soldiers with fear, fatigue and memory, officers who hold formations together, and generals who plan from what their scouts have seen and send orders by courier.

- `index.html`: the design bible (vision, eras, units, AI layers, roadmap).
- `game/`: the playable 2D prototype.

## The prototype

You make the wars. Three ways to play, all from the menu:

- **Quick battle:** pick an era matchup, a map type (open field, river, hills, mountain pass, coast, town, fortress, trenches, farmland, desert), a table size, the weather and the time of day. Command one side or watch.
- **Battle editor:** paint your own ground (hills, mountains, rivers, sea, bridges and fords, forest, marsh, towns, walls, trenches) on a small, medium or large table. Pick any nation for each side, drop in a standard army or place regiments one by one, set their strength and quality (raw recruits to elite) and turn them to face. Choose the weather, start hour, frost and whether orders travel by courier. Save battles in the browser, then command either side or watch the AI fight it.
- **Campaign:** a war that lasts months or years on a region map of hex provinces about 10 km across. March armies day by day through the seasons, keep them fed (they forage in enemy country, and winter gives nothing), besiege and storm towns, recruit regiments with gold and manpower, build walls, split and merge armies. The rival AI general plans every morning from what its scouts have seen. When armies meet you command the battle, watch it, let the dice decide, or retreat; the losses carry back to the campaign. Fog of war, frozen rivers, a chronicle of the war, and saves in the browser.

**Commanding:** click a regiment, or shift-drag a box to select several, Ctrl+A for the whole army. Drag to move them in formation, right-click an enemy to attack. Hold, fall back, change formation, bayonet charge. Orders are instant by default; switch on couriers and they ride across the field, arrive late or get lost.

**Battles last days:** each battle has a clock with dawn, dusk and night. At dusk you choose to rest until dawn, fight on in the dark, or end it.

**War powers** (change the war while it runs):

- In battle: drop reinforcements of any type for either side or remove units; dig trenches, raise walls, flood ground, build bridges, plant forest, raise or lower hills; set fires and drop heavy shells; change the weather, wind and frost; jump the clock; inspire or panic regiments, kill a general, cut or restore supply, exhaust or rest a whole army.
- In the campaign: gold, recruits, raise a new army anywhere, seize a town, inspire an army, plague, starvation, kill a general, weather and frost, skip 7, 30 or 120 days.

Eras so far:

- **Musket and Line (1808 to 1815):** British redcoats against Napoleon's French. Hit-or-miss musketry with 20-second reloads and volley control, powder smoke that drifts with the wind and blocks sight, artillery batteries firing bouncing round shot and canister, line, column and square, British battalions lying down under fire, and bayonet charges that usually break the enemy before the steel meets. The British general holds the ridge and counter-charges; the French general bombards with a grand battery, sends columns at the weakest point, and commits the Old Guard in the crisis.
- **Classical Age (c. 200 BC):** a Roman legion against a Macedonian phalanx.
- **Clash of eras:** Rome against the French, and the British against the phalanx. Ancient troops are terrified by gunfire they have never seen, and slowly get used to it.

TypeScript, no runtime dependencies. The simulation is deterministic (seeded) and runs in a Web Worker; the page draws it on a Canvas.

```
cd game
npm install
npm run build     # writes dist/index.html, one self-contained page
npm run check     # type-check
npm run arena     # headless AI-vs-AI battles for testing and balance
```

`node dist/arena.cjs 20 all x musket` runs 20 battles across every map type and prints winners, casualties, timing and the AI events that happened. The last argument picks the matchup: `musket`, `classical`, `clash-rf` or `clash-bm`. Use `v` instead of `x` to print every log line, or `units` for a per-unit breakdown of one battle.

`node dist/camp.cjs 9` plays 9 whole campaigns AI against AI (up to three years each, across matchups and map sizes) and prints who won, when, and how many battles, sieges and towns changed hands. The first one also fights a real tactical battle and feeds the losses back.

### Layout

- `src/sim/`: the simulation. `world.ts` (soldiers), `officer.ts` (formations and units), `general.ts` (the commanders), `terrain.ts`, `data.ts` (unit stats and matchups), `armies.ts` (orders of battle), `names.ts`, `host.ts` (runs a world in real time).
- `src/campaign/model.ts`: the campaign rules. Hex map, towns, roads, marching, supply, seasons, sieges, the economy, the campaign AI, auto-resolve, and the bridge that turns a campaign clash into a tactical battle.
- `src/client/`: the page. `main.ts` (menu, battle screen, commanding), `editor.ts` (battle editor), `powers.ts` (war powers in battle), `campaign.ts` (campaign map and panels), plus rendering, sound and styles.
- `tools/arena.ts`: the automated battle arena. `tools/camp.ts`: headless campaigns. `tools/scen.ts`: smoke test for every map type.
