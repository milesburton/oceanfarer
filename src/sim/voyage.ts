import { GOOD_IDS } from '../content/goods.ts';
import { PORTS } from '../content/ports.ts';
import { SHIPS } from '../content/ships.ts';
import { waterAt } from '../content/waters.ts';
import { battered, booked, dayAtSea, NEW_BOOKS } from './books.ts';
import { nextOrder } from './captain.ts';
import { attempt } from './commands.ts';
import { type Conditions, liveADay, moraleTarget, RATIONS, wagesOwed } from './crew.ts';
import { leaveToMate, meet } from './hazard.ts';
import { withLog } from './log.ts';
import { saleValue } from './market.ts';
import { clamp, hash } from './random.ts';
import { SALT } from './salts.ts';
import { has, loadOf, milesToday, wearToday, worn } from './ship.ts';
import { amountOf, goodUntil, isFood, isWater, serve, spoil } from './stores.ts';
import type { Cause, Voyage } from './types.ts';
import { placeOf, weatherToday } from './where.ts';

export { placeOf, weatherToday } from './where.ts';

/** £3,500 in shillings, before buying the ship. */
export const PURSE = 70_000;

export const createVoyage = (seed: number, auto = false): Voyage => ({
  seed,
  day: 0,
  auto,
  port: 'portsmouth',
  inPortSince: 0,
  faced: -1,
  mateSteers: false,
  money: PURSE - SHIPS.ship.price,
  ship: { kind: 'ship', hull: 100, sails: 100 },
  stores: [],
  sold: {},
  crew: [],
  nextSailor: 1,
  morale: 75,
  canvas: 'plain',
  ration: 'full',
  mended: [],
  log: [{ day: 0, text: 'Fitting out at Portsmouth for the voyage to Singapore' }],
  tally: {
    deaths: {},
    spoiled: 0,
    jettisoned: 0,
    storms: 0,
    calms: 0,
    rocks: 0,
    pirates: 0,
    overloadedDays: 0,
    deserters: 0,
    ports: ['portsmouth'],
    books: NEW_BOOKS,
  },
});

const DEATHS: Readonly<Record<Cause, string>> = {
  scurvy: 'died of scurvy',
  fever: 'died of fever',
  hunger: 'starved',
  thirst: 'died of thirst',
  overboard: 'was lost overboard',
  pirates: 'was killed by pirates',
};

const buried = (voyage: Voyage, name: string, cause: Cause): Voyage =>
  withLog(
    {
      ...voyage,
      morale: Math.max(0, voyage.morale - 5),
      tally: {
        ...voyage.tally,
        deaths: { ...voyage.tally.deaths, [cause]: (voyage.tally.deaths[cause] ?? 0) + 1 },
      },
    },
    `${name} ${DEATHS[cause]}`,
  );

const NEEDS_LEMONS = 50;

/** Feeds everyone, then works out how they fare. */
const liveAboard = (voyage: Voyage): Voyage => {
  const { crew, day, seed } = voyage;
  const inPort = !voyage.passage;
  const cook = has(voyage, 'cook');
  const ration = RATIONS[voyage.ration];
  // In port everyone eats and drinks ashore, and the owner pays.
  const food = inPort ? undefined : serve(voyage.stores, isFood, crew.length * ration);
  const water = food && serve(food.stores, isWater, crew.length * Math.max(0.75, ration));
  const freshMeal = food?.eaten.some((b) => b.good === 'fresh-food') ?? true;
  const wanting = freshMeal ? 0 : crew.filter((s) => s.reserves < NEEDS_LEMONS).length;
  const lemons = water && serve(water.stores, (good) => good === 'lemons', wanting);
  const sick = crew.filter((s) => s.fever > 0).length;
  const drugs = serve(lemons?.stores ?? voyage.stores, (good) => good === 'medicine', sick);
  const fed = food ? food.share * ration : 1;
  const now: Conditions = {
    seed,
    day,
    fed,
    watered: (water?.share ?? 1) * (inPort ? 1 : Math.max(0.75, ration)),
    fresh: freshMeal,
    foulWater: water?.eaten.some((b) => day > goodUntil(b, false)) ?? false,
    surgeon: has(voyage, 'surgeon'),
    medicine: drugs.share > 0.5,
    inPort,
  };
  const juiced = wanting > 0 && (lemons?.share ?? 0) > 0.5;
  const fates = crew.map((s) =>
    liveADay(s, juiced && s.reserves < NEEDS_LEMONS ? { ...now, fresh: true } : now),
  );
  const kinds = food ? new Set(food.eaten.map((b) => b.good)).size : 2;
  const target = moraleTarget(voyage, fed, kinds, cook);
  const lodging = inPort ? Math.min(voyage.money, crew.length * 2) : 0;
  const lived: Voyage = {
    ...booked(voyage, 'lodging', lodging),
    stores: drugs.stores,
    money: voyage.money - lodging,
    crew: fates.filter((f) => !f.died).map((f) => f.sailor),
    morale: voyage.morale + (target - voyage.morale) * 0.06,
  };
  return fates.reduce((v, fate) => (fate.died ? buried(v, fate.sailor.name, fate.died) : v), lived);
};

const rot = (voyage: Voyage): Voyage => {
  const { stores, lost } = spoil(voyage.stores, voyage.day, has(voyage, 'cook'));
  return { ...voyage, stores, tally: { ...voyage.tally, spoiled: voyage.tally.spoiled + lost } };
};

const stormCosts = (voyage: Voyage): Voyage => {
  const roll = (n: number) => hash(voyage.seed, voyage.day, n, SALT.overboard);
  const told = withLog(voyage, loadOf(voyage) > 1 ? 'A storm swept the overloaded deck' : 'Rode out a storm');
  if (voyage.crew.length === 0 || roll(1) > (voyage.canvas === 'easy' ? 0.04 : 0.12)) return told;
  const victim = voyage.crew[Math.floor(roll(2) * voyage.crew.length)];
  return victim
    ? buried({ ...told, crew: voyage.crew.filter((s) => s !== victim) }, victim.name, 'overboard')
    : told;
};

/** Sells the cargo and pays the crew at the end. */
const settle = (voyage: Voyage): Voyage => {
  const sales = GOOD_IDS.reduce(
    (sum, good) => sum + saleValue(voyage, good, amountOf(voyage.stores, good)),
    0,
  );
  const wages = Math.max(0, wagesOwed(voyage.crew.filter((s) => s.unpaid > 0)));
  return withLog(
    {
      ...booked(booked(voyage, 'sales', sales), 'wages', wages),
      money: voyage.money + sales - wages,
      stores: [],
      ended: { how: 'arrived', text: 'She reached Singapore and sold her cargo' },
    },
    'Sold the cargo and paid off the crew',
  );
};

/** Watering and unloading take this long, whatever the captain wants. Everyone eats fresh food ashore. */
export const PORT_DAYS = 3;
const portCall = (voyage: Voyage): Voyage =>
  Array.from({ length: PORT_DAYS }).reduce<Voyage>((v) => {
    const evening = rot(liveAboard(v));
    return { ...evening, day: v.day + 1 };
  }, voyage);

const arrive = (voyage: Voyage): Voyage => {
  const { passage } = voyage;
  if (!passage || passage.sailed < passage.miles) return voyage;
  const { passage: _, ...ashore } = voyage;
  const docked = withLog(
    {
      ...ashore,
      port: passage.to,
      inPortSince: voyage.day,
      sold: {},
      tally: { ...voyage.tally, ports: [...voyage.tally.ports, passage.to] },
    },
    `Reached ${PORTS[passage.to].name} after ${passage.days} days at sea`,
  );
  return passage.to === 'singapore' ? settle(docked) : portCall(docked);
};

const PATROL_CHANCE = 0.06;
/** The Navy may stop her once off West Africa. It costs nothing, since she has nobody to hide. */
const patrol = (voyage: Voyage): Voyage =>
  !voyage.tally.patrolled &&
  waterAt(placeOf(voyage)) === 'west-africa' &&
  hash(voyage.seed, voyage.day, SALT.patrol) < PATROL_CHANCE
    ? withLog(
        { ...voyage, tally: { ...voyage.tally, patrolled: true } },
        'A Navy patrol stopped us, looking for slave ships, and let us go',
      )
    : voyage;

const sailOn = (voyage: Voyage): Voyage => {
  const { passage } = voyage;
  if (!passage) return voyage;
  const weather = weatherToday(voyage);
  const storm = weather.kind === 'storm';
  const steered = voyage.faced === voyage.day;
  const moved: Voyage = {
    ...voyage,
    // The damage of a storm that was steered through is already done.
    ship: worn(voyage, wearToday(voyage, steered ? { ...weather, kind: 'fair' } : weather)),
    passage: { ...passage, sailed: passage.sailed + milesToday(voyage, weather), days: passage.days + 1 },
    tally: {
      ...voyage.tally,
      storms: voyage.tally.storms + (storm ? 1 : 0),
      calms: voyage.tally.calms + (weather.kind === 'calm' ? 1 : 0),
      overloadedDays: voyage.tally.overloadedDays + (loadOf(voyage) > 1 ? 1 : 0),
    },
  };
  const noted = patrol(dayAtSea(battered(moved, 'weather', voyage.ship.hull)));
  return storm && !steered ? stormCosts(noted) : noted;
};

const lost = (voyage: Voyage): Voyage => {
  if (!voyage.passage) return voyage;
  if (voyage.ship.hull <= 0) {
    const text = 'Her hull gave way and she sank';
    return withLog({ ...voyage, ended: { how: 'foundered', text } }, text);
  }
  if (voyage.crew.length === 0) {
    const text = 'Nobody was left to sail her';
    return withLog({ ...voyage, ended: { how: 'lost', text } }, text);
  }
  return voyage;
};

/** Money and what the ship would fetch, in shillings. */
export const worthOf = ({ money, ship }: Voyage): number =>
  money + Math.round((SHIPS[ship.kind].price * (ship.hull * 0.7 + ship.sails * 0.3)) / 100);

/** One day, at sea or resting in port. Any hazard not steered through already is left to the mate. */
export const advanceDay = (morning: Voyage): Voyage => {
  const voyage = leaveToMate(meet(morning));
  if (voyage.ended) return voyage;
  const dawn = { ...voyage, mended: [], morale: clamp(voyage.morale, 0, 100) };
  const dusk = lost(rot(liveAboard(sailOn(dawn))));
  const next = { ...dusk, day: voyage.day + 1 };
  return dusk.ended ? next : arrive(next);
};

/** More orders than this in one day means the captain is going round in circles. */
const MOST_ORDERS = 400;

/** The automatic captain gives orders for the day, through the same door as a player. */
export const commandShip = (voyage: Voyage, order: typeof nextOrder = nextOrder): Voyage => {
  let now = voyage;
  for (let i = 0; i < MOST_ORDERS; i++) {
    const command = now.ended ? undefined : order(now);
    if (!command) return now;
    const outcome = attempt(now, command);
    if ('problem' in outcome) throw new Error(`Captain's ${command.type} was refused: ${outcome.problem}`);
    now = outcome.voyage;
  }
  throw new Error('The captain could not make up their mind');
};

export const playDay = (voyage: Voyage): Voyage => advanceDay(voyage.auto ? commandShip(voyage) : voyage);
