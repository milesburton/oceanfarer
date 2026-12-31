import {
  DepthTexture,
  HalfFloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Covered } from './chart.ts';
import { PALETTE, toRgb } from './palette.ts';

/** Rows of big pixels we aim for, whatever the size of the screen. */
const ROWS = 300;
/** World units from the top of the picture to the bottom. */
export const SPAN = 34;
const FAR = 200;

const POST = `
uniform sampler2D picture;
uniform sampler2D depths;
uniform vec2 size;
uniform vec3 palette[${PALETTE.length}];
uniform float time;
uniform float rain;
varying vec2 vUv;

float depthAt(vec2 offset) { return texture2D(depths, vUv + offset / size).r * ${FAR.toFixed(1)}; }

float bayer(vec2 p) {
  vec2 a = floor(mod(p, 2.0));
  vec2 b = floor(mod(p / 2.0, 2.0));
  float fine = a.x * 2.0 + a.y * 3.0 - a.x * a.y * 4.0;
  float coarse = b.x * 2.0 + b.y * 3.0 - b.x * b.y * 4.0;
  return (fine * 4.0 + coarse + 0.5) / 16.0 - 0.5;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec4 source = texture2D(picture, vUv);
  vec3 colour = pow(clamp(source.rgb, 0.0, 1.0), vec3(1.0 / 2.2));

  float here = depthAt(vec2(0.0));
  float edge = max(
    max(depthAt(vec2(1.0, 0.0)), depthAt(vec2(-1.0, 0.0))),
    max(depthAt(vec2(0.0, 1.0)), depthAt(vec2(0.0, -1.0)))
  ) - here;
  colour *= mix(1.0, 0.5, smoothstep(1.2, 2.0, edge));

  vec2 pixel = floor(vUv * size);
  float lane = pixel.x + floor(pixel.y * 0.4);
  float drop = fract(pixel.y / 46.0 + time * 3.2 + hash(vec2(lane, 3.0)) * 9.0);
  float falls = step(1.0 - rain * 0.09, hash(vec2(lane, 7.0))) * step(drop, 0.16);
  colour = mix(colour, vec3(0.62, 0.7, 0.72), falls * 0.55);

  colour += bayer(pixel) * 0.055 * source.a;
  vec3 best = palette[0];
  float least = 9.0;
  for (int i = 0; i < ${PALETTE.length}; i++) {
    vec3 gap = (palette[i] - colour) * vec3(0.8, 1.2, 0.9);
    float distance = dot(gap, gap);
    if (distance < least) { least = distance; best = palette[i]; }
  }
  gl_FragColor = vec4(best, 1.0);
}`;

export interface PixelView {
  readonly scene: Scene;
  readonly canvas: HTMLCanvasElement;
  readonly resize: () => void;
  /** Centres the picture in the part of the screen that panels leave clear. */
  readonly clear: (covered: Covered) => void;
  /** Shows more or less of the sea: world units from top to bottom. */
  readonly span: (units: number) => void;
  readonly render: (look: Vector3, time: number, rain: number) => void;
}

/** Draws a 3D scene small, in few colours, from the classic two-to-one isometric angle. */
export const createPixelView = (canvas: HTMLCanvasElement): PixelView => {
  const renderer = new WebGLRenderer({ canvas, antialias: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, FAR);
  // 30 degrees down gives lines that step two across and one down, as in old isometric games.
  const towards = new Vector3(1, Math.tan(Math.PI / 6) * Math.SQRT2, 1).normalize();
  camera.position.copy(towards);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(1, 1),
  });
  const uniforms = {
    picture: { value: target.texture },
    depths: { value: target.depthTexture },
    size: { value: new Vector2(1, 1) },
    palette: { value: PALETTE.map((hex) => new Vector3(...toRgb(hex))) },
    time: { value: 0 },
    rain: { value: 0 },
  };
  const post = new Scene();
  const sheet = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST,
      depthTest: false,
      depthWrite: false,
    }),
  );
  // The camera wanders off with the ship, and three.js would then skip the sheet and leave the page black.
  sheet.frustumCulled = false;
  post.add(sheet);
  let texel = 1;
  let shown = SPAN;
  let covered: Covered = { left: 0, bottom: 0, top: 0 };

  const resize = (): void => {
    const ratio = window.devicePixelRatio || 1;
    const [w, h] = [window.innerWidth * ratio, window.innerHeight * ratio];
    const scale = Math.max(1, Math.round(Math.min(w, h) / ROWS));
    const [columns, rows] = [Math.ceil(w / scale), Math.ceil(h / scale)];
    renderer.setSize(columns, rows, false);
    canvas.style.width = `${(columns * scale) / ratio}px`;
    canvas.style.height = `${(rows * scale) / ratio}px`;
    target.setSize(columns, rows);
    uniforms.size.value.set(columns, rows);
    texel = shown / Math.min(columns, rows);
    const across = Math.round((covered.left * ratio) / scale / 2) * texel;
    const down = Math.round(((covered.bottom - covered.top) * ratio) / scale / 2) * texel;
    camera.left = (-columns * texel) / 2 - across;
    camera.right = (columns * texel) / 2 - across;
    camera.top = (rows * texel) / 2 - down;
    camera.bottom = (-rows * texel) / 2 - down;
    camera.updateProjectionMatrix();
  };

  const clear = (next: Covered): void => {
    if (next.left === covered.left && next.bottom === covered.bottom && next.top === covered.top) return;
    covered = next;
    resize();
  };

  const span = (units: number): void => {
    if (units === shown) return;
    shown = units;
    resize();
  };

  const render = (look: Vector3, time: number, rain: number): void => {
    // Move only by whole pixels, or every edge shimmers as the camera follows the ship.
    const snap = (axis: Vector3) => Math.round(look.dot(axis) / texel) * texel;
    camera.position
      .copy(right)
      .multiplyScalar(snap(right))
      .addScaledVector(up, snap(up))
      .addScaledVector(towards, look.dot(towards) + FAR / 2);
    uniforms.time.value = time;
    uniforms.rain.value = rain;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(post, camera);
  };

  resize();
  return { scene, canvas, resize, clear, span, render };
};
