/** Every colour the picture may use. The whole look comes from keeping this list short. */
export const PALETTE: readonly string[] = [
  // Sea, from deep to foam
  '#0d1b2e',
  '#12304a',
  '#174866',
  '#1f6580',
  '#2f8796',
  '#5aaeb0',
  '#9fd3c9',
  '#e8f4e6',
  // Storm greys
  '#1c222c',
  '#323c48',
  '#54616b',
  '#83908f',
  '#b4bdb4',
  // Timber
  '#2b1712',
  '#4a261a',
  '#6f3a22',
  '#96542c',
  '#bd7a40',
  '#dca566',
  // Sailcloth and sand
  '#f6ead0',
  '#e3cfa2',
  '#c4a878',
  '#a39a94',
  // Leaves
  '#1d3b2a',
  '#2f6239',
  '#5a9147',
  '#98bd5c',
  // Flags and roofs
  '#7d1f2b',
  '#b8393a',
  '#e0793e',
  '#27366b',
  '#4660a8',
];

/** Red, green and blue from 0 to 1. */
export const toRgb = (hex: string): readonly [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
