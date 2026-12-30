/**
 * Stateless randomness: the same inputs always give the same number, so the
 * simulation needs no generator state and any tick can be replayed.
 */
export const hash = (...parts: readonly number[]): number => {
  const mixed = parts.reduce((h, part) => {
    const a = Math.imul(h ^ (part | 0), 0x9e3779b1);
    return Math.imul(a ^ (a >>> 15), 0x85ebca6b) ^ (a >>> 13);
  }, 0x1b873593);
  const b = Math.imul(mixed ^ (mixed >>> 16), 0xc2b2ae35);
  return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
};

export const pick = <T>(items: readonly T[], roll: number): T =>
  items[Math.min(items.length - 1, Math.floor(roll * items.length))] as T;

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Smooth noise between 0 and 1. */
export const noise = (seed: number, x: number, y: number): number => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smoothstep(0, 1, x - ix), smoothstep(0, 1, y - iy)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(hash(seed, ix, iy), hash(seed, ix + 1, iy), fx),
    mix(hash(seed, ix, iy + 1), hash(seed, ix + 1, iy + 1), fx),
    fy,
  );
};

export const fractal = (seed: number, x: number, y: number): number =>
  (noise(seed, x, y) * 4 + noise(seed + 1, x * 2, y * 2) * 2 + noise(seed + 2, x * 4, y * 4)) / 7;
