# Oceanfarer

An educational seafaring trading game: Portsmouth to Singapore in 1825. Vite, TypeScript and Three.js, no server.
Docs (Starlight) in `docs/`. Called Spithead until January 2027. The page reads the name from `src/config.ts`.

- `npm run check` before every commit; conventional commits.
- `src/sim/` is pure: no Three.js, DOM, `Math.random` or mutation. Randomness is `hash(seed, day, id, salt)`
  with a salt not used elsewhere.
- Everything that changes a voyage is a `Command`. The automatic captain gets no special powers.
- `src/view/` only reads state. Look at screenshots after changing it (`node tools/shots.ts`).
- Every historical claim needs a source, checked and recorded. Never write history from memory.
- People are never cargo. The slave trade is explained honestly and is never something the player can do.
- CC0 or public domain art and data only. Record every source in `docs/.../reference/credits.md`.
- No sound.
- Public repository, live at https://milesburton.com/oceanfarer/. Every push to `main` deploys once CI passes.
  Keep homelab details out of it.
- Explanations go in `docs/`; code comments stay short.
