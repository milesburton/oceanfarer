import { hash } from './random.ts';
import { SALT } from './salts.ts';
import { AHEAD, type Fitness, freshScene, type Rock, type RocksScene, seconds, underWay } from './scene.ts';

/** How far she must go to be clear. She sails towards -z. */
export const CHANNEL = 168;
const ROWS = 6;
const ROW_GAP = 24;
const FIRST_ROW = 34;
/** Rocks stand this far to each side, and beyond them is the shore. */
export const SHORE = 44;
/** Sunken rocks catch a ship laden past this. */
export const DEEP = 1.02;
const LONGEST = 100;
/** What it costs the hull to be hauled off the rocks after that. */
const TOW = 8;

/** Rows of rocks with one good way through each, never far to the side of the last. */
export const layRocks = (seed: number, day: number): readonly Rock[] => {
  const roll = (n: number) => hash(seed, day, n, SALT.rocks);
  let gap = 0;
  return Array.from({ length: ROWS }).flatMap((_, row): readonly Rock[] => {
    const at = row * 20;
    const z = -(FIRST_ROW + row * ROW_GAP);
    gap = Math.max(-20, Math.min(20, gap + (roll(at) - 0.5) * 30));
    const rock = (x: number, n: number, sunken = false): Rock => ({
      x,
      z: z + (roll(at + n) - 0.5) * 7,
      size: 2 + roll(at + n + 6),
      sunken,
    });
    const wide = 9 + 2 * roll(at + 1);
    const spread = [
      gap - wide,
      gap + wide,
      gap - wide - 10,
      gap + wide + 10,
      gap - wide - 21,
      gap + wide + 21,
    ];
    const standing = spread
      .map((x, i) => rock(x + (i > 1 ? (roll(at + 13 + i) - 0.5) * 5 : 0), 2 + (i % 5)))
      .filter(({ x }) => Math.abs(x) < SHORE);
    return row % 2 === 1 ? [...standing, rock(gap + (roll(at + 19) < 0.5 ? -4.5 : 4.5), 9, true)] : standing;
  });
};

export const createRocks = (fit: Fitness): RocksScene => {
  const turn = hash(fit.seed, fit.day, 199, SALT.rocks) < 0.5 ? -0.7 : 0.7;
  return {
    ...freshScene({ towards: AHEAD + turn, strength: 0.75 }, 0.6, 'Rocks ahead. Steer for the gaps'),
    kind: 'rocks',
    rocks: layRocks(fit.seed, fit.day),
    struck: -1000,
  };
};

const HALF_WIDTH = 1.7;
/** Points along her that can touch. */
const TOUCH = [-3.6, 0, 3.6] as const;
const GRACE = seconds(1.2);

export const catches = (rock: Rock, load: number): boolean => !rock.sunken || load > DEEP;

export const stepRocks = (scene: RocksScene, fit: Fitness): RocksScene => {
  if (scene.step > seconds(LONGEST))
    return { ...scene, harm: { ...scene.harm, hull: scene.harm.hull + TOW }, outcome: 'towed' };
  const free = underWay(scene, fit);
  const helm = { ...free, x: Math.max(-SHORE, Math.min(SHORE, free.x)) };
  const moved = { ...scene, step: scene.step + 1, helm };
  const [fx, fz] = [Math.sin(helm.heading), Math.cos(helm.heading)];
  for (const rock of scene.rocks) {
    if (Math.abs(rock.z - helm.z) > 9 || !catches(rock, fit.load)) continue;
    for (const along of TOUCH) {
      const [dx, dz] = [helm.x + fx * along - rock.x, helm.z + fz * along - rock.z];
      const gap = Math.hypot(dx, dz);
      const deep = rock.size + HALF_WIDTH - gap;
      if (deep <= 0) continue;
      const push = deep / Math.max(gap, 0.01);
      const again = scene.step - scene.struck < GRACE;
      const blow = again ? 0 : 1 + 30 * (helm.speed / 5) ** 1.4 * (1 + Math.max(0, fit.load - 1));
      // Pushed off, and swung a little so she can work clear.
      return {
        ...moved,
        helm: {
          ...helm,
          x: helm.x + dx * push,
          z: helm.z + dz * push,
          heading: helm.heading + Math.sign(dx * fz - dz * fx) * Math.sign(along || 1) * 0.02,
          speed: again ? helm.speed * 0.97 : helm.speed * 0.3,
        },
        struck: again ? scene.struck : scene.step,
        harm: { ...scene.harm, hull: scene.harm.hull + blow },
        news: again
          ? scene.news
          : {
              step: scene.step,
              text: rock.sunken ? 'She floats too deep, and struck a sunken rock' : 'She struck a rock',
            },
      };
    }
  }
  return helm.z < -CHANNEL ? { ...moved, outcome: 'clear' } : moved;
};

/** How far she could go this way before touching, up to `far`. */
export const clearWay = (scene: RocksScene, heading: number, load: number, far: number): number => {
  const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
  return scene.rocks.reduce((least, rock) => {
    if (!catches(rock, load)) return least;
    const [dx, dz] = [rock.x - scene.helm.x, rock.z - scene.helm.z];
    const along = dx * fx + dz * fz;
    const off = Math.abs(dx * fz - dz * fx);
    return along > 0 && along < least && off < rock.size + HALF_WIDTH + 1.6 ? along : least;
  }, far);
};
