---
title: Balance
description: How hard the game is, how long it takes, and how that is checked.
---

`node tools/voyages.ts 1000` sails 1,000 voyages with each of several automatic captains, kept in `tools/captains.ts`. On
2027-01-01:

| Captain | Reaches Singapore | Days | Profit if she arrives | Average with losses |
| --- | --- | --- | --- | --- |
| Careful | 94% | 158 | £269 | £47 |
| Sensible, but saves on spares and repairs | 80% | 165 | -£89 | -£757 |
| Overloads | 89% | 165 | £331 | -£106 |
| Carries no lemons | 86% | 159 | £315 | -£215 |
| Little food and water | 70% | 156 | £290 | -£843 |
| No spares or repairs | 9% | 175 | -£758 | -£3,248 |
| Careless in every way | 0% | | | -£3,500 |

The last column counts a lost ship as losing the whole £3,500. By that measure every short cut costs more than it saves, and
only care makes money. Some short cuts still look better if you count only the ships that arrive.

## What it aims for

- **70 to 80% of sensible captains arrive.** They take a mate, a surgeon and lemons, but save money on spares, a cook and repairs.
- **Over 90% of careful ones do**, so that losing the ship usually has a reason you can learn from.
- **No short cut pays.** A test sails 200 voyages with each captain and checks all three.

These are captains who never steer as well as a good player can. Nobody has yet measured how people do.

## How long it takes

A voyage by hand should take about 45 minutes. Only the first two lines below are measured.

| Part | Time |
| --- | --- |
| 146 days at sea, at six seconds each | 15 minutes |
| Six hazards | 5 minutes |
| Fitting out, five or so ports, and reading | About 25 minutes, a guess |

## What changed in the last round

- **Short rations wear people down.** They used to cost almost nothing, so carrying too little food paid.
- **Good and bad spells of wind last some weeks.** No passage can be counted on to take its usual time.
- **Storms and overloading do more damage.**
- **Cloth and ironware fetch a little more** from Cape Town onwards.
- **The mate holds fire** until pirates are close, when shots tell most. Before this, a ship with no mate fought better.
- **The mate advises a little less food and water**, which leaves more room for cargo.
