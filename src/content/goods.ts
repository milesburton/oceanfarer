/** Prices are in shillings, twenty to the pound. Numbers are tuned for play, not taken from price lists. */
export type GoodId =
  | 'salt-meat'
  | 'biscuit'
  | 'fresh-food'
  | 'lemons'
  | 'water'
  | 'timber'
  | 'canvas'
  | 'medicine'
  | 'cloth'
  | 'ironware';

export type GoodKind = 'food' | 'cure' | 'water' | 'spare' | 'medicine' | 'cargo';

export interface Good {
  readonly name: string;
  readonly unit: string;
  readonly kind: GoodKind;
  readonly tonnes: number;
  readonly price: number;
  /** How many people one unit serves for a day. */
  readonly serves: number;
  /** Days before it starts to go off. */
  readonly keeps: number;
  /** Prevents scurvy. */
  readonly fresh: boolean;
}

const ALWAYS = 100_000;
const good = (
  name: string,
  unit: string,
  kind: GoodKind,
  tonnes: number,
  price: number,
  serves = 0,
  keeps = ALWAYS,
  fresh = false,
): Good => ({ name, unit, kind, tonnes, price, serves, keeps, fresh });

export const GOODS: Readonly<Record<GoodId, Good>> = {
  'salt-meat': good('Salt meat', 'barrel', 'food', 0.15, 80, 100, 400),
  biscuit: good("Ship's biscuit", 'sack', 'food', 0.08, 40, 100, 240),
  'fresh-food': good('Fresh food', 'crate', 'food', 0.1, 30, 40, 12, true),
  lemons: good('Lemons', 'crate', 'cure', 0.04, 50, 100, 45, true),
  water: good('Water', 'cask', 'water', 0.5, 4, 100, 60),
  timber: good('Timber', 'load', 'spare', 0.4, 60),
  canvas: good('Canvas', 'bolt', 'spare', 0.05, 50),
  medicine: good('Medicine', 'chest', 'medicine', 0.02, 100, 40),
  cloth: good('Cloth', 'bale', 'cargo', 0.25, 240),
  ironware: good('Ironware', 'crate', 'cargo', 0.6, 120),
};

export const GOOD_IDS = Object.keys(GOODS) as readonly GoodId[];
