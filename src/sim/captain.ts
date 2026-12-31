import { CARGO, GOODS, type GoodId } from '../content/goods.ts';
import { type Leg, PORTS, type PortId } from '../content/ports.ts';
import { ROLES, type Role, SHIPS } from '../content/ships.ts';
import { fewestHands } from './commands.ts';
import { MOST_RESERVES, wagesOwed } from './crew.ts';
import { isForHire, isOffered, priceOf, sellPrice, usualSale } from './market.ts';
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
  reserve: 6_000,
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

const held = (voyage: Voyage, good: GoodId): number => Math.floor(amountOf(voyage.stores, good));
/** Cargo aboard, bulkiest for its value first. */
const inHold = (voyage: Voyage): readonly GoodId[] =>
  CARGO.filter((good) => held(voyage, good) >= 1).toSorted(
    (a, b) => GOODS[a].price / GOODS[a].tonnes - GOODS[b].price / GOODS[b].tonnes,
  );

/** Sells some cargo when there is nothing left to pay for something that matters. */
const raiseMoney = (voyage: Voyage, need: number): Order => {
  // Cargo bought today was thought worth having. Selling it back would only go round in circles.
  const before = { ...voyage, stores: voyage.stores.filter((b) => b.day !== voyage.day) };
  for (const good of inHold(before)) {
    const amount = Math.min(held(before, good), Math.ceil(need / sellPrice(voyage, good)));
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
  const missing = habits.specialists.find(
    (role) => !voyage.crew.some((s) => s.role === role) && isForHire(voyage.seed, voyage.port, role),
  );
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

/** What each of the next `count` units should fetch, selling every one where it is worth most. */
const hopes = (good: GoodId, count: number, ports: readonly PortId[]): readonly number[] => {
  const sold = ports.map(() => 0);
  return Array.from({ length: count }, () => {
    const offers = ports.map((port, i) => usualSale(port, good, sold[i]));
    const best = Math.max(...offers);
    const at = offers.indexOf(best);
    sold[at] = (sold[at] ?? 0) + 1;
    return best;
  });
};
const marketsAhead = (leg: Leg): readonly PortId[] => [...new Set<PortId>([leg.to, 'singapore'])];

/** Money in hand buys the next cargo, and a ship may be lost, so a later sale must beat this one well. */
const PATIENCE = 1.2;

/** Sells each unit here unless it should fetch a good deal more further on. */
const sellHere = (voyage: Voyage, leg: Leg): Order => {
  if (voyage.port === 'portsmouth') return undefined;
  // A port that sells a good is a poor place to sell it.
  for (const good of inHold(voyage).filter((each) => !isOffered(voyage.port, each))) {
    const aboard = held(voyage, good);
    const ahead = hopes(good, aboard, marketsAhead(leg));
    let amount = 0;
    while (amount < aboard && sellPrice(voyage, good, amount) * PATIENCE > (ahead[aboard - amount - 1] ?? 0))
      amount++;
    if (amount > 0)
      return {
        type: 'sell',
        good,
        amount,
        why:
          amount < aboard
            ? 'The rest should fetch more further on'
            : 'Little more to be had further on, and the money is useful now',
      };
  }
  return undefined;
};

/** Less than this over what it cost is not worth the risk. */
const WORTH_IT = 1.12;
const LEAST_TRADE = 3;

/** Fills the space and money to spare with whatever should gain most further on. */
const seeToCargo = (voyage: Voyage, leg: Leg, habits: Habits): Order => {
  const { holds } = SHIPS[voyage.ship.kind];
  let room = (habits.fullLoad - loadOf(voyage)) * holds;
  // Less is kept back as there are fewer ports left to pay for.
  let spare = voyage.money - (habits.reserve * milesHome(voyage.port)) / milesHome('portsmouth');
  const wares = CARGO.filter((good) => isOffered(voyage.port, good)).map((good) => {
    const price = priceOf(voyage.seed, voyage.port, good);
    const aboard = held(voyage, good);
    const most = Math.max(0, Math.floor(Math.min(room / GOODS[good].tonnes, spare / price)));
    return { good, price, bought: 0, ahead: hopes(good, aboard + most, marketsAhead(leg)).slice(aboard) };
  });
  const gain = ({ price, bought, ahead }: (typeof wares)[number]) => (ahead[bought] ?? 0) / price;
  for (;;) {
    const able = wares.filter((w) => gain(w) >= WORTH_IT && w.price <= spare && GOODS[w.good].tonnes <= room);
    const best = able.toSorted((a, b) => gain(b) - gain(a))[0];
    if (!best) break;
    best.bought++;
    spare -= best.price;
    room -= GOODS[best.good].tonnes;
  }
  const buy = wares.find((w) => w.bought >= LEAST_TRADE);
  if (!buy) return undefined;
  const profit = Math.round((((buy.ahead[0] ?? 0) - buy.price) / buy.price) * 100);
  return {
    type: 'buy',
    good: buy.good,
    amount: buy.bought,
    why: `It should sell for up to ${profit}% more further on`,
  };
};

/** Food and water for a long passage can push her past a safe load, so some cargo goes ashore. */
const lighten = (voyage: Voyage, habits: Habits): Order => {
  const extra = (loadOf(voyage) - Math.max(1, habits.fullLoad)) * SHIPS[voyage.ship.kind].holds;
  const [good] = inHold(voyage);
  if (extra <= 0 || !good) return undefined;
  const amount = Math.min(held(voyage, good), Math.ceil(extra / GOODS[good].tonnes));
  return { type: 'sell', good, amount, why: 'She sits too low to be safe' };
};

const LONGEST_REST = 14;

const inPort = (voyage: Voyage, habits: Habits): Order => {
  const leg = chooseLeg(voyage);
  const chores =
    sellHere(voyage, leg) ??
    seeToCrew(voyage, habits) ??
    stock(voyage, leg, habits, ['water', 'salt-meat', 'biscuit', 'lemons', 'fresh-food']) ??
    seeToShip(voyage, habits) ??
    stock(voyage, leg, habits, ['timber', 'canvas', 'medicine']) ??
    seeToCargo(voyage, leg, habits) ??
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
    voyage.hazard ? undefined : voyage.passage ? atSea(voyage, habits) : inPort(voyage, habits);

export const nextOrder = orderFor(CAREFUL);
