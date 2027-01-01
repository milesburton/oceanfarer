/** Captains to compare when tuning the game. */
import { CAREFUL, type Habits } from '../src/sim/captain.ts';

export const CAPTAINS = {
  careful: CAREFUL,
  // Takes what matters, but saves money on spares, specialists and repairs. Balance aims for 70-80% here.
  sensible: {
    ...CAREFUL,
    margin: 1.2,
    spareHands: 2,
    specialists: ['mate', 'carpenter', 'surgeon'],
    timber: 3,
    canvas: 4,
    medicine: 1,
    mendBelow: 65,
    fullLoad: 1,
    reserve: 3_000,
  },
  'no lemons': { ...CAREFUL, lemons: false },
  'no spares or repairs': { ...CAREFUL, timber: 0, canvas: 0, mendBelow: 0 },
  'little food and water': { ...CAREFUL, margin: 0.7 },
  overloaded: { ...CAREFUL, fullLoad: 1.35, reserve: 500 },
  careless: {
    margin: 0.95,
    lemons: false,
    specialists: [],
    spareHands: 0,
    timber: 0,
    canvas: 0,
    medicine: 0,
    mendBelow: 0,
    fullLoad: 1.35,
    reserve: 500,
    mindsWeather: false,
  },
} satisfies Readonly<Record<string, Habits>>;
