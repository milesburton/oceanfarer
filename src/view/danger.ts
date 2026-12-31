import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { HELM_RATE } from '../sim/helm.ts';
import type { Hazard, PiratesScene, RocksScene } from '../sim/scene.ts';
import { loadModel } from './models.ts';
import { FLAT, type Ridge, swell } from './swell.ts';

const ROCKS = ['rocks-a', 'rocks-b', 'rocks-c'] as const;
const FLIGHT = 0.45;
const SMOKE = 1.3;
const BALLS = 4;

/** The great sea now rolling past, as the drawing of the water needs it. */
export const ridgeOf = (hazard: Hazard | undefined): Ridge => {
  if (hazard?.kind !== 'storm') return FLAT;
  const { helm, sea } = hazard;
  const [x, z] = [Math.sin(sea.towards), Math.cos(sea.towards)];
  // It builds and sinks away, so the next can come from somewhere else.
  const height = 3.4 * sea.force * Math.min(1, (46 - sea.away) / 8) * Math.min(1, (sea.away + 20) / 8);
  return { x, z, at: helm.x * x + helm.z * z - sea.away, height: Math.max(0, height) };
};

export interface Danger {
  readonly group: Group;
  readonly draw: (hazard: Hazard | undefined, time: number, rough: number) => void;
}

/** Everything a hazard puts in the water around the ship. */
export const createDanger = async (): Promise<Danger> => {
  const group = new Group();
  const [prow, ...stones] = await Promise.all(['ship-small', ...ROCKS].map(loadModel));
  const foe = prow as Object3D;
  // Dark red sails tell them from her at a glance. They carry no skull and crossbones.
  foe.traverse((part) => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    if (part.name.startsWith('flag')) part.visible = false;
    if (!part.name.startsWith('sail')) return;
    part.material = part.material.clone();
    part.material.map = null;
    part.material.color.set('#c4452f');
    part.material.emissive.set('#a8322a');
    part.material.emissiveIntensity = 0.45;
  });
  foe.rotation.order = 'YXZ';

  const field = new Group();
  const foam = new MeshBasicMaterial({ color: '#dff0ec' });
  const shallow = new MeshBasicMaterial({ color: '#5fb3a4' });
  const ring = new CylinderGeometry(1, 1, 0.12, 14);
  let laid: string | undefined;
  const lay = (scene: RocksScene): void => {
    const key = JSON.stringify(scene.rocks[0]) + scene.rocks.length;
    if (key === laid) return;
    laid = key;
    field.clear();
    scene.rocks.forEach(({ x, z, size, sunken }, i) => {
      const edge = new Mesh(ring, sunken ? shallow : foam);
      edge.position.set(x, 0.12, z);
      edge.scale.set(size * 1.25, 1, size * 1.25);
      field.add(edge);
      if (sunken) return;
      const stone = (stones[i % stones.length] as Object3D).clone();
      stone.position.set(x, -0.5, z);
      stone.rotation.y = i * 1.7;
      stone.scale.setScalar(size / 2);
      field.add(stone);
    });
  };

  const shots = new Group();
  const iron = new MeshBasicMaterial({ color: '#1c1420' });
  const smoke = new MeshBasicMaterial({ color: '#e8e2d4' });
  const cube = new BoxGeometry(1, 1, 1);
  const spare = Array.from({ length: 6 * BALLS * 2 }, () => new Mesh(cube, iron));
  shots.add(...spare);
  const drawShots = ({ shots: fired, step }: PiratesScene): void => {
    for (const each of spare) each.visible = false;
    let used = 0;
    const put = (x: number, y: number, z: number, size: number, material: MeshBasicMaterial): void => {
      const mesh = spare[used++];
      if (!mesh) return;
      mesh.visible = true;
      mesh.material = material;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size);
    };
    for (const shot of fired) {
      const age = (step - shot.step) / HELM_RATE;
      if (age > SMOKE) continue;
      const [dx, dz] = [shot.to[0] - shot.from[0], shot.to[1] - shot.from[1]];
      const far = Math.max(1, Math.hypot(dx, dz));
      const [ux, uz] = [dx / far, dz / far];
      for (let i = 0; i < BALLS; i++) {
        const along = (i - 1.5) * 1.7;
        const [x, z] = [shot.from[0] - uz * along + ux * 2, shot.from[1] + ux * along + uz * 2];
        const puff = age / SMOKE;
        put(x + ux * puff * 2, 1.8 + puff * 1.6, z + uz * puff * 2, 1.5 * (1 - puff) + 0.3, smoke);
        const t = age / FLIGHT;
        if (t < 1) put(x + dx * t, 1.8 + Math.sin(t * Math.PI) * 1.5, z + dz * t, 0.45, iron);
      }
    }
  };

  group.add(foe, field, shots);
  const draw = (hazard: Hazard | undefined, time: number, rough: number): void => {
    foe.visible = shots.visible = hazard?.kind === 'pirates';
    field.visible = hazard?.kind === 'rocks';
    if (hazard?.kind === 'rocks') lay(hazard);
    if (hazard?.kind !== 'pirates') return;
    const { foe: them } = hazard;
    foe.position.set(them.x, swell(them.x, them.z, time, rough) - 0.8, them.z);
    foe.rotation.set(Math.sin(time * 1.3) * 0.03, them.heading, Math.sin(time * 1.7) * 0.05);
    drawShots(hazard);
  };
  return { group, draw };
};
