export type ShipKind = 'brig' | 'ship' | 'indiaman';

export interface ShipClass {
  readonly name: string;
  readonly model: string;
  readonly price: number;
  /** Tonnes she carries safely. */
  readonly holds: number;
  /** People needed to work her well. */
  readonly hands: number;
  readonly berths: number;
  /** Nautical miles in a very good day, lightly laden. */
  readonly pace: number;
  /** Guns on each side. Invented, like the prices. */
  readonly guns: number;
}

export const SHIPS: Readonly<Record<ShipKind, ShipClass>> = {
  brig: {
    name: 'Small brig',
    model: 'ship-small',
    price: 18_000,
    holds: 55,
    hands: 10,
    berths: 16,
    pace: 170,
    guns: 4,
  },
  ship: {
    name: 'Merchant ship',
    model: 'ship-medium',
    price: 32_000,
    holds: 95,
    hands: 16,
    berths: 26,
    pace: 160,
    guns: 6,
  },
  indiaman: {
    name: 'Large merchantman',
    model: 'ship-large',
    price: 50_000,
    holds: 165,
    hands: 26,
    berths: 40,
    pace: 150,
    guns: 10,
  },
};

export type Role = 'sailor' | 'mate' | 'carpenter' | 'sailmaker' | 'surgeon' | 'cook';

export interface Trade {
  readonly name: string;
  /** Shillings a month, from a pay list for East Indiamen (see `reference/trade` in the docs). */
  readonly wage: number;
  readonly use: string;
}

export const ROLES: Readonly<Record<Role, Trade>> = {
  sailor: { name: 'Sailor', wage: 45, use: 'Works the ship' },
  mate: { name: 'Mate', wage: 100, use: 'Keeps her on course, so no miles are wasted' },
  carpenter: { name: 'Carpenter', wage: 90, use: 'Mends twice as much hull with each load of timber' },
  sailmaker: { name: 'Sailmaker', wage: 50, use: 'Mends twice as much sail with each bolt of canvas' },
  surgeon: { name: 'Surgeon', wage: 100, use: 'Helps the sick recover' },
  cook: { name: 'Cook', wage: 50, use: 'Makes food keep longer and lifts spirits' },
};

/** Made-up names. */
export const FIRST_NAMES = [
  'Thomas',
  'William',
  'John',
  'Samuel',
  'Isaac',
  'Daniel',
  'Peter',
  'Joseph',
  'Henry',
  'Ali',
  'Manuel',
  'Kofi',
  'Hans',
  'Antonio',
  'Ibrahim',
  'George',
] as const;
export const LAST_NAMES = [
  'Pascoe',
  'Hart',
  'Reed',
  'Marsh',
  'Tully',
  'Finch',
  'Vane',
  'Osei',
  'Larsen',
  'Silva',
  'Rahman',
  'Cole',
  'Budd',
  'Penrose',
  'Quick',
  'Moss',
] as const;
