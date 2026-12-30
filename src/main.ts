import './style.css';
import { APP_NAME } from './config.ts';
import { HELM_RATE, type Helm, stepHelm } from './sim/helm.ts';
import { createPixelView } from './view/pixel.ts';
import { createVoyageView } from './view/voyage.ts';

const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from the page`);
  return found as T;
};
const slider = (id: string): (() => number) => {
  const input = element<HTMLInputElement>(id);
  return () => Number(input.value) / 100;
};

document.title = APP_NAME;
element('name').textContent = APP_NAME;
element('build').textContent = `${__BUILD_DATE__.slice(0, 10)} · ${__BUILD_COMMIT__}`;
const [sail, weather, cargo] = [slider('sail'), slider('weather'), slider('cargo')];

const held = new Set<string>();
const TURNS: Readonly<Record<string, number>> = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 };
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement) return;
  if (event.key in TURNS) held.add(event.key);
});
window.addEventListener('keyup', (event) => held.delete(event.key));
window.addEventListener('blur', () => held.clear());
for (const [id, key] of [
  ['port', 'ArrowLeft'],
  ['starboard', 'ArrowRight'],
] as const) {
  const button = element(id);
  button.addEventListener('pointerdown', () => held.add(key));
  for (const end of ['pointerup', 'pointerleave', 'pointercancel'])
    button.addEventListener(end, () => held.delete(key));
}

const view = createPixelView(element<HTMLCanvasElement>('sea'));
window.addEventListener('resize', view.resize);
const voyage = await createVoyageView(view, 'ship-medium');

let helm: Helm = { x: 0, z: 0, heading: 1.9, speed: 2, rudder: 0, sail: 1 };
let last = performance.now();
let owed = 0;
let time = 0;

const frame = (now: number): void => {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  owed += elapsed;
  time += elapsed;
  const rough = weather();
  const wind = { towards: 1.3, strength: 0.3 + 0.7 * rough };
  const rudder = [...held].reduce((sum, key) => sum + (TURNS[key] ?? 0), 0);
  while (owed >= 1 / HELM_RATE) {
    helm = stepHelm(helm, { rudder, sail: sail() }, wind, cargo());
    owed -= 1 / HELM_RATE;
  }
  voyage.draw(helm, { wind, rough, load: cargo() }, time);
  document.body.dataset.ready = 'true';
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
