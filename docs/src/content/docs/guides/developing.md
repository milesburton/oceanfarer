---
title: Developing
description: Running, testing and looking at the game.
---

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game and reloads it as you edit |
| `npm run check` | Lint, types and tests. Runs before every commit |
| `npm run test:e2e` | Opens the built game in a browser |
| `npm run assets` | Downloads the art pack, checks it and copies the chosen models |
| `node tools/shots.ts <url> <folder>` | Takes pictures in fair weather, a storm, overloaded and on a phone |

- `src/sim/` holds the rules. It is pure: the same inputs always give the same voyage.
- `src/view/` draws what the rules say and changes nothing.
