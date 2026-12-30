import type { Voyage } from './types.ts';

const KEEP = 120;

/** Newest first. */
export const withLog = (voyage: Voyage, text: string, why?: string): Voyage => ({
  ...voyage,
  log: [{ day: voyage.day, text, ...(why ? { why } : {}) }, ...voyage.log].slice(0, KEEP),
});
