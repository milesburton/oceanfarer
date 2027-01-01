import type { Place } from '../content/ports.ts';
import { clamp, hash, noise } from './random.ts';
import { SALT } from './salts.ts';

export interface Weather {
  /** 0 is a flat calm, 1 is a gale. */
  readonly wind: number;
  /** How much the season helps or hinders: 1 is neither. */
  readonly favour: number;
  readonly kind: 'calm' | 'fair' | 'storm';
}

const START = Date.UTC(1825, 2, 1);
export const dateOf = (day: number): Date => new Date(START + day * 86_400_000);
/** 1 is January. */
export const monthOf = (day: number): number => dateOf(day).getUTCMonth() + 1;

interface Region {
  readonly wind: number;
  readonly favour: number;
  readonly storms: number;
}

/** The great wind belts, much simplified. */
export const regionOf = ([lat, lon]: Place, month: number): Region => {
  if (lon > 50 && lat > -8) {
    if (month >= 6 && month <= 9) return { wind: 1.15, favour: 1.1, storms: 1.6 };
    if (month >= 11 || month <= 2) return { wind: 0.9, favour: 0.8, storms: 0.6 };
    return { wind: 0.85, favour: 1, storms: 1 };
  }
  if (Math.abs(lat) < 5) return { wind: 0.65, favour: 1, storms: 0.7 };
  if (lat < -33) return { wind: 1.2, favour: 1.1, storms: 1.8 };
  if (lat > 40) return { wind: 1.05, favour: 0.95, storms: 1.3 };
  return { wind: 1, favour: 1.05, storms: 0.6 };
};

/** Today's weather. It can be seen in the morning, so a captain may act on it. */
export const weatherAt = (seed: number, day: number, place: Place): Weather => {
  const { wind: strength, favour, storms } = regionOf(place, monthOf(day));
  // Good and bad spells last some weeks, so no passage can be counted on to take its usual time.
  const spell = 0.55 + 0.9 * noise(seed + SALT.spell, day / 18, 0.5);
  const wind = clamp(noise(seed + SALT.wind, day / 3, 0.5) * strength * spell, 0, 1);
  const storm = wind > 0.55 && hash(seed, day, SALT.storm) < 0.13 * storms;
  return {
    wind: storm ? Math.max(0.85, wind) : wind,
    favour,
    kind: storm ? 'storm' : wind < 0.18 ? 'calm' : 'fair',
  };
};
