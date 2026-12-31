interface Wave {
  readonly x: number;
  readonly z: number;
  readonly length: number;
  readonly height: number;
  readonly pace: number;
}

const WAVES: readonly Wave[] = [
  { x: 0.8, z: 0.6, length: 21, height: 0.55, pace: 1.1 },
  { x: -0.35, z: 0.94, length: 13, height: 0.28, pace: 1.5 },
  { x: 0.98, z: -0.2, length: 7.5, height: 0.13, pace: 2.1 },
];

/** How tall the waves are for a sea from 0 (calm) to 1 (storm). */
export const seaHeight = (rough: number): number => 0.25 + 1.75 * rough;

/** One great wave: which way it runs, how far along that way its crest is, and its height. */
export interface Ridge {
  readonly x: number;
  readonly z: number;
  readonly at: number;
  readonly height: number;
}
export const FLAT: Ridge = { x: 0, z: 1, at: 0, height: 0 };
const RIDGE_WIDTH = 4.5;

/** Height of the sea at a point. The ship rides on this, and the shader below draws the same sea. */
export const swell = (x: number, z: number, time: number, rough: number, ridge = FLAT): number =>
  WAVES.reduce(
    (sum, w) => sum + w.height * Math.sin(((x * w.x + z * w.z) * 2 * Math.PI) / w.length - time * w.pace),
    0,
  ) *
    seaHeight(rough) +
  ridge.height * Math.exp(-(((x * ridge.x + z * ridge.z - ridge.at) / RIDGE_WIDTH) ** 2));

const f = (n: number): string => n.toFixed(5);

/** The same function for the graphics card, written from the same numbers. */
export const SWELL_GLSL = `
uniform vec4 ridge;
float ridgeAt(vec2 p) {
  float off = (dot(p, ridge.xy) - ridge.z) / ${f(RIDGE_WIDTH)};
  return ridge.w * exp(-off * off);
}
float swell(vec2 p, float time, float height) {
  return height * (${WAVES.map(
    (w) =>
      `${f(w.height)} * sin(dot(p, vec2(${f(w.x)}, ${f(w.z)})) * ${f((2 * Math.PI) / w.length)} - time * ${f(w.pace)})`,
  ).join(' + ')}) + ridgeAt(p);
}`;
