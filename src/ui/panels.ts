import { CARGO, GOOD_IDS, GOODS, type GoodId } from '../content/goods.ts';
import { HARBOURS } from '../content/harbours.ts';
import { NOTES } from '../content/notes.ts';
import { PORTS, type PortId } from '../content/ports.ts';
import { ROLES, type Role, SHIPS, type ShipKind } from '../content/ships.ts';
import { waterAt } from '../content/waters.ts';
import { accountOf, gainOf, type Line, ledger, type Remark } from '../sim/account.ts';
import { daysFor, wantedStores } from '../sim/captain.ts';
import { attempt } from '../sim/commands.ts';
import { wagesOwed } from '../sim/crew.ts';
import { isForHire, isOffered, priceOf, sellPrice, usualSale } from '../sim/market.ts';
import { type Outlook, outlookOf } from '../sim/outlook.ts';
import { findLeg, legsFrom, milesOf } from '../sim/route.ts';
import { mendsBy, REFIT, refitCost, SPARE } from '../sim/ship.ts';
import { amountOf, wholeUnits } from '../sim/stores.ts';
import type { Command, Part, Voyage } from '../sim/types.ts';
import { placeOf, weatherToday } from '../sim/voyage.ts';
import { date, days, miles, money, units } from './format.ts';
import { helmPanel } from './helm.ts';
import { button, escaped, type Mood, meter } from './html.ts';
import { aboutWaters, noteList } from './notes.ts';

export const TABS = ['Ashore', 'Ship', 'Crew', 'Stores', 'Cargo', 'Sail'] as const;
export type Tab = (typeof TABS)[number];

export interface Desk {
  readonly tab: Tab;
  readonly plan: PortId;
}

/** A button for an order, greyed out with the reason when it cannot be done. */
const order = (voyage: Voyage, label: string, command: Command, name?: string): string => {
  const outcome = attempt(voyage, command);
  const problem = 'problem' in outcome ? outcome.problem : undefined;
  return button(label, command, {
    disabled: voyage.auto || Boolean(problem),
    ...(name ? { name: problem ? `${name}: ${problem}` : name } : {}),
  });
};

export const loadWords = (load: number): readonly [string, Mood] =>
  load > 1
    ? ['Overloaded: slow, and a storm could swamp her', 'bad']
    : load > 0.9
      ? ['Fully laden', 'poor']
      : load > 0.4
        ? ['Well laden', 'good']
        : ['Riding high', 'good'];

/** The ship from the side, sinking as she is loaded, with a line at the safe limit. */
export const loadPicture = (load: number): string => {
  const sink = Math.min(1.6, load) * 20;
  const [words, mood] = loadWords(load);
  return `<figure class="load ${mood}"><svg viewBox="0 -44 200 118" role="img" aria-label="${words}">
<g transform="translate(0 ${sink.toFixed(1)})"><path class="mast" d="M66 14V-34M118 14V-40M48 -20h36M98 -26h40"/><path class="timber" d="M18 6h30v7h92l44-9q-8 26-24 38H40Q24 36 18 6z"/><path class="limit" d="M25 26h146"/></g>
<path class="water" d="M0 46h200v28H0z"/></svg>
<figcaption>${words} <small>${Math.round(load * 100)}% of a safe load</small></figcaption></figure>`;
};

const condition = (value: number): Mood => (value >= 70 ? 'good' : value >= 40 ? 'poor' : 'bad');
const partMeter = (label: string, value: number): string =>
  meter(label, value / 100, `${Math.round(value)}%`, condition(value));

const mendButton = (voyage: Voyage, part: Part): string =>
  order(voyage, `Mend ${part} (+${mendsBy(voyage, part)}, 1 ${SPARE[part]})`, { type: 'mend', part });

const shipTab = (voyage: Voyage): string => {
  const { ship, port } = voyage;
  const market = (Object.keys(SHIPS) as ShipKind[])
    .map((kind) => {
      const { name, price, holds, hands, berths, guns } = SHIPS[kind];
      const mine = kind === ship.kind;
      return `<li class="pair"><div><strong>${name}</strong> ${money(price)}<br><small>Carries ${holds} tonnes. Needs ${hands} people, sleeps ${berths}. ${guns} guns a side.</small></div>${
        mine ? '<em>Yours</em>' : order(voyage, 'Buy her', { type: 'chooseShip', kind }, `Buy the ${name}`)
      }</li>`;
    })
    .join('');
  const refit = (part: Part) =>
    order(voyage, `Refit ${part} (+${REFIT}, ${money(refitCost(voyage))})`, { type: 'refit', part });
  return `<h2>${SHIPS[ship.kind].name}</h2>${partMeter('Hull', ship.hull)}${partMeter('Sails', ship.sails)}
<p class="row">${refit('hull')}${refit('sails')}</p><p class="row">${mendButton(voyage, 'hull')}${mendButton(voyage, 'sails')}</p>
${port === 'portsmouth' ? `<h3>Ships for sale</h3><ul class="cards">${market}</ul>` : ''}`;
};

const crewList = (voyage: Voyage): string =>
  voyage.crew.length === 0
    ? '<p>Nobody has signed on yet.</p>'
    : `<ul class="crew">${voyage.crew
        .map((s) => {
          const state = s.fever > 0 ? 'fever' : s.reserves === 0 ? 'scurvy' : s.health < 60 ? 'weak' : 'well';
          return `<li class="${state}"><span>${escaped(s.name)}</span><span>${ROLES[s.role].name}</span><span>${state}</span>${
            voyage.passage ? '' : order(voyage, '×', { type: 'dismiss', id: s.id }, `Pay off ${s.name}`)
          }</li>`;
        })
        .join('')}</ul>`;

const crewTab = (voyage: Voyage): string => {
  const { hands, berths } = SHIPS[voyage.ship.kind];
  const owed = wagesOwed(voyage.crew.filter((s) => s.unpaid > 0));
  const roles = (Object.keys(ROLES) as Role[])
    .map((role) => {
      const { name, wage, use } = ROLES[role];
      const aboard = voyage.crew.filter((s) => s.role === role).length;
      return `<li class="pair"><div><strong>${name}</strong> <span class="count">${aboard}</span> ${money(wage)} a month<br><small>${isForHire(voyage.seed, voyage.port, role) ? use : 'Nobody here wants this work'}</small></div>${order(
        voyage,
        'Hire',
        { type: 'hire', role },
        `Hire a ${name.toLowerCase()}`,
      )}</li>`;
    })
    .join('');
  return `<h2>Crew: ${voyage.crew.length} of ${berths} berths</h2>
<p>She needs ${hands} fit people to sail well. The first month is paid in advance.</p>
<ul class="cards">${roles}</ul>
<p class="row">${order(voyage, owed > 0 ? `Pay the crew ${money(owed)}` : 'Nobody is owed pay', { type: 'payCrew' })}</p>${crewList(voyage)}`;
};

const USES: Readonly<Partial<Record<GoodId, string>>> = {
  'salt-meat': 'Keeps for over a year',
  biscuit: 'Keeps about eight months',
  'fresh-food': 'Prevents scurvy, but rots in two weeks',
  lemons: 'Prevent scurvy. Keep about six weeks',
  water: 'Turns foul after two months',
  timber: 'Mends the hull at sea',
  canvas: 'Mends the sails at sea',
  medicine: 'Helps with fever',
  cloth: 'Light for its value',
  ironware: 'Heavy for its value',
  wine: 'Improves on the voyage',
  salt: 'Cheap and bulky',
  sugar: 'Wanted most in Britain',
  cinnamon: 'Wanted most in Britain',
  pepper: 'Traded all over the east',
};

const goodRow = (voyage: Voyage, good: GoodId, advice?: number, hearsay = ''): string => {
  const { name, unit } = GOODS[good];
  const held = amountOf(voyage.stores, good);
  const short = advice !== undefined && wholeUnits(voyage.stores, good) < advice;
  const buys = `sells for ${money(sellPrice(voyage, good))}`;
  const price = isOffered(voyage.port, good)
    ? `${money(priceOf(voyage.seed, voyage.port, good))} a ${unit}, ${buys}`
    : `A ${unit} ${buys}`;
  const trade = (type: 'buy' | 'sell', amount: number) =>
    order(
      voyage,
      `${type === 'buy' ? '+' : '−'}${amount}`,
      { type, good, amount },
      `${type === 'buy' ? 'Buy' : 'Sell'} ${amount} ${name.toLowerCase()}`,
    );
  return `<li><div><strong>${name}</strong> <small>${price}. ${USES[good] ?? ''}${hearsay}</small></div><div class="trade">${trade('sell', 10)}${trade('sell', 1)}<output>${units(held)}</output>${trade(
    'buy',
    1,
  )}${trade('buy', 10)}${advice === undefined ? '' : `<small class="${short ? 'short' : ''}">mate says ${advice}</small>`}</div></li>`;
};

const supplies = (look: Outlook, need: number): string => {
  const mood = (left: number): Mood => (left >= need * 1.2 ? 'good' : left >= need ? 'poor' : 'bad');
  return `${meter('Food', look.foodDays / (need * 1.5), days(look.foodDays), mood(look.foodDays))}${meter(
    'Water',
    look.waterDays / (need * 1.5),
    days(look.waterDays),
    mood(look.waterDays),
  )}`;
};

/** The first order that would bring a store up to what the mate advises. */
export const nextToStock = (voyage: Voyage, plan: PortId): Command | undefined => {
  const leg = findLeg(voyage.port, plan);
  if (!leg) return undefined;
  const wanted = Object.entries(wantedStores(voyage, leg)) as [GoodId, number][];
  for (const [good, amount] of wanted) {
    const lacking = amount - wholeUnits(voyage.stores, good);
    const afford = Math.floor(voyage.money / priceOf(voyage.seed, voyage.port, good));
    if (Math.min(lacking, afford) > 0) return { type: 'buy', good, amount: Math.min(lacking, afford) };
  }
  return undefined;
};

const storesTab = (voyage: Voyage, plan: PortId): string => {
  const leg = findLeg(voyage.port, plan);
  if (!leg) return '';
  const need = daysFor(milesOf(leg));
  const wanted = wantedStores(voyage, leg);
  const rows = GOOD_IDS.filter((good) => GOODS[good].kind !== 'cargo')
    .map((good) => goodRow(voyage, good, wanted[good] ?? 0))
    .join('');
  return `<h2>Stores</h2><p>${PORTS[plan].name} is about ${days(need)} away. Storms and calms can add many more.</p>
${voyage.crew.length > 0 ? supplies(outlookOf(voyage), need) : '<p><strong>Hire a crew first, so the mate can say how much they will eat.</strong></p>'}
<p class="row">${button('Buy what the mate advises', { ask: 'stock' }, { disabled: voyage.auto || !nextToStock(voyage, plan) })}</p>
<ul class="goods">${rows}</ul>`;
};

const cargoTab = (voyage: Voyage, plan: PortId): string => {
  const ahead = [...new Set<PortId>([plan, 'singapore'])];
  const rows = CARGO.filter((good) => isOffered(voyage.port, good) || amountOf(voyage.stores, good) > 0)
    .map((good) => {
      const fetches = ahead.map(
        (port) => `${money(usualSale(port, good))} in ${PORTS[port].name.replace(/,.*/, '')}`,
      );
      return goodRow(voyage, good, undefined, `<br>Said to fetch ${fetches.join(' and ')}`);
    })
    .join('');
  return `<h2>Cargo</h2><p>Buy where goods are cheap and sell where they are wanted. The more you sell in one port, the less it pays, so do not save everything for Singapore. Keep some money back for wages and food.</p>
${rows ? `<ul class="goods">${rows}</ul>` : '<p>There is no cargo on sale here, and none aboard to sell.</p>'}`;
};

const listed = (words: readonly string[]): string =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '');

const ashoreTab = ({ port }: Voyage): string => {
  const { name, offers, yard } = PORTS[port];
  const { truth, source } = HARBOURS[port];
  const yards = yard > 1.05 ? 'Repairs cost more here' : yard < 0.95 ? 'Repairs are cheap here' : '';
  const wares = listed(offers.map((good) => GOODS[good].name.toLowerCase()));
  return `<h2>${name}</h2><p>${wares ? `On sale for trade: ${wares}.` : 'No cargo is on sale, but merchants will buy yours.'}${yards ? ` ${yards}.` : ''}</p>
<h3>About this place</h3>${noteList(NOTES[port])}
<h3>In the picture</h3><p class="note">${truth}. The rest is invented. <a href="${source}" target="_blank" rel="noopener">Wikipedia</a></p>`;
};

/** What would worry a sensible mate about leaving now. */
export const worries = (voyage: Voyage, plan: PortId): readonly string[] => {
  const leg = findLeg(voyage.port, plan);
  if (!leg) return [];
  const [look, need] = [outlookOf(voyage), daysFor(milesOf(leg))];
  const { hands } = SHIPS[voyage.ship.kind];
  const worry = (when: boolean, text: string) => (when ? [text] : []);
  if (voyage.crew.length === 0) return ['There is no crew'];
  return [
    ...worry(look.fit < hands, `She needs ${hands} fit people and has ${look.fit}`),
    ...worry(look.foodDays < need * 1.2, `Food for ${days(look.foodDays)}, and ${days(need)} to sail`),
    ...worry(look.waterDays < need * 1.2, `Water for ${days(look.waterDays)}, and ${days(need)} to sail`),
    ...worry(need > look.scurvyIn && look.lemonDays < 10, 'Too few lemons to hold off scurvy'),
    ...worry(look.load > 1, 'She is overloaded'),
    ...worry(voyage.ship.hull < 60, 'The hull is in poor repair'),
    ...worry(voyage.ship.sails < 60, 'The sails are in poor repair'),
    ...worry(
      amountOf(voyage.stores, 'timber') < 1 || amountOf(voyage.stores, 'canvas') < 1,
      'There are not enough spares to mend her at sea',
    ),
    ...worry(
      voyage.crew.some((s) => s.unpaid > 45),
      'The crew have not been paid for a while',
    ),
  ];
};

/** Who has the helm when a storm, rocks or pirates come. */
const whoSteers = (voyage: Voyage): string => {
  const pick = (label: string, on: boolean) =>
    button(
      label,
      { type: 'setMateSteers', on },
      { pressed: voyage.mateSteers === on, disabled: voyage.auto },
    );
  return `<div class="choice" role="group" aria-label="In danger"><span>Danger</span>${pick('I steer', false)}${pick('Mate steers', true)}</div>`;
};

const sailTab = (voyage: Voyage, plan: PortId): string => {
  const legs = legsFrom(voyage.port)
    .map((leg) => {
      const length = milesOf(leg);
      return `<li>${button(PORTS[leg.to].name, { ask: 'plan', to: leg.to }, { pressed: leg.to === plan })} <small>${miles(
        length,
      )}, about ${days(daysFor(length))}</small></li>`;
    })
    .join('');
  const doubts = worries(voyage, plan);
  return `<h2>Where next?</h2><ul class="legs">${legs}</ul>
${
  doubts.length > 0
    ? `<h3>The mate is worried</h3><ul class="worries">${doubts.map((d) => `<li>${d}</li>`).join('')}</ul>`
    : '<p>The mate says she is ready.</p>'
}
${whoSteers(voyage)}
<p class="row">${order(voyage, `Set sail for ${PORTS[plan].name}`, { type: 'sail', to: plan })}</p>
<p class="row">${button('Rest a day in port', { ask: 'rest' }, { disabled: voyage.auto })}</p>
${sailProblem(voyage, plan)}`;
};

const sailProblem = (voyage: Voyage, to: PortId): string => {
  const outcome = attempt(voyage, { type: 'sail', to });
  return 'problem' in outcome ? `<p class="problem">${outcome.problem}</p>` : '';
};

const inPort = (voyage: Voyage, { tab, plan }: Desk): string => {
  const tabs = TABS.map((name) => button(name, { ask: 'tab', to: name }, { pressed: name === tab })).join('');
  const pages: Readonly<Record<Tab, () => string>> = {
    Ashore: () => ashoreTab(voyage),
    Ship: () => shipTab(voyage),
    Crew: () => crewTab(voyage),
    Stores: () => storesTab(voyage, plan),
    Cargo: () => cargoTab(voyage, plan),
    Sail: () => sailTab(voyage, plan),
  };
  return `<nav class="tabs" aria-label="In port">${tabs}</nav>${loadPicture(outlookOf(voyage).load)}<div class="page">${pages[tab]()}</div>`;
};

const SKIES = { calm: 'Calm: hardly any wind', fair: 'Fair', storm: 'Storm' } as const;

const atSea = (voyage: Voyage): string => {
  const { passage, canvas, ration } = voyage;
  if (!passage) return '';
  const look = outlookOf(voyage);
  const weather = weatherToday(voyage);
  const togo = look.daysToGo ?? 0;
  const pick = (label: string, command: Command, pressed: boolean) =>
    button(label, command, { pressed, disabled: voyage.auto });
  const heavy = GOOD_IDS.filter((good) => GOODS[good].kind === 'cargo' && amountOf(voyage.stores, good) >= 1);
  const sick = look.fever + look.scurvy;
  return `<h2>${PORTS[voyage.port].name} to ${PORTS[passage.to].name}</h2>
${meter('Passage', passage.sailed / passage.miles, `${days(togo)} or so`, 'good')}
<p class="weather ${weather.kind}">${SKIES[weather.kind]}</p>
<div class="choice" role="group" aria-label="Sail"><span>Sail</span>${pick('Easy', { type: 'setCanvas', canvas: 'easy' }, canvas === 'easy')}${pick(
    'Plain',
    { type: 'setCanvas', canvas: 'plain' },
    canvas === 'plain',
  )}${pick('Press', { type: 'setCanvas', canvas: 'press' }, canvas === 'press')}</div>
<div class="choice" role="group" aria-label="Rations"><span>Rations</span>${pick('Full', { type: 'setRation', ration: 'full' }, ration === 'full')}${pick(
    'Short',
    { type: 'setRation', ration: 'short' },
    ration === 'short',
  )}${pick('Half', { type: 'setRation', ration: 'half' }, ration === 'half')}</div>
${whoSteers(voyage)}
${supplies(look, Math.max(1, togo))}
${meter('Lemons', look.lemonDays / 40, look.lemonDays > 0 ? days(look.lemonDays) : `none, scurvy in ${days(look.scurvyIn)}`, look.lemonDays > 0 ? 'good' : look.scurvyIn > 20 ? 'poor' : 'bad')}
${partMeter('Hull', voyage.ship.hull)}${partMeter('Sails', voyage.ship.sails)}
<p class="row">${mendButton(voyage, 'hull')}${mendButton(voyage, 'sails')}</p>
<p><small>Spares: ${units(amountOf(voyage.stores, 'timber'))} timber, ${units(amountOf(voyage.stores, 'canvas'))} canvas, ${units(amountOf(voyage.stores, 'medicine'))} medicine</small></p>
${partMeter('Health', look.health)}${partMeter('Spirits', voyage.morale)}
<p>${voyage.crew.length} aboard${sick > 0 ? `: ${look.fever} with fever, ${look.scurvy} with scurvy` : ', nobody ill'}.</p>
${aboutWaters(waterAt(placeOf(voyage)))}
${loadPicture(look.load)}
${heavy.length > 0 ? `<p class="row">${heavy.map((good) => order(voyage, `Throw 10 ${GOODS[good].name.toLowerCase()} overboard`, { type: 'jettison', good, amount: Math.min(10, amountOf(voyage.stores, good)) })).join('')}</p>` : ''}
<details><summary>The crew</summary>${crewList(voyage)}</details>`;
};

export const panel = (voyage: Voyage, desk: Desk): string =>
  `${voyage.auto ? '<p class="auto">The captain is in charge. Turn off automatic to take over.</p>' : ''}${
    voyage.hazard ? helmPanel(voyage) : voyage.passage ? atSea(voyage) : inPort(voyage, desk)
  }`;

export const logbook = (voyage: Voyage): string =>
  `<h2>Log</h2><ol>${voyage.log
    .slice(0, 40)
    .map(
      ({ day, text, why }) =>
        `<li><time>${date(day).replace(/ \d+$/, '')}</time> ${escaped(text)}${why ? `<small>${escaped(why)}</small>` : ''}</li>`,
    )
    .join('')}</ol>`;

const LINES: Readonly<Record<Line['on'], string>> = {
  sales: 'Everything sold',
  cargo: 'Cargo bought',
  stores: 'Food, water and spares',
  wages: 'Wages',
  repairs: 'Shipwrights',
  lodging: 'Meals in port',
  pirates: 'Money taken by pirates',
  wear: 'Wear to the ship',
};
const books = (voyage: Voyage): string => {
  const lines = ledger(voyage);
  if (!lines) return '';
  const row = (name: string, shillings: number) =>
    `<tr><th scope="row">${name}</th><td>${money(shillings)}</td></tr>`;
  return `<details><summary>Where the money went</summary><table class="books">${lines
    .map(({ on, shillings }) => row(LINES[on], shillings))
    .join('')}${row('In all', gainOf(voyage))}</table></details>`;
};

const remarks = (title: string, said: readonly Remark[]): string =>
  said.length > 0
    ? `<h3>${title}</h3><ul class="account">${said
        .map(({ text, why }) => `<li>${text}${why ? `<small>${why}</small>` : ''}</li>`)
        .join('')}</ul>`
    : '';

export const endCard = (voyage: Voyage, again: string): string => {
  const { ended, tally, crew } = voyage;
  if (!ended) return '';
  const arrived = ended.how === 'arrived';
  const gain = gainOf(voyage);
  const account = accountOf(voyage);
  const atSea = tally.books ? `, ${tally.books.atSea} of them at sea` : '';
  const result = arrived
    ? `<p><strong>You are ${money(Math.abs(gain))} ${gain >= 0 ? 'better' : 'worse'} off</strong>, counting the ship. ${crew.length} people came through.</p>`
    : '';
  return `<h2>${arrived ? 'Singapore!' : 'The voyage is over'}</h2><p>${ended.text}, after ${days(voyage.day)}${atSea}.</p>${result}
${remarks(
  'What went well',
  account.filter(({ tone }) => tone === 'good'),
)}${remarks(
  'What went badly',
  account.filter(({ tone }) => tone === 'bad'),
)}${arrived ? books(voyage) : ''}<p class="row">${again}</p>${arrived ? `<h3>About this place</h3>${noteList(NOTES.singapore)}` : ''}`;
};
