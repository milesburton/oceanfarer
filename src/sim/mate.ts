import { angleOffWind, drive, type Helm } from './helm.ts';
import { bears, RANGE } from './pirates.ts';
import { clamp, hash } from './random.ts';
import { clearWay, SHORE } from './rocks.ts';
import { SALT } from './salts.ts';
import {
  AHEAD,
  bearing,
  type Fitness,
  gapBetween,
  type Hazard,
  type PiratesScene,
  type RocksScene,
  type StormScene,
  seconds,
  turnBetween,
} from './scene.ts';
import { meetSea } from './storm.ts';
import type { Command } from './types.ts';

type Steer = { readonly type: 'steer'; readonly rudder: number; readonly sail: number };

/** Steps between looks around. Without a mate aboard, whoever has the helm is slower to act. */
export const lookout = (fit: Fitness): number => (fit.mate ? 6 : 24);

const steerTo = (helm: Helm, heading: number, sail: number): Steer => ({
  type: 'steer',
  // Tenths are enough, and spare her a stream of tiny orders.
  rudder: Math.round(clamp(-turnBetween(helm.heading, heading) * 2.2, -1, 1) * 10) / 10 + 0,
  sail,
});

/** Nobody judges everything well. A good player can do better than the mate. */
const slips = (fit: Fitness, moment: number, chance: number): boolean =>
  hash(fit.seed, fit.day, moment, SALT.slip) < (fit.mate ? chance : chance * 2);

const inStorm = ({ helm, sea, count }: StormScene, fit: Fitness): Steer => {
  const notices = slips(fit, count, 0.22) ? 13 : fit.mate ? 38 : 24;
  const seen = sea.away > 0 && sea.away < notices;
  return steerTo(helm, seen ? meetSea(helm.heading, sea) : helm.heading, 0.4);
};

const LOOKS = [0, -0.15, 0.15, -0.3, 0.3, -0.45, 0.45, -0.6, 0.6, -0.8, 0.8, -1, 1];
const FAR = 46;

const amongRocks = (scene: RocksScene, fit: Fitness): Steer => {
  const { helm } = scene;
  // Now and then the mate looks away for a couple of seconds.
  if (slips(fit, Math.floor(scene.step / seconds(2.5)), 0.2)) return steerTo(helm, helm.heading, 0.9);
  const worth = (look: number): number => {
    const heading = AHEAD + look;
    const way = clearWay(scene, heading, fit.load, FAR);
    const end = helm.x + Math.sin(heading) * way;
    return (
      way * Math.cos(look) -
      Math.abs(turnBetween(helm.heading, heading)) * 5 -
      Math.max(0, Math.abs(end) - SHORE + 8)
    );
  };
  const best = LOOKS.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const open = clearWay(scene, helm.heading, fit.load, FAR);
  return steerTo(helm, AHEAD + best, open < 12 ? 0.4 : 0.9);
};

const AWAY = [0, -0.4, 0.4, -0.8, 0.8, -1.2, 1.2];

const fromPirates = (scene: PiratesScene, fit: Fitness): Command | undefined => {
  const { helm, foe, wind, loading } = scene;
  if (fit.hull - scene.harm.hull < 18 && gapBetween(helm, foe) < RANGE) return { type: 'bargain' };
  const side = bears(scene);
  // Shots tell most close to. A good mate holds fire; others let fly too soon.
  const near = RANGE * (fit.mate ? 0.7 : 0.8);
  if (side && loading[side] === 0 && gapBetween(helm, foe) < near) return { type: 'fire', side };
  const them = bearing(helm, foe);
  if (gapBetween(helm, foe) < RANGE * 1.15) {
    // Bring whichever side is loaded round to them by the shorter turn.
    const turns = (['port', 'starboard'] as const).map((each) => {
      const heading = them + (each === 'port' ? -1 : 1) * (Math.PI / 2);
      return { heading, cost: Math.abs(turnBetween(helm.heading, heading)) + loading[each] / seconds(3) };
    });
    const [a, b] = turns as [(typeof turns)[number], (typeof turns)[number]];
    return steerTo(helm, a.cost <= b.cost ? a.heading : b.heading, 1);
  }
  const worth = (look: number) => drive(angleOffWind(them + Math.PI + look, wind)) * Math.cos(look);
  const best = AWAY.reduce((x, y) => (worth(y) > worth(x) ? y : x));
  return steerTo(helm, them + Math.PI + best, 1);
};

/** What whoever has the helm would do now: only orders a player could give. */
export const helmOrder = (scene: Hazard, fit: Fitness): Command | undefined => {
  const order =
    scene.kind === 'storm'
      ? inStorm(scene, fit)
      : scene.kind === 'rocks'
        ? amongRocks(scene, fit)
        : fromPirates(scene, fit);
  return order?.type === 'steer' && order.rudder === scene.orders.rudder && order.sail === scene.orders.sail
    ? undefined
    : order;
};
