import { describe, expect, it } from 'vitest';
import { GOOD_IDS, type GoodId } from '../src/content/goods.ts';
import type { PortId } from '../src/content/ports.ts';
import { PORTS } from '../src/content/ports.ts';
import { ROLES, type Role, SHIPS, type ShipKind } from '../src/content/ships.ts';
import { CAREFUL, type Habits, orderFor } from '../src/sim/captain.ts';
import { attempt } from '../src/sim/commands.ts';
import { isForHire, isOffered, priceOf, saleValue, sellPrice } from '../src/sim/market.ts';
import { hash, pick } from '../src/sim/random.ts';
import { deserialise, serialise } from '../src/sim/save.ts';
import { loadOf, milesToday, wearToday } from '../src/sim/ship.ts';
import type { Command, Voyage } from '../src/sim/types.ts';
import { advanceDay, commandShip, createVoyage, playDay, weatherToday, worthOf } from '../src/sim/voyage.ts';
import { CAPTAINS } from '../tools/captains.ts';

const must = (voyage: Voyage, ...commands: readonly Command[]): Voyage =>
  commands.reduce((v, command) => {
    const outcome = attempt(v, command);
    if ('problem' in outcome) throw new Error(outcome.problem);
    return outcome.voyage;
  }, voyage);
const problem = (voyage: Voyage, command: Command): string | undefined => {
  const outcome = attempt(voyage, command);
  return 'problem' in outcome ? outcome.problem : undefined;
};
const days = (voyage: Voyage, count: number): Voyage =>
  Array.from({ length: count }).reduce<Voyage>((v) => advanceDay(v), voyage);
const crewOf = (voyage: Voyage, count: number): Voyage =>
  must(voyage, ...Array.from({ length: count }, (): Command => ({ type: 'hire', role: 'sailor' })));
const finish = (seed: number, habits: Habits = CAREFUL): Voyage => {
  let voyage = createVoyage(seed);
  while (!voyage.ended && voyage.day < 1000) voyage = advanceDay(commandShip(voyage, orderFor(habits)));
  return voyage;
};

const PROVISIONED = must(
  crewOf(createVoyage(7), 16),
  { type: 'buy', good: 'water', amount: 20 },
  { type: 'buy', good: 'salt-meat', amount: 10 },
  { type: 'buy', good: 'biscuit', amount: 10 },
);

describe('orders', () => {
  it('takes money for goods and refuses what cannot be paid for', () => {
    const start = createVoyage(1);
    const after = must(start, { type: 'buy', good: 'cloth', amount: 5 });
    expect(after.money).toBeLessThan(start.money);
    expect(problem(start, { type: 'buy', good: 'cloth', amount: 100_000 })).toMatch(/money/);
    expect(problem(start, { type: 'buy', good: 'cloth', amount: 1.5 })).toMatch(/whole/);
    expect(problem(start, { type: 'buy', good: 'cloth', amount: -3 })).toMatch(/whole/);
  });

  it('takes back what was bought today, and pays less for it later', () => {
    const start = createVoyage(1);
    for (const good of GOOD_IDS.filter((each) => isOffered('portsmouth', each))) {
      const after = must(start, { type: 'buy', good, amount: 3 }, { type: 'sell', good, amount: 3 });
      expect(after.money, good).toBe(start.money);
      expect(after.stores).toEqual([]);
      const later = must(
        { ...must(start, { type: 'buy', good, amount: 3 }), day: 1 },
        { type: 'sell', good, amount: 3 },
      );
      expect(later.money, good).toBeLessThan(start.money);
    }
  });

  it('will not sail without enough people, off the route, or sinking', () => {
    const start = createVoyage(1);
    expect(problem(start, { type: 'sail', to: 'praia' })).toMatch(/people/);
    expect(problem(PROVISIONED, { type: 'sail', to: 'singapore' })).toMatch(/no passage/);
    const heavy = { ...PROVISIONED, stores: [{ good: 'ironware' as const, amount: 400, day: 0 }] };
    expect(problem(heavy, { type: 'sail', to: 'praia' })).toMatch(/overloaded/);
  });

  it('cannot trade or hire at sea, or do the same repair twice in a day', () => {
    const start = must(
      PROVISIONED,
      { type: 'buy', good: 'timber', amount: 3 },
      { type: 'sail', to: 'praia' },
    );
    expect(problem(start, { type: 'buy', good: 'water', amount: 1 })).toMatch(/in port/);
    expect(problem(start, { type: 'hire', role: 'cook' })).toMatch(/in port/);
    const hurt = { ...start, ship: { ...start.ship, hull: 50 } };
    const mended = must(hurt, { type: 'mend', part: 'hull' });
    expect(mended.ship.hull).toBeGreaterThan(50);
    expect(problem(mended, { type: 'mend', part: 'hull' })).toMatch(/today/);
    expect(problem(hurt, { type: 'mend', part: 'sails' })).toBeDefined();
  });

  it('changes ship for the difference in price', () => {
    const start = createVoyage(1);
    const brig = must(start, { type: 'chooseShip', kind: 'brig' });
    expect(brig.money - start.money).toBe(SHIPS.ship.price - SHIPS.brig.price);
    expect(must(brig, { type: 'chooseShip', kind: 'ship' }).money).toBe(start.money);
  });

  it('pays a dismissed sailor what they are owed, and lightens her by throwing goods overboard', () => {
    const owed = { ...PROVISIONED, crew: PROVISIONED.crew.map((s) => ({ ...s, unpaid: 60 })) };
    const [first] = owed.crew;
    const after = must(owed, { type: 'dismiss', id: first?.id ?? 0 });
    expect(owed.money - after.money).toBe(2 * ROLES.sailor.wage);
    expect(must(owed, { type: 'payCrew' }).crew.every((s) => s.unpaid === 0)).toBe(true);
    expect(loadOf(must(owed, { type: 'jettison', good: 'water', amount: 5 }))).toBeLessThan(loadOf(owed));
  });
});

describe('markets', () => {
  const cargo = (port: PortId, good: GoodId, amount: number): Voyage => ({
    ...createVoyage(5),
    port,
    day: 90,
    stores: [{ good, amount, day: 0 }],
  });

  it('pay less for each one sold, and the same however the sale is split', () => {
    const start = cargo('cape-town', 'cloth', 80);
    const once = must(start, { type: 'sell', good: 'cloth', amount: 60 });
    const twice = must(
      start,
      { type: 'sell', good: 'cloth', amount: 25 },
      { type: 'sell', good: 'cloth', amount: 35 },
    );
    expect(once.money).toBe(twice.money);
    expect(once.money - start.money).toBe(saleValue(start, 'cloth', 60));
    expect(sellPrice(once, 'cloth')).toBeLessThan(sellPrice(start, 'cloth') * 0.8);
    expect(sellPrice(once, 'ironware')).toBe(sellPrice(start, 'ironware'));
  });

  it('never let a cargo be sold for more than it costs in the same port', () => {
    for (const port of Object.keys(PORTS) as PortId[])
      for (const good of GOOD_IDS)
        for (const seed of [1, 2, 3])
          expect(sellPrice({ seed, port, sold: {} }, good)).toBeLessThanOrEqual(priceOf(seed, port, good));
  });

  it('forget what was sold once she reaches the next port', () => {
    const sold = must(cargo('penang', 'cloth', 80), { type: 'sell', good: 'cloth', amount: 40 });
    const voyage: Voyage = {
      ...sold,
      port: 'port-louis',
      crew: PROVISIONED.crew,
      passage: { to: 'penang', miles: 1, sailed: 0, days: 0 },
    };
    expect(advanceDay(voyage)).toMatchObject({ port: 'penang', sold: {} });
  });

  it('only sell the cargo each place deals in, and only hire who is there', () => {
    expect(problem(createVoyage(1), { type: 'buy', good: 'pepper', amount: 1 })).toMatch(/Nobody here/);
    expect(problem(cargo('penang', 'cloth', 1), { type: 'buy', good: 'pepper', amount: 1 })).toBeUndefined();
    const seeds = Array.from({ length: 40 }, (_, seed) => seed);
    const surgeons = seeds.filter((seed) => isForHire(seed, 'praia', 'surgeon'));
    expect(surgeons.length).toBeGreaterThan(10);
    expect(surgeons.length).toBeLessThan(35);
    const without = seeds.find((seed) => !surgeons.includes(seed)) as number;
    const there = { ...createVoyage(without), port: 'praia' as const };
    expect(problem(there, { type: 'hire', role: 'surgeon' })).toMatch(/No surgeon/);
    expect(seeds.every((seed) => isForHire(seed, 'praia', 'sailor'))).toBe(true);
  });
});

describe('a day at sea', () => {
  const atSea = must(PROVISIONED, { type: 'sail', to: 'praia' });

  it('uses food and water and covers some miles', () => {
    const next = advanceDay(atSea);
    expect(loadOf(next)).toBeLessThan(loadOf(atSea));
    expect(next.passage?.sailed).toBeGreaterThan(0);
  });

  it('is slower and harder on an overloaded ship', () => {
    const cargo = (amount: number): Voyage => ({
      ...atSea,
      stores: [...atSea.stores, { good: 'ironware', amount, day: 0 }],
    });
    const weather = { wind: 0.9, favour: 1, kind: 'storm' as const };
    expect(milesToday(cargo(200), weather)).toBeLessThan(milesToday(cargo(100), weather) * 0.8);
    expect(wearToday(cargo(200), weather).hull).toBeGreaterThan(wearToday(cargo(100), weather).hull * 1.5);
  });

  it('kills by thirst in days and by hunger in weeks', () => {
    const without = (kind: 'water' | 'food') => ({
      ...atSea,
      passage: { to: 'praia' as const, miles: 1e6, sailed: 0, days: 0 },
      stores: atSea.stores.filter((b) => (kind === 'water' ? b.good !== 'water' : b.good === 'water')),
    });
    const daysToEnd = (voyage: Voyage) => {
      let [v, n] = [voyage, 0];
      while (!v.ended && n < 200) [v, n] = [advanceDay(v), n + 1];
      return n;
    };
    expect(daysToEnd(without('water'))).toBeLessThan(12);
    expect(daysToEnd(without('food'))).toBeGreaterThan(12);
    expect(daysToEnd(without('food'))).toBeLessThan(60);
  });

  it('brings scurvy after a month or more without fresh food, and lemons prevent it', () => {
    const long: Voyage = {
      ...atSea,
      passage: { to: 'praia', miles: 1e6, sailed: 0, days: 0 },
      ship: { ...atSea.ship, hull: 100 },
      stores: [
        { good: 'water', amount: 200, day: 0 },
        { good: 'salt-meat', amount: 200, day: 0 },
      ],
    };
    const lemons: Voyage = { ...long, stores: [...long.stores, { good: 'lemons', amount: 40, day: 30 }] };
    const sick = (voyage: Voyage) => voyage.crew.filter((s) => s.reserves === 0).length;
    expect(sick(days(long, 30))).toBe(0);
    // Kept mended, so the sea does not end the voyage first.
    const sound = (voyage: Voyage, count: number): Voyage =>
      Array.from({ length: count }).reduce<Voyage>((v) => advanceDay({ ...v, ship: long.ship }), voyage);
    expect(sick(sound(long, 65))).toBeGreaterThan(8);
    expect(sick(sound(lemons, 65))).toBe(0);
  });

  it('can be seen coming: the weather in the morning is the weather of the day', () => {
    expect(weatherToday(atSea)).toEqual(weatherToday(atSea));
    const storms = Array.from({ length: 400 }, (_, day) => weatherToday({ ...atSea, day }).kind);
    expect(new Set(storms)).toEqual(new Set(['calm', 'fair', 'storm']));
  });
});

describe('the automatic captain', () => {
  it('sails 500 voyages with only orders a player could give, and every one ends', () => {
    // commandShip throws if any order is refused or the captain goes round in circles.
    const ends = Array.from({ length: 500 }, (_, seed) => finish(seed + 1));
    expect(ends.every((v) => v.ended)).toBe(true);
    expect(ends.every((v) => v.money >= 0 && v.crew.length <= SHIPS[v.ship.kind].berths)).toBe(true);
    const arrived = ends.filter((v) => v.ended?.how === 'arrived');
    expect(arrived.length).toBeGreaterThan(450);
    expect(new Set(arrived.map((v) => v.tally.ports.join())).size).toBeGreaterThan(1);
    const average = arrived.reduce((sum, v) => sum + v.day, 0) / arrived.length;
    expect(average).toBeGreaterThan(110);
    expect(average).toBeLessThan(190);
    expect(worthOf(arrived[0] as Voyage)).toBeGreaterThan(0);
  });

  it('rewards care, and makes every short cut cost something', () => {
    const MANY = 200;
    const fare = (habits: Habits) => {
      const ends = Array.from({ length: MANY }, (_, i) => finish(i + 1, habits));
      const home = ends.filter((v) => v.ended?.how === 'arrived');
      return { home: home.length / MANY, worth: home.reduce((sum, v) => sum + worthOf(v), 0) / MANY };
    };
    const { careful, careless, sensible, ...shortCuts } = CAPTAINS;
    const best = fare(careful);
    expect(best.home).toBeGreaterThan(0.9);
    const usual = fare(sensible);
    expect(usual.home).toBeGreaterThan(0.68);
    expect(usual.home).toBeLessThan(0.85);
    expect(fare(careless).home).toBeLessThan(0.1);
    for (const [name, habits] of Object.entries(shortCuts))
      expect(fare(habits).worth, name).toBeLessThan(best.worth);
  }, 60_000);

  it('gives its reasons', () => {
    const { log } = commandShip(createVoyage(3));
    expect(log.find((entry) => entry.text.startsWith('Bought lemons'))?.why).toMatch(/scurvy.*days to/);
  });

  it('trades along the way, and avoids goods wanted only in Britain', () => {
    const logs = Array.from({ length: 60 }, (_, i) => {
      let voyage = createVoyage(i + 1);
      const seen: string[] = [];
      while (!voyage.ended && voyage.day < 1000) {
        voyage = commandShip({ ...voyage, log: [] });
        seen.push(...voyage.log.map((entry) => entry.text));
        voyage = advanceDay(voyage);
      }
      return seen.join();
    });
    expect(logs.filter((log) => /Sold (cloth|ironware)/.test(log)).length).toBeGreaterThan(50);
    expect(logs.some((log) => /Bought pepper/.test(log))).toBe(true);
    expect(logs.some((log) => /Bought (sugar|cinnamon)/.test(log))).toBe(false);
  });

  it('gives up when nobody can be hired', () => {
    const broke = finish(3);
    const end = commandShip({ ...createVoyage(3), money: 0 });
    expect(end.ended?.how).toBe('given-up');
    expect(problem(broke, { type: 'giveUp' })).toMatch(/over/);
  });

  it('can take over from any player, however odd their orders', () => {
    const roles = Object.keys(ROLES) as Role[];
    const ports = Object.keys(PORTS) as PortId[];
    const ships = Object.keys(SHIPS) as ShipKind[];
    const anything = (seed: number, n: number): Command => {
      const roll = (salt: number) => hash(seed, n, salt, 9000);
      const good = pick(GOOD_IDS, roll(1));
      const amount = 1 + Math.floor(roll(2) * 30);
      const part = roll(3) < 0.5 ? 'hull' : 'sails';
      return pick<Command>(
        [
          { type: 'buy', good, amount },
          { type: 'sell', good, amount },
          { type: 'jettison', good, amount },
          { type: 'hire', role: pick(roles, roll(4)) },
          { type: 'hire', role: 'sailor' },
          { type: 'dismiss', id: Math.floor(roll(5) * 20) },
          { type: 'payCrew' },
          { type: 'mend', part },
          { type: 'refit', part },
          { type: 'chooseShip', kind: pick(ships, roll(6)) },
          { type: 'setCanvas', canvas: pick(['easy', 'plain', 'press'] as const, roll(7)) },
          { type: 'setRation', ration: pick(['full', 'short', 'half'] as const, roll(8)) },
          { type: 'sail', to: pick(ports, roll(10)) },
        ],
        roll(11),
      );
    };
    for (let seed = 1; seed <= 150; seed++) {
      let voyage = createVoyage(seed);
      for (let n = 0; n < 200 && !voyage.ended; n++) {
        const outcome = attempt(voyage, anything(seed, n));
        if ('voyage' in outcome) voyage = outcome.voyage;
        if (n % 6 === 0) voyage = playDay(voyage);
        expect(voyage.money).toBeGreaterThanOrEqual(0);
        expect(voyage.stores.every((b) => b.amount > 0)).toBe(true);
      }
      voyage = must(voyage, { type: 'setAuto', on: true });
      for (let n = 0; n < 1000 && !voyage.ended; n++) voyage = playDay(voyage);
      expect(voyage.ended, `seed ${seed}`).toBeDefined();
    }
  });
});

describe('saves', () => {
  it('carry on exactly where they stopped', () => {
    let voyage = createVoyage(12, true);
    for (let day = 0; day < 60; day++) voyage = playDay(voyage);
    const loaded = deserialise(serialise(voyage));
    expect(loaded).toEqual(voyage);
    let [a, b] = [voyage, loaded as Voyage];
    for (let day = 0; day < 40; day++) [a, b] = [playDay(a), playDay(b)];
    expect(b).toEqual(a);
  });

  it('from before cargo prices fell still load and play on', () => {
    const { sold: _, ...old } = createVoyage(12, true);
    const loaded = deserialise(JSON.stringify({ version: 1, voyage: old }));
    expect(loaded).toEqual(createVoyage(12, true));
  });

  it('refuse damaged text and versions from the future', () => {
    const good = JSON.parse(serialise(createVoyage(1)));
    for (const text of [
      '',
      'null',
      '{}',
      '[1]',
      JSON.stringify({ ...good, version: 99 }),
      JSON.stringify({ ...good, version: 0 }),
      JSON.stringify({ ...good, voyage: { ...good.voyage, port: 'atlantis' } }),
      JSON.stringify({ ...good, voyage: { ...good.voyage, money: null } }),
      JSON.stringify({ ...good, voyage: { ...good.voyage, stores: [{ good: 'gold', amount: 1 }] } }),
    ])
      expect(deserialise(text)).toBeUndefined();
  });
});
