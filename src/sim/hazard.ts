import { CARGO, GOODS } from '../content/goods.ts';
import { type Place, PORTS } from '../content/ports.ts';
import { waterAt } from '../content/waters.ts';
import { battered, booked } from './books.ts';
import { withLog } from './log.ts';
import { helmOrder, lookout } from './mate.ts';
import { createPirates, fire, RANGE, stepPirates } from './pirates.ts';
import { clamp, hash } from './random.ts';
import { createRocks, stepRocks } from './rocks.ts';
import { SALT } from './salts.ts';
import { type Fitness, fitnessOf, gapBetween, type Hazard, type HazardKind } from './scene.ts';
import { has, milesToday, worn } from './ship.ts';
import { amountOf, removeStores } from './stores.ts';
import { createStorm, stepStorm } from './storm.ts';
import type { Cause, Command, Voyage } from './types.ts';
import { weatherAt } from './weather.ts';
import { placeOf, weatherToday } from './where.ts';

/** Chances are for play, not measured from history. */
const STORM_CHANCE = 0.45;
const ROCKS_CHANCE = 0.4;
/** A mate finds the ship's place by the sun and stars, so she comes in where she means to. */
const ROCKS_NO_MATE = 0.75;

/** Chance of pirates each day, in the two waters where the sources put them. */
export const pirateRisk = (place: Place): number =>
  ({ malacca: 0.05, 'west-africa': 0.012, 'southern-ocean': 0, 'north-atlantic': 0 })[
    waterAt(place) ?? 'north-atlantic'
  ];

/** The hazard waiting today, if there is one and it has not been met yet. */
export const hazardToday = (voyage: Voyage): HazardKind | undefined => {
  const { passage, seed, day } = voyage;
  if (!passage || voyage.ended || voyage.faced === day) return undefined;
  const place = placeOf(voyage);
  const weather = weatherToday(voyage);
  if (weather.kind === 'storm') {
    const fresh = passage.days === 0 || weatherAt(seed, day - 1, place).kind !== 'storm';
    return fresh && hash(seed, day, SALT.meetStorm) < STORM_CHANCE ? 'storm' : undefined;
  }
  if (hash(seed, day, SALT.meetPirates) < pirateRisk(place)) return 'pirates';
  const landfall = passage.miles - passage.sailed <= milesToday(voyage, weather);
  const chance = has(voyage, 'mate') ? ROCKS_CHANCE : ROCKS_NO_MATE;
  return landfall && hash(seed, day, SALT.meetRocks) < chance ? 'rocks' : undefined;
};

const CREATE = { storm: createStorm, rocks: createRocks, pirates: createPirates } as const;

/** Puts a hazard in her way. */
export const confront = (voyage: Voyage, kind: HazardKind): Voyage => ({
  ...voyage,
  hazard: { ...CREATE[kind](fitnessOf(voyage)), mate: voyage.mateSteers },
});

/** Starts today's hazard, if there is one. */
export const meet = (voyage: Voyage): Voyage => {
  const kind = voyage.hazard ? undefined : hazardToday(voyage);
  return kind ? confront(voyage, kind) : voyage;
};

const step = (scene: Hazard, fit: Fitness): Hazard => {
  const next =
    scene.kind === 'storm'
      ? stepStorm(scene, fit)
      : scene.kind === 'rocks'
        ? stepRocks(scene, fit)
        : stepPirates(scene, fit);
  return fit.hull - next.harm.hull <= 0 ? { ...next, outcome: 'sunk' } : next;
};

export type HelmCommand = Extract<Command, { type: 'steer' | 'fire' | 'bargain' }>;
export const isHelmCommand = (command: Command): command is HelmCommand =>
  command.type === 'steer' || command.type === 'fire' || command.type === 'bargain';

/** Carries out an order at the helm, or says why it cannot be done. */
export const obey = (scene: Hazard, command: HelmCommand, fit: Fitness): Hazard | string => {
  if (command.type === 'steer') {
    if (!Number.isFinite(command.rudder) || !Number.isFinite(command.sail)) return 'That is not a course';
    return {
      ...scene,
      orders: { rudder: clamp(command.rudder, -1, 1), sail: clamp(command.sail, 0, 1) },
    };
  }
  if (scene.kind !== 'pirates') return 'There is nobody to fight';
  if (command.type === 'fire')
    return scene.loading[command.side] > 0 ? 'Those guns are not loaded' : fire(scene, command.side, fit);
  return gapBetween(scene.helm, scene.foe) > RANGE
    ? 'They are too far off to hear'
    : { ...scene, outcome: 'paid' };
};

const lose = (voyage: Voyage, cause: Cause, count: number): Voyage => {
  let now = voyage;
  for (let i = 0; i < count; i++) {
    const victim = now.crew[Math.floor(hash(now.seed, now.day, i, SALT.victim) * now.crew.length)];
    if (!victim) return now;
    const deaths = { ...now.tally.deaths, [cause]: (now.tally.deaths[cause] ?? 0) + 1 };
    now = withLog(
      {
        ...now,
        crew: now.crew.filter((s) => s !== victim),
        morale: Math.max(0, now.morale - 5),
        tally: { ...now.tally, deaths },
      },
      `${victim.name} ${cause === 'pirates' ? 'was killed by pirates' : 'was lost overboard'}`,
    );
  }
  return now;
};

const robbed = (voyage: Voyage, share: number): Voyage => ({
  ...booked(voyage, 'pirates', Math.round(voyage.money * share)),
  money: voyage.money - Math.round(voyage.money * share),
  stores: CARGO.reduce(
    (stores, good) => removeStores(stores, good, Math.ceil(amountOf(voyage.stores, good) * share)),
    voyage.stores,
  ),
});

const boarded = (voyage: Voyage): Voyage => {
  const hurt = robbed(voyage, 0.5);
  return lose(
    {
      ...hurt,
      crew: hurt.crew.map((s) =>
        hash(voyage.seed, s.id, voyage.day, SALT.victim) < 0.35
          ? { ...s, health: Math.max(10, s.health - 35) }
          : s,
      ),
    },
    'pirates',
    1,
  );
};

const STORY: Readonly<Record<HazardKind, string>> = {
  storm: 'Came through a great storm',
  rocks: 'Found a way through the rocks',
  pirates: 'Got away from pirates',
};
const FATE: Readonly<Record<HazardKind, string>> = {
  storm: 'She broke up in a great storm',
  rocks: 'She was wrecked on the rocks',
  pirates: 'She was sunk by pirates',
};

/** Turns what happened into its cost to the voyage. */
const finish = (voyage: Voyage, scene: Hazard): Voyage => {
  const { hazard: _, ...rest } = voyage;
  const { kind, harm, lost, outcome } = scene;
  const met = kind === 'storm' ? {} : { [kind]: voyage.tally[kind] + 1 };
  const after = battered(
    { ...rest, faced: voyage.day, ship: worn(voyage, harm), tally: { ...voyage.tally, ...met } },
    kind,
    voyage.ship.hull,
  );
  if (outcome === 'sunk') {
    const place = voyage.passage ? ` on the way to ${PORTS[voyage.passage.to].name}` : '';
    return withLog({ ...after, ended: { how: 'foundered', text: FATE[kind] + place } }, FATE[kind]);
  }
  const damage = Math.round(harm.hull) > 0 ? `: ${Math.round(harm.hull)}% damage to the hull` : '';
  if (outcome === 'boarded')
    return boarded(withLog(after, `Pirates came aboard and took half the cargo and money${damage}`));
  if (outcome === 'paid')
    return withLog(robbed(after, 0.25), 'Gave pirates a quarter of the cargo and money to go');
  const text =
    outcome === 'beaten'
      ? 'Drove off pirates'
      : outcome === 'towed'
        ? 'Her boats towed her clear of the rocks'
        : STORY[kind];
  return lose(withLog(after, text + damage), 'overboard', lost);
};

/** One step of a hazard. Someone else has the helm if `steered`; otherwise the last orders stand. */
export const stepScene = (scene: Hazard, fit: Fitness, steered: boolean): Hazard => {
  if (!steered || scene.step % lookout(fit) !== 0) return step(scene, fit);
  const command = helmOrder(scene, fit);
  const next = command && isHelmCommand(command) ? obey(scene, command, fit) : scene;
  if (typeof next === 'string') throw new Error(`The mate's order was refused: ${next}`);
  return next.outcome ? next : step(next, fit);
};

/** Runs the hazard on by some steps, with the mate or captain at the helm if the player is not. */
export const steerOn = (voyage: Voyage, steps: number): Voyage => {
  if (!voyage.hazard) return voyage;
  const fit = fitnessOf(voyage);
  let scene = voyage.hazard;
  for (let i = 0; i < steps && !scene.outcome; i++) scene = stepScene(scene, fit, voyage.auto || scene.mate);
  return scene.outcome ? finish(voyage, scene) : { ...voyage, hazard: scene };
};

/** Leaves the rest of a hazard to the mate, start to finish. */
export const leaveToMate = (voyage: Voyage): Voyage => {
  let now = voyage.hazard ? { ...voyage, hazard: { ...voyage.hazard, mate: true } } : voyage;
  while (now.hazard) now = steerOn(now, 3000);
  return now;
};

/** What a bargain would cost, in words. */
export const ransom = (voyage: Voyage): string => {
  const goods = CARGO.filter((good) => amountOf(voyage.stores, good) >= 1).map((good) =>
    GOODS[good].name.toLowerCase(),
  );
  return goods.length > 0 ? 'a quarter of the money and cargo' : 'a quarter of the money';
};
