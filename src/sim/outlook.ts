import { daysFor } from './captain.ts';
import { MOST_RESERVES, RATIONS } from './crew.ts';
import { fitHands, loadOf } from './ship.ts';
import { isFood, isWater, servings } from './stores.ts';
import type { Voyage } from './types.ts';

/** What a captain would want to know at a glance. */
export interface Outlook {
  readonly load: number;
  readonly foodDays: number;
  readonly waterDays: number;
  readonly lemonDays: number;
  /** Days left to the next port at a usual pace. Nothing when in port. */
  readonly daysToGo?: number;
  readonly fit: number;
  readonly fever: number;
  readonly scurvy: number;
  readonly health: number;
  /** Days until the first of the crew has scurvy, without fresh food. */
  readonly scurvyIn: number;
}

export const outlookOf = (voyage: Voyage): Outlook => {
  const { crew, stores, passage } = voyage;
  const people = Math.max(1, crew.length);
  const ration = RATIONS[voyage.ration];
  return {
    load: loadOf(voyage),
    foodDays: Math.floor(servings(stores, isFood) / (people * ration)),
    waterDays: Math.floor(servings(stores, isWater) / (people * Math.max(0.75, ration))),
    lemonDays: Math.floor(servings(stores, (good) => good === 'lemons') / people),
    ...(passage ? { daysToGo: daysFor(Math.max(0, passage.miles - passage.sailed)) } : {}),
    fit: fitHands(voyage),
    fever: crew.filter((s) => s.fever > 0).length,
    scurvy: crew.filter((s) => s.reserves === 0).length,
    health: crew.reduce((sum, s) => sum + s.health, 0) / people,
    scurvyIn: crew.reduce((least, s) => Math.min(least, s.reserves), MOST_RESERVES),
  };
};
