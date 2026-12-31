import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import { PALETTE } from './palette.ts';
import { type Ridge, SWELL_GLSL, seaHeight } from './swell.ts';

const SIZE = 180;
const CELLS = 120;
const WAKE = 24;

const VERTEX = `
uniform float time;
uniform float height;
varying vec3 at;
${SWELL_GLSL}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.y = swell(world.xz, time, height);
  at = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform float time;
uniform float height;
uniform float rough;
uniform vec3 tones[5];
uniform vec3 foam;
uniform vec3 wake[${WAKE}];
varying vec3 at;
${SWELL_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float trail(vec2 p) {
  float nearest = 99.0;
  float age = 1.0;
  float strength = 0.0;
  for (int i = 0; i < ${WAKE - 1}; i++) {
    vec3 a = wake[i];
    vec3 b = wake[i + 1];
    vec2 along = b.xy - a.xy;
    float t = clamp(dot(p - a.xy, along) / max(dot(along, along), 0.0001), 0.0, 1.0);
    float gap = distance(p, a.xy + along * t);
    if (gap >= nearest) continue;
    nearest = gap;
    age = (float(i) + t) / ${(WAKE - 1).toFixed(1)};
    strength = mix(a.z, b.z, t);
  }
  // Two lines spreading from the stern, with churned water between them that settles first.
  float width = 0.7 + age * 2.4;
  float lines = 1.0 - abs(nearest - width) / 0.5;
  float churn = max(0.0, 1.0 - nearest / width) * max(0.0, 1.0 - age * 2.2) * 1.6;
  return max(lines, churn) * (1.0 - age) * strength;
}
void main() {
  float e = 0.4;
  float slopeX = swell(at.xz + vec2(e, 0.0), time, height) - swell(at.xz - vec2(e, 0.0), time, height);
  float slopeZ = swell(at.xz + vec2(0.0, e), time, height) - swell(at.xz - vec2(0.0, e), time, height);
  float ripple = noise(at.xz * vec2(0.9, 1.4) + time * vec2(0.5, 0.3)) * 0.6
               + noise(at.xz * 2.3 - time * vec2(0.4, 0.7)) * 0.4;
  float light = 0.42 + (slopeX * 0.6 - slopeZ * 0.35) * 0.55 + at.y * 0.09 + (ripple - 0.5) * 0.55;
  float band = clamp(floor(light * 5.0), 0.0, 4.0);
  vec3 colour = tones[int(band)];
  float crest = (at.y - ridgeAt(at.xz)) / max(height, 0.01) + (ripple - 0.5) * 1.3;
  if (crest > mix(1.35, 0.62, rough)) colour = foam;
  // A broken white line runs along the top of a great sea.
  if (ridge.w > 0.5 && ridgeAt(at.xz) > ridge.w * (0.8 + ripple * 0.3)) colour = foam;
  if (trail(at.xz) > 0.2 + ripple * 0.45) colour = foam;
  // No alpha marks the sea as already flat colour, so the picture is not dithered here.
  gl_FragColor = vec4(colour, 0.0);
}`;

const colours = (indexes: readonly number[]): readonly Color[] =>
  indexes.map((i) => new Color(PALETTE[i] as string));
const FAIR = colours([1, 2, 3, 3, 4]);
const FOUL = colours([8, 0, 9, 9, 10]);
const FOAM = [new Color(PALETTE[7]), new Color(PALETTE[12])] as const;

export interface Sea {
  readonly mesh: Mesh;
  readonly update: (time: number, rough: number, x: number, z: number, ridge: Ridge) => void;
  /** Forgets the wake, when she is suddenly somewhere else. */
  readonly calm: () => void;
  /** Leaves foam behind the ship. Strength runs from 0 to 1. */
  readonly trace: (x: number, z: number, strength: number) => void;
}

export const createSea = (): Sea => {
  const wake = Array.from({ length: WAKE }, () => new Vector3());
  const uniforms = {
    time: { value: 0 },
    height: { value: 1 },
    ridge: { value: new Vector4(0, 1, 0, 0) },
    rough: { value: 0 },
    tones: { value: FAIR.map((c) => c.clone()) },
    foam: { value: FOAM[0].clone() },
    wake: { value: wake },
  };
  const geometry = new PlaneGeometry(SIZE, SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }),
  );
  mesh.frustumCulled = false;

  const update = (time: number, rough: number, x: number, z: number, ridge: Ridge): void => {
    uniforms.ridge.value.set(ridge.x, ridge.z, ridge.at, ridge.height);
    uniforms.time.value = time;
    uniforms.rough.value = rough;
    uniforms.height.value = seaHeight(rough);
    uniforms.tones.value.forEach((tone, i) => {
      tone.lerpColors(FAIR[i] as Color, FOUL[i] as Color, rough);
    });
    uniforms.foam.value.lerpColors(FOAM[0], FOAM[1], rough * 0.6);
    const cell = SIZE / CELLS;
    mesh.position.set(Math.round(x / cell) * cell, 0, Math.round(z / cell) * cell);
  };

  let started = false;
  const trace = (x: number, z: number, strength: number): void => {
    if (!started) for (const point of wake) point.set(x, z, 0);
    started = true;
    const [head, next] = wake as [Vector3, Vector3];
    head.set(x, z, strength);
    if (Math.hypot(x - next.x, z - next.y) < 1.1) return;
    for (let i = WAKE - 1; i > 0; i--) (wake[i] as Vector3).copy(wake[i - 1] as Vector3);
  };

  const calm = (): void => {
    started = false;
  };
  return { mesh, update, calm, trace };
};
