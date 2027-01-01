import { CARGO, GOODS } from '../content/goods.ts';
import { waterAt } from '../content/waters.ts';
import { attempt } from '../sim/commands.ts';
import { ransom } from '../sim/hazard.ts';
import { HELM_RATE } from '../sim/helm.ts';
import { DUSK } from '../sim/pirates.ts';
import { CHANNEL } from '../sim/rocks.ts';
import { bearing, type Hazard, type HazardKind, turnBetween } from '../sim/scene.ts';
import { loadOf } from '../sim/ship.ts';
import { amountOf } from '../sim/stores.ts';
import { SEAS, STORM_SAIL } from '../sim/storm.ts';
import type { Command, Voyage } from '../sim/types.ts';
import { placeOf } from '../sim/where.ts';
import { button, escaped, meter } from './html.ts';
import { aboutWaters } from './notes.ts';

interface Guide {
  readonly title: string;
  readonly intro: string;
  readonly advice: string;
}

const GUIDES: Readonly<Record<HazardKind, Guide>> = {
  storm: {
    title: 'A great storm',
    intro:
      'Huge waves are coming, one after another, and not all from the same way. A wave that hits her side can roll her over or sweep people away.',
    advice:
      'Point her stern or bow at each wave. Carry a little sail: with none she will not steer, and too much tears.',
  },
  rocks: {
    title: 'Rocks ahead',
    intro: 'The way into port runs between rocks. White water marks them. Pale green marks sunken ones.',
    advice:
      'Steer for the gaps. Less sail gives you more time but makes her slower to turn. Sunken rocks only catch an overloaded ship.',
  },
  pirates: {
    title: 'Pirates',
    intro: 'A fast boat with red sails is making for you. If they stay alongside, they will come aboard.',
    advice:
      'A light ship can run. A heavy one must fight or pay. Guns point out of the sides, so turn her side to them before you fire.',
  },
};

const percent = (value: number): string => `${Math.round(value * 100)}%`;
const degrees = (heading: number, to: number): string =>
  ((-turnBetween(heading, to) * 180) / Math.PI).toFixed(0);

/** The ship from above with her bow at the top, and where the danger lies around her. */
const compass = ({ helm, wind, ...hazard }: Hazard): string => {
  const mark =
    hazard.kind === 'storm'
      ? hazard.sea.away > 0
        ? { at: hazard.sea.towards + Math.PI, text: 'Wave' }
        : undefined
      : hazard.kind === 'pirates'
        ? { at: bearing(helm, hazard.foe), text: 'Pirates' }
        : { at: Math.PI, text: 'Way through' };
  const kind = hazard.kind === 'rocks' ? 'way' : 'danger';
  return `<figure class="compass"><svg viewBox="-50 -50 100 100" role="img" aria-label="Where things lie around the ship">
<circle class="rose" r="45"/><path class="timber" d="M0 -20Q9 -8 7 16H-7Q-9 -8 0 -20z"/>
<g class="breeze" transform="rotate(${degrees(helm.heading, wind.towards + Math.PI)})"><path d="M0 -44V-30M-4 -35L0 -29L4 -35"/></g>
${mark ? `<g class="${kind}" transform="rotate(${degrees(helm.heading, mark.at)})"><path d="M-10 -46H10L0 ${kind === 'way' ? '-58' : '-28'}z"/></g>` : ''}</svg>
<figcaption><span class="${kind}">▲</span> ${mark?.text ?? 'Waves'} <span class="breeze">↓</span> Wind</figcaption></figure>`;
};

const progress = (hazard: Hazard): string => {
  if (hazard.kind === 'storm')
    return meter('Storm', hazard.count / SEAS, `wave ${hazard.count} of ${SEAS}`, 'good');
  if (hazard.kind === 'rocks') {
    const done = Math.max(0, -hazard.helm.z / CHANNEL);
    return meter('Way', done, `${percent(Math.min(1, done))} through`, 'good');
  }
  const left = Math.max(0, DUSK - hazard.step / HELM_RATE);
  return `${meter('Pirates', hazard.nerve / 100, hazard.nerve > 60 ? 'eager' : hazard.nerve > 30 ? 'shaken' : 'nearly beaten', hazard.nerve > 60 ? 'bad' : 'poor')}${meter('Daylight', left / DUSK, `${Math.ceil(left)} s`, 'good')}`;
};

const SAIL_STEP = 0.15;
export const SAIL_MORE = SAIL_STEP;

const mood = (value: number) => (value >= 70 ? 'good' : value >= 40 ? 'poor' : 'bad');

/** Everything needed at the helm. Held buttons carry `data-hold`, which the page listens for. */
export const helmPanel = (voyage: Voyage): string => {
  const { hazard } = voyage;
  if (!hazard) return '';
  const { title, advice } = GUIDES[hazard.kind];
  const others = voyage.auto || hazard.mate;
  const { rudder, sail } = hazard.orders;
  const hull = voyage.ship.hull - hazard.harm.hull;
  const sails = Math.max(0, voyage.ship.sails - hazard.harm.sails);
  const act = (label: string, command: Command, className?: string): string =>
    button(label, command, {
      disabled: others || 'problem' in attempt(voyage, command),
      ...(className ? { className } : {}),
    });
  const hold = (label: string, side: 'port' | 'starboard', on: boolean): string =>
    `<button type="button" class="wheel" data-hold="${side}" aria-pressed="${on}"${others ? ' disabled' : ''}>${label}</button>`;
  const trim = (label: string, change: number): string =>
    act(label, { type: 'steer', rudder, sail: Math.min(1, Math.max(0.05, sail + change)) });
  const guns = (side: 'port' | 'starboard'): string => {
    if (hazard.kind !== 'pirates') return '';
    const wait = Math.ceil(hazard.loading[side] / HELM_RATE);
    return act(
      wait > 0 ? `Loading: ${wait}` : `Fire ${side === 'port' ? 'left' : 'right'} guns`,
      { type: 'fire', side },
      'fire',
    );
  };
  const cargo = CARGO.find((good) => amountOf(voyage.stores, good) >= 1);
  const lighter =
    cargo && hazard.kind !== 'rocks'
      ? act(`Throw 10 ${GOODS[cargo].name.toLowerCase()} overboard`, {
          type: 'jettison',
          good: cargo,
          amount: Math.min(10, amountOf(voyage.stores, cargo)),
        })
      : '';
  const sailMood = hazard.kind === 'storm' && hazard.helm.sail > STORM_SAIL ? 'bad' : 'good';
  return `<div class="helm"><h2>${title}</h2><p class="news" role="status">${escaped(hazard.news.text)}</p>
<div class="wheelhouse"><div>${hold('◀ Left', 'port', rudder < 0)}${guns('port')}</div>${compass(hazard)}<div>${hold('Right ▶', 'starboard', rudder > 0)}${guns('starboard')}</div></div>
<div class="choice trim"><span>Sail</span>${trim('Less', -SAIL_STEP)}<output>${percent(sail)}</output>${trim('More', SAIL_STEP)}</div>
${progress(hazard)}${meter('Hull', hull / 100, percent(Math.max(0, hull) / 100), mood(hull))}${meter('Sails', sails / 100, percent(sails / 100), sailMood === 'bad' ? 'bad' : mood(sails))}
<p class="row">${button(hazard.mate ? 'Take the helm back' : 'Let the mate take the helm', { type: 'handOver', on: !hazard.mate }, { disabled: voyage.auto })}${
    hazard.kind === 'pirates' ? act(`Pay ${ransom(voyage)}`, { type: 'bargain' }) : ''
  }${lighter}</p>
<p class="advice">${advice} <small>Keys: arrows to steer and set sail${hazard.kind === 'pirates' ? ', space to fire' : ''}.</small></p>
${loadOf(voyage) > 1 ? '<p class="problem">She is overloaded: slow to turn, and low in the water.</p>' : ''}</div>`;
};

/** Shown before a hazard the player will steer through, while everything waits. */
export const briefing = (kind: HazardKind): string => {
  const { title, intro, advice } = GUIDES[kind];
  return `<h2>${title}</h2><p>${intro}</p><p>${advice}</p>
<p><small>Steer with the arrow keys, or hold the Left and Right buttons.</small></p>
<p class="row">${button('Take the helm', { ask: 'steer' })}${button('Leave it to the mate', { ask: 'mate' })}</p>`;
};

/** What the hazard cost, from the log it left. */
export const aftermath = (voyage: Voyage, since: number): string => {
  const lines = voyage.log
    .slice(0, since)
    .toReversed()
    .map(({ text }) => `<li>${escaped(text)}</li>`)
    .join('');
  const water = waterAt(placeOf(voyage));
  // The Strait's note is about its pirates, so only show it after meeting them.
  const who = water === 'malacca' && /pirates/i.test(lines) ? aboutWaters(water) : '';
  return `<h2>The danger is past</h2><ul>${lines}</ul><p>Hull ${percent(voyage.ship.hull / 100)}, sails ${percent(voyage.ship.sails / 100)}.</p>${who}
<p class="row">${button('Sail on', { ask: 'sail-on' })}</p>`;
};
