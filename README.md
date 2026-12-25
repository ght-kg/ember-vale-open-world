# Ember Vale
[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/ght-kg/ember-vale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/ght-kg/ember-vale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A top-down 2.5D open-world exploration game built with plain Canvas 2D and ES modules — static files only, no build step, no external assets, libraries or fonts.

Cross one continuous 3400 x 2500 world on foot or by horse cart: green meadows, pine forest, golden dunes, snowy peaks, Mirrorlake and the winding Ember River with bridges, villages with roofed houses, a harbor with boats, windmills, desert ruins, a frost gate, and the Ember Spire on a hill. Discover named landmarks, attune three glowing waystone beacons, collect ember shards, chain sprite defeats for combo bonuses, and complete a five-step quest to bring fire back to the vale.

A cinematic dusk title vista opens the game; in-game features layered mountain/tint lighting, drifting clouds, water sparkles, varied trees and ground detail, a fading first-objective banner, a golden quest arrow, and a score tracker.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrows | Move |
| Shift | Sprint (uses stamina) |
| Mouse | Aim |
| Space / Left Click | Swing sword |
| E | Interact (talk, read signs, ring bell, light braziers, ride/dismount cart) |
| M | Full world map |
| H or ? | Help overlay |
| P / Esc | Pause / close overlay |
| N | Toggle ambient sound |
| Mouse Wheel | Zoom |

Ember shards and glowing waystone beacons are collected simply by walking near them. Defeat ember sprites within five seconds of each other to build a combo and score bonus. The horse cart is parked by the road on the east edge of Hearthwick; press E beside it to ride (faster, road speed bonus, dust trail) and E again to dismount.

## Main quest chain

1. Deliver lantern oil to Keeper Bram at the Harbor of Cinders.
2. Ring the Sunken Bell on its island in Mirrorlake.
3. Gather 5 ember shards from the 12 scattered across the biomes.
4. Light the 3 braziers along the Ember Spire ascent.
5. Climb and light the Ember Spire (win screen with stats, then free roam).

## Deterministic screenshot scenes

`?shot=cover|map|ride|night&seed=7` stages that scene through real game state, paints one frame, and sets `window.__shotReady = true`. The four images in `screenshots/` are regenerated from these scenes: `1-cover.jpg` (title hero), `2-map.jpg` (world map), `3-ride.jpg` (cart & waystone), `4-night.jpg` (spire at night).

## Source outline (`game/src/`)

- `config.js` — world size, palette, roads, river, landmarks, shards, braziers, waystones, NPCs, quest text
- `random.js` — seeded PRNG, value noise, fbm, colour mixing and geometry helpers
- `worldgen.js` — deterministic biome/water/road sampling, villages, props, ambient life and pickups
- `quests.js` — 5-step quest state, dialogue, interaction discovery and region names
- `input.js` — keyboard/mouse state, edge-triggered presses, wheel zoom
- `audio.js` — guarded WebAudio synth (pickup, sword, bell, quest, ambient pad)
- `render.js` — offscreen painterly terrain, 2.5D props/characters, day-night tint, weather and glows
- `hud.js` — quest panel, compass, terrain minimap, vitals, dialogue, full map and overlays
- `shots.js` — deterministic screenshot staging
- `main.js` — game loop, movement, collisions, combat, interactions and progression
