import { describe, expect, it } from 'vitest';
import { clamp, fractal, hash, pick } from '../src/sim/random.ts';
import { PALETTE, toRgb } from '../src/view/palette.ts';
import { SWELL_GLSL, seaHeight, swell } from '../src/view/swell.ts';

describe('the sea', () => {
  it('stays within its height and grows with the weather', () => {
    const tallest = (rough: number) =>
      Math.max(...Array.from({ length: 2000 }, (_, i) => Math.abs(swell(i * 1.7, i * 0.9, i * 0.3, rough))));
    expect(tallest(0)).toBeLessThanOrEqual(seaHeight(0));
    expect(tallest(1)).toBeGreaterThan(tallest(0) * 4);
  });

  it('gives the graphics card one sine for each wave', () => {
    expect(SWELL_GLSL.match(/sin\(/g)).toHaveLength(3);
  });
});

describe('the palette', () => {
  it('is short, valid and has no repeats', () => {
    expect(new Set(PALETTE).size).toBe(PALETTE.length);
    expect(PALETTE.length).toBeLessThanOrEqual(32);
    for (const hex of PALETTE) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(toRgb('#ff0080')).toEqual([1, 0, 128 / 255]);
  });
});

describe('randomness', () => {
  it('repeats exactly and stays in range', () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(1, 2, 4));
    expect(pick(['a', 'b'], 1)).toBe('b');
    expect(clamp(5, 0, 1)).toBe(1);
    const cloud = fractal(4, 1.5, 2.5);
    expect(cloud).toBeGreaterThanOrEqual(0);
    expect(cloud).toBeLessThanOrEqual(1);
  });
});
