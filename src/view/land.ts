import rings from '../content/land.json' with { type: 'json' };
import type { Place } from '../content/ports.ts';

/** Land outlines: longitude and latitude in hundredths of a degree, one after the other. */
export const LAND: readonly (readonly number[])[] = rings;

const BOUNDS = LAND.map((ring) => {
  const [xs, ys] = [ring.filter((_, i) => i % 2 === 0), ring.filter((_, i) => i % 2 === 1)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
});

/** Whether a place is on land. */
export const isLand = ([lat, lon]: Place): boolean => {
  const [x, y] = [lon * 100, lat * 100];
  return LAND.reduce((within, ring, r) => {
    const [west, south, east, north] = BOUNDS[r] as readonly [number, number, number, number];
    if (x < west || x > east || y < south || y > north) return within;
    let odd = within;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [x1, y1, x2, y2] = [ring[i], ring[i + 1], ring[j], ring[j + 1]] as [
        number,
        number,
        number,
        number,
      ];
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) odd = !odd;
    }
    return odd;
  }, false);
};
