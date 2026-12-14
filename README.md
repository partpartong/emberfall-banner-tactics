# emberfall-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/partpartong/emberfall-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/partpartong/emberfall-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Banner** is an original turn-based tactics game. Five lantern-keepers — a
shield Warden, a reach Lancer, a Pyre Archer, a Mender and a Runesmith — hold the dusk
roads against the shadow host across three hand-built battles on an 11×8 grid.

Positioning is the game: forests grant evasion, hills extend a bow's reach, forts heal,
rivers block movement but swallow knocked-back enemies, and every class ability combos
with another (mark a brute, then burn it; shove a shade into the ford; shield the archer
before she trades shots). Hover any enemy for a full combat forecast — damage, hit and
crit chances, and the counterattack you are about to eat — before you commit.

## How to play

- **Mouse:** click a keeper, click a blue tile to move, click a red-ringed enemy to see
  the forecast, click again (or press Enter) to strike. Right-click / Esc cancels.
- **Keyboard:** arrows or WASD move the cursor, Enter/Space select, Tab jumps to the next
  ready keeper, **E** ends the turn, **H** opens help, **M** mutes.
- Each keeper may move once and act once per turn, in any order. Abilities have cooldowns.
- Win a battle by routing the shadow host; lose if every lantern goes out. Clear all
  three maps — the last is guarded by the Gloam Herald — to win the campaign.
- Pick Gentle / Standard / Grim difficulty on the title screen. Sound is procedural
  WebAudio; the game is fully static and plays offline with no network requests.

## Run it

```sh
python3 -m http.server 8080 --directory game   # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in build: writes out/dossier.json
```

## Layout

- `main.ts` — Node 22 entrypoint: copies `game/` + `screenshots/` out, writes `dossier.json`.
- `game/index.html` — page shell and panel layout.
- `game/src/data.js` — classes, terrain, abilities and the three maps.
- `game/src/board.js` — grid helpers, terrain-cost pathfinding, move/attack ranges.
- `game/src/combat.js` — forecasts, hit/crit rolls, status effects, knockback.
- `game/src/ai.js` — enemy decision-making (target scoring, positioning, healing).
- `game/src/render.js` — procedural canvas art: terrain, unit silhouettes, overlays.
- `game/src/ui.js` — sidebar panels: turn order, unit card, combat forecast, banners.
- `game/src/audio.js` — procedural WebAudio effects and ambient pad.
- `game/src/main.js` — game state, input, turn flow, animation.
- `game/src/shots.js` — deterministic screenshot staging via `?shot=1..4`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
