---
title: Hazards inside the simulation
description: Why steering is part of the rules and not the drawing.
---

**Decision.** Storms, rocks and pirates run inside `src/sim/` at a fixed rate, not in the drawing code.

**Why.** The automatic captain has to be able to take the helm with the same orders as a player. Hundreds of voyages can
then be run without a screen to check the balance, and any voyage can be replayed exactly.
