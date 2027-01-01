import { describe, expect, it } from 'vitest';
import { NOTES } from '../src/content/notes.ts';
import { LEGS, PORTS, type PortId } from '../src/content/ports.ts';
import { attempt } from '../src/sim/commands.ts';
import { milesOf, placeAlong } from '../src/sim/route.ts';
import { serialise } from '../src/sim/save.ts';
import type { Voyage } from '../src/sim/types.ts';
import { commandShip, createVoyage, playDay } from '../src/sim/voyage.ts';
import { createSaves } from '../src/storage.ts';
import { date, money } from '../src/ui/format.ts';
import { button, escaped } from '../src/ui/html.ts';
import { endCard, loadWords, logbook, nextToStock, panel, TABS, worries } from '../src/ui/panels.ts';
import { isLand } from '../src/view/land.ts';
import { frameFor, northing, project } from '../src/view/projection.ts';

const crewed = (seed: number): Voyage =>
  Array.from({ length: 16 }).reduce<Voyage>((v) => {
    const outcome = attempt(v, { type: 'hire', role: 'sailor' });
    return 'voyage' in outcome ? outcome.voyage : v;
  }, createVoyage(seed));
const played = (seed: number, done: (v: Voyage) => boolean): Voyage => {
  let voyage = createVoyage(seed, true);
  for (let i = 0; i < 1000 && !done(voyage); i++) voyage = playDay(voyage);
  return voyage;
};

describe('the chart', () => {
  it('has the land where it should be', () => {
    expect(isLand([51.5, -1])).toBe(true);
    expect(isLand([0, 20])).toBe(true);
    expect(isLand([-20, -10])).toBe(false);
    expect(isLand([42, 50])).toBe(false);
  });

  it('keeps every route off the land, apart from the harbours', () => {
    for (const leg of LEGS) {
      const length = milesOf(leg);
      for (let mile = 25; mile < length - 25; mile += 5)
        expect(isLand(placeAlong(leg, mile)), `${leg.from} to ${leg.to} at ${mile}`).toBe(false);
    }
  });

  it('shows the whole voyage in the space the panels leave', () => {
    const room = { width: 640, height: 400, left: 200, bottom: 0, top: 30 };
    const frame = frameFor(room, [0, 0], false);
    for (const place of [
      [50.8, -1.1],
      [-33.9, 18.4],
      [1.28, 103.85],
    ] as const) {
      const [x, y] = project(frame, place);
      expect(x).toBeGreaterThan(200);
      expect(x).toBeLessThan(640);
      expect(y).toBeGreaterThan(30);
      expect(y).toBeLessThan(400);
    }
    const close = frameFor(room, [-20, 57], true);
    expect(project(close, [-20, 57])).toEqual([expect.closeTo(420), expect.closeTo(215)]);
    expect(northing(0)).toBeCloseTo(0);
  });
});

describe('the screens', () => {
  it('write money and dates plainly', () => {
    expect([money(4), money(40), money(24_690), money(-20)]).toEqual(['4s', '£2', '£1,234 10s', '-£1']);
    expect(date(0)).toBe('1 March 1825');
  });

  it('keep text from becoming markup', () => {
    expect(escaped('<b>"&')).toBe('&lt;b&gt;&quot;&amp;');
    const html = button('Go', { type: 'sail', to: 'praia' });
    expect(html).toContain('data-does="{&quot;type&quot;');
  });

  it('draw every tab in port, at sea and at the end without gaps', () => {
    const sea = played(4, (v) => Boolean(v.passage) && v.day > 30);
    const port = played(4, (v) => !v.passage && v.port !== 'portsmouth');
    const end = played(4, (v) => Boolean(v.ended));
    const pages = [
      ...TABS.flatMap((tab) => [
        panel(createVoyage(4), { tab, plan: 'praia' }),
        panel(port, { tab, plan: port.port === 'praia' ? 'cape-town' : 'singapore' }),
      ]),
      panel(sea, { tab: 'Ship', plan: 'praia' }),
      logbook(end),
      endCard(end, ''),
    ];
    for (const page of pages) expect(page).not.toMatch(/undefined|NaN|Infinity|\[object/);
    expect(endCard(end, '')).toMatch(/Singapore!.*better off|worse off/s);
    expect(endCard(sea, '')).toBe('');
  });

  it('say what the mate would worry about, and nothing once she is stocked', () => {
    expect(worries(createVoyage(4), 'praia')).toEqual(['There is no crew']);
    let voyage = crewed(4);
    expect(worries(voyage, 'praia').join()).toMatch(/Food.*Water.*spares/s);
    for (let order = nextToStock(voyage, 'praia'); order; order = nextToStock(voyage, 'praia')) {
      const outcome = attempt(voyage, order);
      if ('problem' in outcome) throw new Error(outcome.problem);
      voyage = outcome.voyage;
    }
    expect(worries(voyage, 'praia')).toEqual([]);
  });

  it('advise whole barrels when some aboard are part used', () => {
    const port = played(4, (v) => !v.passage && v.port !== 'portsmouth');
    let voyage: Voyage = { ...port, auto: false, money: 50_000 };
    const plan = port.port === 'praia' || port.port === 'freetown' ? 'cape-town' : 'praia';
    expect(voyage.stores.some((b) => b.amount % 1 > 0)).toBe(true);
    for (let i = 0; i < 20; i++) {
      const order = nextToStock(voyage, plan);
      if (!order) break;
      const outcome = attempt(voyage, order);
      if ('problem' in outcome) throw new Error(outcome.problem);
      voyage = outcome.voyage;
    }
    expect(nextToStock(voyage, plan)).toBeUndefined();
    expect(worries(voyage, plan).filter((w) => /Food|Water/.test(w))).toEqual([]);
  });

  it('give every port a sourced note and say what cargo should fetch', () => {
    for (const port of Object.keys(PORTS) as PortId[]) {
      expect(NOTES[port].length, port).toBeGreaterThan(0);
      for (const note of NOTES[port]) expect(note.url).toMatch(/^https:/);
      const page = panel({ ...createVoyage(4), port }, { tab: 'Ashore', plan: 'singapore' });
      expect(page).toContain(NOTES[port][0]?.source);
    }
    const cargo = panel(createVoyage(4), { tab: 'Cargo', plan: 'praia' });
    expect(cargo).toMatch(/Said to fetch £\d+.* in Praia.* in Singapore/);
    expect(cargo).not.toContain('Pepper');
    const end = played(4, (v) => Boolean(v.ended));
    expect(endCard(end, '')).toContain(NOTES.singapore[0]?.source);
  });

  it('warn about an overloaded ship', () => {
    expect(loadWords(1.2)[1]).toBe('bad');
    expect(loadWords(0.5)[1]).toBe('good');
  });

  it('switch off orders while the captain is in charge', () => {
    const auto = commandShip(createVoyage(4, true));
    const html = panel({ ...createVoyage(4, true) }, { tab: 'Crew', plan: 'praia' });
    expect(html).toContain('The captain is in charge');
    expect(html.match(/Hire<\/button>/g)?.length).toBe(html.match(/disabled[^>]*>Hire</g)?.length);
    expect(auto.passage).toBeDefined();
  });
});

describe('browser saves', () => {
  it('come back the same, and survive blocked or damaged storage', () => {
    const kept = new Map<string, string>();
    const store = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    };
    const saves = createSaves(() => store);
    expect(saves.load()).toBeUndefined();
    expect(saves.save(crewed(2))).toBe(true);
    expect(saves.load()).toEqual(crewed(2));
    // A voyage saved under the game's old name still loads, until a newer one is saved.
    kept.clear();
    kept.set('spithead-voyage', serialise(crewed(3)));
    expect(saves.load()).toEqual(crewed(3));
    saves.save(crewed(2));
    expect(saves.load()).toEqual(crewed(2));
    const blocked = createSaves(() => {
      throw new Error('blocked');
    });
    expect(blocked.load()).toBeUndefined();
    expect(blocked.save(crewed(2))).toBe(false);
  });
});
