import { HELM_RATE, type Wind } from './helm.ts';
import { clamp, hash } from './random.ts';
import { SALT } from './salts.ts';
import {
  AHEAD,
  type Fitness,
  freshScene,
  type GreatSea,
  type StormScene,
  seconds,
  turnBetween,
  underWay,
} from './scene.ts';

/** Great seas in one storm. */
export const SEAS = 7;
const SEA_SPEED = 11;
const SEEN_FROM = 46;
const GONE = -20;
/** More sail than this tears in a gale. */
export const STORM_SAIL = 0.45;

const nextSea = ({ seed, day }: Fitness, wind: Wind, count: number): GreatSea => {
  const roll = (n: number) => hash(seed, day, count * 4 + n, SALT.sea);
  // Most come with the wind. Each is some way off the last, so she must be turned to meet it.
  const side = roll(0) < 0.5 ? -1 : 1;
  return {
    towards: wind.towards + side * (0.25 + 0.75 * roll(1)),
    away: SEEN_FROM,
    force: 0.75 + 0.5 * roll(2),
  };
};

export const createStorm = (fit: Fitness): StormScene => {
  const wind = { towards: AHEAD + (hash(fit.seed, fit.day, SALT.sea) - 0.5) * 0.8, strength: 1 };
  return {
    ...freshScene(wind, 0.35, 'Great seas are coming. Keep her stern or bow to them'),
    kind: 'storm',
    count: 1,
    sea: nextSea(fit, wind, 1),
  };
};

/** 0 when a sea meets her end on, 1 when it takes her squarely on the side. */
export const broadside = (heading: number, sea: GreatSea): number =>
  clamp((Math.abs(Math.sin(heading - sea.towards)) - 0.4) / 0.6, 0, 1);

const strike = (scene: StormScene, fit: Fitness): StormScene => {
  const { helm, sea } = scene;
  const beam = broadside(helm.heading, sea);
  const over = Math.max(0, fit.load - 1);
  // An overloaded ship is swept even when she is steered well.
  const hull = sea.force * (0.8 + 18 * beam ** 1.4 * (1 + 2 * over) + 16 * over);
  const swept = beam > 0.35 && hash(fit.seed, fit.day, scene.count, SALT.swept) < 0.35 * beam + over;
  const knock = Math.sign(Math.sin(helm.heading - sea.towards)) * beam * 0.25;
  const text = swept
    ? 'A sea broke over her side and swept someone away'
    : beam > 0.35
      ? 'It caught her on the side'
      : over > 0
        ? 'She is too low. It broke right over her'
        : beam > 0
          ? 'A glancing blow'
          : 'She rode over it well';
  return {
    ...scene,
    helm: { ...helm, heading: helm.heading + knock, speed: helm.speed * (1 - 0.5 * beam) },
    harm: { ...scene.harm, hull: scene.harm.hull + hull },
    lost: scene.lost + (swept ? 1 : 0),
    news: { step: scene.step, text },
  };
};

export const stepStorm = (scene: StormScene, fit: Fitness): StormScene => {
  const helm = underWay(scene, fit);
  const { sea } = scene;
  const closing = SEA_SPEED - helm.speed * Math.cos(helm.heading - sea.towards);
  const away = sea.away - closing / HELM_RATE;
  const torn = Math.max(0, helm.sail - STORM_SAIL) * 2.6;
  const moved: StormScene = {
    ...scene,
    step: scene.step + 1,
    helm,
    sea: { ...sea, away },
    harm: { ...scene.harm, sails: scene.harm.sails + (0.04 + torn) / HELM_RATE },
  };
  const met = sea.away > 0 && away <= 0 ? strike(moved, fit) : moved;
  if (away > GONE) return met;
  if (scene.count >= SEAS || scene.step > seconds(120)) return { ...met, outcome: 'clear' };
  return { ...met, count: scene.count + 1, sea: nextSea(fit, scene.wind, scene.count + 1) };
};

/** Which end of her should meet this sea: whichever is the shorter turn, but running before it if in doubt. */
export const meetSea = (heading: number, sea: GreatSea): number =>
  Math.abs(turnBetween(heading, sea.towards)) < 2 ? sea.towards : sea.towards + Math.PI;
