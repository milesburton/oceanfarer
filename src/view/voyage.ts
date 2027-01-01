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
import type { PortId } from '../content/ports.ts';
import { SHIPS, type ShipKind } from '../content/ships.ts';
import type { Helm, Wind } from '../sim/helm.ts';
import { clamp } from '../sim/random.ts';
import type { Hazard } from '../sim/scene.ts';
import { createDanger, ridgeOf } from './danger.ts';
import { createHarbours } from './harbour.ts';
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

/** A port is seen from further off, looking past the ship to the town. */
const PORT_SPAN = 46;
const TOWN = new Vector3(-4, 4, -10);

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
  /** Shows her in a port, or at sea. */
  readonly show: (kind: ShipKind, port: PortId | undefined) => void;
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

export const createVoyageView = async (view: PixelView): Promise<VoyageView> => {
  const [danger, harbours, rigs] = await Promise.all([
    createDanger(),
    createHarbours(),
    Promise.all((Object.keys(SHIPS) as ShipKind[]).map(loadRig)).then((all) => new Map(all)),
  ]);
  const body = new Group();
  body.rotation.order = 'YXZ';
  let rig = rigs.get('ship') as Rig;
  for (const each of rigs.values()) body.add(each.hull);
  let inPort = false;
  const show = (kind: ShipKind, port: PortId | undefined): void => {
    rig = rigs.get(kind) as Rig;
    for (const [id, each] of rigs) each.hull.visible = id === kind;
    harbours.show(port);
    inPort = Boolean(port);
  };
  show('ship', undefined);

  const sea = createSea();
  const sun = new DirectionalLight('#fff0d0', 2.6);
  const sunFrom = new Vector3(-14, 30, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 110 });
  const sky = new HemisphereLight('#cfe6f2', '#5a4a44', 1.5);
  view.scene.add(danger.group, body, sea.mesh, sun, sun.target, sky, harbours.group);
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
    harbours.draw(time, rough);
    view.span(hazard ? WIDE : inPort ? PORT_SPAN : SPAN);
    sea.trace(helm.x - fx * 3.4, helm.z - fz * 3.4, Math.min(1, helm.speed / 4));
    sun.intensity = 2.6 - 1.5 * rough;
    sun.color.lerpColors(bright, dull, rough);
    sky.intensity = 1.5 - 0.6 * rough;
    sun.target.position.set(helm.x, 0, helm.z);
    if (inPort) sun.target.position.add(TOWN);
    sun.position.copy(sun.target.position).add(sunFrom);
    // Among rocks the way ahead matters most, and with pirates the space between the ships.
    const [ax, az] =
      hazard?.kind === 'rocks'
        ? [0, -14]
        : hazard?.kind === 'pirates'
          ? [clamp((hazard.foe.x - helm.x) * 0.4, -10, 10), clamp((hazard.foe.z - helm.z) * 0.4, -10, 10)]
          : [0, 0];
    const look = new Vector3(helm.x + ax, 2.5, helm.z + az);
    if (inPort) look.add(TOWN);
    view.render(look, time, Math.max(0, rough - 0.45) * 1.8);
  };
  return { draw, show };
};
