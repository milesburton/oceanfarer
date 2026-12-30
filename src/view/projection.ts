import type { Place } from '../content/ports.ts';

/** Mercator, as on a sailor's chart: a steady compass course is a straight line. Units are degrees at the equator. */
export const northing = (lat: number): number =>
  (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

export interface Frame {
  readonly width: number;
  readonly height: number;
  /** Pixels for each degree of longitude. */
  readonly scale: number;
  /** The longitude and northing at the middle of the picture. */
  readonly middle: readonly [number, number];
}

export const project = (
  { width, height, scale, middle }: Frame,
  [lat, lon]: Place,
): readonly [number, number] => [
  width / 2 + (lon - middle[0]) * scale,
  height / 2 - (northing(lat) - middle[1]) * scale,
];

/** West, south, east and north of the voyage. */
const WORLD = [-44, -46, 122, 58] as const;

export interface Room {
  readonly width: number;
  readonly height: number;
  /** Space covered by panels at each side. */
  readonly left: number;
  readonly bottom: number;
  readonly top: number;
}

/** The whole voyage in the clear part of the screen, or a closer view that follows the ship. */
export const frameFor = ({ width, height, left, bottom, top }: Room, ship: Place, close: boolean): Frame => {
  const [west, south, east, north] = WORLD;
  const [clearWidth, clearHeight] = [Math.max(40, width - left), Math.max(40, height - bottom - top)];
  const whole = Math.min(clearWidth / (east - west), clearHeight / (northing(north) - northing(south)));
  const scale = close ? whole * 3.2 : whole;
  const aim: readonly [number, number] = close
    ? [ship[1], northing(ship[0])]
    : [(west + east) / 2, (northing(north) + northing(south)) / 2];
  return { width, height, scale, middle: [aim[0] - left / 2 / scale, aim[1] - (bottom - top) / 2 / scale] };
};
