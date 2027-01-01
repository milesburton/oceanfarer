/** Downloads Natural Earth's land outlines, keeps the part of the world we sail in, and writes it for the chart. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PORTS } from '../src/content/ports.ts';

const ARCHIVE = 'https://naciscdn.org/naturalearth/50m/physical/ne_50m_land.zip';
const SHA256 = '0b8e670cf80dce9cbebe2a193bc44ba5602758c22e1fa603980553646d7ff162';
/** West, south, east, north. A little more than the chart shows. */
const KEEP = [-62, -52, 140, 68] as const;
/** Outlines smaller than this many square degrees are dropped, unless a port is near. */
const SMALLEST = 0.12;
const STEP = 0.09;

type Point = readonly [number, number];

/** Reads the rings out of a polygon shapefile. */
const readRings = (file: Buffer): readonly (readonly Point[])[] => {
  const rings: Point[][] = [];
  for (let at = 100; at < file.length; ) {
    const length = file.readInt32BE(at + 4) * 2;
    const start = at + 8;
    if (file.readInt32LE(start) === 5) {
      const parts = file.readInt32LE(start + 36);
      const points = file.readInt32LE(start + 40);
      const first = Array.from({ length: parts }, (_, i) => file.readInt32LE(start + 44 + i * 4));
      const base = start + 44 + parts * 4;
      first.forEach((from, i) => {
        const to = first[i + 1] ?? points;
        rings.push(
          Array.from({ length: to - from }, (_, j) => [
            file.readDoubleLE(base + (from + j) * 16),
            file.readDoubleLE(base + (from + j) * 16 + 8),
          ]),
        );
      });
    }
    at = start + length;
  }
  return rings;
};

const area = (ring: readonly Point[]): number =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [nx, ny] = ring[(i + 1) % ring.length] as Point;
      return sum + (x * ny - nx * y) / 2;
    }, 0),
  );
const nearPort = (ring: readonly Point[]): boolean =>
  ring.some(([x, y]) => Object.values(PORTS).some(({ at }) => Math.hypot(at[1] - x, at[0] - y) < 1.5));
const inside = ([x, y]: Point): boolean => x > KEEP[0] && x < KEEP[2] && y > KEEP[1] && y < KEEP[3];
const thin = (ring: readonly Point[], step: number): readonly Point[] => {
  let last: Point | undefined;
  return ring.filter((point) => {
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < step) return false;
    last = point;
    return true;
  });
};

const bytes = new Uint8Array(await (await fetch(ARCHIVE)).arrayBuffer());
const found = createHash('sha256').update(bytes).digest('hex');
if (found !== SHA256) throw new Error(`The map data has changed: expected ${SHA256}, got ${found}`);
const work = mkdtempSync(join(tmpdir(), 'oceanfarer-chart-'));
try {
  writeFileSync(join(work, 'land.zip'), bytes);
  execFileSync('unzip', ['-qo', join(work, 'land.zip'), '-d', work]);
  const rings = readRings(readFileSync(join(work, 'ne_50m_land.shp')))
    .filter((ring) => ring.some(inside) && (area(ring) > SMALLEST || nearPort(ring)))
    .map((ring) => thin(ring, area(ring) > SMALLEST ? STEP : 0.01))
    .filter((ring) => ring.length > 2)
    // Longitude and latitude in hundredths of a degree, one after the other.
    .map((ring) => ring.flatMap(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]));
  writeFileSync('src/content/land.json', `${JSON.stringify(rings)}\n`);
  console.log(`${rings.length} outlines, ${rings.reduce((n, r) => n + r.length / 2, 0)} points`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
