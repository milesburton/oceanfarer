import type { Harbour, Hill, Spot } from '../content/harbours.ts';
import { clamp, hash, noise, smoothstep } from '../sim/random.ts';

/** How far the land runs: east to west, then north to south. */
export const LAND = { west: -62, east: 46, north: -72, south: -5.2 } as const;
/** Height of level ground near the quay. */
export const GROUND = 0.75;
const SEABED = -2.5;

const fromMiddle = ({ at, size }: { at: Spot; size: Spot }, x: number, z: number): number =>
  Math.hypot((x - at[0]) / size[0], (z - at[1]) / size[1]);

const rise = (hill: Hill, x: number, z: number): number => {
  const away = fromMiddle(hill, x, z);
  if (away >= 1) return 0;
  // Ridges and gullies, strongest half way up.
  const rough = (noise(91, x / 2.6, z / 2.6) - 0.5) * 0.5 * Math.sin(Math.PI * away);
  const up = clamp((1 - away + rough * 0.6) / (1 - (hill.flat ?? 0)), 0, 1);
  return hill.height * (hill.flat ? smoothstep(0, 1, up) : up ** 1.15);
};

/** Height of the land at a spot. Below zero is under water. */
export const heightAt = ({ hills, water }: Harbour, x: number, z: number): number => {
  const inland = LAND.south - z + (Math.abs(x) > 11 ? (noise(92, x / 5, 0) - 0.5) * 3 : 0);
  const cut = Math.min(1, ...water.map((each) => smoothstep(0.8, 1.05, fromMiddle(each, x, z))));
  const land = smoothstep(-0.6, 1.6, inland) * cut;
  const up = hills.reduce((sum, hill) => sum + rise(hill, x, z), 0) * smoothstep(1, 6, inland);
  return SEABED + (GROUND - SEABED) * land + up * cut;
};

/** How steep it is, as a rise over one unit along. */
export const slopeAt = (harbour: Harbour, x: number, z: number): number =>
  Math.hypot(
    heightAt(harbour, x + 0.5, z) - heightAt(harbour, x - 0.5, z),
    heightAt(harbour, x, z + 0.5) - heightAt(harbour, x, z - 0.5),
  );

export interface House {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
  readonly wide: number;
  readonly deep: number;
  readonly tall: number;
  readonly walls: string;
  readonly roof: string;
}

export const housesOf = (harbour: Harbour): readonly House[] =>
  harbour.streets.flatMap(({ from, to, houses, walls, roof }, street) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const gap = Math.hypot(dx, dz) / Math.max(1, houses - 1);
    return Array.from({ length: houses }, (_, i): House => {
      const roll = (n: number) => hash(93, street, i, n);
      const t = houses === 1 ? 0.5 : i / (houses - 1);
      const [x, z] = [from[0] + dx * t, from[1] + dz * t + (roll(1) - 0.5) * 0.7];
      return {
        x,
        z,
        y: heightAt(harbour, x, z),
        turn: -Math.atan2(dz, dx),
        wide: houses === 1 ? 4.4 : Math.min(3.1, gap * 0.85) * (0.8 + 0.2 * roll(2)),
        deep: 1.9 + 0.5 * roll(3),
        tall: 1.2 + 0.7 * roll(4),
        walls,
        roof,
      };
    });
  });

export interface Tree {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

const HIGHEST_TREE = 8;
/** Trees wherever there is dry, gentle ground away from the houses and the waterfront. */
export const treesOf = (harbour: Harbour): readonly Tree[] => {
  const houses = housesOf(harbour);
  const trees: Tree[] = [];
  for (let i = 0; i < 2000 && trees.length < harbour.woods.count; i++) {
    const [x, z] = [-36 + 62 * hash(94, i, 1), -9 - 34 * hash(94, i, 2)];
    const y = heightAt(harbour, x, z);
    if (y < 0.6 || y > HIGHEST_TREE || slopeAt(harbour, x, z) > 0.9) continue;
    if (houses.some((house) => Math.hypot(house.x - x, house.z - z) < 2.6)) continue;
    if (harbour.props.some(([, px, pz]) => Math.hypot(px - x, pz - z) < 2.6)) continue;
    trees.push({ x, y, z, size: 0.8 + 0.5 * hash(94, i, 3) });
  }
  return trees;
};
