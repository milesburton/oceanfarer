---
title: The harbours
description: What each port's picture shows, which parts are true to the place, and how it is made.
---

Each of the nine ports has its own picture, shown while you are ashore. Choosing **Sail** swaps it for the chart.

| Port | True to the place | Source |
| --- | --- | --- |
| Portsmouth | The Round Tower and the Square Tower, joined by a line of ramparts | [Round Tower (Portsmouth)](https://en.wikipedia.org/wiki/Round_Tower_(Portsmouth)) |
| Funchal | The town climbs the slopes of a valley shaped like an amphitheatre | [Funchal](https://en.wikipedia.org/wiki/Funchal) |
| Praia | The town stands on a plateau above the shore | [Praia](https://en.wikipedia.org/wiki/Praia) |
| Freetown | Wooded hills behind the town, with Tower Hill in its middle | [Geography of Sierra Leone](https://en.wikipedia.org/wiki/Geography_of_Sierra_Leone) |
| Cape Town | Table Mountain, flat on top, between Devil's Peak to the east and Lion's Head to the west | [Table Mountain](https://en.wikipedia.org/wiki/Table_Mountain) |
| Port Louis | Mountains behind the town, one of them, Le Pouce, shaped like a thumb | [Le Pouce](https://en.wikipedia.org/wiki/Le_Pouce) |
| Galle | Dutch ramparts right round a headland, with rows of low houses inside and rocks in the bay | [Galle Fort](https://en.wikipedia.org/wiki/Galle_Fort) |
| Penang | Fort Cornwallis, rebuilt in brick and stone by 1810, and forested hills inland | [Fort Cornwallis](https://en.wikipedia.org/wiki/Fort_Cornwallis) |
| Singapore | The river mouth, and the low hill where Raffles had a wooden bungalow built by 1823 | [Fort Canning Hill](https://en.wikipedia.org/wiki/Fort_Canning_Hill) |

**Everything else is invented:** where the houses stand, how many there are, what they are built of, the quays, the ships at
anchor and the trees. No pictures or maps from 1825 were used. Distances are squeezed so that the hills fit on the screen:
Penang Hill is really 9 km from the town.

## How they are made

`src/content/harbours.ts` describes each place in a few lines: its hills, its water, rows of houses, woods, and things on the
quay. `src/view/terrain.ts` turns that into the height of the land at any spot, and finds dry, gentle ground for the trees.
`src/view/harbour.ts` builds the land, houses and round trees as one shape, so they are quick to draw. Ships, palms, walls and
towers come from the art pack.

Tests check that the ship always lies in deep water, that no house stands in the sea or on a cliff, and that the land has the shape the
sources describe. Add `?port=galle` to the address to go straight to a port.
