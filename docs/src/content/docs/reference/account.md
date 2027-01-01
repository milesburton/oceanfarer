---
title: The account at the end
description: What the end of a voyage tells you, and how it is worked out.
---

When the voyage is over you are told what went well, what went badly, and why. The code is in `src/sim/account.ts`.

| Part | Comes from |
| --- | --- |
| Deaths | The cause of each. The reason given is for the cause that killed most |
| The ship | What took most out of the hull, if she was lost. Days overloaded |
| Trade | Whether cargo earned more than food, wages, repairs and meals in port cost |
| Waste | Food that rotted, and loads thrown overboard |

**Where the money went** lists every shilling. It always adds up to the gain or loss, and a test checks that on 40 voyages. Wear to
the ship is the drop in what she would sell for. Cargo that pirates took shows as cargo bought and never sold.

Voyages begun before this was added have no list of money.
