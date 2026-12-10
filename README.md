# Epoch

A tabletop-style 2D war simulator where every soldier is an AI agent. The long-term goal is a game covering every era of warfare, with AI that is the gameplay: soldiers with fear, fatigue and memory, officers who hold formations together, and generals who plan from what their scouts have seen and send orders by courier.

- `index.html`: the design bible (vision, eras, units, AI layers, roadmap).
- `game/`: the playable 2D prototype.

## The prototype

Two eras so far, and battles between them:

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

### Layout

- `src/sim/`: the simulation. `world.ts` (soldiers), `officer.ts` (formations and units), `general.ts` (the commanders), `terrain.ts`, `data.ts` (unit stats and matchups), `armies.ts` (orders of battle), `names.ts`, `host.ts` (runs a world in real time).
- `src/client/`: the page. Rendering, sound, panels and input.
- `tools/arena.ts`: the automated test arena.
