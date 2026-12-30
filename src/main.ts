import './style.css';
import { APP_NAME } from './config.ts';
import type { PortId } from './content/ports.ts';
import { PORTS } from './content/ports.ts';
import { nextOrder } from './sim/captain.ts';
import { attempt } from './sim/commands.ts';
import { HELM_RATE, type Helm, stepHelm } from './sim/helm.ts';
import { legsFrom } from './sim/route.ts';
import { loadOf } from './sim/ship.ts';
import type { Command, Voyage } from './sim/types.ts';
import { advanceDay, createVoyage, placeOf, weatherToday } from './sim/voyage.ts';
import { createSaves } from './storage.ts';
import { date, money } from './ui/format.ts';
import { type Ask, button, show } from './ui/html.ts';
import { type Desk, endCard, logbook, nextToStock, panel, type Tab } from './ui/panels.ts';
import { type Covered, createChart } from './view/chart.ts';
import { createPixelView } from './view/pixel.ts';
import { createVoyageView } from './view/voyage.ts';

/** Seconds a day at sea lasts at normal speed, and between the captain's orders in port. */
const DAY = 6;
const ORDER = 0.7;
/** Seconds the result stays up before an automatic captain sets out again. */
const NEXT_VOYAGE = 15;
const SPEEDS = [0, 1, 3, 10] as const;

const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from the page`);
  return found as T;
};
const query = new URLSearchParams(location.search);
/** For tests: `?pace=20` runs everything twenty times faster, `?seed=7` picks the voyage. */
const pace = Math.max(1, Number(query.get('pace')) || 1);
const newSeed = (): number =>
  Number(query.get('seed')) || (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) % 1e9;

const saves = createSaves(() => localStorage);
const [bar, side, book, card, chartCanvas, seaCanvas, labels] = [
  element('bar'),
  element('panel'),
  element('log'),
  element('card'),
  element<HTMLCanvasElement>('chart'),
  element<HTMLCanvasElement>('sea'),
  element('labels'),
];
document.title = APP_NAME;
element('build').textContent = `${__BUILD_DATE__.slice(0, 10)} · ${__BUILD_COMMIT__}`;

const firstPort = (from: PortId): PortId => legsFrom(from)[0]?.to ?? 'singapore';

const saved = query.has('seed') ? undefined : saves.load();
let voyage: Voyage = saved ?? createVoyage(newSeed());
let desk: Desk = { tab: 'Ship', plan: firstPort(voyage.port) };
let speed = 1;
let scenery: 'chart' | 'ship' = 'chart';
let close = false;
let asking: 'start' | 'new' | undefined = saved ? undefined : 'start';
/** Seconds towards the next day, and the ship's place at the last one. */
let clock = 0;
let before = placeOf(voyage);
let stale = true;

const update = (next: Voyage): void => {
  if (next === voyage) return;
  const moved = next.day !== voyage.day;
  if (moved) before = next.passage ? placeOf(voyage) : placeOf(next);
  if (next.port !== voyage.port || (voyage.passage && !next.passage))
    desk = { tab: next.port === 'portsmouth' ? 'Ship' : 'Stores', plan: firstPort(next.port) };
  if (next.passage && !voyage.passage) [clock, before] = [0, placeOf(next)];
  voyage = next;
  stale = true;
  saves.save(voyage);
};

const begin = (auto: boolean): void => {
  voyage = createVoyage(newSeed(), auto);
  desk = { tab: 'Ship', plan: firstPort('portsmouth') };
  [clock, before, asking, stale] = [0, placeOf(voyage), undefined, true];
  if (speed === 0) speed = 1;
  saves.save(voyage);
};

const command = (order: Command): void => {
  const outcome = attempt(voyage, order);
  if ('voyage' in outcome) update(outcome.voyage);
};

const ANSWERS: Readonly<Record<Ask['ask'], (ask: Ask) => void>> = {
  tab: (ask) => {
    if ('to' in ask) desk = { ...desk, tab: ask.to as Tab };
    side.scrollTop = 0;
  },
  plan: (ask) => {
    if ('to' in ask) desk = { ...desk, plan: ask.to as PortId };
  },
  speed: (ask) => {
    if ('to' in ask) speed = Number(ask.to);
  },
  view: () => {
    scenery = scenery === 'chart' ? 'ship' : 'chart';
  },
  zoom: () => {
    close = !close;
  },
  rest: () => update(advanceDay(voyage)),
  stock: () => {
    for (let i = 0; i < 20; i++) {
      const order = nextToStock(voyage, desk.plan);
      if (!order) return;
      command(order);
    }
  },
  auto: () => command({ type: 'setAuto', on: !voyage.auto }),
  new: () => {
    asking = 'new';
  },
  'cancel-new': () => {
    asking = undefined;
  },
  'confirm-new': () => begin(false),
  start: () => begin(true),
};

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-does]') : null;
  if (!target?.dataset.does) return;
  const does = JSON.parse(target.dataset.does) as Command | Ask;
  if ('ask' in does) ANSWERS[does.ask](does);
  else command(does);
  stale = true;
});

const barHtml = (): string => {
  const where = voyage.passage ? 'At sea' : PORTS[voyage.port].name;
  const speeds = SPEEDS.map((each) =>
    button(each === 0 ? 'Pause' : `×${each}`, { ask: 'speed', to: each }, { pressed: speed === each }),
  ).join('');
  return `<h1>${APP_NAME}</h1><p><strong>${date(voyage.day)}</strong> · ${where} · <strong>${money(voyage.money)}</strong></p>
<div class="controls">${speeds}${button('Automatic', { ask: 'auto' }, { pressed: voyage.auto })}${button(
    scenery === 'chart' ? 'See the ship' : 'See the chart',
    { ask: 'view' },
  )}${scenery === 'chart' ? button(close ? 'Whole chart' : 'Closer', { ask: 'zoom' }) : ''}${button('New voyage', { ask: 'new' })}</div>`;
};

const cardHtml = (): string => {
  if (asking === 'start')
    return `<h2>Portsmouth, 1 March 1825</h2><p>You have £3,500 and a plan: buy a ship, hire a crew, and trade your way to Singapore. The only way there is round the Cape of Good Hope.</p>
<p>Too little food and the crew will starve. Too much cargo and a storm could sink you.</p>
<p class="row">${button('I will be captain', { ask: 'confirm-new' })}${button('Watch an automatic captain', { ask: 'start' })}</p><p><small>You can swap at any time.</small></p>`;
  if (asking === 'new')
    return `<h2>Start again?</h2><p>This voyage will be lost.</p><p class="row">${button('Start a new voyage', { ask: 'confirm-new' })}${button('Keep sailing', { ask: 'cancel-new' })}</p>`;
  return endCard(
    voyage,
    `${button('Sail again', { ask: 'confirm-new' })}${button('Watch an automatic captain', { ask: 'start' })}`,
  );
};

const refresh = (): void => {
  stale = false;
  show(bar, barHtml());
  show(side, panel(voyage, desk));
  show(book, logbook(voyage));
  const html = cardHtml();
  card.hidden = !html;
  show(card, html);
  document.body.dataset.scene = scenery;
  document.body.dataset.day = String(voyage.day);
  document.body.dataset.ended = voyage.ended?.how ?? '';
  if (voyage.port) setting();
};

const chart = createChart(chartCanvas, labels);
const view = createPixelView(seaCanvas);
const ship = await createVoyageView(view);
const setting = (): void =>
  ship.show(voyage.ship.kind, voyage.passage ? 'sea' : voyage.port === 'portsmouth' ? 'home' : 'abroad');
window.addEventListener('resize', view.resize);

/** Moves the voyage on: the captain's orders one at a time, then the day. */
const tick = (seconds: number): void => {
  if (asking || speed === 0) return;
  clock += seconds * speed * pace;
  if (voyage.ended) {
    if (voyage.auto && clock / speed / pace > NEXT_VOYAGE) begin(true);
    return;
  }
  if (!voyage.auto && !voyage.passage) {
    clock = 0;
    return;
  }
  // Orders at sea take no time to read, so only those in port are spaced out.
  for (let i = 0; i < 200 && voyage.auto && !voyage.ended && (voyage.passage || clock >= ORDER); i++) {
    const order = nextOrder(voyage);
    if (!order) break;
    if (!voyage.passage) clock -= ORDER;
    command(order);
  }
  if (!voyage.ended && clock >= (voyage.passage ? DAY : ORDER)) {
    clock -= voyage.passage ? DAY : ORDER;
    if (voyage.passage || voyage.auto) update(advanceDay(voyage));
  }
};

const MOORED: Helm = { x: 0, z: 0, heading: Math.PI / 2, speed: 0, rudder: 0, sail: 0 };
let helm = MOORED;
const CANVAS = { easy: 0.45, plain: 0.85, press: 1 } as const;
let [rough, time, owed] = [0.1, 0, 0];

/** What the panels hide, so pictures can be centred in the rest. */
const covered = (): Covered => {
  const box = side.getBoundingClientRect();
  return box.width < window.innerWidth * 0.7
    ? { left: box.right, bottom: 0, top: bar.offsetHeight }
    : { left: 0, bottom: window.innerHeight - box.top, top: book.getBoundingClientRect().bottom };
};

const drawShip = (seconds: number): void => {
  time += seconds;
  view.clear(covered());
  const { wind, kind } = weatherToday(voyage);
  const target = !voyage.passage ? 0.05 : kind === 'storm' ? 1 : wind * 0.45;
  rough += (target - rough) * Math.min(1, seconds * 0.8);
  const breeze = { towards: 1.1, strength: voyage.passage ? wind : 0.15 };
  owed += seconds;
  while (owed >= 1 / HELM_RATE) {
    owed -= 1 / HELM_RATE;
    helm = voyage.passage
      ? stepHelm(helm, { rudder: 0, sail: CANVAS[voyage.canvas] }, breeze, loadOf(voyage))
      : MOORED;
  }
  ship.draw(helm, { wind: breeze, rough, load: loadOf(voyage) }, time);
};

const drawChart = (): void => {
  const here = placeOf(voyage);
  const t = Math.min(1, clock / DAY);
  const plan = voyage.passage?.to ?? desk.plan;
  chart.draw(
    {
      ship: voyage.passage
        ? [before[0] + (here[0] - before[0]) * t, before[1] + (here[1] - before[1]) * t]
        : here,
      ...(voyage.ended ? {} : { leg: { from: voyage.port, to: plan, sailing: Boolean(voyage.passage) } }),
      visited: voyage.tally.ports,
      close,
    },
    covered(),
  );
};

let last = performance.now();
const frame = (now: number): void => {
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  tick(seconds);
  if (stale) refresh();
  if (scenery === 'chart') drawChart();
  else drawShip(seconds);
  document.body.dataset.ready = 'true';
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
