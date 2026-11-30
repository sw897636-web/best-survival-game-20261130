# Emberfall — Survive the Long Night

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sw897636-web/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sw897636-web/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A complete 2D canvas survival game, built for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200). Vanilla JavaScript, no engine, no external assets — every tree, wolf, flame and HUD panel is drawn with canvas shapes in one palette.

## The game

You are the last survivor in a pine clearing, with three nights to live through. **Gather by day, craft by dusk, survive the wolves at night.**

- **Gather** — chop pines for wood, chip rocks for stone, pick berry bushes for food. Berries regrow; trees and rocks don't, so don't strip the clearing bare.
- **Craft** — a **campfire** (5 wood + 3 stone) for light, warmth and healing; a **log wall** (6 wood) wolves cannot pass; a **torch** (2 wood) that walks with you and makes wolves hesitate.
- **Survive** — hunger drains all the time and eats your health when it hits zero. At night the grey wolves slip in from the treeline: they circle your firelight, lunge when they see an opening, and one good axe swing sends them yelping back into the dark. Each night brings one more wolf. Live to the dawn after the third night and you win.

Day and night visibly change the world: golden afternoons, ember dusks, dark nights lit only by firelight, torch and moon, with drifting clouds, rain showers and fireflies. WebAudio bleeps and a sparse night pluck-loop — no audio files.

## Controls

| Input | Action |
|---|---|
| WASD / arrows | Move |
| Click a tree, rock or bush (or E) | Gather / chop / pick |
| Space or click a nearby wolf | Swing the axe |
| 1 / 2 / 3 or click the buttons | Craft campfire / log wall / torch |
| F | Eat berries (+26 hunger) |
| Tab or C | Crafting panel |
| P / Esc | Pause |
| M | Mute |
| R | Restart after win / loss |

## Play it

Serve `game/` with any static server and open `index.html` in desktop Chrome. It plays fully offline — no network requests.

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

## Files

- `game/index.html` — the page; `game/src/main.js` — loop, input, state
- `game/src/world.js` — terrain, day/night cycle, weather
- `game/src/player.js` — the survivor: movement, gathering, axe, hunger/health
- `game/src/enemies.js` — wolf AI: stalk, circle the firelight, lunge, flee
- `game/src/craft.js` — inventory, recipes, campfire / wall / torch
- `game/src/hud.js` — health & hunger bars, clock, inventory, crafting panel
- `game/src/audio.js` — WebAudio sound effects and the night music loop
- `main.ts` — the make.fun entry program (Node 22, stdlib only)
- `screenshots/` — real renders of the game in desktop Chrome

## License

MIT — see [LICENSE](LICENSE).
