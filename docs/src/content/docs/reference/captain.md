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

**At sea**: shorten sail in a storm, cut rations if food or water will not last, and mend damage while it is small. In a storm, among rocks or
with pirates it steers as [the mate](../hazards/) does.

## Checking the balance

`node tools/voyages.ts 500` sails 500 voyages with each of several captains. On 2026-12-31, with hazards:

| Captain | Reaches Singapore | Days | Profit if she arrives | Average with losses |
| --- | --- | --- | --- | --- |
| Careful | 95% | 156 | £120 | -£47 |
| Little food and water | 93% | 155 | £212 | -£41 |
| Overloads | 90% | 164 | £242 | -£125 |
| Carries no lemons | 86% | 158 | £158 | -£340 |
| No spares or repairs | 13% | 179 | -£1,253 | -£3,212 |
| Careless in every way | 0% | | | -£3,500 |

The last column counts a lost ship as losing the whole £3,500. By that measure care now beats overloading and going
without lemons. Overloading still looks better if you count only the ships that arrive.

**Left for stage 7.** The first aim was for 70 to 80% of careful captains to arrive. 95% was kept for now, because losing
one voyage in four after 45 minutes of play seemed too harsh. Even a careful automatic captain loses a little on
average, and taking too little food and water still costs nothing. Both need another look.
