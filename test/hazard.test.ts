import { describe, expect, it } from 'vitest';
import type { GoodId } from '../src/content/goods.ts';
import { attempt } from '../src/sim/commands.ts';
import {
  confront,
  hazardToday,
  leaveToMate,
  meet,
  pirateRisk,
  steerOn,
  stepScene,
} from '../src/sim/hazard.ts';
import { HELM_RATE } from '../src/sim/helm.ts';
import { bears, createPirates, RANGE } from '../src/sim/pirates.ts';
import { createRocks, layRocks } from '../src/sim/rocks.ts';
import { deserialise, SAVE_VERSION, serialise } from '../src/sim/save.ts';
import type { Fitness, Hazard, HazardKind } from '../src/sim/scene.ts';
import { broadside, createStorm } from '../src/sim/storm.ts';
import type { Command, Voyage } from '../src/sim/types.ts';
import { advanceDay, commandShip, createVoyage, playDay } from '../src/sim/voyage.ts';

const FIT: Fitness = { seed: 1, day: 1, load: 0.9, hands: 1, mate: true, guns: 6, hull: 100, sails: 95 };
const CREATE = { storm: createStorm, rocks: createRocks, pirates: createPirates };
const KINDS = Object.keys(CREATE) as HazardKind[];
const run = (kind: HazardKind, change: Partial<Fitness> = {}, steered = true): readonly Hazard[] =>
  Array.from({ length: 80 }, (_, seed) => {
    const fit = { ...FIT, ...change, seed };
    let scene: Hazard = CREATE[kind](fit);
    while (!scene.outcome) scene = stepScene(scene, fit, steered);
    return scene;
  });
const harm = (scenes: readonly Hazard[]) => scenes.reduce((sum, s) => sum + s.harm.hull, 0) / scenes.length;
const share = (scenes: readonly Hazard[], outcome: string) =>
  scenes.filter((s) => s.outcome === outcome).length / scenes.length;

const atSea = (seed = 7): Voyage => {
  let voyage = createVoyage(seed);
  while (!voyage.passage || voyage.passage.days < 5) voyage = advanceDay(commandShip(voyage));
  return voyage;
};
const must = (voyage: Voyage, command: Command): Voyage => {
  const outcome = attempt(voyage, command);
  if ('problem' in outcome) throw new Error(outcome.problem);
  return outcome.voyage;
};

describe('every hazard', () => {
  it('ends within two minutes, whoever steers and however she is loaded', () => {
    for (const kind of KINDS)
      for (const load of [0.3, 1.5])
        for (const steered of [true, false])
          for (const scene of run(kind, { load }, steered)) expect(scene.step).toBeLessThan(125 * HELM_RATE);
  });

  it('goes the same way twice with the same orders', () => {
    for (const kind of KINDS)
      expect(leaveToMate(confront(atSea(), kind))).toEqual(leaveToMate(confront(atSea(), kind)));
  });

  it('goes the same way after a save in the middle', () => {
    for (const kind of KINDS) {
      const start = { ...confront(atSea(), kind), auto: true };
      const half = steerOn(start, 200);
      const loaded = deserialise(serialise(half)) as Voyage;
      expect(loaded).toEqual(half);
      expect(steerOn(loaded, 9000)).toEqual(steerOn(start, 9000));
    }
  });

  it('holds the voyage up only once, and other orders wait', () => {
    let voyage = atSea();
    for (let i = 0; i < 400 && !hazardToday(voyage) && !voyage.ended; i++)
      voyage = playDay({ ...voyage, auto: true });
    const met = meet({ ...voyage, auto: false });
    expect(met.hazard).toBeDefined();
    expect(attempt(met, { type: 'setRation', ration: 'half' })).toHaveProperty('problem');
    const through = leaveToMate(met);
    expect(through.hazard).toBeUndefined();
    expect(through.day).toBe(met.day);
    expect(meet(through)).toBe(through);
    // The day is the same whether she was steered through first or not.
    expect(advanceDay(through)).toEqual(advanceDay(met));
    expect(advanceDay(met).day).toBeGreaterThan(met.day);
  });

  it('refuses orders that make no sense', () => {
    expect(attempt(atSea(), { type: 'steer', rudder: 1, sail: 1 })).toHaveProperty('problem');
    const storm = confront(atSea(), 'storm');
    expect(attempt(storm, { type: 'fire', side: 'port' })).toHaveProperty('problem');
    expect(attempt(storm, { type: 'steer', rudder: Number.NaN, sail: 1 })).toHaveProperty('problem');
    expect(must(storm, { type: 'steer', rudder: 9, sail: 9 }).hazard?.orders).toEqual({ rudder: 1, sail: 1 });
  });

  it('can be handed to the mate and taken back', () => {
    const storm = confront(atSea(), 'storm');
    expect(steerOn(storm, 150).hazard?.orders).toEqual(storm.hazard?.orders);
    const handed = steerOn(must(storm, { type: 'handOver', on: true }), 150);
    expect(handed.hazard?.orders).not.toEqual(storm.hazard?.orders);
    expect(must(handed, { type: 'handOver', on: false }).hazard?.orders.rudder).toBe(0);
  });
});

describe('a storm', () => {
  it('hurts her most on the side', () => {
    const sea = { towards: 1, away: 5, force: 1 };
    expect(broadside(1, sea)).toBe(0);
    expect(broadside(1 + Math.PI, sea)).toBe(0);
    expect(broadside(1 + Math.PI / 2, sea)).toBeCloseTo(1);
  });

  it('rewards steering, a mate and a safe load', () => {
    const well = harm(run('storm'));
    expect(harm(run('storm', {}, false))).toBeGreaterThan(well * 2.5);
    expect(harm(run('storm', { mate: false }))).toBeGreaterThan(well * 1.3);
    expect(harm(run('storm', { load: 1.35 }))).toBeGreaterThan(well * 2.5);
  });

  it('tears sails when too much is set', () => {
    const torn = (sail: number) => {
      const voyage = must(confront(atSea(), 'storm'), { type: 'steer', rudder: 0, sail });
      return steerOn(voyage, 600).hazard?.harm.sails ?? 0;
    };
    expect(torn(1)).toBeGreaterThan(torn(0.4) + 10);
  });
});

describe('rocks', () => {
  it('always leave a gap she can fit through', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rows = Object.values(
        Object.groupBy(
          layRocks(seed, 5).filter((r) => !r.sunken),
          (r) => String(Math.round((-r.z - 34) / 24)),
        ),
      );
      expect(rows).toHaveLength(6);
      for (const row of rows) {
        const edges = (row ?? []).toSorted((a, b) => a.x - b.x);
        const gaps = edges
          .slice(1)
          .map((r, i) => r.x - r.size - ((edges[i]?.x ?? 0) + (edges[i]?.size ?? 0)));
        expect(Math.max(...gaps), `seed ${seed}`).toBeGreaterThan(8);
      }
    }
  });

  it('are passable for a good helmsman and hard on an unsteered or overloaded ship', () => {
    expect(share(run('rocks'), 'sunk')).toBeLessThan(0.08);
    expect(share(run('rocks', {}, false), 'sunk')).toBeGreaterThan(0.25);
    expect(harm(run('rocks', { load: 1.35 }))).toBeGreaterThan(harm(run('rocks')) * 2);
  });
});

describe('pirates', () => {
  it('keep to the waters the sources put them in', () => {
    expect(pirateRisk([3, 100])).toBeGreaterThan(0);
    expect(pirateRisk([8, -20])).toBeGreaterThan(0);
    expect(pirateRisk([-35, 20])).toBe(0);
    expect(pirateRisk([45, -10])).toBe(0);
  });

  it('cannot catch a light ship, and board an overloaded one more often', () => {
    expect(share(run('pirates', { load: 0.4 }), 'escaped')).toBeGreaterThan(0.9);
    const heavy = run('pirates', { load: 1.35 });
    expect(share(heavy, 'escaped')).toBe(0);
    expect(share(heavy, 'boarded')).toBeGreaterThan(share(run('pirates'), 'boarded') * 1.3);
    expect(share(run('pirates'), 'beaten')).toBeGreaterThan(0.3);
  });

  it('come aboard less often when there is a mate to hold fire', () => {
    const boardings = (mate: boolean) =>
      share(
        [1, 2, 3, 4, 5].flatMap((day) => run('pirates', { mate, day })),
        'boarded',
      );
    expect(boardings(true)).toBeLessThan(boardings(false));
  });

  it('are hit only from the side that faces them, within range', () => {
    const helm = { x: 0, z: 0, heading: 0, speed: 0, rudder: 0, sail: 0 };
    // Heading 0 faces +z, and +x is to port.
    expect(bears({ helm, foe: { ...helm, x: 10 } })).toBe('port');
    expect(bears({ helm, foe: { ...helm, x: -10 } })).toBe('starboard');
    expect(bears({ helm, foe: { ...helm, z: 10 } })).toBeUndefined();
    expect(bears({ helm, foe: { ...helm, x: RANGE + 1 } })).toBeUndefined();
    const fired = must(confront(atSea(), 'pirates'), { type: 'fire', side: 'port' });
    expect(attempt(fired, { type: 'fire', side: 'port' })).toHaveProperty('problem');
    expect(fired.hazard).toMatchObject({ nerve: 100, news: { text: 'The shots fell wide' } });
  });

  it('take a quarter for a bargain and half if they come aboard', () => {
    const cloth: { good: GoodId; amount: number; day: number } = { good: 'cloth', amount: 40, day: 0 };
    const rich = { ...atSea(), money: 1000, stores: [cloth] };
    const start = confront(rich, 'pirates');
    if (start.hazard?.kind !== 'pirates') throw new Error('No pirates');
    expect(attempt(start, { type: 'bargain' })).toHaveProperty('problem');
    const near: Voyage = { ...start, hazard: { ...start.hazard, foe: { ...start.hazard.helm, x: 9 } } };
    const paid = steerOn(must(near, { type: 'bargain' }), 1);
    expect(paid).toMatchObject({ money: 750, stores: [{ amount: 30 }] });
    expect(paid.crew).toHaveLength(rich.crew.length);
    const taken = steerOn({ ...start, hazard: { ...start.hazard, outcome: 'boarded' } }, 1);
    expect(taken).toMatchObject({ money: 500, stores: [{ amount: 20 }] });
    expect(taken.crew).toHaveLength(rich.crew.length - 1);
  });
});

describe('saves from before hazards', () => {
  it('still load and play on', () => {
    const { faced: _, mateSteers: __, ...voyage } = createVoyage(12, true);
    const { rocks: ___, pirates: ____, ...tally } = voyage.tally;
    const loaded = deserialise(JSON.stringify({ version: 2, voyage: { ...voyage, tally } }));
    expect(loaded).toEqual(createVoyage(12, true));
  });

  it('are refused when the hazard is damaged', () => {
    const voyage = { ...confront(atSea(), 'storm') };
    const broken = { ...voyage, hazard: { ...voyage.hazard, sea: undefined } };
    expect(deserialise(JSON.stringify({ version: SAVE_VERSION, voyage: broken }))).toBeUndefined();
  });
});

describe('a captain robbed of nearly everything', () => {
  it('does not buy and sell the same cargo for ever', () => {
    const { passage: _, ...ashore } = atSea();
    for (let money = 0; money < 3000; money += 60) {
      const poor: Voyage = { ...ashore, port: 'penang', money, stores: [] };
      expect(() => commandShip(poor)).not.toThrow();
    }
  });
});
