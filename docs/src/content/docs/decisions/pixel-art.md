---
title: 3D drawn as pixel art
description: How the retro look is made.
---

**Decision.** Real 3D models are drawn small, about 300 rows high, from a fixed camera, then enlarged without smoothing.

- The camera looks down at 30 degrees, so lines on the water step two pixels across for each one down.
- Every pixel is matched to a palette of 32 colours, with a fine dot pattern between neighbouring shades.
- Edges are darkened where something stands in front of something further away.
- The camera moves by whole pixels, so edges do not shimmer.
- At sea the camera stays close to the ship. In port it stands back to show the town, and among hazards to show the danger.

**Why.** Ships can turn, roll and sit lower in the water smoothly, which hand-drawn pictures could only do with one
picture for every angle. Text is ordinary page text, so it stays readable.
