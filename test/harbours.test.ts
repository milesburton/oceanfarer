import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HARBOURS } from '../src/content/harbours.ts';
import { PORTS, type PortId } from '../src/content/ports.ts';
import { heightAt, housesOf, LAND, slopeAt, treesOf } from '../src/view/terrain.ts';

const ALL = Object.entries(HARBOURS);

describe('the harbours', () => {
  it('give every port its own scene, with its source', () => {
    expect(Object.keys(HARBOURS)).toEqual(Object.keys(PORTS));
    expect(new Set(ALL.map(([, { truth }]) => truth)).size).toBe(ALL.length);
    const page = readFileSync('docs/src/content/docs/reference/harbours.md', 'utf8');
    for (const [port, { source }] of ALL) expect(page, port).toContain(source);
  });

  it('leave deep water where the ship lies, and land behind the quay', () => {
    for (const [port, harbour] of ALL)
      for (let x = -6; x <= 6; x++) {
        expect(heightAt(harbour, x, 0), port).toBeLessThan(-1);
        expect(heightAt(harbour, x, -3), port).toBeLessThan(0);
        expect(heightAt(harbour, x, LAND.south - 2.5), port).toBeGreaterThan(0.4);
      }
  });

  it('build houses on dry ground that is not too steep', () => {
    for (const [port, harbour] of ALL)
      for (const { x, y, z } of housesOf(harbour)) {
        expect(y, `${port} ${x} ${z}`).toBeGreaterThan(0.4);
        expect(slopeAt(harbour, x, z), `${port} ${x} ${z}`).toBeLessThan(2);
      }
  });

  it('find room for every tree, the same each time', () => {
    for (const [port, harbour] of ALL) {
      expect(treesOf(harbour), port).toHaveLength(harbour.woods.count);
      expect(treesOf(harbour)).toEqual(treesOf(harbour));
    }
  });

  it('use only models that are in the game', () => {
    for (const { props } of Object.values(HARBOURS))
      for (const [name] of props) expect(existsSync(`public/models/${name}.glb`), name).toBe(true);
  });

  it('shape the land as the sources describe it', () => {
    const top = (port: PortId, x: number, z: number) => heightAt(HARBOURS[port], x, z);
    // Table Mountain is level across the top.
    expect(Math.abs(top('cape-town', -16, -35) - top('cape-town', -9, -35))).toBeLessThan(0.8);
    // Praia's town is well above its shore.
    expect(top('praia', -5, -20) - top('praia', -5, -8)).toBeGreaterThan(3);
    // Funchal climbs all the way up from the sea.
    expect(top('funchal', -5, -26)).toBeGreaterThan(top('funchal', -5, -18));
    expect(top('funchal', -5, -18)).toBeGreaterThan(top('funchal', -5, -10));
    // The river at Singapore reaches the sea.
    for (const z of [-4, -8, -12, -18]) expect(top('singapore', -15, z)).toBeLessThan(0);
  });
});
