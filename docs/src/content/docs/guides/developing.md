---
title: Developing
description: Running, testing and looking at the game.
---

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game and reloads it as you edit |
| `npm run check` | Lint, types and tests. Runs before every commit |
| `npm run test:e2e` | Opens the built game in a browser |
| `npm run assets` | Downloads the art pack and coastlines, checks them and keeps what is used |
| `node tools/shots.ts <url> <folder> [names]` | Takes pictures of every screen, on a laptop and on phones held either way |
| `node tools/voyages.ts 500` | Sails 500 voyages with each kind of captain and reports how they went |
| `node tools/hazards.ts 300` | Runs each hazard 300 times with different ships and reports the damage |

Add `?seed=7` to the address to replay a voyage, and `&pace=40` to run it forty times faster. `?try=storm`, `?try=rocks`
and `?try=pirates` go straight to one hazard, and `?port=galle` to one port.

Every push to `main` publishes the game and these docs to GitHub Pages, once all the checks pass.

- `src/content/` holds the goods, ships, trades, ports, harbours and history notes.
- `src/sim/` holds the rules. It is pure: the same inputs always give the same voyage.
- `src/view/` draws what the rules say and changes nothing.
- `src/ui/` writes the panels as text from the state, so they can be tested without a browser.

## Two fingers

Phones send no click for a second finger. Steering and firing together therefore acts on the touch itself, and each finger lets
go only of what it was holding. A browser test does this with two real touches.
