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
import { SHIPS, type ShipKind } from '../content/ships.ts';
import type { Helm, Wind } from '../sim/helm.ts';
import { clamp } from '../sim/random.ts';
import type { Hazard } from '../sim/scene.ts';
import { createDanger, ridgeOf } from './danger.ts';
import { loadModel } from './models.ts';
import { type PixelView, SPAN } from './pixel.ts';
import { createSea } from './sea.ts';
import { swell } from './swell.ts';

export interface Conditions {
  readonly wind: Wind;
  /** 0 is a flat calm, 1 is a storm. */
  readonly rough: number;
  /** Share of a safe load: over 1 is overloaded. */
  readonly load: number;
  readonly hazard?: Hazard | undefined;
}

/** A hazard needs more room to see what is coming. */
const WIDE = 58;

/** What stands around the ship: model, x, z, height, turn and size. */
type Placed = readonly [string, number, number, number, number, number];
export type Setting = 'sea' | 'home' | 'abroad';

const QUAY: readonly Placed[] = [-9.6, -7.2, -4.8, -2.4, 0, 2.4, 4.8, 7.2].map((x) => [
  'structure-platform-dock',
  x,
  -4.4,
  -0.35,
  0,
  1,
]);
const SETTINGS: Readonly<Record<Setting, readonly Placed[]>> = {
  sea: [],
  home: [
    ...QUAY,
    ['patch-grass-foliage', -4, -12, -0.4, 0, 3.4],
    ['patch-grass-foliage', 9, -13, -0.5, 0.3, 3],
    ['castle-wall', -8, -9.5, 0.5, Math.PI / 2, 1],
    ['castle-wall', -5.2, -9.5, 0.5, Math.PI / 2, 1],
    ['castle-gate', -1.6, -9.5, 0.5, Math.PI / 2, 1],
    ['castle-wall', 2, -9.5, 0.5, Math.PI / 2, 1],
    ['castle-wall', 4.8, -9.5, 0.5, Math.PI / 2, 1],
    ['tower-complete-large', 8, -9.5, 0.3, 0, 1],
    ['tower-complete-small', -11, -9.5, 0.3, 0, 1],
    ['crate', -3.5, -4.6, 0.95, 0.3, 1],
    ['crate', -2.4, -5, 0.95, 0.9, 1],
    ['barrel', 1, -4.8, 0.95, 0, 1],
    ['barrel', 1.9, -4.5, 0.95, 0, 1],
    ['boat-row-small', -8, 4, -0.05, 0.8, 1],
  ],
  abroad: [
    ...QUAY,
    ['patch-sand-foliage', -3, -12, -0.1, 0, 2.6],
    ['patch-sand', 9, -12, -0.15, 0.4, 2.2],
    ['structure', -4, -9.5, 0.3, 0, 1.3],
    ['structure', 0, -10, 0.3, 0, 1.3],
    ['tower-complete-small', 5.5, -10, 0.2, 0, 1],
    ['palm-detailed-bend', -8, -10, 0.2, 1, 1.2],
    ['palm-detailed-straight', 3, -13, 0.2, 2, 1.3],
    ['palm-detailed-bend', 10, -10, 0.1, 3, 1.2],
    ['crate', -3.5, -4.6, 0.95, 0.3, 1],
    ['barrel', 1, -4.8, 0.95, 0, 1],
    ['rocks-b', 13, -4, -1, 0.4, 1],
    ['boat-row-small', -8, 4, -0.05, 0.8, 1],
  ],
};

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
  readonly show: (kind: ShipKind, setting: Setting) => void;
}

interface Rig {
  readonly hull: Object3D;
  readonly sails: readonly Object3D[];
  readonly flags: readonly Object3D[];
}

const loadRig = async (kind: ShipKind): Promise<readonly [ShipKind, Rig]> => {
  const hull = await loadModel(SHIPS[kind].model);
  const parts: Object3D[] = [];
  hull.traverse((part) => void parts.push(part));
  const sails = parts.filter((part) => part.name.startsWith('sail'));
  for (const sail of sails) brighten(sail);
  return [kind, { hull, sails, flags: parts.filter((part) => part.name.startsWith('flag')) }];
};

const loadSetting = async (setting: Setting): Promise<readonly [Setting, Group]> => {
  const group = new Group();
  const models = await Promise.all(
    SETTINGS[setting].map(async ([name, x, z, y, turn, size]) => {
      const model = await loadModel(name);
      model.position.set(x, y, z);
      model.rotation.y = turn;
      model.scale.setScalar(size);
      return model;
    }),
  );
  for (const model of models) group.add(model);
  return [setting, group];
};

export const createVoyageView = async (view: PixelView): Promise<VoyageView> => {
  const [danger, rigs, settings] = await Promise.all([
    createDanger(),
    Promise.all((Object.keys(SHIPS) as ShipKind[]).map(loadRig)).then((all) => new Map(all)),
    Promise.all((Object.keys(SETTINGS) as Setting[]).map(loadSetting)).then((all) => new Map(all)),
  ]);
  const body = new Group();
  body.rotation.order = 'YXZ';
  let rig = rigs.get('ship') as Rig;
  for (const each of rigs.values()) body.add(each.hull);
  const show = (kind: ShipKind, setting: Setting): void => {
    rig = rigs.get(kind) as Rig;
    for (const [id, each] of rigs) each.hull.visible = id === kind;
    for (const [id, group] of settings) group.visible = id === setting;
  };
  show('ship', 'sea');

  const sea = createSea();
  const sun = new DirectionalLight('#fff0d0', 2.6);
  const sunFrom = new Vector3(-14, 30, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  const sky = new HemisphereLight('#cfe6f2', '#5a4a44', 1.5);
  view.scene.add(danger.group, body, sea.mesh, sun, sun.target, sky, ...settings.values());
  const [bright, dull] = [new Color('#fff0d0'), new Color('#9fb2c4')];

  let last: Pick<Helm, 'x' | 'z'> = { x: 0, z: 0 };

  const draw = (helm: Helm, { wind, rough, load, hazard }: Conditions, time: number): void => {
    const [fx, fz] = [Math.sin(helm.heading), Math.cos(helm.heading)];
    // Starboard is to the right of the bow, which is (-cos, sin) here.
    const [rx, rz] = [-fz, fx];
    const ridge = ridgeOf(hazard);
    if (Math.hypot(helm.x - last.x, helm.z - last.z) > 8) sea.calm();
    last = helm;
    const at = (along: number, across: number) =>
      swell(helm.x + fx * along + rx * across, helm.z + fz * along + rz * across, time, rough, ridge);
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
    for (const sail of rig.sails) sail.scale.set(1, Math.max(0.12, helm.sail), 1);
    for (const flag of rig.flags) flag.rotation.y = wind.towards - helm.heading + Math.sin(time * 5) * 0.15;

    sea.update(time, rough, helm.x, helm.z, ridge);
    danger.draw(hazard, time, rough);
    view.span(hazard ? WIDE : SPAN);
    sea.trace(helm.x - fx * 3.4, helm.z - fz * 3.4, Math.min(1, helm.speed / 4));
    sun.intensity = 2.6 - 1.5 * rough;
    sun.color.lerpColors(bright, dull, rough);
    sky.intensity = 1.5 - 0.6 * rough;
    sun.target.position.set(helm.x, 0, helm.z);
    sun.position.copy(sun.target.position).add(sunFrom);
    // Among rocks the way ahead matters most, and with pirates the space between the ships.
    const [ax, az] =
      hazard?.kind === 'rocks'
        ? [0, -14]
        : hazard?.kind === 'pirates'
          ? [clamp((hazard.foe.x - helm.x) * 0.4, -10, 10), clamp((hazard.foe.z - helm.z) * 0.4, -10, 10)]
          : [0, 0];
    view.render(new Vector3(helm.x + ax, 2.5, helm.z + az), time, Math.max(0, rough - 0.45) * 1.8);
  };
  return { draw, show };
};
