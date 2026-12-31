import { type Place, PORTS } from '../content/ports.ts';
import { findLeg, placeAlong } from './route.ts';
import type { Voyage } from './types.ts';
import { type Weather, weatherAt } from './weather.ts';

export const placeOf = (voyage: Voyage): Place => {
  const leg = voyage.passage && findLeg(voyage.port, voyage.passage.to);
  return leg && voyage.passage ? placeAlong(leg, voyage.passage.sailed) : PORTS[voyage.port].at;
};

export const weatherToday = (voyage: Voyage): Weather => weatherAt(voyage.seed, voyage.day, placeOf(voyage));
