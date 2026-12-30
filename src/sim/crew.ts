import { FIRST_NAMES, LAST_NAMES, ROLES, type Role } from '../content/ships.ts';
import { clamp, hash, pick } from './random.ts';
import { SALT } from './salts.ts';
import type { Cause, Ration, Sailor, Voyage } from './types.ts';

/** Two months: within the one to three that scurvy takes to show. */
export const MOST_RESERVES = 60;
export const RATIONS: Readonly<Record<Ration, number>> = { full: 1, short: 0.75, half: 0.5 };

export const recruit = (seed: number, id: number, role: Role): Sailor => ({
  id,
  name: `${pick(FIRST_NAMES, hash(seed, id, SALT.firstName))} ${pick(LAST_NAMES, hash(seed, id, SALT.lastName))}`,
  role,
  health: Math.round(75 + 25 * hash(seed, id, SALT.health)),
  reserves: Math.round(35 + 25 * hash(seed, id, SALT.reserves)),
  fever: 0,
  unpaid: 0,
});

export const wagesOwed = (crew: readonly Sailor[]): number =>
  crew.reduce((sum, s) => sum + Math.round((ROLES[s.role].wage * s.unpaid) / 30), 0);

export interface Conditions {
  readonly seed: number;
  readonly day: number;
  /** Share of a full ration eaten. */
  readonly fed: number;
  readonly watered: number;
  /** Fresh food or lemons were served. */
  readonly fresh: boolean;
  readonly foulWater: boolean;
  readonly surgeon: boolean;
  readonly medicine: boolean;
  readonly inPort: boolean;
}

export interface Fate {
  readonly sailor: Sailor;
  readonly died?: Cause;
}

const hungerHarm = (fed: number): number => (fed >= 0.95 ? 0 : fed >= 0.7 ? 0.2 : 0.2 + (0.7 - fed) * 7);
const feverHarm = ({ surgeon, medicine }: Conditions): number =>
  5 - (surgeon ? 1.5 : 0) - (medicine ? 1.5 : 0) - (surgeon && medicine ? 0.5 : 0);

/** One person's day: what they ate, drank and caught, and what it did to them. */
export const liveADay = (sailor: Sailor, now: Conditions): Fate => {
  const roll = (salt: number) => hash(now.seed, now.day, sailor.id, salt);
  const reserves = clamp(sailor.reserves + (now.inPort ? 8 : now.fresh ? 6 : -1), 0, MOST_RESERVES);
  const risk = 0.0015 + (now.foulWater ? 0.012 : 0) + (sailor.health < 50 ? 0.004 : 0);
  const caught = sailor.fever === 0 && roll(SALT.fever) < risk;
  const fever = caught ? 6 + Math.floor(roll(SALT.feverLength) * 8) : Math.max(0, sailor.fever - 1);
  const harm = {
    thirst: Math.max(0, 0.75 - now.watered) * 32,
    hunger: hungerHarm(now.fed),
    fever: fever > 0 ? feverHarm(now) : 0,
    scurvy: reserves === 0 ? 1.6 : 0,
  };
  const total = harm.thirst + harm.hunger + harm.fever + harm.scurvy;
  const heals = total > 0 ? 0 : now.inPort ? 5 : 1.2;
  const health = clamp(sailor.health - total + heals, 0, 100);
  const after = { ...sailor, reserves, fever, health, unpaid: sailor.unpaid + 1 };
  const worst = (Object.keys(harm) as readonly (keyof typeof harm)[]).reduce((a, b) =>
    harm[b] > harm[a] ? b : a,
  );
  return health > 0 ? { sailor: after } : { sailor: after, died: worst };
};

/** Where spirits are heading. They move towards this a little each day. */
export const moraleTarget = (voyage: Voyage, fed: number, kindsOfFood: number, cook: boolean): number => {
  const months = Math.max(0, ...voyage.crew.map((s) => s.unpaid)) / 30;
  const sick = voyage.crew.filter((s) => s.fever > 0 || s.reserves === 0).length;
  return clamp(
    72 -
      (1 - fed) * 70 -
      (kindsOfFood < 2 ? 6 : 0) +
      (cook ? 8 : 0) -
      Math.max(0, months - 2) * 8 -
      (40 * sick) / Math.max(1, voyage.crew.length),
    0,
    100,
  );
};

/** People who will not sail again: unpaid for two months, or in low spirits. */
export const deserters = (voyage: Voyage): readonly Sailor[] => {
  const chance = (s: Sailor) => (s.unpaid > 60 ? 0.35 : 0) + (voyage.morale < 35 ? 0.2 : 0);
  return voyage.crew.filter((s) => hash(voyage.seed, voyage.day, s.id, SALT.desert) < chance(s));
};
