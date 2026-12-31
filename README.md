# Spithead

An educational seafaring trading game in the spirit of the old trail games. It is 1825: hire a crew, load a
merchant ship at Portsmouth, and try to reach Singapore round the Cape.

**Play:** https://milesburton.com/spithead/ · **Docs:** https://milesburton.com/spithead/docs/

![Fitting out at the quay in Portsmouth](docs/public/preview.png)

**Status:** stage 5 of 7. You can play a whole voyage by hand, or watch an automatic captain. Steer through storms, rocks
and pirates, or leave them to the mate. The history notes and the balance are unfinished, and prices and the odds of
danger are invented; the docs say which facts have sources. See the
[roadmap](docs/src/content/docs/reference/roadmap.md).

There is no account, server or tracking. Voyages are saved in your browser.

```bash
npm install
npm run dev        # play at the address it prints
npm run check      # lint, types and tests
npm run test:e2e   # browser test
npm run assets     # fetch the models again
```

The code is MIT. Art is CC0; see [credits](docs/src/content/docs/reference/credits.md).
