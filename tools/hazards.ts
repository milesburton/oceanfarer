/** Runs each hazard many times with different loads and hands at the helm. Usage: node tools/hazards.ts [how many] */

import { stepScene } from '../src/sim/hazard.ts';
import { HELM_RATE } from '../src/sim/helm.ts';
import { createPirates } from '../src/sim/pirates.ts';
import { createRocks } from '../src/sim/rocks.ts';
import type { Fitness, Hazard } from '../src/sim/scene.ts';
import { createStorm } from '../src/sim/storm.ts';

const many = Number(process.argv[2] ?? 300);
const FIT: Fitness = { seed: 1, day: 1, load: 0.9, hands: 1, mate: true, guns: 6, hull: 100, sails: 95 };
const SHIPS: Readonly<Record<string, readonly [Partial<Fitness>, boolean]>> = {
  'well laden': [{}, true],
  light: [{ load: 0.4 }, true],
  overloaded: [{ load: 1.35 }, true],
  'no mate': [{ mate: false }, true],
  'half a crew': [{ hands: 0.5 }, true],
  'nobody steering': [{}, false],
};
const CREATE = { storm: createStorm, rocks: createRocks, pirates: createPirates };
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

for (const [kind, create] of Object.entries(CREATE)) {
  console.log(kind);
  for (const [name, [change, steered]] of Object.entries(SHIPS)) {
    const ends = Array.from({ length: many }, (_, seed) => {
      const fit = { ...FIT, ...change, seed };
      let scene: Hazard = create(fit);
      while (!scene.outcome) scene = stepScene(scene, fit, steered);
      return scene;
    });
    const outcomes = Object.entries(Object.groupBy(ends, (s) => s.outcome ?? '')).map(
      ([k, v]) => `${k} ${Math.round((100 * (v?.length ?? 0)) / many)}%`,
    );
    const hulls = ends.map((s) => s.harm.hull).toSorted((a, b) => a - b);
    console.log(
      `  ${name.padEnd(16)} ${mean(ends.map((s) => s.step / HELM_RATE)).toFixed(0)} s, hull -${mean(hulls).toFixed(0)} (worst tenth -${(hulls[Math.floor(many * 0.9)] ?? 0).toFixed(0)}), sails -${mean(ends.map((s) => s.harm.sails)).toFixed(0)}, lost ${mean(ends.map((s) => s.lost)).toFixed(2)}, ${outcomes.join(', ')}`,
    );
  }
}
