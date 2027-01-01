import { GOODS, type GoodId } from '../content/goods.ts';
import { PORTS } from '../content/ports.ts';
import { ROLES, SHIPS } from '../content/ships.ts';
import { booked } from './books.ts';
import { deserters, recruit, wagesOwed } from './crew.ts';
import { isHelmCommand, obey } from './hazard.ts';
import { withLog } from './log.ts';
import { isForHire, isOffered, priceOf, saleValue } from './market.ts';
import { clamp } from './random.ts';
import { findLeg, milesOf } from './route.ts';
import { fitnessOf } from './scene.ts';
import { loadOf, MOST_LOAD, mendsBy, REFIT, refitCost, SPARE } from './ship.ts';
import { addStores, amountOf, removeStores } from './stores.ts';
import type { Batch, Command, Part, Voyage } from './types.ts';

/** The voyage after an order, or why the order cannot be carried out. */
export type Outcome = { readonly voyage: Voyage } | { readonly problem: string };

const no = (problem: string): Outcome => ({ problem });
const NOT_IN_PORT = 'You can only do that in port';
const NO_MONEY = 'Not enough money';
const PART_NAMES: Readonly<Record<Part, string>> = { hull: 'hull', sails: 'sails' };

const whole = (amount: number): boolean => Number.isInteger(amount) && amount > 0;
const count = (amount: number, unit: string): string => `${amount} ${unit}${amount === 1 ? '' : 's'}`;
/** The fewest hands that can get her out of harbour at all. */
export const fewestHands = (voyage: Voyage): number => Math.ceil(SHIPS[voyage.ship.kind].hands / 2);

const returnToday = (stores: readonly Batch[], good: GoodId, amount: number, day: number) =>
  stores
    .map((b) => (b.good === good && b.day === day ? { ...b, amount: b.amount - amount } : b))
    .filter((b) => b.amount > 1e-6);

const setSail = (voyage: Voyage, command: Command & { readonly type: 'sail' }): Outcome => {
  const leg = findLeg(voyage.port, command.to);
  if (!leg) return no(`There is no passage from here to ${PORTS[command.to].name}`);
  if (loadOf(voyage) > MOST_LOAD) return no('She is so overloaded that she would sink at her moorings');
  if (voyage.crew.length < fewestHands(voyage))
    return no(`She needs at least ${fewestHands(voyage)} people to leave port`);
  const leaving = deserters(voyage);
  const gone = new Set(leaving.map((s) => s.id));
  const told = withLog(
    voyage,
    `Sailed from ${PORTS[voyage.port].name} for ${PORTS[command.to].name}`,
    command.why,
  );
  const sailing: Voyage = {
    ...told,
    crew: voyage.crew.filter((s) => !gone.has(s.id)),
    tally: { ...voyage.tally, deserters: voyage.tally.deserters + leaving.length },
    passage: { to: command.to, miles: milesOf(leg), sailed: 0, days: 0 },
  };
  return {
    voyage:
      leaving.length > 0
        ? withLog(sailing, `${count(leaving.length, 'sailor')} deserted before she left`)
        : sailing,
  };
};

const attemptInPort = (voyage: Voyage, command: Command): Outcome | undefined => {
  const { seed, port, money, stores, crew } = voyage;
  switch (command.type) {
    case 'chooseShip': {
      if (port !== 'portsmouth') return no('Ships are only for sale in Portsmouth');
      const spare = money + SHIPS[voyage.ship.kind].price - SHIPS[command.kind].price;
      if (spare < 0) return no(NO_MONEY);
      if (crew.length > SHIPS[command.kind].berths) return no('She has too few berths for your crew');
      return {
        voyage: withLog(
          { ...voyage, money: spare, ship: { kind: command.kind, hull: 100, sails: 100 } },
          `Bought a ${SHIPS[command.kind].name.toLowerCase()}`,
          command.why,
        ),
      };
    }
    case 'buy': {
      if (!whole(command.amount)) return no('Buy a whole number');
      if (!isOffered(port, command.good)) return no('Nobody here has any to sell');
      const cost = priceOf(seed, port, command.good) * command.amount;
      if (cost > money) return no(NO_MONEY);
      const { name, unit } = GOODS[command.good];
      const batch = { good: command.good, amount: command.amount, day: voyage.day };
      return {
        voyage: withLog(
          {
            ...booked(voyage, GOODS[command.good].kind === 'cargo' ? 'cargo' : 'stores', cost),
            money: money - cost,
            stores: addStores(stores, batch),
          },
          `Bought ${name.toLowerCase()}: ${count(command.amount, unit)}`,
          command.why,
        ),
      };
    }
    case 'sell': {
      if (!whole(command.amount)) return no('Sell a whole number');
      const { name, unit } = GOODS[command.good];
      // Nothing can come aboard twice in a day, so today's goods were bought here and can go back.
      const today = stores.filter((b) => b.good === command.good && b.day === voyage.day);
      const returned = Math.min(command.amount, Math.floor(amountOf(today, command.good)));
      const rest = command.amount - returned;
      if (amountOf(stores, command.good) < command.amount) return no('You do not have that many');
      const [refund, taken] = [
        returned * priceOf(seed, port, command.good),
        saleValue(voyage, command.good, rest),
      ];
      const cargo = GOODS[command.good].kind === 'cargo';
      const noted = booked(voyage, cargo ? 'cargo' : 'stores', -refund);
      return {
        voyage: withLog(
          {
            // Stores sold on are money not spent after all, rather than trade.
            ...booked(noted, cargo ? 'sales' : 'stores', cargo ? taken : -taken),
            money: money + refund + taken,
            sold: { ...voyage.sold, [command.good]: (voyage.sold[command.good] ?? 0) + rest },
            stores: removeStores(returnToday(stores, command.good, returned, voyage.day), command.good, rest),
          },
          `Sold ${name.toLowerCase()}: ${count(command.amount, unit)}`,
          command.why,
        ),
      };
    }
    case 'hire': {
      const { name, wage } = ROLES[command.role];
      if (!isForHire(seed, port, command.role)) return no(`No ${name.toLowerCase()} here wants a ship`);
      if (crew.length >= SHIPS[voyage.ship.kind].berths) return no('Every berth is taken');
      if (wage > money) return no(`${NO_MONEY}: they want a month's pay in advance`);
      const sailor = recruit(seed, voyage.nextSailor, command.role);
      return {
        voyage: withLog(
          // The advance covers their first month, so they are owed nothing until it is worked off.
          {
            ...booked(voyage, 'wages', wage),
            money: money - wage,
            crew: [...crew, { ...sailor, unpaid: -30 }],
            nextSailor: voyage.nextSailor + 1,
          },
          `Hired ${sailor.name}, ${name.toLowerCase()}`,
          command.why,
        ),
      };
    }
    case 'dismiss': {
      const sailor = crew.find((s) => s.id === command.id);
      if (!sailor) return no('They are not aboard');
      const owed = Math.max(0, wagesOwed([sailor]));
      if (owed > money) return no('You cannot pay them what they are owed');
      return {
        voyage: withLog(
          {
            ...booked(voyage, 'wages', owed),
            money: money - owed,
            crew: crew.filter((s) => s !== sailor),
          },
          `${sailor.name} was paid off`,
          command.why,
        ),
      };
    }
    case 'payCrew': {
      const due = crew.filter((s) => s.unpaid > 0);
      const owed = wagesOwed(due);
      if (due.length === 0) return no('Nobody is owed any pay');
      if (owed > money) return no(NO_MONEY);
      return {
        voyage: withLog(
          {
            ...booked(voyage, 'wages', owed),
            money: money - owed,
            morale: clamp(voyage.morale + 8, 0, 100),
            crew: crew.map((s) => (s.unpaid > 0 ? { ...s, unpaid: 0 } : s)),
          },
          'Paid the crew',
          command.why,
        ),
      };
    }
    case 'refit': {
      const { part } = command;
      if (voyage.ship[part] >= 100) return no(`The ${PART_NAMES[part]} need no work`);
      const cost = refitCost(voyage);
      if (cost > money) return no(NO_MONEY);
      return {
        voyage: withLog(
          {
            ...booked(voyage, 'repairs', cost),
            money: money - cost,
            ship: { ...voyage.ship, [part]: Math.min(100, voyage.ship[part] + REFIT) },
          },
          `Shipwrights worked on the ${PART_NAMES[part]}`,
          command.why,
        ),
      };
    }
    case 'sail':
      return setSail(voyage, command);
    default:
      return undefined;
  }
};

const attemptAnywhere = (voyage: Voyage, command: Command): Outcome => {
  switch (command.type) {
    case 'mend': {
      const { part } = command;
      const spare = SPARE[part];
      if (voyage.ship[part] >= 100) return no(`The ${PART_NAMES[part]} need no work`);
      if (voyage.mended.includes(part)) return no('That work is done for today');
      if (amountOf(voyage.stores, spare) < 1) return no(`There is no ${spare} aboard`);
      return {
        voyage: withLog(
          {
            ...voyage,
            stores: removeStores(voyage.stores, spare, 1),
            mended: [...voyage.mended, part],
            ship: { ...voyage.ship, [part]: Math.min(100, voyage.ship[part] + mendsBy(voyage, part)) },
          },
          `Mended the ${PART_NAMES[part]}`,
          command.why,
        ),
      };
    }
    case 'jettison': {
      const { good, amount } = command;
      if (!(amount > 0) || amountOf(voyage.stores, good) < amount) return no('You do not have that many');
      return {
        voyage: withLog(
          {
            ...voyage,
            stores: removeStores(voyage.stores, good, amount),
            tally: { ...voyage.tally, jettisoned: voyage.tally.jettisoned + amount },
          },
          `Threw ${GOODS[good].name.toLowerCase()} overboard`,
          command.why,
        ),
      };
    }
    case 'setCanvas':
      return {
        voyage: withLog(
          { ...voyage, canvas: command.canvas },
          { easy: 'Shortened sail', plain: 'Set plain sail', press: 'Set every sail she has' }[
            command.canvas
          ],
          command.why,
        ),
      };
    case 'setRation':
      return {
        voyage: withLog({ ...voyage, ration: command.ration }, `Set ${command.ration} rations`, command.why),
      };
    case 'giveUp':
      return {
        voyage: withLog(
          { ...voyage, ended: { how: 'given-up', text: 'The voyage was abandoned' } },
          'Gave up the voyage',
          command.why,
        ),
      };
    case 'setAuto':
      return { voyage: { ...voyage, auto: command.on } };
    case 'setMateSteers':
      return { voyage: { ...voyage, mateSteers: command.on } };
    default:
      return no(NOT_IN_PORT);
  }
};

/** Orders that make sense with a storm, rocks or pirates to deal with. */
const inHazard = (voyage: Voyage, command: Command): Outcome => {
  const { hazard } = voyage;
  if (!hazard) return no('There is no danger now');
  if (command.type === 'handOver') {
    // The wheel starts from the middle, not wherever the mate last had it.
    const orders = { ...hazard.orders, rudder: 0 };
    return { voyage: { ...voyage, hazard: { ...hazard, orders, mate: command.on } } };
  }
  if (!isHelmCommand(command)) return no('Not until she is out of danger');
  const next = obey(hazard, command, fitnessOf(voyage));
  return typeof next === 'string' ? no(next) : { voyage: { ...voyage, hazard: next } };
};
const ALWAYS: ReadonlySet<Command['type']> = new Set(['jettison', 'setAuto', 'setMateSteers', 'giveUp']);

export const attempt = (voyage: Voyage, command: Command): Outcome => {
  if (voyage.ended && command.type !== 'setAuto') return no('The voyage is over');
  const helm = isHelmCommand(command) || command.type === 'handOver';
  if (helm || (voyage.hazard && !ALWAYS.has(command.type))) return inHazard(voyage, command);
  const inPort = voyage.passage ? undefined : attemptInPort(voyage, command);
  return inPort ?? attemptAnywhere(voyage, command);
};
