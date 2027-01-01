---
title: Storms, rocks and pirates
description: What you steer through, how each one is judged, and what rests on history.
---

A hazard stops the day until it is over. It usually lasts 40 to 75 seconds. You steer, or the mate does, and what happens
to the ship is carried back into the voyage. The code is in `src/sim/`: `storm.ts`, `rocks.ts`, `pirates.ts`, with
`hazard.ts` joining them to the voyage and `mate.ts` steering.

## When they come

| Hazard | When |
| --- | --- |
| Storm | On the first day of a stormy spell, a little under half the time. Other storm days are settled without steering |
| Rocks | On the day she would reach port: 40% of the time, or 75% with no fit mate to fix her position |
| Pirates | 5% a day near the Strait of Malacca, and 1.2% a day off West Africa |

An average voyage meets rocks about twice, and pirates on about one voyage in two.

## Storm

Seven great waves pass, each from a slightly different direction. One that meets her bow or stern does little. One that
catches her side can do great damage and sweep people away. More than about 45% sail tears, but with too little she
will not turn. An overloaded ship turns slowly, and waves break over her even when she is steered well.

This follows a real danger: a ship running before big waves can be
[swung across them and rolled over](https://en.wikipedia.org/wiki/Broach_(sailing)).

## Rocks

Six rows of rocks, each with a gap she can fit through. Speed decides how hard she strikes. A ship still stuck
after 100 seconds is towed off by her boats, which costs a little more hull. Pale green patches are sunken
rocks, which catch only a ship loaded past the safe line.

## Pirates

They are faster than a laden ship and slower than a light one. After four seconds alongside they come aboard.

- **Run.** Works if she is light. Throwing cargo overboard helps. They give up at dusk.
- **Fight.** Guns point out of the sides and take about five seconds to load, longer with a small crew. Enough hits and
  the pirates leave.
- **Bargain.** Costs a quarter of the money and cargo. Being boarded costs half of both, one life, and many hurt.

**What is sourced.** [Piracy in the Strait of Malacca](https://en.wikipedia.org/wiki/Piracy_in_the_Strait_of_Malacca) was
common enough for Britain and the Netherlands to agree to act against it, a decision that source ties to their treaty of
1824. In the Atlantic, [Benito de Soto](https://en.wikipedia.org/wiki/Benito_de_Soto) attacked the *Morning Star*, bound
from Ceylon to England, in 1828. [East Indiamen](https://en.wikipedia.org/wiki/East_Indiaman) carried guns against pirates.

**What is invented.** Every chance, the number of guns, the price of a bargain, and the pirates' boat. It is a model from
the art pack with red sails, not a picture of any real vessel. It carries no skull and crossbones, because nothing we have
read puts that flag in these waters in 1825. [Who they were, and why](../history/#the-pirates-of-the-strait), is told after you
meet them.

## The mate

The mate gives the same orders as a player and sees the same things, but sometimes looks away or notices a wave late. A
careful player does better. With no fit mate aboard, whoever takes the wheel is slower and makes twice as many mistakes.

`node tools/hazards.ts 300` runs each hazard 300 times with the mate steering. On 2026-12-31:

| Ship | Storm: hull lost | Rocks: hull lost | Rocks: wrecked | Pirates come aboard |
| --- | --- | --- | --- | --- |
| Well laden | 12% | 5% | 1% | 22% |
| Light | 11% | 6% | 1% | 0% |
| Overloaded | 73% | 22% | 4%, and 23% towed off | 39% |
| No mate | 24% | 19% | 5% | 17% |
| Half a crew | 13% | 5% | 1% | 78% |
| Nobody steering | 52% | 77% | 41%, and 12% towed off | 100% |

One oddity: a ship with no mate fights pirates slightly better. The cause has not been looked into.
