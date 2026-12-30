---
title: The automatic captain
description: How the game plays itself.
---

`src/sim/captain.ts` looks at the voyage and gives one order at a time until there is nothing left to do that day. Its
orders go through the same checks as a player's, and it knows only what a player can see. Each order carries its reason.

**In port**, in this order: sell cargo, pay the crew, hire, buy food, water and lemons for the next leg, repair, buy
spares, buy cargo, and land some if she sits too low. It waits up to two weeks if many of the crew are unwell.

**Trading.** The captain compares the price here with the usual prices at the next port and Singapore. A unit is sold here
unless waiting should bring over 20% more, because money in hand buys the next cargo. Goods are bought only if they should
gain at least 12%. Some money is always kept for wages and food, and less of it as Singapore gets nearer.

**At sea**: shorten sail in a storm, cut rations if food or water will not last, and mend damage while it is small.

## Checking the balance

`node tools/voyages.ts 500` sails 500 voyages with each of several captains. On 2026-12-30:

| Captain | Reaches Singapore | Days | Profit |
| --- | --- | --- | --- |
| Careful | 100% | 157 | £337 |
| Carries no lemons | 91% | 158 | £400 |
| Overloads | 97% | 166 | £456 |
| Little food and water | 95% | 155 | £380 |
| No spares or repairs | 27% | 195 | -£631 |
| Careless in every way | 0% | | |

Days and profit are averages over the voyages that arrived. The careful captain is meant to be this safe for now. Rocks
and pirates arrive in stage 5, and the aim after that is for 70 to 80% to arrive.

**Known problem:** overloading pays better than care, and skipping lemons looks better because only the ships that arrive
are counted. Hazards should make both cost more. Check this after stage 5.
