import { describe, expect, it } from 'vitest';
import { LEGS, PORTS } from '../src/content/ports.ts';
import { deserters, liveADay, recruit } from '../src/sim/crew.ts';
import { findLeg, milesBetween, milesHome, milesOf, placeAlong } from '../src/sim/route.ts';
import { amountOf, isFood, removeStores, serve, spoil } from '../src/sim/stores.ts';
import type { Batch } from '../src/sim/types.ts';
import { createVoyage } from '../src/sim/voyage.ts';
import { dateOf, monthOf, weatherAt } from '../src/sim/weather.ts';

const HOLD: readonly Batch[] = [
  { good: 'salt-meat', amount: 5, day: 0 },
  { good: 'fresh-food', amount: 5, day: 0 },
  { good: 'water', amount: 5, day: 0 },
];

describe('stores', () => {
  it('serves what will go off first', () => {
    const meal = serve(HOLD, isFood, 40);
    expect(meal.share).toBe(1);
    expect(amountOf(meal.stores, 'fresh-food')).toBeCloseTo(4);
    expect(amountOf(meal.stores, 'salt-meat')).toBe(5);
    expect(serve(HOLD, isFood, 1400).share).toBeCloseTo(0.5);
  });

  it('rots fresh food long before salt meat, sooner without a cook, and never water', () => {
    const later = (day: number, cook = false) => spoil(HOLD, day, cook).stores;
    expect(amountOf(later(20), 'fresh-food')).toBeLessThan(5);
    expect(amountOf(later(20), 'salt-meat')).toBe(5);
    expect(amountOf(later(450), 'salt-meat')).toBeLessThan(5);
    expect(amountOf(later(450), 'water')).toBe(5);
    expect(amountOf(later(13), 'fresh-food')).toBeLessThan(5);
    expect(amountOf(later(13, true), 'fresh-food')).toBe(5);
  });

  it('takes the oldest first and never leaves crumbs', () => {
    const two: readonly Batch[] = [
      { good: 'water', amount: 2, day: 9 },
      { good: 'water', amount: 2, day: 1 },
    ];
    expect(removeStores(two, 'water', 2)).toEqual([{ good: 'water', amount: 2, day: 9 }]);
    expect(removeStores(two, 'water', 4)).toEqual([]);
  });
});

describe('crew', () => {
  const well = { ...recruit(1, 1, 'sailor'), health: 70, reserves: 40 };
  const ashore = {
    seed: 1,
    day: 5,
    fed: 1,
    watered: 1,
    fresh: true,
    foulWater: false,
    surgeon: false,
    medicine: false,
    inPort: true,
  };

  it('recovers in port, and names the worst harm when someone dies', () => {
    expect(liveADay(well, ashore).sailor.health).toBeGreaterThan(70);
    const parched = { ...ashore, inPort: false, watered: 0, fed: 0.6 };
    expect(liveADay({ ...well, health: 5 }, parched).died).toBe('thirst');
  });

  it('suffers less from fever with a surgeon and medicine', () => {
    const ill = { ...well, fever: 5 };
    const cared = liveADay(ill, { ...ashore, surgeon: true, medicine: true }).sailor.health;
    expect(cared).toBeGreaterThan(liveADay(ill, ashore).sailor.health);
  });

  it('catches fever more often from foul water', () => {
    const caught = (foulWater: boolean) =>
      Array.from({ length: 4000 }, (_, day) => liveADay(well, { ...ashore, foulWater, day })).filter(
        ({ sailor }) => sailor.fever > 0,
      ).length;
    expect(caught(true)).toBeGreaterThan(caught(false) * 3);
  });

  it('deserts when unpaid for more than two months', () => {
    const crew = (unpaid: number) =>
      Array.from({ length: 40 }, (_, id) => ({ ...recruit(1, id, 'sailor' as const), unpaid }));
    const voyage = createVoyage(1);
    expect(deserters({ ...voyage, crew: crew(10) })).toHaveLength(0);
    expect(deserters({ ...voyage, crew: crew(70) }).length).toBeGreaterThan(5);
  });
});

describe('the route', () => {
  it('measures sea miles: a degree of latitude is 60', () => {
    expect(milesBetween([0, 0], [1, 0])).toBeCloseTo(60, 0);
  });

  it('leads from every port to Singapore and never back', () => {
    for (const port of Object.keys(PORTS) as (keyof typeof PORTS)[])
      expect(milesHome(port)).toBeLessThan(20_000);
    expect(milesHome('portsmouth')).toBeGreaterThan(10_000);
    const order = Object.keys(PORTS);
    for (const leg of LEGS) expect(order.indexOf(leg.to)).toBeGreaterThan(order.indexOf(leg.from));
  });

  it('starts and ends each leg at its ports', () => {
    for (const { from, to } of LEGS) {
      const leg = findLeg(from, to) ?? (LEGS[0] as (typeof LEGS)[number]);
      expect(placeAlong(leg, 0)).toEqual(PORTS[from].at);
      expect(placeAlong(leg, milesOf(leg) + 5)).toEqual(PORTS[to].at);
    }
  });
});

describe('the weather', () => {
  it('counts days from 1 March 1825', () => {
    expect(dateOf(0).toISOString().slice(0, 10)).toBe('1825-03-01');
    expect(monthOf(31)).toBe(4);
  });

  it('is rougher in the far south than near the equator', () => {
    const storms = (lat: number) =>
      Array.from({ length: 3000 }, (_, day) => weatherAt(5, day, [lat, 0])).filter((w) => w.kind === 'storm')
        .length;
    expect(storms(-40)).toBeGreaterThan(storms(0) * 2);
  });
});
