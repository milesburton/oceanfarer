---
title: The automatic captain
description: How the game plays itself.
---

`src/sim/captain.ts` looks at the voyage and gives one order at a time until there is nothing left to do that day. Its
orders go through the same checks as a player's, and it knows only what a player can see. Each order carries its reason.

**In port**, in this order: pay the crew, hire, buy food, water and lemons for the next leg, repair, buy spares, fill the
hold with goods, and land some cargo if she sits too low. It waits up to two weeks if many of the crew are unwell.

**At sea**: shorten sail in a storm, cut rations if food or water will not last, and mend damage while it is small.

## Checking the balance

`node tools/voyages.ts 500` sails 500 voyages with each of several captains. On 2026-12-30:

| Captain | Reaches Singapore | Days | Profit |
| --- | --- | --- | --- |
| Careful | 100% | 160 | £482 |
| Carries no lemons | 86% | 162 | £558 |
| Overloads | 90% | 179 | £544 |
| Little food and water | 93% | 159 | £539 |
| No spares or repairs | 19% | 197 | -£455 |
| Careless in every way | 0% | | |

Days and profit are averages over the voyages that arrived. The careful captain is meant to be this safe for now. Rocks
and pirates arrive in stage 5, and the aim after that is for 70 to 80% to arrive.
