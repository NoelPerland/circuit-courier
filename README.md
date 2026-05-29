# Circuit Courier

Premium Flash-inspired Phaser arcade game.

## Concept

Dash through a neon delivery grid, collect delivery gates, chain combo pickups,
and survive escalating sentry drones and mines. The game is built for fast
45-120 second runs with instant retry, score chasing, local best score, and
high-juice feedback.

## Upgrade Pass

The current build adds five gamer-facing upgrades:

1. Impact feedback: dash shockwaves, hit-stop, screen shake, flashes, and
   stronger event sounds.
2. Risk/style scoring: near misses, dash deliveries, clutch deliveries, and
   shockwave clears award extra points.
3. Dynamic intensity: heat level changes HUD glow, background tone, and trail
   frequency as the run escalates.
4. Elite drone variants: chargers telegraph burst attacks, sweepers patrol
   lanes, and jammers disrupt gate visibility.
5. Post-run highlights: result panels include max combo, style score, near
   misses, dash clears, dash deliveries, and pickup count.

## Maps

- **Ember Run**: fire map with lava grid, ember particles, fireball enemies,
  meteor hazards, molten gates, coolant/flame-flower pickups, and obsidian
  shields.
- **Hive Dash**: bee map with honeycomb patterning, garden greens, wasp
  enemies, hornet hazards, honeycomb gates, flower/pollen pickups, and leaf
  shields.
- **Orbit Courier**: future space map with starfield/orbit rings, spaceship
  enemies, UFO hazards, stargates, planet pickups, and energy shields.

## Controls

- Move: `WASD` or arrow keys
- Dash: `Space` or `Shift`
- Pointer/touch: hold to move, double-tap/click to dash
- Pause/open menu: `P`

## Local Run

```bash
npm install
npm run dev -- --port 5174
```

Open `http://127.0.0.1:5174`.

## Build

```bash
npm run build
```

## Asset Workflow

The in-game mascot and hazard/pickup sprites were generated with the built-in
image generation tool as chroma-key sprite sheets, then processed into
transparent PNG assets with the local `remove_chroma_key.py` helper.

Generated source sheets are preserved in `public/assets/sprites/*-source.png`.
Split transparent gameplay sprites live beside them as individual PNG files.
