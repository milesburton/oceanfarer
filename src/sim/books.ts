import type { Battering, Books, Spending, Voyage } from './types.ts';

export const NEW_BOOKS: Books = {
  sales: 0,
  cargo: 0,
  stores: 0,
  wages: 0,
  repairs: 0,
  lodging: 0,
  pirates: 0,
  atSea: 0,
  hull: {},
};

const withBooks = (voyage: Voyage, change: (books: Books) => Partial<Books>): Voyage => {
  const { books } = voyage.tally;
  // Voyages saved before there were books have none, and go without.
  return books ? { ...voyage, tally: { ...voyage.tally, books: { ...books, ...change(books) } } } : voyage;
};

/** Writes down money spent, or taken in sales. */
export const booked = (voyage: Voyage, on: Spending, shillings: number): Voyage =>
  withBooks(voyage, (books) => ({ [on]: books[on] + shillings }));

/** Writes down what has just been taken out of the hull, and by what. */
export const battered = (voyage: Voyage, by: Battering, before: number): Voyage =>
  withBooks(voyage, ({ hull }) => ({
    hull: { ...hull, [by]: (hull[by] ?? 0) + Math.max(0, before - voyage.ship.hull) },
  }));

export const dayAtSea = (voyage: Voyage): Voyage => withBooks(voyage, ({ atSea }) => ({ atSea: atSea + 1 }));
