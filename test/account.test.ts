import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTES, SEA_NOTES } from '../src/content/notes.ts';
import { type Water, waterAt } from '../src/content/waters.ts';
import { accountOf, gainOf, ledger } from '../src/sim/account.ts';
import { attempt } from '../src/sim/commands.ts';
import { deserialise, serialise } from '../src/sim/save.ts';
import type { Command, Voyage } from '../src/sim/types.ts';
import { createVoyage, placeOf, playDay } from '../src/sim/voyage.ts';
import { aftermath } from '../src/ui/helm.ts';
import { aboutWaters } from '../src/ui/notes.ts';
import { endCard, panel } from '../src/ui/panels.ts';

const sail = (seed: number): readonly Voyage[] => {
  const days = [createVoyage(seed, true)];
  while (!days.at(-1)?.ended) days.push(playDay(days.at(-1) as Voyage));
  return days;
};
const all = Array.from({ length: 40 }, (_, i) => sail(i + 1));
const ends = all.map((days) => days.at(-1) as Voyage);
const arrived = ends.filter((v) => v.ended?.how === 'arrived');
const must = (voyage: Voyage, command: Command): Voyage => {
  const outcome = attempt(voyage, command);
  if ('problem' in outcome) throw new Error(outcome.problem);
  return outcome.voyage;
};
const total = (voyage: Voyage) => (ledger(voyage) ?? []).reduce((sum, { shillings }) => sum + shillings, 0);

describe('the books', () => {
  it('add up to the gain, to the shilling, on every voyage that arrives', () => {
    expect(arrived.length).toBeGreaterThan(30);
    for (const voyage of arrived) expect([voyage.seed, total(voyage)]).toEqual([voyage.seed, gainOf(voyage)]);
  });
  it('add up after every kind of business in port', () => {
    const orders: readonly Command[] = [
      { type: 'chooseShip', kind: 'brig' },
      { type: 'buy', good: 'cloth', amount: 20 },
      { type: 'sell', good: 'cloth', amount: 5 },
      { type: 'buy', good: 'biscuit', amount: 10 },
      { type: 'hire', role: 'sailor' },
      { type: 'dismiss', id: 1 },
    ];
    const done = orders.reduce(must, createVoyage(9));
    const later = [
      { type: 'sell', good: 'cloth', amount: 3 } as const,
      { type: 'sell', good: 'biscuit', amount: 2 } as const,
      { type: 'refit', part: 'hull' } as const,
    ].reduce<Voyage>(must, { ...done, day: 30, ship: { ...done.ship, hull: 60 } });
    // Cargo still aboard is not counted until it is sold.
    for (const voyage of [done, later]) expect(total(voyage)).toBe(gainOf(voyage));
  });
  it('are left out of voyages saved before there were any', () => {
    const { books: _, ...tally } = (ends[0] as Voyage).tally;
    const old = deserialise(serialise({ ...(arrived[0] as Voyage), tally })) as Voyage;
    expect(ledger(old)).toBeUndefined();
    expect(endCard(old, '')).not.toMatch(/Where the money went|undefined|NaN/);
    const sailing = { ...(all[0]?.[40] as Voyage), tally };
    expect(playDay(sailing).tally.books).toBeUndefined();
  });
});

describe('the account of a voyage', () => {
  const said = (voyage: Voyage) =>
    accountOf(voyage)
      .map(({ text, why }) => `${text}. ${why ?? ''}`)
      .join(' ');
  const end = arrived[0] as Voyage;
  const quiet: Voyage = { ...end, tally: { ...end.tally, deaths: {}, deserters: 0, spoiled: 0 } };
  it('waits until it is over', () => {
    expect(accountOf(createVoyage(1))).toEqual([]);
  });
  it('says why people died, worst first', () => {
    expect(said(quiet)).toContain('Nobody died');
    const grim = said({ ...quiet, tally: { ...quiet.tally, deaths: { fever: 1, scurvy: 4 } } });
    expect(grim).toContain('You lost 4 to scurvy and 1 to fever. They went too long without fresh food');
  });
  it('says what wrecked a ship', () => {
    const lost = ends.find((v) => v.ended?.how === 'foundered') as Voyage;
    expect(said(lost)).toMatch(/The ship was lost. Over the voyage .* did the hull most harm/);
    expect(said(lost)).not.toContain('came through');
  });
  it('judges the trade by whether it paid for the voyage', () => {
    const books = { ...end.tally.books, sales: 90_000, cargo: 10_000, wages: 10_000 } as never;
    expect(said({ ...quiet, tally: { ...quiet.tally, books } })).toContain('Trade paid for the whole voyage');
    const poor = { ...end.tally.books, sales: 9_000, cargo: 10_000 } as never;
    expect(said({ ...quiet, tally: { ...quiet.tally, books: poor } })).toContain('Trade lost money');
  });
});

describe('history at sea', () => {
  const at = (water: Water) =>
    all.flat().find((v) => v.passage && !v.hazard && waterAt(placeOf(v)) === water) as Voyage;
  it('is told where it happened', () => {
    for (const water of Object.keys(SEA_NOTES) as Water[])
      expect(panel(at(water), { tab: 'Ship', plan: 'singapore' })).toContain(SEA_NOTES[water].title);
    expect(aboutWaters(waterAt([-20, 70]))).toBe('');
  });
  it('explains the pirates of the Strait after meeting them, and only then', () => {
    const met = { ...at('malacca'), log: [{ day: 1, text: 'Drove off pirates' }] };
    expect(aftermath(met, 1)).toContain(SEA_NOTES.malacca.title);
    expect(aftermath({ ...met, log: [{ day: 1, text: 'Came through a great storm' }] }, 1)).not.toContain(
      '<details',
    );
  });
  it('has a patrol stop her at most once, off West Africa, at no cost', () => {
    const stops = all.map((days) =>
      days.filter((v, i) => v.tally.patrolled && !days[i - 1]?.tally.patrolled),
    );
    expect(Math.max(...stops.map((s) => s.length))).toBe(1);
    const stopped = stops.flat();
    expect(stopped.length).toBeGreaterThan(10);
    for (const { log } of stopped) expect(log.some((e) => e.text.startsWith('A Navy patrol'))).toBe(true);
  });
  it('lists every source in the docs', () => {
    const page = readFileSync('docs/src/content/docs/reference/history.md', 'utf8');
    const notes = [...Object.values(NOTES), ...Object.values(SEA_NOTES).map((s) => s.notes)].flat();
    for (const { url } of notes) expect(page).toContain(url);
  });
});
