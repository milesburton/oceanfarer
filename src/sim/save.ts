import { GOODS } from '../content/goods.ts';
import { PORTS } from '../content/ports.ts';
import { ROLES, SHIPS } from '../content/ships.ts';
import type { Voyage } from './types.ts';

export const SAVE_VERSION = 3;

type Loose = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = (table: object, key: unknown): boolean => typeof key === 'string' && Object.hasOwn(table, key);

/** Each entry turns a save of that version into the next one. */
const UPGRADES: Readonly<Record<number, (old: Loose) => Loose>> = {
  1: (old) => ({ ...old, sold: {} }),
  2: (old) => ({
    ...old,
    faced: -1,
    mateSteers: false,
    tally: { rocks: 0, pirates: 0, ...(isRecord(old.tally) ? old.tally : {}) },
  }),
};

/** Enough to be sure a damaged scene cannot stop the game. */
const isHazard = (value: unknown): boolean => {
  if (!isRecord(value) || !isRecord(value.helm) || !isRecord(value.wind) || !isRecord(value.harm))
    return false;
  const numbers = [value.step, value.lost, ...Object.values(value.helm), ...Object.values(value.harm)];
  const parts = {
    storm: isRecord(value.sea),
    rocks: Array.isArray(value.rocks),
    pirates: isRecord(value.foe),
  };
  return (
    numbers.every(Number.isFinite) &&
    isRecord(value.orders) &&
    isRecord(value.news) &&
    oneOf(parts, value.kind) &&
    parts[value.kind as keyof typeof parts]
  );
};

const isVoyage = (value: unknown): value is Voyage => {
  if (!isRecord(value) || !isRecord(value.ship) || !isRecord(value.tally) || !isRecord(value.sold))
    return false;
  const numbers = [
    value.seed,
    value.day,
    value.money,
    value.morale,
    value.nextSailor,
    value.inPortSince,
    value.faced,
  ];
  return (
    [...numbers, value.ship.hull, value.ship.sails].every(Number.isFinite) &&
    oneOf(PORTS, value.port) &&
    oneOf(SHIPS, value.ship.kind) &&
    (value.passage === undefined || (isRecord(value.passage) && oneOf(PORTS, value.passage.to))) &&
    (value.hazard === undefined || isHazard(value.hazard)) &&
    Array.isArray(value.stores) &&
    value.stores.every((b) => isRecord(b) && oneOf(GOODS, b.good) && Number.isFinite(b.amount)) &&
    Array.isArray(value.crew) &&
    value.crew.every((s) => isRecord(s) && oneOf(ROLES, s.role) && Number.isFinite(s.health)) &&
    Array.isArray(value.log)
  );
};

export const serialise = (voyage: Voyage): string => JSON.stringify({ version: SAVE_VERSION, voyage });

/** The saved voyage, or nothing if the text is damaged or from a newer version of the game. */
export const deserialise = (text: string): Voyage | undefined => {
  try {
    const saved: unknown = JSON.parse(text);
    if (!isRecord(saved) || !isRecord(saved.voyage) || typeof saved.version !== 'number') return undefined;
    let { voyage } = saved as { voyage: Loose };
    for (let version = saved.version; version < SAVE_VERSION; version++) {
      const upgrade = UPGRADES[version];
      if (!upgrade) return undefined;
      voyage = upgrade(voyage);
    }
    return saved.version <= SAVE_VERSION && isVoyage(voyage) ? voyage : undefined;
  } catch {
    return undefined;
  }
};
