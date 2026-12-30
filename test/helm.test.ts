import { describe, expect, it } from 'vitest';
import {
  angleOffWind,
  drive,
  HELM_RATE,
  type Helm,
  loadDrag,
  type Orders,
  stepHelm,
} from '../src/sim/helm.ts';

const START: Helm = { x: 0, z: 0, heading: 0, speed: 0, rudder: 0, sail: 1 };
const FAIR = { towards: 0.8, strength: 0.5 };
const AHEAD: Orders = { rudder: 0, sail: 1 };

const sail = (orders: Orders, wind = FAIR, load = 0.6, seconds = 20, from = START): Helm =>
  Array.from({ length: seconds * HELM_RATE }).reduce<Helm>((h) => stepHelm(h, orders, wind, load), from);

describe('sailing', () => {
  it('measures the angle between the bow and the wind', () => {
    expect(angleOffWind(0, { towards: 0, strength: 1 })).toBeCloseTo(180);
    expect(angleOffWind(0, { towards: Math.PI, strength: 1 })).toBeCloseTo(0);
    expect(angleOffWind(0, { towards: Math.PI / 2, strength: 1 })).toBeCloseTo(90);
  });

  it('cannot sail into the wind, and is fastest with it behind one shoulder', () => {
    expect(drive(30)).toBe(0);
    expect(drive(130)).toBeGreaterThan(drive(90));
    expect(drive(130)).toBeGreaterThan(drive(180));
    expect(sail(AHEAD, { towards: Math.PI, strength: 1 }).speed).toBe(0);
  });

  it('turns to starboard with starboard rudder, which lowers the heading', () => {
    expect(sail({ rudder: 1, sail: 1 }, FAIR, 0.6, 3).heading).toBeLessThan(0);
    expect(sail({ rudder: -1, sail: 1 }, FAIR, 0.6, 3).heading).toBeGreaterThan(0);
  });

  it('can always turn a little, even when stopped', () => {
    expect(sail({ rudder: 1, sail: 0 }).heading).toBeLessThan(-0.5);
  });

  it('is slower and heavier to turn when overloaded', () => {
    expect(sail(AHEAD, FAIR, 1.4).speed).toBeLessThan(sail(AHEAD, FAIR, 0.8).speed * 0.7);
    const turn = (load: number) => Math.abs(sail({ rudder: 1, sail: 1 }, FAIR, load, 3).heading);
    expect(turn(1.4)).toBeLessThan(turn(0.8));
    expect(loadDrag(0)).toBe(1);
  });

  it('gives the same voyage from the same orders', () => {
    expect(sail({ rudder: 0.3, sail: 0.7 })).toEqual(sail({ rudder: 0.3, sail: 0.7 }));
  });

  it('ignores orders beyond what the ship can do', () => {
    const helm = sail({ rudder: 9, sail: 9 });
    expect(helm.rudder).toBe(1);
    expect(helm.sail).toBe(1);
  });
});
