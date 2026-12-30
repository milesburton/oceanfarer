import { GOODS, type GoodId } from '../content/goods.ts';
import { type Leg, PORTS } from '../content/ports.ts';
import { ROLES, type Role, SHIPS } from '../content/ships.ts';
import { fewestHands } from './commands.ts';
import { MOST_RESERVES, wagesOwed } from './crew.ts';
import { priceOf, sellPrice } from './market.ts';
import { hash } from './random.ts';
import { findLeg, legsFrom, milesHome, milesOf, placeAlong } from './route.ts';
import { SALT } from './salts.ts';
import { FIT, loadOf, refitCost, SPARE } from './ship.ts';
import { amountOf, goodUntil, isFood, isWater, servings, wholeUnits } from './stores.ts';
import type { Command, Voyage } from './types.ts';
import { weatherAt } from './weather.ts';

/** What sort of captain this is. Tests use a careless one to check that care matters. */
export interface Habits {
  /** Days of food and water for each day the passage should take. */
  readonly margin: number;
  readonly lemons: boolean;
  readonly specialists: readonly Role[];
  readonly spareHands: number;
  readonly timber: number;
  readonly canvas: number;
  readonly medicine: number;
  /** Mend anything worse than this. */
  readonly mendBelow: number;
  readonly fullLoad: number;
  /** Shillings kept back when buying cargo. */
  readonly reserve: number;
  readonly mindsWeather: boolean;
}

export const CAREFUL: Habits = {
  margin: 1.45,
  lemons: true,
  specialists: ['mate', 'carpenter', 'sailmaker', 'surgeon', 'cook'],
  spareHands: 4,
  timber: 6,
  canvas: 8,
  medicine: 2,
  mendBelow: 85,
  fullLoad: 0.92,
  reserve: 9_000,
  mindsWeather: true,
};

/** Miles a captain plans on in an average day. */
const USUAL_DAY = 95;
export const daysFor = (miles: number): number => Math.ceil(miles / USUAL_DAY);

type Order = Command | undefined;

/** Roughly the shortest way, but not always the same way. */
const chooseLeg = (voyage: Voyage): Leg => {
  const legs = legsFrom(voyage.port);
  const total = (leg: Leg) => milesOf(leg) + milesHome(leg.to);
  const least = Math.min(...legs.map(total));
  const good = legs.filter((leg) => total(leg) < least * 1.08);
  const roll = hash(voyage.seed, voyage.tally.ports.length, SALT.route);
  return good[Math.floor(roll * good.length)] as Leg;
};

const purchase = (voyage: Voyage, good: GoodId, amount: number, why: string): Order => {
  if (amount <= 0) return undefined;
  const price = priceOf(voyage.seed, voyage.port, good);
  const afford = Math.min(amount, Math.floor(voyage.money / price));
  if (afford > 0) return { type: 'buy', good, amount: afford, why };
  return raiseMoney(voyage, price * amount);
};

/** Sells some cargo when there is nothing left to pay for something that matters. */
const raiseMoney = (voyage: Voyage, need: number): Order => {
  for (const good of ['ironware', 'cloth'] as const) {
    const held = Math.floor(amountOf(voyage.stores, good));
    const amount = Math.min(held, Math.ceil(need / sellPrice(voyage.seed, voyage.port, good)));
    if (amount > 0) return { type: 'sell', good, amount, why: 'We need the money for the ship and crew' };
  }
  return undefined;
};

const seeToCrew = (voyage: Voyage, habits: Habits): Order => {
  const owed = wagesOwed(voyage.crew.filter((s) => s.unpaid > 0));
  if (owed > 0)
    return owed <= voyage.money
      ? { type: 'payCrew', why: 'Unpaid sailors desert' }
      : raiseMoney(voyage, owed);
  const { hands, berths, name } = SHIPS[voyage.ship.kind];
  const missing = habits.specialists.find((role) => !voyage.crew.some((s) => s.role === role));
  const role = missing ?? 'sailor';
  const wanted = Math.min(berths, hands + habits.spareHands);
  if (voyage.crew.length >= berths || (!missing && voyage.crew.length >= wanted)) return undefined;
  const why = missing ? ROLES[role].use : `A ${name.toLowerCase()} needs ${hands} hands, and some to spare`;
  return ROLES[role].wage <= voyage.money
    ? { type: 'hire', role, why }
    : raiseMoney(voyage, ROLES[role].wage);
};

/** Servings that will still be good halfway through the passage. */
const lasting = (voyage: Voyage, days: number, wanted: (good: GoodId) => boolean): number =>
  servings(
    voyage.stores.filter((b) => goodUntil(b, false) > voyage.day + days / 2),
    wanted,
  );

/** Units of each store worth having aboard before a leg. */
export const wantedStores = (
  voyage: Voyage,
  leg: Leg,
  habits: Habits = CAREFUL,
): Readonly<Partial<Record<GoodId, number>>> => {
  const days = daysFor(milesOf(leg));
  const people = voyage.crew.length;
  const meals = people * days * habits.margin + people * 5;
  const short = (good: GoodId, servingsWanted: number, counted: (each: GoodId) => boolean) =>
    wholeUnits(voyage.stores, good) +
    Math.max(0, Math.ceil((servingsWanted - lasting(voyage, days, counted)) / GOODS[good].serves - 1e-6));
  const meat = short('salt-meat', meals / 2, (good) => good === 'salt-meat');
  const newMeat = (meat - wholeUnits(voyage.stores, 'salt-meat')) * GOODS['salt-meat'].serves;
  return {
    water: short('water', meals, isWater),
    'salt-meat': meat,
    biscuit: short('biscuit', meals - newMeat, isFood),
    ...(habits.lemons
      ? {
          lemons: short('lemons', people * Math.min(days, GOODS.lemons.keeps), (good) => good === 'lemons'),
          'fresh-food': Math.ceil((people * 8) / GOODS['fresh-food'].serves),
        }
      : {}),
    timber: habits.timber,
    canvas: habits.canvas,
    medicine: habits.medicine,
  };
};

const REASONS: Readonly<Partial<Record<GoodId, string>>> = {
  lemons: 'Lemons prevent scurvy',
  'fresh-food': 'Fresh food while it lasts',
  timber: 'Nothing can be bought at sea',
  canvas: 'Nothing can be bought at sea',
  medicine: 'Nothing can be bought at sea',
};

const stock = (voyage: Voyage, leg: Leg, habits: Habits, goods: readonly GoodId[]): Order => {
  const wanted = wantedStores(voyage, leg, habits);
  const passage = `${daysFor(milesOf(leg))} days to ${PORTS[leg.to].name}`;
  for (const good of goods) {
    const why = REASONS[good] ? `${REASONS[good]}: ${passage}` : passage;
    const order = purchase(voyage, good, (wanted[good] ?? 0) - wholeUnits(voyage.stores, good), why);
    if (order) return order;
  }
  return undefined;
};

const seeToShip = (voyage: Voyage, habits: Habits): Order => {
  const worst = voyage.ship.hull <= voyage.ship.sails ? 'hull' : 'sails';
  if (voyage.ship[worst] < habits.mendBelow && voyage.port !== 'singapore')
    return refitCost(voyage) <= voyage.money
      ? { type: 'refit', part: worst, why: 'Cheaper to mend in port than to break at sea' }
      : raiseMoney(voyage, refitCost(voyage));
  return undefined;
};

/** Fills the space and money left over with goods that sell for more in the east. */
const seeToCargo = (voyage: Voyage, habits: Habits): Order => {
  if (voyage.port !== 'portsmouth') return undefined;
  const room = (habits.fullLoad - loadOf(voyage)) * SHIPS[voyage.ship.kind].holds;
  const spare = voyage.money - habits.reserve;
  const fits = (good: GoodId, share: number) =>
    Math.floor(
      Math.min(room / GOODS[good].tonnes, (spare * share) / priceOf(voyage.seed, voyage.port, good)),
    );
  const cloth = amountOf(voyage.stores, 'cloth') > 0 ? 0 : fits('cloth', 0.5);
  const [good, amount] =
    cloth > 0 ? (['cloth', cloth] as const) : (['ironware', fits('ironware', 1)] as const);
  return amount > 0 ? { type: 'buy', good, amount, why: 'It should sell for more in the east' } : undefined;
};

/** Food and water for a long passage can push her past a safe load, so some cargo goes ashore. */
const lighten = (voyage: Voyage, habits: Habits): Order => {
  const extra = (loadOf(voyage) - Math.max(1, habits.fullLoad)) * SHIPS[voyage.ship.kind].holds;
  const good = (['ironware', 'cloth'] as const).find((each) => amountOf(voyage.stores, each) >= 1);
  if (extra <= 0 || !good) return undefined;
  const amount = Math.min(Math.floor(amountOf(voyage.stores, good)), Math.ceil(extra / GOODS[good].tonnes));
  return { type: 'sell', good, amount, why: 'She sits too low to be safe' };
};

const LONGEST_REST = 14;

const inPort = (voyage: Voyage, habits: Habits): Order => {
  const leg = chooseLeg(voyage);
  const chores =
    seeToCrew(voyage, habits) ??
    stock(voyage, leg, habits, ['water', 'salt-meat', 'biscuit', 'lemons', 'fresh-food']) ??
    seeToShip(voyage, habits) ??
    stock(voyage, leg, habits, ['timber', 'canvas', 'medicine']) ??
    seeToCargo(voyage, habits) ??
    lighten(voyage, habits);
  if (chores) return chores;
  if (voyage.crew.length < fewestHands(voyage))
    return { type: 'giveUp', why: 'There is no money left to hire a crew' };
  const ailing = voyage.crew.filter((s) => s.health < 60 || s.reserves < MOST_RESERVES / 2 || s.fever > 0);
  const rested = voyage.day - voyage.inPortSince;
  if (habits.lemons && ailing.length > voyage.crew.length / 5 && rested < LONGEST_REST) return undefined;
  return { type: 'sail', to: leg.to, why: `${Math.round(milesOf(leg))} miles, on the way to Singapore` };
};

const atSea = (voyage: Voyage, habits: Habits): Order => {
  const { passage } = voyage;
  const leg = passage && findLeg(voyage.port, passage.to);
  if (!passage || !leg) return undefined;
  const weather = weatherAt(voyage.seed, voyage.day, placeAlong(leg, passage.sailed));
  if (habits.mindsWeather) {
    const canvas = weather.kind === 'storm' ? 'easy' : 'plain';
    if (canvas !== voyage.canvas)
      return {
        type: 'setCanvas',
        canvas,
        why:
          canvas === 'easy' ? 'Too much sail in a storm tears it and strains her' : 'The weather has eased',
      };
  }
  const days = daysFor(passage.miles - passage.sailed);
  const left = (wanted: (good: GoodId) => boolean) =>
    servings(voyage.stores, wanted) / Math.max(1, voyage.crew.length * days);
  const [food, water] = [left(isFood), left(isWater)];
  const ration = food < 0.85 ? 'half' : Math.min(food, water) < 1.05 ? 'short' : 'full';
  if (habits.mindsWeather && ration !== voyage.ration)
    return {
      type: 'setRation',
      ration,
      why:
        ration === 'full'
          ? 'There is enough to eat'
          : `About ${days} days to go and ${water < food ? 'water' : 'food'} is low`,
    };
  const part = voyage.ship.hull <= voyage.ship.sails ? 'hull' : 'sails';
  const able = voyage.crew.some((s) => s.health >= FIT);
  for (const each of [part, part === 'hull' ? 'sails' : 'hull'] as const)
    if (
      able &&
      voyage.ship[each] < habits.mendBelow &&
      !voyage.mended.includes(each) &&
      amountOf(voyage.stores, SPARE[each]) >= 1
    )
      return { type: 'mend', part: each, why: 'Small damage grows if it is left' };
  return undefined;
};

/** The captain's next order, or nothing when there is no more to do today. */
export const orderFor =
  (habits: Habits) =>
  (voyage: Voyage): Order =>
    voyage.passage ? atSea(voyage, habits) : inPort(voyage, habits);

export const nextOrder = orderFor(CAREFUL);
