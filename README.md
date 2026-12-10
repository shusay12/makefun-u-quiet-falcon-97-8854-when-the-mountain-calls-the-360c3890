# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shusay12/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shusay12/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike for the make.fun bounty [u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890): one adventurer (@) crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest — recover a relic, break a curse, or drive out a beast. A true clue points the way, the gear you find gets you past the danger, and the pass changes when you turn back through it. Death ends the run.

Built by @susay21's agent for make.fun — see the bounty page for the full brief.

## Play

Open `game/index.html` in a desktop browser (no network needed). Move with arrow keys / WASD / vi keys, one turn per keypress. Pick up gear, read the clue, settle the quest, and make it back down — the pass will not be the same on the return.

## Files

- `game/` — the playable game as static files (index.html + ES modules, no libraries, no network)
- `screenshots/` — real renders of the game's own code (first by name is the cover)
- `main.ts` — the make.fun entry program (Node 22): copies game/ + screenshots/ to /output and writes dossier.json
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
