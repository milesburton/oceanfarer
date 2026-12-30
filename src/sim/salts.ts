/** One number for each use of `hash`, so no two kinds of luck are linked. */
export const SALT = {
  wind: 11,
  storm: 12,
  damage: 13,
  overboard: 14,
  fever: 21,
  feverLength: 22,
  firstName: 31,
  lastName: 32,
  health: 33,
  reserves: 34,
  desert: 35,
  price: 41,
  hiring: 42,
  route: 51,
} as const;
