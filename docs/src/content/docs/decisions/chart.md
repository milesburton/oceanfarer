---
title: A real chart
description: Where the map comes from and how it is drawn.
---

**Decision.** The chart uses real coastlines from Natural Earth, on Mercator's projection, drawn in large pixels.

**Why.** The route only makes sense on a real map, and Mercator is what a ship's officer would have used: a steady
compass course is a straight line. It makes land far from the equator look too large, which a note in the game explains.

**Consequences.** `tools/fetch-chart.ts` downloads and trims the outlines. A test walks every route in five-mile steps and
fails if any of it crosses land, apart from the 25 miles nearest each port.
