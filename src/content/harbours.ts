import type { PortId } from './ports.ts';
import type { ShipKind } from './ships.ts';

/** A rise in the land. `flat` is the share of it that is level on top. */
export interface Hill {
  readonly at: Spot;
  readonly size: Spot;
  readonly height: number;
  readonly flat?: number;
}
/** East-west then north-south. The ship lies at 0, 0 and the land is to the north, so below -5. */
export type Spot = readonly [number, number];

/** A row of houses from one spot to another. */
export interface Street {
  readonly from: Spot;
  readonly to: Spot;
  readonly houses: number;
  readonly walls: string;
  readonly roof: string;
}
/** A model from the art pack: name, place, height above the ground, turn and size. */
export type Prop = readonly [string, number, number, number, number, number];

export interface Harbour {
  readonly soil: { readonly shore: string; readonly low: string; readonly high: string };
  readonly hills: readonly Hill[];
  /** Rivers and bays, cut out of the land. */
  readonly water: readonly { readonly at: Spot; readonly size: Spot }[];
  readonly quay: Spot;
  readonly streets: readonly Street[];
  readonly woods: { readonly kind: 'palm' | 'round'; readonly count: number };
  readonly props: readonly Prop[];
  readonly moored: readonly (readonly [ShipKind, number, number, number])[];
  /** What is true to the place. Everything else in the scene is invented. */
  readonly truth: string;
  readonly source: string;
}

const WHITE = '#f6ead0';
const CREAM = '#e3cfa2';
const TILE = '#c8643a';
const SLATE = '#54616b';
const THATCH = '#c4a878';
const wiki = (page: string): string => `https://en.wikipedia.org/wiki/${page}`;
const GREEN = { shore: '#c4a878', low: '#46a067', high: '#2b6a45' };

const wall = (from: number, to: number, z: number): readonly Prop[] =>
  Array.from({ length: Math.floor((to - from) / 2.8) + 1 }, (_, i) => [
    'castle-wall',
    from + i * 2.8,
    z,
    0,
    Math.PI / 2,
    1,
  ]);
const CARGO_ASHORE: readonly Prop[] = [
  ['crate', -3.5, -4.6, 0, 0.3, 1],
  ['crate', -2.4, -5, 0, 0.9, 1],
  ['barrel', 1, -4.8, 0, 0, 1],
  ['barrel', 1.9, -4.5, 0, 0, 1],
];

export const HARBOURS: Readonly<Record<PortId, Harbour>> = {
  portsmouth: {
    soil: { shore: '#a39a94', low: '#46a067', high: '#46a067' },
    hills: [],
    water: [{ at: [-34, -16], size: [16, 30] }],
    quay: [-9.6, 7.2],
    streets: [
      { from: [-12, -15], to: [14, -15], houses: 10, walls: '#96542c', roof: SLATE },
      { from: [-12, -20], to: [14, -20], houses: 9, walls: '#b8693f', roof: SLATE },
      { from: [-12, -25], to: [14, -25], houses: 10, walls: '#96542c', roof: '#7d3a2b' },
    ],
    woods: { kind: 'round', count: 26 },
    props: [
      ['tower-complete-small', -13.5, -9, -0.3, 0, 1.3],
      ...wall(-10, 5, -9.5),
      ['tower-complete-small', 9.5, -9.5, -0.3, 0, 1.15],
      ...CARGO_ASHORE,
    ],
    moored: [['brig', -19, 1, 0.9]],
    truth: 'The Round Tower and the Square Tower, joined by a line of ramparts',
    source: wiki('Round_Tower_(Portsmouth)'),
  },
  funchal: {
    soil: { ...GREEN, high: '#2b6a45' },
    hills: [
      { at: [-24, -30], size: [20, 24], height: 15 },
      { at: [2, -40], size: [30, 24], height: 19 },
      { at: [22, -26], size: [14, 18], height: 10 },
    ],
    water: [],
    quay: [-4.8, 4.8],
    streets: [
      { from: [-11, -9.5], to: [11, -9.5], houses: 8, walls: WHITE, roof: TILE },
      { from: [-12, -14], to: [9, -14], houses: 7, walls: WHITE, roof: TILE },
      { from: [-15, -19], to: [8, -20], houses: 6, walls: CREAM, roof: TILE },
      { from: [-10, -25], to: [4, -26], houses: 4, walls: WHITE, roof: TILE },
    ],
    woods: { kind: 'round', count: 46 },
    props: [['tower-complete-small', 13, -8.5, 0, 0, 1], ...CARGO_ASHORE],
    moored: [],
    truth: 'The town climbs the slopes of a valley shaped like an amphitheatre',
    source: wiki('Funchal'),
  },
  praia: {
    soil: { shore: '#e3cfa2', low: '#c4a878', high: '#bd7a40' },
    hills: [
      { at: [-5, -20], size: [17, 11], height: 5, flat: 0.72 },
      { at: [22, -30], size: [14, 12], height: 6, flat: 0.6 },
      { at: [-32, -34], size: [16, 14], height: 7, flat: 0.5 },
    ],
    water: [],
    quay: [-2.4, 2.4],
    streets: [
      { from: [-15, -17], to: [4, -17], houses: 7, walls: WHITE, roof: TILE },
      { from: [-14, -22], to: [3, -22], houses: 6, walls: CREAM, roof: TILE },
    ],
    woods: { kind: 'palm', count: 7 },
    props: [['rocks-b', 13, -4, -1.4, 0.4, 1], ...CARGO_ASHORE.slice(1, 3)],
    moored: [],
    truth: 'The town stands on a plateau above the shore',
    source: wiki('Praia'),
  },
  freetown: {
    soil: { ...GREEN, shore: '#e3cfa2' },
    hills: [
      { at: [-4, -21], size: [10, 8], height: 4, flat: 0.3 },
      { at: [-24, -32], size: [20, 18], height: 11 },
      { at: [4, -42], size: [24, 18], height: 14 },
      { at: [26, -30], size: [16, 16], height: 9 },
    ],
    water: [],
    quay: [-4.8, 2.4],
    streets: [
      { from: [-13, -9.5], to: [12, -9.5], houses: 8, walls: '#bd7a40', roof: THATCH },
      { from: [-13, -13.5], to: [12, -13.5], houses: 7, walls: CREAM, roof: THATCH },
    ],
    woods: { kind: 'round', count: 80 },
    props: [['palm-detailed-straight', 14, -7.5, 0, 2, 1.3], ...CARGO_ASHORE],
    moored: [],
    truth: 'Wooded hills behind the town, with Tower Hill in its middle',
    source: wiki('Geography_of_Sierra_Leone'),
  },
  'cape-town': {
    soil: { shore: '#e3cfa2', low: '#46a067', high: '#2b6a45' },
    hills: [
      { at: [-12, -35], size: [17, 9], height: 9.5, flat: 0.66 },
      { at: [7, -34], size: [9, 9], height: 10 },
      { at: [-34, -25], size: [8, 9], height: 7.5 },
    ],
    water: [],
    quay: [-4.8, 4.8],
    streets: [
      { from: [-14, -9.5], to: [12, -9.5], houses: 9, walls: WHITE, roof: THATCH },
      { from: [-13, -14], to: [11, -14], houses: 8, walls: WHITE, roof: THATCH },
      { from: [-10, -18.5], to: [8, -18.5], houses: 5, walls: WHITE, roof: THATCH },
    ],
    woods: { kind: 'round', count: 18 },
    props: CARGO_ASHORE,
    moored: [['ship', -18, 1, 0.9]],
    truth: "Table Mountain, flat on top, between Devil's Peak to the east and Lion's Head to the west",
    source: wiki('Table_Mountain'),
  },
  'port-louis': {
    soil: GREEN,
    hills: [
      { at: [-28, -30], size: [14, 16], height: 9 },
      { at: [-9, -37], size: [13, 15], height: 11 },
      { at: [-9, -37], size: [3.2, 3.2], height: 4.5 },
      { at: [10, -38], size: [13, 14], height: 13 },
      { at: [28, -30], size: [12, 14], height: 9 },
    ],
    water: [],
    quay: [-7.2, 7.2],
    streets: [
      { from: [-12, -9.5], to: [12, -9.5], houses: 8, walls: CREAM, roof: SLATE },
      { from: [-12, -14], to: [12, -14], houses: 8, walls: WHITE, roof: SLATE },
    ],
    woods: { kind: 'round', count: 52 },
    props: [
      ['palm-detailed-bend', -15, -8, 0, 1, 1.2],
      ['palm-detailed-straight', 15, -8, 0, 2, 1.3],
      ...CARGO_ASHORE,
    ],
    moored: [['brig', -17, 1, 2.2]],
    truth: 'Mountains behind the town, one of them, Le Pouce, shaped like a thumb',
    source: wiki('Le_Pouce'),
  },
  galle: {
    soil: GREEN,
    hills: [{ at: [-4, -15], size: [17, 9], height: 1.2, flat: 0.8 }],
    water: [
      { at: [-36, -14], size: [18, 20] },
      { at: [30, -18], size: [15, 12] },
    ],
    quay: [-2.4, 4.8],
    streets: [
      { from: [-13, -14], to: [7, -14], houses: 7, walls: WHITE, roof: TILE },
      { from: [-13, -18.5], to: [7, -18.5], houses: 7, walls: CREAM, roof: TILE },
    ],
    woods: { kind: 'palm', count: 30 },
    props: [
      ...wall(-15, 9, -10),
      ['tower-complete-small', -18, -10, 0, 0, 0.9],
      ['rocks-a', -16, -3, -1.2, 1, 1],
      ['rocks-c', -19, 2, -1.2, 2, 1],
      ...CARGO_ASHORE.slice(1),
    ],
    moored: [],
    truth: 'Dutch ramparts right round a headland, with rows of low houses inside and rocks in the bay',
    source: wiki('Galle_Fort'),
  },
  penang: {
    soil: { ...GREEN, shore: '#e3cfa2' },
    hills: [
      { at: [-22, -42], size: [26, 16], height: 12 },
      { at: [8, -46], size: [24, 16], height: 10 },
    ],
    water: [],
    quay: [-4.8, 2.4],
    streets: [
      { from: [6, -10], to: [20, -10], houses: 5, walls: WHITE, roof: TILE },
      { from: [-14, -19], to: [18, -19], houses: 9, walls: THATCH, roof: '#96542c' },
    ],
    woods: { kind: 'palm', count: 34 },
    props: [
      ...wall(-14, -3, -9),
      ...wall(-14, -3, -15),
      ['tower-complete-small', -16.5, -12, 0, 0, 0.8],
      ['tower-complete-small', 0, -12, 0, 0, 0.8],
      ...CARGO_ASHORE.slice(0, 2),
    ],
    moored: [['brig', -18, 2, 1.1]],
    truth: 'Fort Cornwallis, rebuilt in brick and stone by 1810, and forested hills inland',
    source: wiki('Fort_Cornwallis'),
  },
  singapore: {
    soil: { ...GREEN, shore: '#e3cfa2' },
    hills: [{ at: [6, -27], size: [13, 11], height: 5, flat: 0.25 }],
    water: [
      { at: [-15, -10], size: [5, 13] },
      { at: [-18, -25], size: [6, 9] },
      { at: [-24, -36], size: [7, 9] },
    ],
    quay: [-4.8, 4.8],
    streets: [
      { from: [-7, -10], to: [14, -10], houses: 7, walls: THATCH, roof: '#96542c' },
      { from: [-7, -14.5], to: [14, -14.5], houses: 6, walls: CREAM, roof: TILE },
      { from: [5, -27], to: [7, -27], houses: 1, walls: '#bd7a40', roof: THATCH },
      { from: [-28, -14], to: [-26, -22], houses: 3, walls: THATCH, roof: '#96542c' },
    ],
    woods: { kind: 'palm', count: 44 },
    props: [
      ['boat-row-large', -14.5, -9, -0.9, 0.3, 1],
      ['boat-row-small', -15.5, -13, -0.9, 0.1, 1],
      ...CARGO_ASHORE,
    ],
    moored: [
      ['brig', -19, 3, 0.9],
      ['ship', 20, 6, 2.3],
    ],
    truth: 'The river mouth, and the low hill where Raffles had a wooden bungalow built by 1823',
    source: wiki('Fort_Canning_Hill'),
  },
};
