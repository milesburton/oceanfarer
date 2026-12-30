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
  | 'ironware'
  | 'wine'
  | 'salt'
  | 'sugar'
  | 'cinnamon'
  | 'pepper';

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
  /** Cargo only: how many a middling port takes before the price has halved. */
  readonly demand: number;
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
): Good => ({ name, unit, kind, tonnes, price, serves, keeps, fresh, demand: 1 });
const cargo = (name: string, unit: string, tonnes: number, price: number, demand: number): Good => ({
  ...good(name, unit, 'cargo', tonnes, price),
  demand,
});

export const GOODS: Readonly<Record<GoodId, Good>> = {
  'salt-meat': good('Salt meat', 'barrel', 'food', 0.15, 80, 100, 400),
  biscuit: good("Ship's biscuit", 'sack', 'food', 0.08, 40, 100, 240),
  'fresh-food': good('Fresh food', 'crate', 'food', 0.1, 30, 40, 12, true),
  lemons: good('Lemons', 'crate', 'cure', 0.04, 50, 100, 45, true),
  water: good('Water', 'cask', 'water', 0.5, 4, 100, 60),
  timber: good('Timber', 'load', 'spare', 0.4, 60),
  canvas: good('Canvas', 'bolt', 'spare', 0.05, 50),
  medicine: good('Medicine', 'chest', 'medicine', 0.02, 100, 40),
  cloth: cargo('Cloth', 'bale', 0.25, 240, 100),
  ironware: cargo('Ironware', 'crate', 0.6, 120, 140),
  wine: cargo('Madeira wine', 'pipe', 0.5, 500, 45),
  salt: cargo('Salt', 'sack', 0.1, 14, 300),
  sugar: cargo('Sugar', 'bag', 0.1, 50, 200),
  cinnamon: cargo('Cinnamon', 'bale', 0.04, 200, 60),
  pepper: cargo('Pepper', 'bag', 0.06, 60, 250),
};

/** New goods go last: prices are drawn by place in this list, and saved voyages rely on them. */
export const GOOD_IDS = Object.keys(GOODS) as readonly GoodId[];
export const CARGO = GOOD_IDS.filter((good) => GOODS[good].kind === 'cargo');
