import type { GoodId } from './goods.ts';

export type PortId =
  | 'portsmouth'
  | 'funchal'
  | 'praia'
  | 'freetown'
  | 'cape-town'
  | 'port-louis'
  | 'galle'
  | 'penang'
  | 'singapore';

/** Latitude then longitude, in degrees. North and east are positive. */
export type Place = readonly [number, number];

export interface Port {
  readonly name: string;
  readonly at: Place;
  /** Price compared with the usual one. Invented, but shaped by the trades in `notes.ts`. */
  readonly prices: Partial<Readonly<Record<GoodId, number>>>;
  /** Cargo on sale here. Every port buys all kinds and sells ship's stores. */
  readonly offers: readonly GoodId[];
  /** How much its merchants can take, compared with a middling port. */
  readonly size: number;
  /** What its shipwrights charge, compared with Portsmouth. */
  readonly yard: number;
}

export const PORTS: Readonly<Record<PortId, Port>> = {
  portsmouth: {
    name: 'Portsmouth',
    at: [50.8, -1.1],
    prices: { wine: 1.1, sugar: 1.6, cinnamon: 1.7, pepper: 1.6 },
    offers: ['cloth', 'ironware'],
    size: 2,
    yard: 1,
  },
  funchal: {
    name: 'Funchal, Madeira',
    at: [32.65, -16.9],
    prices: { lemons: 0.7, timber: 1.2, cloth: 1.2, ironware: 1.2, wine: 0.75, sugar: 1.4 },
    offers: ['wine'],
    size: 0.4,
    yard: 1.2,
  },
  praia: {
    name: 'Praia, Cape Verde',
    at: [14.9, -23.5],
    prices: { water: 2, timber: 1.6, canvas: 1.5, cloth: 1.3, ironware: 1.25, salt: 0.7, sugar: 1.4 },
    offers: ['salt'],
    size: 0.3,
    yard: 1.6,
  },
  freetown: {
    name: 'Freetown',
    at: [8.5, -13.25],
    prices: { timber: 0.6, canvas: 1.5, cloth: 1.45, ironware: 1.45, wine: 1.1, salt: 1.3, sugar: 1.4 },
    offers: [],
    size: 0.5,
    yard: 1.1,
  },
  'cape-town': {
    name: 'Cape Town',
    at: [-33.9, 18.4],
    prices: { 'fresh-food': 0.8, cloth: 1.6, ironware: 1.6, wine: 0.8, salt: 1.1, sugar: 1.2 },
    offers: [],
    size: 1,
    yard: 1,
  },
  'port-louis': {
    name: 'Port Louis, Mauritius',
    at: [-20.15, 57.5],
    prices: { cloth: 1.75, ironware: 1.8, wine: 1.25, salt: 1.3, sugar: 0.9 },
    offers: ['sugar'],
    size: 0.8,
    yard: 1,
  },
  galle: {
    name: 'Galle, Ceylon',
    at: [6.03, 80.2],
    prices: { 'fresh-food': 0.8, cloth: 1.8, ironware: 1.75, wine: 1.35, sugar: 0.9, cinnamon: 0.9 },
    offers: ['cinnamon'],
    size: 0.6,
    yard: 1.1,
  },
  penang: {
    name: 'Penang',
    at: [5.4, 100.35],
    prices: {
      timber: 0.8,
      cloth: 1.9,
      ironware: 1.85,
      wine: 1.4,
      salt: 1.3,
      sugar: 0.85,
      cinnamon: 0.9,
      pepper: 0.8,
    },
    offers: ['pepper'],
    size: 0.9,
    yard: 0.9,
  },
  singapore: {
    name: 'Singapore',
    at: [1.28, 103.85],
    prices: { cloth: 2.1, ironware: 2.1, wine: 1.5, salt: 1.4, sugar: 0.8, cinnamon: 0.9, pepper: 1.15 },
    offers: [],
    size: 1.8,
    yard: 1,
  },
};

export interface Leg {
  readonly from: PortId;
  readonly to: PortId;
  /** Turning points between the two ports, to keep clear of land. */
  readonly by: readonly Place[];
}

/** Every leg heads east, so a voyage always ends. */
export const LEGS: readonly Leg[] = [
  {
    from: 'portsmouth',
    to: 'funchal',
    by: [
      [50.5, -0.95],
      [48.9, -5.6],
      [43, -11],
    ],
  },
  {
    from: 'portsmouth',
    to: 'praia',
    by: [
      [50.5, -0.95],
      [48.9, -5.6],
      [43, -11],
      [28, -19],
    ],
  },
  { from: 'funchal', to: 'praia', by: [[28, -19]] },
  {
    from: 'funchal',
    to: 'freetown',
    by: [
      [28, -19],
      [15, -19],
      [9, -15],
    ],
  },
  {
    from: 'funchal',
    to: 'cape-town',
    by: [
      [28, -19],
      [16, -27],
      [0, -27],
      [-20, -28],
      [-35, -8],
      [-33.9, 18.1],
    ],
  },
  { from: 'praia', to: 'freetown', by: [[9, -16]] },
  {
    from: 'praia',
    to: 'cape-town',
    by: [
      [0, -26],
      [-20, -28],
      [-35, -8],
      [-33.9, 18.1],
    ],
  },
  {
    from: 'freetown',
    to: 'cape-town',
    by: [
      [-2, -20],
      [-22, -26],
      [-35, -8],
      [-33.9, 18.1],
    ],
  },
  {
    from: 'cape-town',
    to: 'port-louis',
    by: [
      [-33.95, 18.2],
      [-35.2, 18.6],
      [-37, 45],
      [-25, 58],
      [-20.4, 57.1],
    ],
  },
  {
    from: 'cape-town',
    to: 'singapore',
    by: [
      [-33.95, 18.2],
      [-35.2, 18.6],
      [-38, 75],
      [-15, 103],
      [-6.6, 104.6],
      [-5.6, 106.3],
      [-3, 107.3],
      [1.2, 104.8],
    ],
  },
  {
    from: 'port-louis',
    to: 'galle',
    by: [
      [-19.7, 57.4],
      [-5, 74],
    ],
  },
  {
    from: 'port-louis',
    to: 'penang',
    by: [
      [-5, 84],
      [6.4, 94.5],
      [6, 98],
    ],
  },
  {
    from: 'galle',
    to: 'penang',
    by: [
      [5.4, 81],
      [6.4, 94.5],
      [6, 98],
    ],
  },
  {
    from: 'galle',
    to: 'singapore',
    by: [
      [5.4, 81],
      [6.4, 94.5],
      [5.6, 98.3],
      [2.7, 101],
      [1.2, 103.3],
    ],
  },
  {
    from: 'penang',
    to: 'singapore',
    by: [
      [4, 100.2],
      [2.7, 101],
      [1.2, 103.3],
    ],
  },
];
