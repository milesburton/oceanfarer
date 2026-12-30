---
title: Sailing the ship
description: How wind, sail, rudder and load move the ship.
---

Steering lives in `src/sim/helm.ts` and runs at a fixed 30 steps a second.

- **Wind.** The ship cannot sail closer than about 60 degrees to the wind. She is fastest with it over one shoulder, at
  about 130 degrees, and a little slower running straight before it.
- **Rudder.** It needs water moving past it, so a slow ship turns slowly. She can always turn a little, so nobody is stuck.
- **Load.** Weight slows her and makes her heavy to turn. Past a full load it gets much worse, and she visibly sits lower.

The numbers are tuned for play. They are not measurements of a real ship.
