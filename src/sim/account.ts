import { SHIPS } from '../content/ships.ts';
import type { Battering, Cause, Spending, Voyage } from './types.ts';
import { PURSE, worthOf } from './voyage.ts';

/** One thing that went well or badly, and why. */
export interface Remark {
  readonly tone: 'good' | 'bad';
  readonly text: string;
  readonly why?: string;
}
export type Line = { readonly on: Spending | 'wear'; readonly shillings: number };

const listed = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
const count = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? '' : 's'}`;
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What the ship has lost in value since she was bought. */
const wearOf = ({ ship, money, ...rest }: Voyage): number =>
  SHIPS[ship.kind].price - (worthOf({ ...rest, ship, money }) - money);

/** Every shilling gained or spent, by what it went on. It adds up to the gain. */
export const ledger = (voyage: Voyage): readonly Line[] | undefined => {
  const { books } = voyage.tally;
  if (!books) return undefined;
  const spent = (['cargo', 'stores', 'wages', 'repairs', 'lodging', 'pirates'] as const).map(
    (on): Line => ({ on, shillings: -books[on] }),
  );
  return [
    { on: 'sales' as const, shillings: books.sales },
    ...spent,
    { on: 'wear' as const, shillings: -wearOf(voyage) },
  ].filter(({ shillings }) => shillings !== 0);
};
export const gainOf = (voyage: Voyage): number => worthOf(voyage) - PURSE;

const CAUSES: Readonly<Record<Cause, { readonly name: string; readonly why: string }>> = {
  scurvy: { name: 'scurvy', why: 'They went too long without fresh food or lemons' },
  fever: { name: 'fever', why: 'Partly luck. Fresh water, a surgeon and medicine all help' },
  hunger: { name: 'hunger', why: 'The food ran out' },
  thirst: { name: 'thirst', why: 'The water ran out' },
  overboard: { name: 'the sea', why: 'Storms sweep people away, more so with too much sail set' },
  pirates: { name: 'pirates', why: 'Pirates came aboard' },
};
const BATTERINGS: Readonly<Record<Battering, string>> = {
  weather: 'wind and weather',
  storm: 'great storms',
  rocks: 'rocks',
  pirates: 'pirates',
};

const lives = ({ tally, crew }: Voyage): readonly Remark[] => {
  const taken = (Object.keys(CAUSES) as Cause[])
    .filter((cause) => tally.deaths[cause])
    .sort((a, b) => (tally.deaths[b] ?? 0) - (tally.deaths[a] ?? 0));
  const [worst] = taken;
  const deserted: readonly Remark[] =
    tally.deserters > 0
      ? [
          {
            tone: 'bad',
            text: `${count(tally.deserters, 'sailor')} deserted`,
            why: 'People leave when they are not paid for two months, or lose heart',
          },
        ]
      : [];
  if (!worst)
    return [...(crew.length > 0 ? [{ tone: 'good', text: 'Nobody died' } as const] : []), ...deserted];
  return [
    {
      tone: 'bad',
      text: `You lost ${listed(taken.map((cause) => `${tally.deaths[cause]} to ${CAUSES[cause].name}`))}`,
      why: CAUSES[worst].why,
    },
    ...deserted,
  ];
};

const trade = (voyage: Voyage): readonly Remark[] => {
  const { books, jettisoned } = voyage.tally;
  const thrown: readonly Remark[] =
    jettisoned >= 1
      ? [
          {
            tone: 'bad',
            text: `${Math.round(jettisoned)} loads went overboard`,
            why: 'It lightens her in danger, but you had paid for it',
          },
        ]
      : [];
  if (!books || voyage.ended?.how !== 'arrived') return thrown;
  const earned = books.sales - books.cargo;
  const upkeep = books.stores + books.wages + books.repairs + books.lodging;
  const verdict: Remark =
    earned <= 0
      ? { tone: 'bad', text: 'Trade lost money', why: 'Your cargo sold for less than it cost' }
      : earned > upkeep
        ? {
            tone: 'good',
            text: 'Trade paid for the whole voyage',
            why: 'It earned more than food, wages and repairs cost',
          }
        : {
            tone: 'bad',
            text: 'Trade did not cover your costs',
            why: 'Food, wages and repairs cost more than it earned',
          };
  return [verdict, ...thrown];
};

const hull = ({ tally, ended }: Voyage): readonly Remark[] => {
  const lost = tally.books?.hull ?? {};
  const [worst] = (Object.keys(BATTERINGS) as Battering[])
    .filter((by) => (lost[by] ?? 0) >= 1)
    .sort((a, b) => (lost[b] ?? 0) - (lost[a] ?? 0));
  const battered = worst ? { why: `Over the voyage ${BATTERINGS[worst]} did the hull most harm` } : {};
  const laden: readonly Remark[] =
    tally.overloadedDays > 0
      ? [
          {
            tone: 'bad',
            text: `She sailed overloaded for ${count(tally.overloadedDays, 'day')}`,
            why: 'A ship low in the water is slow, and waves break over her',
          },
        ]
      : [];
  return ended?.how === 'foundered'
    ? [{ tone: 'bad', text: 'The ship was lost', ...battered }, ...laden]
    : laden;
};

const dangers = ({ tally, ended }: Voyage): readonly Remark[] => {
  if (ended?.how !== 'arrived') return [];
  const met = [
    ...(tally.rocks > 0 ? [`rocks ${times(tally.rocks)}`] : []),
    ...(tally.pirates > 0 ? [`pirates ${times(tally.pirates)}`] : []),
    ...(tally.storms > 0 ? [`${count(tally.storms, 'day')} of storm`] : []),
  ];
  return met.length > 0 ? [{ tone: 'good', text: `You came through ${listed(met)}` }] : [];
};

const WASTE = 5;
const larder = ({ tally }: Voyage): readonly Remark[] =>
  tally.spoiled >= WASTE
    ? [
        {
          tone: 'bad',
          text: `${Math.round(tally.spoiled)} loads of food rotted`,
          why: 'Fresh food keeps for two weeks at most, and lemons about six',
        },
      ]
    : [];

/** What went well or badly, once the voyage is over. */
export const accountOf = (voyage: Voyage): readonly Remark[] =>
  voyage.ended
    ? [...hull(voyage), ...lives(voyage), ...trade(voyage), ...dangers(voyage), ...larder(voyage)]
    : [];
