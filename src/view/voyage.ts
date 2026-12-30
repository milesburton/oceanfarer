import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import type { Helm, Wind } from '../sim/helm.ts';
import { loadModel } from './models.ts';
import type { PixelView } from './pixel.ts';
import { createSea } from './sea.ts';
import { swell } from './swell.ts';

export interface Conditions {
  readonly wind: Wind;
  /** 0 is a flat calm, 1 is a storm. */
  readonly rough: number;
  /** Share of a safe load: over 1 is overloaded. */
  readonly load: number;
}

/** What stands in the water: model, x, z, height, turn and size. */
type Placed = readonly [string, number, number, number, number, number];
const ISLAND: readonly Placed[] = [
  ['patch-sand-foliage', 24, -20, 0.35, 0.4, 1.7],
  ['palm-detailed-bend', 22, -21, 0.5, 1, 1.1],
  ['palm-detailed-straight', 25.5, -21.5, 0.5, 2.4, 1.2],
  ['tower-complete-small', 27, -18, 0.4, 0.8, 0.8],
  ['crate', 22.5, -17.5, 0.5, 0.3, 1],
  ['barrel', 23.8, -17, 0.5, 0, 1],
  ['rocks-a', 17, -25, -0.8, 0.5, 1],
  ['rocks-b', -13, 13, -1, 1.9, 1.1],
  ['rocks-c', -10, 15.5, -0.6, 0.2, 1],
];

const HALF_LENGTH = 4.2;
const HALF_WIDTH = 1.9;
/** The kit's ships stand on their keels, so they are sunk this far when empty, and further when laden. */
const draught = (load: number): number => 0.45 + 0.6 * load + 0.9 * Math.max(0, load - 1);

/** Sailcloth lets light through, so its shaded side is never as dark as timber. */
const brighten = (sail: Object3D): void => {
  sail.traverse((part) => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    part.material = part.material.clone();
    part.material.emissive = new Color('#f6ead0');
    part.material.emissiveIntensity = 0.24;
  });
};

export interface VoyageView {
  readonly draw: (helm: Helm, conditions: Conditions, time: number) => void;
}

export const createVoyageView = async (view: PixelView, ship: string): Promise<VoyageView> => {
  const [hull, ...land] = await Promise.all([
    loadModel(ship),
    ...ISLAND.map(async ([name, x, z, y, turn, size]) => {
      const model = await loadModel(name);
      model.position.set(x, y, z);
      model.rotation.y = turn;
      model.scale.setScalar(size);
      return model;
    }),
  ]);
  const body = new Group();
  body.rotation.order = 'YXZ';
  body.add(hull);
  const parts: Object3D[] = [];
  hull.traverse((part) => void parts.push(part));
  const sails = parts.filter((part) => part.name.startsWith('sail'));
  for (const sail of sails) brighten(sail);
  const flags = parts.filter((part) => part.name.startsWith('flag'));

  const sea = createSea();
  const sun = new DirectionalLight('#fff0d0', 2.6);
  const sunFrom = new Vector3(-14, 30, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  const sky = new HemisphereLight('#cfe6f2', '#5a4a44', 1.5);
  view.scene.add(body, sea.mesh, sun, sun.target, sky, ...land);
  const [bright, dull] = [new Color('#fff0d0'), new Color('#9fb2c4')];

  const draw = (helm: Helm, { wind, rough, load }: Conditions, time: number): void => {
    const [fx, fz] = [Math.sin(helm.heading), Math.cos(helm.heading)];
    // Starboard is to the right of the bow, which is (-cos, sin) here.
    const [rx, rz] = [-fz, fx];
    const at = (along: number, across: number) =>
      swell(helm.x + fx * along + rx * across, helm.z + fz * along + rz * across, time, rough);
    const [bow, stern, port, starboard] = [
      at(HALF_LENGTH, 0),
      at(-HALF_LENGTH, 0),
      at(0, -HALF_WIDTH),
      at(0, HALF_WIDTH),
    ];
    const leeward = Math.sin(wind.towards) * rx + Math.cos(wind.towards) * rz;
    body.position.set(helm.x, (bow + stern + port + starboard) / 4 - draught(load), helm.z);
    body.rotation.set(
      Math.atan2(stern - bow, HALF_LENGTH * 2) * 0.8,
      helm.heading,
      Math.atan2(port - starboard, HALF_WIDTH * 2) * 0.5 + leeward * wind.strength * helm.sail * 0.16,
    );
    for (const sail of sails) sail.scale.set(1, Math.max(0.12, helm.sail), 1);
    for (const flag of flags) flag.rotation.y = wind.towards - helm.heading + Math.sin(time * 5) * 0.15;

    sea.update(time, rough, helm.x, helm.z);
    sea.trace(helm.x - fx * 3.4, helm.z - fz * 3.4, Math.min(1, helm.speed / 4));
    sun.intensity = 2.6 - 1.5 * rough;
    sun.color.lerpColors(bright, dull, rough);
    sky.intensity = 1.5 - 0.6 * rough;
    sun.target.position.set(helm.x, 0, helm.z);
    sun.position.copy(sun.target.position).add(sunFrom);
    view.render(new Vector3(helm.x, 2.5, helm.z), time, Math.max(0, rough - 0.45) * 1.8);
  };
  return { draw };
};
