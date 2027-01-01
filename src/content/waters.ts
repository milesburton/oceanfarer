import type { Place } from './ports.ts';

/** Stretches of sea with something to tell. */
export type Water = 'north-atlantic' | 'west-africa' | 'southern-ocean' | 'malacca';

export const waterAt = ([lat, lon]: Place): Water | undefined => {
  if (lon > 94 && Math.abs(lat) < 8) return 'malacca';
  if (lon < 0 && Math.abs(lat) < 15) return 'west-africa';
  if (lat < -34) return 'southern-ocean';
  return lat > 28 && lon < 0 ? 'north-atlantic' : undefined;
};
