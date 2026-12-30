import { LEGS, type Leg, type Place, PORTS, type PortId } from '../content/ports.ts';

const RADIANS = Math.PI / 180;
const EARTH = 3440.065;

/** Nautical miles between two places over the curve of the earth. */
export const milesBetween = ([lat1, lon1]: Place, [lat2, lon2]: Place): number => {
  const half = (a: number, b: number) => Math.sin(((b - a) * RADIANS) / 2) ** 2;
  const h = half(lat1, lat2) + Math.cos(lat1 * RADIANS) * Math.cos(lat2 * RADIANS) * half(lon1, lon2);
  return 2 * EARTH * Math.asin(Math.sqrt(h));
};

export const legsFrom = (port: PortId): readonly Leg[] => LEGS.filter((leg) => leg.from === port);
export const findLeg = (from: PortId, to: PortId): Leg | undefined =>
  LEGS.find((leg) => leg.from === from && leg.to === to);

export const trackOf = (leg: Leg): readonly Place[] => [PORTS[leg.from].at, ...leg.by, PORTS[leg.to].at];

export const milesOf = (leg: Leg): number => {
  const track = trackOf(leg);
  return track.slice(1).reduce((sum, place, i) => sum + milesBetween(track[i] as Place, place), 0);
};

/** Where the ship is after some miles of a leg. */
export const placeAlong = (leg: Leg, sailed: number): Place => {
  const track = trackOf(leg);
  let left = sailed;
  for (const [i, next] of track.slice(1).entries()) {
    const last = track[i] as Place;
    const length = milesBetween(last, next);
    if (left <= length) {
      const t = length > 0 ? Math.max(0, left) / length : 0;
      return [last[0] + (next[0] - last[0]) * t, last[1] + (next[1] - last[1]) * t];
    }
    left -= length;
  }
  return track.at(-1) as Place;
};

/** Fewest miles from a port to Singapore. Every leg heads east, so this cannot loop. */
export const milesHome = (port: PortId): number =>
  port === 'singapore' ? 0 : Math.min(...legsFrom(port).map((leg) => milesOf(leg) + milesHome(leg.to)));
