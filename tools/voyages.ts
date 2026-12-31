/** Sails many voyages without a screen and reports how they went. Usage: node tools/voyages.ts [how many] */
import { CAREFUL, type Habits, orderFor } from '../src/sim/captain.ts';
import type { Voyage } from '../src/sim/types.ts';
import { advanceDay, commandShip, createVoyage, PURSE, worthOf } from '../src/sim/voyage.ts';

const many = Number(process.argv[2] ?? 500);
const CAPTAINS: Readonly<Record<string, Habits>> = {
  careful: CAREFUL,
  'no lemons': { ...CAREFUL, lemons: false },
  'no spares or repairs': { ...CAREFUL, timber: 0, canvas: 0, mendBelow: 0 },
  'little food and water': { ...CAREFUL, margin: 0.7 },
  overloaded: { ...CAREFUL, fullLoad: 1.35, reserve: 500 },
  careless: {
    margin: 0.95,
    lemons: false,
    specialists: [],
    spareHands: 0,
    timber: 0,
    canvas: 0,
    medicine: 0,
    mendBelow: 0,
    fullLoad: 1.35,
    reserve: 500,
    mindsWeather: false,
  },
};

const sail = (seed: number, habits: Habits): Voyage => {
  const order = orderFor(habits);
  let voyage = createVoyage(seed);
  while (!voyage.ended && voyage.day < 1000) voyage = advanceDay(commandShip(voyage, order));
  return voyage;
};
const mean = (values: readonly number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : Number.NaN;

for (const [name, habits] of Object.entries(CAPTAINS)) {
  const ends = Array.from({ length: many }, (_, i) => sail(i + 1, habits));
  const home = ends.filter((v) => v.ended?.how === 'arrived');
  const tally = <T extends string>(values: readonly T[]) =>
    Object.entries(Object.groupBy(values, (v) => v)).map(([k, v]) => `${k} ${(v as T[]).length}`);
  const deaths = ends.flatMap((v) =>
    Object.entries(v.tally.deaths).flatMap(([c, n]) => Array(n).fill(c) as string[]),
  );
  console.log(
    `${name}: ${((100 * home.length) / many).toFixed(1)}% arrive, ${mean(home.map((v) => v.day)).toFixed(0)} days, ` +
      `profit £${((mean(home.map(worthOf)) - PURSE) / 20).toFixed(0)}, ` +
      // A ship that sinks takes everything with her.
      `with losses £${((mean(ends.map((v) => (v.ended?.how === 'arrived' ? worthOf(v) : 0))) - PURSE) / 20).toFixed(0)}, crew left ${mean(home.map((v) => v.crew.length)).toFixed(1)}`,
  );
  console.log(`   ends: ${tally(ends.map((v) => v.ended?.how ?? 'stuck')).join(', ')}`);
  console.log(
    `   storms ${mean(ends.map((v) => v.tally.storms)).toFixed(1)}, overloaded ${mean(ends.map((v) => v.tally.overloadedDays)).toFixed(0)} days; rocks ${mean(ends.map((v) => v.tally.rocks)).toFixed(1)}, pirates ${mean(ends.map((v) => v.tally.pirates)).toFixed(1)}; deaths a voyage: ${tally(
      deaths,
    )
      .map((t) => t.replace(/\d+$/, (n) => (Number(n) / many).toFixed(1)))
      .join(', ')}`,
  );
}
