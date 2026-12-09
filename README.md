# Epoch

A tabletop-style 2D war simulator where every soldier is an AI agent. The long-term goal is a game covering every era of warfare, with AI that is the gameplay: soldiers with fear, fatigue and memory, officers who hold formations together, and generals who plan from what their scouts have seen and send orders by courier.

- `index.html`: the design bible (vision, eras, units, AI layers, roadmap).
- `game/`: the playable 2D prototype.

## The prototype

TypeScript, no runtime dependencies. The simulation is deterministic (seeded) and runs in a Web Worker; the page draws it on a Canvas.

```
cd game
npm install
npm run build     # writes dist/index.html, one self-contained page
npm run check     # type-check
npm run arena     # headless AI-vs-AI battles for testing and balance
```

`node dist/arena.cjs 20 all` runs 20 battles across every map type and prints winners, casualties, timing and the AI events that happened.

### Layout

- `src/sim/`: the simulation. `world.ts` (soldiers), `officer.ts` (formations and units), `general.ts` (the commanders), `terrain.ts`, `data.ts` (unit stats), `host.ts` (runs a world in real time).
- `src/client/`: the page. Rendering, sound, panels and input.
- `tools/arena.ts`: the automated test arena.
