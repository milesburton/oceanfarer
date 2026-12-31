import { SHIPS } from '../content/ships.ts';
import { HELM_RATE, type Helm, type Orders, stepHelm, type Wind } from './helm.ts';
import { clamp } from './random.ts';
import { fitHands, has, loadOf } from './ship.ts';
import type { Voyage } from './types.ts';

export type HazardKind = 'storm' | 'rocks' | 'pirates';
export type Side = 'port' | 'starboard';
export type Outcome = 'clear' | 'towed' | 'sunk' | 'beaten' | 'escaped' | 'boarded' | 'paid';

/** What every hazard has. Distances are the world units of `helm.ts`; a merchant ship is about ten long. */
interface Scene {
  readonly step: number;
  readonly helm: Helm;
  readonly wind: Wind;
  readonly orders: Orders;
  /** The mate has the helm for this hazard. */
  readonly mate: boolean;
  /** Damage taken so far, on the same scale as the ship's condition. */
  readonly harm: { readonly hull: number; readonly sails: number };
  /** People lost so far. */
  readonly lost: number;
  readonly news: { readonly step: number; readonly text: string };
  readonly outcome?: Outcome;
}

/** One great sea: a long wave that rolls past the ship. */
export interface GreatSea {
  readonly towards: number;
  /** How far it still has to come. Below nothing, it has passed. */
  readonly away: number;
  readonly force: number;
}

export interface Rock {
  readonly x: number;
  readonly z: number;
  readonly size: number;
  /** Lies under the water, and catches only a ship that floats too deep. */
  readonly sunken: boolean;
}

export interface Shot {
  readonly step: number;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
}

export interface StormScene extends Scene {
  readonly kind: 'storm';
  readonly count: number;
  readonly sea: GreatSea;
}
export interface RocksScene extends Scene {
  readonly kind: 'rocks';
  readonly rocks: readonly Rock[];
  /** The last step she struck. */
  readonly struck: number;
}
export interface PiratesScene extends Scene {
  readonly kind: 'pirates';
  readonly foe: Helm;
  /** 100 is fresh. At nothing they give up. */
  readonly nerve: number;
  /** Steps until each side can fire. */
  readonly loading: Readonly<Record<Side, number>>;
  /** Steps they have been alongside. */
  readonly alongside: number;
  readonly shots: readonly Shot[];
}
export type Hazard = StormScene | RocksScene | PiratesScene;

/** What matters about the ship while a hazard lasts. */
export interface Fitness {
  readonly seed: number;
  readonly day: number;
  readonly load: number;
  /** Share of the people she needs. */
  readonly hands: number;
  readonly mate: boolean;
  readonly guns: number;
  readonly hull: number;
  readonly sails: number;
}

export const fitnessOf = (voyage: Voyage): Fitness => ({
  seed: voyage.seed,
  day: voyage.day,
  load: loadOf(voyage),
  hands: clamp(fitHands(voyage) / SHIPS[voyage.ship.kind].hands, 0.2, 1),
  mate: has(voyage, 'mate'),
  guns: SHIPS[voyage.ship.kind].guns,
  hull: voyage.ship.hull,
  sails: voyage.ship.sails,
});

/** Up the screen, away from the viewer. Every hazard starts out roughly this way. */
export const AHEAD = Math.PI;
export const seconds = (count: number): number => Math.round(count * HELM_RATE);

/** The angle from one heading to another, between -PI and PI. */
export const turnBetween = (from: number, to: number): number => {
  const turn = (to - from) % (2 * Math.PI);
  return turn > Math.PI ? turn - 2 * Math.PI : turn < -Math.PI ? turn + 2 * Math.PI : turn;
};
export const bearing = (from: Helm, to: Pick<Helm, 'x' | 'z'>): number =>
  Math.atan2(to.x - from.x, to.z - from.z);
export const gapBetween = (a: Pick<Helm, 'x' | 'z'>, b: Pick<Helm, 'x' | 'z'>): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export const freshScene = (wind: Wind, sail: number, text: string): Scene => ({
  step: 0,
  helm: { x: 0, z: 0, heading: AHEAD, speed: 2.5, rudder: 0, sail },
  wind,
  orders: { rudder: 0, sail },
  mate: false,
  harm: { hull: 0, sails: 0 },
  lost: 0,
  news: { step: 0, text },
});

/** Moves the ship. Torn sails pull less, and too few hands are slow at the ropes and wheel. */
export const underWay = (scene: Hazard, fit: Fitness): Helm =>
  stepHelm(scene.helm, scene.orders, scene.wind, fit.load, {
    hands: fit.hands,
    canvas: 0.35 + 0.65 * clamp((fit.sails - scene.harm.sails) / 70, 0, 1),
  });
