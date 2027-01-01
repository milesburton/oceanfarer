import './style.css';
import { APP_NAME } from './config.ts';
import type { PortId } from './content/ports.ts';
import { PORTS } from './content/ports.ts';
import { nextOrder } from './sim/captain.ts';
import { attempt } from './sim/commands.ts';
import { confront, meet, steerOn } from './sim/hazard.ts';
import { HELM_RATE, type Helm, stepHelm } from './sim/helm.ts';
import { bears } from './sim/pirates.ts';
import { legsFrom } from './sim/route.ts';
import type { HazardKind } from './sim/scene.ts';
import { loadOf } from './sim/ship.ts';
import type { Command, Voyage } from './sim/types.ts';
import { advanceDay, commandShip, createVoyage, placeOf, weatherToday } from './sim/voyage.ts';
import { createSaves } from './storage.ts';
import { date, money } from './ui/format.ts';
import { aftermath, briefing, SAIL_MORE } from './ui/helm.ts';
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

/** `?try=storm`, `rocks` or `pirates` goes straight to one hazard, in a ship the captain fitted out. */
const rehearsal = (): Voyage | undefined => {
  const kind = query.get('try');
  if (kind !== 'storm' && kind !== 'rocks' && kind !== 'pirates') return undefined;
  let now = createVoyage(newSeed());
  while (!now.passage || now.passage.days < 5) now = advanceDay(commandShip(now));
  return confront(now, kind satisfies HazardKind);
};
/** `?port=funchal` starts in any port, with an empty ship. */
const visit = (): Voyage | undefined => {
  const port = (Object.keys(PORTS) as PortId[]).find((id) => id === query.get('port'));
  return port && { ...createVoyage(newSeed()), port };
};
const saved = query.has('port')
  ? visit()
  : query.has('try')
    ? rehearsal()
    : query.has('seed')
      ? undefined
      : saves.load();
let voyage: Voyage = saved ?? createVoyage(newSeed());
let desk: Desk = { tab: 'Ship', plan: firstPort(voyage.port) };
let speed = 1;
let scenery: 'chart' | 'ship' = voyage.passage ? 'chart' : 'ship';
let close = false;
/** What the player is being asked. The voyage waits for the answer. */
let asking: 'start' | 'new' | 'brief' | 'after' | undefined = saved
  ? saved.hazard && !saved.auto && !saved.hazard.mate
    ? 'brief'
    : undefined
  : 'start';
/** Entries in the log when the last hazard began, to tell its story afterwards. */
let logged = voyage.log[0];
let [owedSteps, unshown, unsaved] = [0, 0, 0];
/** Seconds towards the next day, and the ship's place at the last one. */
let clock = 0;
let before = placeOf(voyage);
let stale = true;

const update = (next: Voyage): void => {
  if (next === voyage) return;
  const moved = next.day !== voyage.day;
  if (moved) before = next.passage ? placeOf(voyage) : placeOf(next);
  if (next.port !== voyage.port || (voyage.passage && !next.passage)) {
    desk = { tab: 'Ashore', plan: firstPort(next.port) };
    scenery = 'ship';
  }
  if (next.passage && !voyage.passage) {
    [clock, before] = [0, placeOf(next)];
    scenery = 'chart';
  }
  voyage = next;
  stale = true;
  saves.save(voyage);
};

const begin = (auto: boolean): void => {
  voyage = createVoyage(newSeed(), auto);
  desk = { tab: 'Ship', plan: firstPort('portsmouth') };
  scenery = 'ship';
  [clock, before, asking, stale] = [0, placeOf(voyage), undefined, true];
  if (speed === 0) speed = 1;
  saves.save(voyage);
};

/** Moves a hazard on. It changes many times a second, so it is shown and saved less often. */
const steer = (seconds: number): void => {
  // By hand it always runs at the speed people can steer.
  const byHand = !voyage.auto && !voyage.hazard?.mate;
  owedSteps += seconds * pace * HELM_RATE * (byHand ? 1 : speed);
  const steps = Math.floor(owedSteps);
  if (steps === 0) return;
  owedSteps -= steps;
  const next = steerOn(voyage, steps);
  if (!next.hazard) {
    helm = { ...MOORED, speed: 3, sail: 0.8 };
    update(next);
    if (!voyage.auto && !voyage.mateSteers && !voyage.ended) asking = 'after';
    return;
  }
  voyage = next;
  unshown += seconds;
  unsaved += seconds;
  if (unshown > 0.12) [unshown, stale] = [0, true];
  if (unsaved > 1) {
    unsaved = 0;
    saves.save(voyage);
  }
};

/** Lets the day begin, unless something is in the way. */
const newDay = (): boolean => {
  const met = meet(voyage);
  if (!met.hazard) {
    update(advanceDay(voyage));
    return true;
  }
  [logged, owedSteps] = [voyage.log[0], 0];
  update(met);
  if (!voyage.auto && !met.hazard.mate) asking = 'brief';
  return false;
};

const command = (order: Command): void => {
  const outcome = attempt(voyage, order);
  if ('voyage' in outcome) update(outcome.voyage);
};

const ANSWERS: Readonly<Record<Ask['ask'], (ask: Ask) => void>> = {
  tab: (ask) => {
    if (!('to' in ask) || ask.to === desk.tab) return;
    // The chart helps with choosing where to go, and the town with everything else.
    if (ask.to === 'Sail' || desk.tab === 'Sail') scenery = ask.to === 'Sail' ? 'chart' : 'ship';
    desk = { ...desk, tab: ask.to as Tab };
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
  auto: () => {
    command({ type: 'setAuto', on: !voyage.auto });
    if (voyage.auto && (asking === 'brief' || asking === 'after')) asking = undefined;
  },
  new: () => {
    asking = 'new';
  },
  'cancel-new': () => {
    asking = undefined;
  },
  'confirm-new': () => begin(false),
  start: () => begin(true),
  steer: () => {
    asking = undefined;
  },
  mate: () => {
    asking = undefined;
    command({ type: 'handOver', on: true });
  },
  'sail-on': () => {
    asking = undefined;
  },
};

const pressedOn = ({ target }: Event, kind: string): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(`[data-${kind}]:not(:disabled)`) : null;
const act = (target: HTMLElement | null): void => {
  if (!target?.dataset.does) return;
  const does = JSON.parse(target.dataset.does) as Command | Ask;
  if ('ask' in does) ANSWERS[does.ask](does);
  else {
    command(does);
    // Handing over is an answer to the briefing too.
    if (does.type === 'handOver' && asking === 'brief') asking = undefined;
  }
  stale = true;
};
document.addEventListener('click', (event) => act(pressedOn(event, 'does')));

type Side = 'port' | 'starboard';
/** What holds the wheel over, and which way: a key by name, or a finger by number. */
const holding = new Map<string | number, Side>();
const turnWheel = (holder: string | number, side?: Side): void => {
  if (side) holding.set(holder, side);
  else if (!holding.delete(holder)) return;
  if (!voyage.hazard) return;
  const held = new Set(holding.values());
  const rudder = (held.has('starboard') ? 1 : 0) - (held.has('port') ? 1 : 0);
  if (!voyage.auto && !voyage.hazard.mate)
    command({ type: 'steer', rudder, sail: voyage.hazard.orders.sail });
};
document.addEventListener('pointerdown', (event) => {
  const wheel = pressedOn(event, 'hold');
  if (wheel) turnWheel(event.pointerId, wheel.dataset.hold as Side);
  // A second finger never makes a click, so firing while steering has to be caught here.
  else if (event.pointerType === 'touch' && !event.isPrimary) act(pressedOn(event, 'does'));
});
for (const end of ['pointerup', 'pointercancel'] as const)
  window.addEventListener(end, (event) => turnWheel(event.pointerId));
window.addEventListener('blur', () => {
  for (const holder of [...holding.keys()]) turnWheel(holder);
});
// Holding a button down is steering, not asking for a menu.
document.addEventListener('contextmenu', (event) => {
  if (pressedOn(event, 'hold')) event.preventDefault();
});

const KEYS: Readonly<Record<string, Side>> = {
  ArrowLeft: 'port',
  a: 'port',
  ArrowRight: 'starboard',
  d: 'starboard',
};
const TRIM: Readonly<Record<string, number>> = {
  ArrowUp: SAIL_MORE,
  w: SAIL_MORE,
  ArrowDown: -SAIL_MORE,
  s: -SAIL_MORE,
};
window.addEventListener('keydown', (event) => {
  const { hazard } = voyage;
  if (!hazard || asking || voyage.auto || hazard.mate || event.ctrlKey || event.metaKey) return;
  const [side, trim] = [KEYS[event.key], TRIM[event.key]];
  if (side && !event.repeat) turnWheel(event.key, side);
  if (trim) {
    const sail = Math.min(1, Math.max(0.05, hazard.orders.sail + trim));
    command({ type: 'steer', rudder: hazard.orders.rudder, sail });
  }
  if (event.key === ' ' && !event.repeat && hazard.kind === 'pirates') {
    const at = bears(hazard);
    if (at) command({ type: 'fire', side: at });
  }
  // Otherwise the page scrolls, or space presses whichever button was last used.
  if (side || trim || event.key === ' ') event.preventDefault();
});
window.addEventListener('keyup', (event) => {
  turnWheel(event.key);
});

const barHtml = (): string => {
  const where = voyage.passage ? 'At sea' : PORTS[voyage.port].name;
  const speeds = SPEEDS.map((each) =>
    button(each === 0 ? 'Pause' : `×${each}`, { ask: 'speed', to: each }, { pressed: speed === each }),
  ).join('');
  const views = `${button(
    scenery === 'chart' ? 'See the ship' : 'See the chart',
    { ask: 'view' },
    { brief: scenery === 'chart' ? 'Ship' : 'Chart' },
  )}${
    scenery === 'chart'
      ? button(close ? 'Whole chart' : 'Closer', { ask: 'zoom' }, { brief: close ? 'Whole' : 'Zoom' })
      : ''
  }`;
  return `<h1>${APP_NAME}</h1><p><strong>${date(voyage.day)}</strong> · ${where} · <strong>${money(voyage.money)}</strong></p>
<div class="controls">${speeds}${button('Automatic', { ask: 'auto' }, { pressed: voyage.auto, brief: 'Auto' })}${voyage.hazard ? '' : views}${button('New voyage', { ask: 'new' }, { brief: 'New' })}</div>`;
};

const cardHtml = (): string => {
  if (asking === 'start')
    return `<h2>Portsmouth, 1 March 1825</h2><p>You have £3,500 and a plan: buy a ship, hire a crew, and trade your way to Singapore. The only way there is round the Cape of Good Hope.</p>
<p>Too little food and the crew will starve. Too much cargo and a storm could sink you.</p>
<p class="row">${button('I will be captain', { ask: 'confirm-new' })}${button('Watch an automatic captain', { ask: 'start' })}</p><p><small>You can swap at any time.</small></p>`;
  if (asking === 'new')
    return `<h2>Start again?</h2><p>This voyage will be lost.</p><p class="row">${button('Start a new voyage', { ask: 'confirm-new' })}${button('Keep sailing', { ask: 'cancel-new' })}</p>`;
  if (asking === 'brief' && voyage.hazard) return briefing(voyage.hazard.kind);
  if (asking === 'after') {
    const since = logged ? voyage.log.indexOf(logged) : -1;
    return aftermath(voyage, since < 0 ? 1 : since);
  }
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
  document.body.dataset.scene = voyage.hazard ? 'ship' : scenery;
  if (voyage.hazard) document.body.dataset.danger = voyage.hazard.kind;
  else delete document.body.dataset.danger;
  document.body.dataset.day = String(voyage.day);
  document.body.dataset.ended = voyage.ended?.how ?? '';
  if (voyage.port) setting();
};

const chart = createChart(chartCanvas, labels);
const view = createPixelView(seaCanvas);
const ship = await createVoyageView(view);
const setting = (): void => ship.show(voyage.ship.kind, voyage.passage ? undefined : voyage.port);
window.addEventListener('resize', view.resize);

/** Moves the voyage on: the captain's orders one at a time, then the day. */
const tick = (seconds: number): void => {
  if (asking || speed === 0) return;
  if (voyage.hazard) {
    steer(seconds);
    return;
  }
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
    // A hazard holds the day up, and it passes as soon as she is through.
    const length = voyage.passage ? DAY : ORDER;
    if ((voyage.passage || voyage.auto) && newDay()) clock -= length;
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
  const { hazard } = voyage;
  const still = Boolean(asking) || speed === 0;
  if (!hazard || !still) time += seconds;
  view.clear(covered());
  const { wind, kind } = weatherToday(voyage);
  const target = !voyage.passage ? 0.05 : kind === 'storm' ? 1 : wind * 0.45;
  rough += (target - rough) * Math.min(1, seconds * 0.8);
  const breeze = { towards: 1.1, strength: voyage.passage ? wind : 0.15 };
  if (hazard) {
    const swellNow = hazard.kind === 'storm' ? 0.8 : 0.25;
    rough += (swellNow - rough) * Math.min(1, seconds * 2);
    ship.draw(hazard.helm, { wind: hazard.wind, rough, load: loadOf(voyage), hazard }, time);
    return;
  }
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
  if (scenery === 'chart' && !voyage.hazard) drawChart();
  else drawShip(seconds);
  document.body.dataset.ready = 'true';
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
