import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HARBOURS, type Harbour } from '../content/harbours.ts';
import type { PortId } from '../content/ports.ts';
import { SHIPS } from '../content/ships.ts';
import { noise } from '../sim/random.ts';
import { loadModel } from './models.ts';
import { swell } from './swell.ts';
import { GROUND, type House, heightAt, housesOf, LAND, slopeAt, type Tree, treesOf } from './terrain.ts';

const QUAY = 'structure-platform-dock';
const PALMS = ['palm-detailed-bend', 'palm-detailed-straight'] as const;
const DARK = '#2b1712';
const ROCK = new Color('#83908f');
const CELL = 1.2;
const FAR = 160;
/** Just under the detailed land, so the two never flicker where they overlap. */
const LEVEL = GROUND - 0.02;

/** Gives every corner one colour, so the whole scene can be a single mesh. */
const painted = (
  shape: BufferGeometry,
  paint: (x: number, y: number, z: number) => Color,
): BufferGeometry => {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  const at = flat.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 3) {
    const middle = (axis: 'getX' | 'getY' | 'getZ') => (at[axis](i) + at[axis](i + 1) + at[axis](i + 2)) / 3;
    const colour = paint(middle('getX'), middle('getY'), middle('getZ'));
    for (let corner = 0; corner < 3; corner++) colour.toArray(colours, (i + corner) * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colours, 3));
  return flat;
};
const plain = (shape: BufferGeometry, hex: string): BufferGeometry => {
  const colour = new Color(hex);
  return painted(shape, () => colour);
};

const ground = (harbour: Harbour): BufferGeometry => {
  const [across, back] = [
    Math.ceil((LAND.east - LAND.west) / CELL),
    Math.ceil((LAND.south + 2 - LAND.north) / CELL),
  ];
  const corner = (i: number, j: number): readonly number[] => {
    const [x, z] = [LAND.west + i * CELL, LAND.north + j * CELL];
    return [x, heightAt(harbour, x, z), z];
  };
  const points: number[] = [];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < back; j++) {
      const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
      if (Math.max(...[a, b, c, d].map((p) => p[1] as number)) < -1.5) continue;
      points.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  const [shore, low, high] = [harbour.soil.shore, harbour.soil.low, harbour.soil.high].map(
    (hex) => new Color(hex),
  ) as [Color, Color, Color];
  return painted(shape, (x, y, z) => {
    const patch = noise(95, x / 3, z / 3);
    if (y < 0.55) return shore;
    if (slopeAt(harbour, x, z) > 1.15 + patch * 0.5) return ROCK;
    return y + patch * 2.5 > 3.4 ? high : low;
  });
};

/** Level land out to the horizon, so a wide screen never shows where the detailed land stops. */
const beyond = (harbour: Harbour): readonly BufferGeometry[] => {
  const { west, east, north, south } = LAND;
  const slab = (x1: number, x2: number, z1: number, z2: number, top: number, hex: string) =>
    plain(box(x2 - x1, 1, z2 - z1, (x1 + x2) / 2, top - 0.5, (z1 + z2) / 2), hex);
  const { low, shore } = harbour.soil;
  const edge = south - 1;
  const sides = [
    [-FAR, west + CELL],
    [east - CELL, FAR],
  ] as const;
  return [
    slab(-FAR, FAR, -FAR, north + CELL, LEVEL, low),
    ...sides.flatMap(([from, to]) => [
      slab(from, to, north, edge, LEVEL, low),
      slab(from, to, edge - 1, south, LEVEL - 0.3, shore),
    ]),
  ];
};

const roofOf = ({ wide, deep, tall }: House): BufferGeometry => {
  const [w, d] = [wide / 2 + 0.15, deep / 2 + 0.2];
  const [low, top] = [tall, tall + deep * 0.5];
  const [a, b, c, e] = [
    [-w, low, d],
    [w, low, d],
    [w, low, -d],
    [-w, low, -d],
  ] as const;
  const [l, r] = [
    [-w, top, 0],
    [w, top, 0],
  ] as const;
  const shape = new BufferGeometry();
  const faces = [a, b, r, a, r, l, c, e, l, c, l, r, e, a, l, b, c, r];
  shape.setAttribute('position', new BufferAttribute(new Float32Array(faces.flat()), 3));
  return shape;
};

const box = (w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry =>
  new BoxGeometry(w, h, d).translate(x, y, z);

const houseParts = (house: House): readonly BufferGeometry[] => {
  const { wide, deep, tall, walls, roof, x, y, z, turn } = house;
  const front = deep / 2 + 0.02;
  // The foundation goes down into sloping ground.
  return [
    plain(box(wide, tall + 2, deep, 0, tall / 2 - 1, 0), walls),
    plain(roofOf(house), roof),
    plain(box(0.4, 0.75, 0.08, 0, 0.4, front), DARK),
    plain(box(0.35, 0.35, 0.08, -wide * 0.3, tall * 0.55, front), DARK),
    plain(box(0.35, 0.35, 0.08, wide * 0.3, tall * 0.55, front), DARK),
  ].map((part) => part.rotateY(turn).translate(x, y, z));
};

const treeParts = ({ x, y, z, size }: Tree): readonly BufferGeometry[] => [
  plain(box(0.25, 1, 0.25, x, y + 0.4, z), '#6f3a22'),
  plain(new IcosahedronGeometry(size, 0).translate(x, y + 0.9 + size * 0.7, z), '#2b6a45'),
];

export interface Harbours {
  readonly group: Group;
  /** Shows one port, or open sea. */
  readonly show: (port: PortId | undefined) => void;
  /** Boats at anchor ride the swell. */
  readonly draw: (time: number, rough: number) => void;
}

interface Scene {
  readonly group: Group;
  readonly afloat: readonly Object3D[];
}

export const createHarbours = async (): Promise<Harbours> => {
  const names = [
    ...new Set([
      QUAY,
      ...PALMS,
      ...Object.values(SHIPS).map(({ model }) => model),
      ...Object.values(HARBOURS).flatMap(({ props }) => props.map(([name]) => name)),
    ]),
  ];
  const models = new Map(
    await Promise.all(names.map(async (name) => [name, await loadModel(name)] as const)),
  );
  const place = (name: string, x: number, y: number, z: number, turn: number, size: number): Object3D => {
    const model = (models.get(name) as Object3D).clone();
    model.position.set(x, y, z);
    model.rotation.y = turn;
    model.scale.setScalar(size);
    return model;
  };

  const build = (harbour: Harbour): Scene => {
    const group = new Group();
    const trees = treesOf(harbour);
    const parts = [
      ground(harbour),
      ...beyond(harbour),
      ...housesOf(harbour).flatMap(houseParts),
      ...(harbour.woods.kind === 'round' ? trees.flatMap(treeParts) : []),
    ];
    const land = new Mesh(
      mergeGeometries([...parts]),
      new MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    );
    land.castShadow = true;
    land.receiveShadow = true;
    group.add(land);
    if (harbour.woods.kind === 'palm')
      for (const [i, { x, y, z, size }] of trees.entries())
        group.add(place(PALMS[i % 2] as string, x, y - 0.1, z, i * 1.9, size * 1.15));
    const [from, to] = harbour.quay;
    for (let x = from; x <= to + 0.01; x += 2.4) group.add(place(QUAY, x, -0.35, -4.4, 0, 1));
    for (const [name, x, z, y, turn, size] of harbour.props) {
      const onQuay = z > -5.3 && x > from - 1.2 && x < to + 1.2;
      const base = onQuay ? 0.95 : z > -7 ? 0 : heightAt(harbour, x, z);
      group.add(place(name, x, base + y, z, turn, size));
    }
    const afloat = harbour.moored.map(([kind, x, z, turn]) => place(SHIPS[kind].model, x, 0, z, turn, 0.85));
    for (const ship of afloat) group.add(ship);
    return { group, afloat };
  };

  const group = new Group();
  const built = new Map<PortId, Scene>();
  let shown: Scene | undefined;
  const show = (port: PortId | undefined): void => {
    if (port && !built.has(port)) {
      const scene = build(HARBOURS[port]);
      built.set(port, scene);
      group.add(scene.group);
    }
    shown = port && built.get(port);
    for (const scene of built.values()) scene.group.visible = scene === shown;
  };
  const draw = (time: number, rough: number): void => {
    for (const ship of shown?.afloat ?? []) {
      const { x, z } = ship.position;
      ship.position.y = swell(x, z, time, rough) - 0.8;
      ship.rotation.z = Math.sin(time * 0.9 + x) * 0.035;
    }
  };
  return { group, show, draw };
};
