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

Hundreds of its voyages are used to [tune the game](../balance/).
