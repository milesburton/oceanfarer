# Oceanfarer

An educational seafaring trading game in the spirit of the old trail games. It is 1825: hire a crew, load a
merchant ship at Portsmouth, and try to reach Singapore round the Cape.

**Play:** https://milesburton.com/oceanfarer/ · **Docs:** https://milesburton.com/oceanfarer/docs/

![Fitting out at the quay in Portsmouth](docs/public/preview.png)

You can play a whole voyage by hand, or watch an automatic captain. Trade at nine ports, steer through storms, rocks and
pirates, and read the history of the places you pass, with a source for each claim. Prices and the odds of danger are
invented; the docs say which facts have sources. It works on a computer or a phone.

There is no account, server or tracking. Voyages are saved in your browser.

```bash
npm install
npm run dev        # play at the address it prints
npm run check      # lint, types and tests
npm run test:e2e   # browser test
npm run assets     # fetch the models again
```

The code is MIT. Art is CC0; see [credits](docs/src/content/docs/reference/credits.md).
