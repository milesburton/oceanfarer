import { GOODS, type GoodId } from '../content/goods.ts';
import type { Batch } from './types.ts';

type Wanted = (good: GoodId) => boolean;

export const amountOf = (stores: readonly Batch[], good: GoodId): number =>
  stores.reduce((sum, batch) => sum + (batch.good === good ? batch.amount : 0), 0);

/** Part-used barrels count as whole ones, because goods are bought whole. */
export const wholeUnits = (stores: readonly Batch[], good: GoodId): number =>
  Math.ceil(amountOf(stores, good) - 1e-6);

export const servings = (stores: readonly Batch[], wanted: Wanted): number =>
  stores.reduce((sum, b) => sum + (wanted(b.good) ? b.amount * GOODS[b.good].serves : 0), 0);

export const weight = (stores: readonly Batch[]): number =>
  stores.reduce((sum, batch) => sum + batch.amount * GOODS[batch.good].tonnes, 0);

export const isFood = (good: GoodId): boolean => GOODS[good].kind === 'food';
export const isWater = (good: GoodId): boolean => GOODS[good].kind === 'water';

/** The day a batch starts to go off. A cook makes food keep a fifth longer, but cannot save water. */
export const goodUntil = ({ good, day }: Batch, cook: boolean): number =>
  day + GOODS[good].keeps * (cook && !isWater(good) ? 1.2 : 1);

export const addStores = (stores: readonly Batch[], batch: Batch): readonly Batch[] => {
  const same = stores.findIndex((b) => b.good === batch.good && b.day === batch.day);
  return same < 0
    ? [...stores, batch]
    : stores.map((b, i) => (i === same ? { ...b, amount: b.amount + batch.amount } : b));
};

const CRUMBS = 1e-6;

/** Takes an amount of one kind of good, oldest first. */
export const removeStores = (stores: readonly Batch[], good: GoodId, amount: number): readonly Batch[] => {
  let left = amount;
  return [...stores]
    .sort((a, b) => a.day - b.day)
    .map((batch) => {
      if (batch.good !== good) return batch;
      const taken = Math.min(batch.amount, left);
      left -= taken;
      return { ...batch, amount: batch.amount - taken };
    })
    .filter((batch) => batch.amount > CRUMBS);
};

export interface Meal {
  readonly stores: readonly Batch[];
  /** Share of what was wanted, from 0 to 1. */
  readonly share: number;
  readonly eaten: readonly Batch[];
}

/** Serves people for a day, using whatever will go off soonest. */
export const serve = (stores: readonly Batch[], wanted: Wanted, people: number): Meal => {
  let left = people;
  const eaten: Batch[] = [];
  const after = [...stores]
    .sort((a, b) => goodUntil(a, false) - goodUntil(b, false))
    .map((batch) => {
      if (!wanted(batch.good) || left <= CRUMBS) return batch;
      const { serves } = GOODS[batch.good];
      const amount = Math.min(batch.amount, left / serves);
      left -= amount * serves;
      eaten.push({ ...batch, amount });
      return { ...batch, amount: batch.amount - amount };
    })
    .filter((batch) => batch.amount > CRUMBS);
  return { stores: after, share: people > 0 ? 1 - Math.max(0, left) / people : 1, eaten };
};

/** Food past its time is thrown away, a seventh each day. Old water is kept, but makes people ill. */
export const spoil = (
  stores: readonly Batch[],
  day: number,
  cook: boolean,
): { readonly stores: readonly Batch[]; readonly lost: number } => {
  const gone = (batch: Batch): number =>
    isWater(batch.good) || day <= goodUntil(batch, cook)
      ? 0
      : Math.min(batch.amount, Math.max(0.25, batch.amount / 7));
  return {
    lost: stores.reduce((sum, batch) => sum + gone(batch), 0),
    stores: stores
      .map((batch) => ({ ...batch, amount: batch.amount - gone(batch) }))
      .filter((batch) => batch.amount > CRUMBS),
  };
};
