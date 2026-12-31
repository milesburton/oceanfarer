import { angleOffWind, drive, HELM_RATE, type Helm, stepHelm } from './helm.ts';
import { clamp, hash } from './random.ts';
import { SALT } from './salts.ts';
import {
  AHEAD,
  bearing,
  type Fitness,
  freshScene,
  gapBetween,
  type PiratesScene,
  type Side,
  seconds,
  turnBetween,
  underWay,
} from './scene.ts';

export const RANGE = 26;
/** How far off the beam a gun can bear, in radians. */
const ARC = 0.7;
const RELOAD = 4.5;
const CONTACT = 6;
/** Seconds alongside before they are aboard. */
const GRAPPLE = 4;
export const LOST_SIGHT = 54;
/** Seconds until dark, when they lose her. */
export const DUSK = 75;
const THEIR_LOAD = 0.45;

export const createPirates = (fit: Fitness): PiratesScene => {
  const roll = (n: number) => hash(fit.seed, fit.day, n, SALT.pirates);
  const side = roll(1) < 0.5 ? -1 : 1;
  const from = AHEAD + side * (1.5 + 1.2 * roll(2));
  const place = { x: Math.sin(from) * 40, z: Math.cos(from) * 40 };
  const base = freshScene(
    { towards: AHEAD + (roll(3) - 0.5) * 1.6, strength: 0.7 },
    0.85,
    'Pirates. Run, fight or bargain',
  );
  return {
    ...base,
    kind: 'pirates',
    foe: { ...place, heading: from + Math.PI, speed: 3, rudder: 0, sail: 1 },
    nerve: 100,
    loading: { port: 0, starboard: 0 },
    alongside: 0,
    shots: [],
  };
};

/** The side a gun would have to fire from to hit them, if one bears and they are in range. */
export const bears = ({ helm, foe }: Pick<PiratesScene, 'helm' | 'foe'>): Side | undefined => {
  if (gapBetween(helm, foe) > RANGE) return undefined;
  const turn = turnBetween(helm.heading, bearing(helm, foe));
  if (Math.abs(Math.abs(turn) - Math.PI / 2) > ARC) return undefined;
  // Headings grow towards port.
  return turn > 0 ? 'port' : 'starboard';
};

/** Fires one side. The shot falls short or wide unless the enemy is on that side. */
export const fire = (scene: PiratesScene, side: Side, fit: Fitness): PiratesScene => {
  const { helm, foe, step } = scene;
  const aimed = bears(scene) === side;
  const gap = gapBetween(helm, foe);
  const luck = hash(fit.seed, fit.day, step, SALT.gunnery);
  const blow = aimed ? fit.guns * 8 * (1.15 - gap / RANGE) * (0.6 + 0.8 * luck) : 0;
  const out = helm.heading + (side === 'port' ? 1 : -1) * (Math.PI / 2);
  const to: readonly [number, number] = aimed
    ? [foe.x, foe.z]
    : [helm.x + Math.sin(out) * RANGE, helm.z + Math.cos(out) * RANGE];
  const nerve = Math.max(0, scene.nerve - blow);
  return {
    ...scene,
    nerve,
    // Hit hard, they fall back for a moment.
    foe: { ...foe, speed: foe.speed * (1 - Math.min(0.8, blow / 35)) },
    loading: { ...scene.loading, [side]: seconds(RELOAD / (0.4 + 0.6 * fit.hands)) },
    shots: [...scene.shots.slice(-5), { step, from: [helm.x, helm.z], to }],
    news: {
      step,
      text: aimed ? (blow > 25 ? 'A good broadside' : 'Some shots told') : 'The shots fell wide',
    },
  };
};

/** They row as well as sail, so light winds do not hold them. */
const chase = (scene: PiratesScene): Helm => {
  const { foe, helm, wind } = scene;
  const ahead = Math.min(3, gapBetween(foe, helm) / 7);
  const aim = {
    x: helm.x + Math.sin(helm.heading) * helm.speed * ahead,
    z: helm.z + Math.cos(helm.heading) * helm.speed * ahead,
  };
  const turn = turnBetween(foe.heading, bearing(foe, aim));
  const next = stepHelm(foe, { rudder: clamp(-turn * 2, -1, 1), sail: 1 }, wind, THEIR_LOAD);
  const rowing = 3.1 - 2.2 * drive(angleOffWind(foe.heading, wind));
  const speed = Math.max(next.speed, Math.min(rowing, next.speed + 0.1));
  const extra = (speed - next.speed) / HELM_RATE;
  return {
    ...next,
    speed,
    x: next.x + Math.sin(next.heading) * extra,
    z: next.z + Math.cos(next.heading) * extra,
  };
};

export const stepPirates = (scene: PiratesScene, fit: Fitness): PiratesScene => {
  const helm = underWay(scene, fit);
  const foe = chase(scene);
  const step = scene.step + 1;
  const gap = gapBetween(helm, foe);
  const alongside = gap < CONTACT ? scene.alongside + 1 : Math.max(0, scene.alongside - 1);
  const hit = gap < 20 && step % seconds(2.5) === 0;
  const luck = hit ? hash(fit.seed, fit.day, step, SALT.gunnery) : 0;
  const next: PiratesScene = {
    ...scene,
    step,
    helm,
    foe,
    alongside,
    loading: {
      port: Math.max(0, scene.loading.port - 1),
      starboard: Math.max(0, scene.loading.starboard - 1),
    },
    ...(hit
      ? {
          harm: { hull: scene.harm.hull + 2.2 * luck, sails: scene.harm.sails + 3 * luck },
          shots: [...scene.shots.slice(-5), { step, from: [foe.x, foe.z], to: [helm.x, helm.z] }],
        }
      : {}),
    ...(alongside === 1 && scene.alongside === 0
      ? { news: { step, text: 'They are alongside. Get clear' } }
      : {}),
  };
  if (scene.nerve <= 0) return { ...next, outcome: 'beaten' };
  if (alongside > seconds(GRAPPLE)) return { ...next, outcome: 'boarded' };
  if (gap > LOST_SIGHT || step > seconds(DUSK)) return { ...next, outcome: 'escaped' };
  return next;
};
