import { clamp } from './random.ts';

/** How a square-rigged ship moves. Angles are radians; heading 0 faces +z and grows towards +x (to port). */
export interface Helm {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Ship lengths do not matter here: world units a second. */
  readonly speed: number;
  /** -1 is hard to port, 1 is hard to starboard. */
  readonly rudder: number;
  /** 0 is furled, 1 is all sail set. */
  readonly sail: number;
}

export interface Wind {
  /** The way the wind is blowing, not where it comes from. */
  readonly towards: number;
  /** 0 is calm, 1 is a full gale. */
  readonly strength: number;
}

export interface Orders {
  readonly rudder: number;
  readonly sail: number;
}

/** Steps a second. Steering always runs at this rate, so a scene can be replayed exactly. */
export const HELM_RATE = 30;
const STEP = 1 / HELM_RATE;
const TOP_SPEED = 7;
const TURN_RATE = 0.55;

/** Drive by angle off the wind in degrees. A square-rigger cannot sail closer to the wind than about 60. */
const DRIVE: readonly (readonly [number, number])[] = [
  [0, 0],
  [60, 0],
  [75, 0.4],
  [90, 0.7],
  [130, 1],
  [180, 0.85],
];

/** 0 is pointing straight into the wind, 180 is running straight before it. */
export const angleOffWind = (heading: number, wind: Wind): number => {
  const turn = Math.cos(heading - wind.towards);
  return 180 - (Math.acos(clamp(turn, -1, 1)) * 180) / Math.PI;
};

export const drive = (degrees: number): number => {
  const next = DRIVE.findIndex(([angle]) => angle >= degrees);
  const [a1, d1] = DRIVE[Math.max(0, next)] as readonly [number, number];
  const [a0, d0] = DRIVE[Math.max(0, next - 1)] as readonly [number, number];
  return a1 === a0 ? d1 : d0 + ((d1 - d0) * (degrees - a0)) / (a1 - a0);
};

/** Load is the share of what she should carry: over 1 she is overloaded, slow and heavy to turn. */
export const loadDrag = (load: number): number => 1 / (1 + 0.25 * load + 2.5 * Math.max(0, load - 1));

const towards = (from: number, to: number, most: number): number => from + clamp(to - from, -most, most);

/** Shares of a full crew and of sound sails. */
export interface Able {
  readonly hands: number;
  readonly canvas: number;
}
const ABLE: Able = { hands: 1, canvas: 1 };

export const stepHelm = (helm: Helm, orders: Orders, wind: Wind, load: number, able = ABLE): Helm => {
  const haste = (0.35 + 0.65 * able.hands) * STEP;
  const rudder = towards(helm.rudder, clamp(orders.rudder, -1, 1), 1.8 * haste);
  const sail = towards(helm.sail, clamp(orders.sail, 0, 1), 0.4 * haste);
  const ease = loadDrag(load);
  const push = drive(angleOffWind(helm.heading, wind)) * (0.35 + 0.65 * wind.strength) * sail * able.canvas;
  const speed = helm.speed + (TOP_SPEED * push * ease - helm.speed) * 0.5 * ease * STEP;
  // A rudder needs water moving past it, but always leave a little steering so nobody is stuck.
  const grip = 0.25 + 0.75 * Math.min(1, speed / 3);
  const heading = helm.heading - rudder * TURN_RATE * grip * ease * STEP;
  return {
    x: helm.x + Math.sin(heading) * speed * STEP,
    z: helm.z + Math.cos(heading) * speed * STEP,
    heading,
    speed,
    rudder,
    sail,
  };
};
