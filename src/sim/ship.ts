import { PORTS } from '../content/ports.ts';
import { SHIPS } from '../content/ships.ts';
import { loadDrag } from './helm.ts';
import { clamp, hash } from './random.ts';
import { SALT } from './salts.ts';
import { weight } from './stores.ts';
import type { Canvas, Part, Voyage } from './types.ts';
import type { Weather } from './weather.ts';

/** Past this she would sink at her moorings, so she may not sail. */
export const MOST_LOAD = 1.6;
/** Below this someone is too ill to work. */
export const FIT = 35;

/** Share of a safe load. Over 1 is overloaded. */
export const loadOf = (voyage: Voyage): number => weight(voyage.stores) / SHIPS[voyage.ship.kind].holds;

export const has = (voyage: Voyage, role: Voyage['crew'][number]['role']): boolean =>
  voyage.crew.some((s) => s.role === role && s.health >= FIT && s.fever === 0);

export const fitHands = (voyage: Voyage): number =>
  voyage.crew.filter((s) => s.health >= FIT && s.fever === 0).length;

const SPEED: Readonly<Record<Canvas, number>> = { easy: 0.72, plain: 1, press: 1.15 };
const STRAIN: Readonly<Record<Canvas, number>> = { easy: 0.5, plain: 1, press: 2 };

/** Miles made good in a day. Always more than nothing, so no ship is stuck for ever. */
export const milesToday = (voyage: Voyage, weather: Weather): number => {
  const { pace, hands } = SHIPS[voyage.ship.kind];
  const push = 0.15 + 1.1 * Math.min(0.75, weather.wind);
  const crew = clamp(fitHands(voyage) / hands, 0.1, 1) * (0.75 + 0.25 * clamp(voyage.morale / 50, 0, 1));
  const sails = 0.35 + 0.65 * clamp(voyage.ship.sails / 70, 0, 1);
  const course = has(voyage, 'mate') ? 1 : 0.88;
  const storm = weather.kind === 'storm' ? 0.5 : 1;
  const speed = SPEED[voyage.canvas] * push * weather.favour * crew * sails * course * storm;
  return Math.max(6, pace * speed * loadDrag(loadOf(voyage)));
};

export interface Wear {
  readonly hull: number;
  readonly sails: number;
}

/** A day's damage. Storms do most of it, and an overloaded ship suffers far more. */
export const wearToday = (voyage: Voyage, weather: Weather): Wear => {
  const strain = STRAIN[voyage.canvas];
  const over = Math.max(0, loadOf(voyage) - 1);
  const leaks = voyage.ship.hull < 40 ? 0.4 : 0;
  const hull = 0.12 + leaks + over * 1.2;
  const sails = 0.15 + 0.35 * weather.wind * strain;
  if (weather.kind !== 'storm') return { hull, sails };
  const luck = (n: number) => hash(voyage.seed, voyage.day, n, SALT.damage);
  // Low in the water, she cannot shake off a big sea.
  const swamped = luck(3) < over * 0.9 ? 30 + 80 * luck(4) : 0;
  return {
    hull: hull + (1.5 + 20 * luck(1) ** 2) * (0.7 + 0.3 * strain) * (1 + 5 * over) + swamped,
    sails: sails + (3 + 16 * luck(2) ** 2) * (0.3 + 0.7 * strain),
  };
};

export const worn = (voyage: Voyage, wear: Wear): Voyage['ship'] => ({
  ...voyage.ship,
  hull: clamp(voyage.ship.hull - wear.hull, 0, 100),
  sails: clamp(voyage.ship.sails - wear.sails, 0, 100),
});

export const SPARE = { hull: 'timber', sails: 'canvas' } as const;
/** How much one load of timber or bolt of canvas mends. */
export const mendsBy = (voyage: Voyage, part: Part): number =>
  has(voyage, part === 'hull' ? 'carpenter' : 'sailmaker') ? 8 : 4;
/** A shipwright's day of work. */
export const REFIT = 10;
export const refitCost = (voyage: Voyage): number =>
  Math.round(SHIPS[voyage.ship.kind].hands * 25 * PORTS[voyage.port].yard);
